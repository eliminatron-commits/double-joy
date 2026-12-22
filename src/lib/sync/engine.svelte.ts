// Der Abgleich der App: Zustand für die Anzeige, Auslöser und Kopplung. Ein Durchgang zur Zeit.
//
// Auslöser: 2 s nach jeder Änderung, beim Start, bei Rückkehr in die App, alle 30 s solange
// sichtbar, bei „online“ – und beim Verlassen der App ein sofortiger Sendeversuch.

import { store, type MetaPatch } from '../db/store.svelte';
import { WEDDING_ID } from '../model/ids';
import { checkForUpdate } from '../pwa/update.svelte';
import { httpServer, UnreachableError, type SyncServer } from './client';
import { generateCode } from './code';
import { blindId, derivePairing, type Pairing } from './crypto';
import { leaveRoom, MOVED_ID, runPass, type PassContext, type PassOptions } from './pass';

export type SyncStatus =
  /** Dieser Build kennt keinen Sync-Server. */
  | 'off'
  | 'unpaired'
  | 'current'
  | 'pending'
  | 'offline'
  | 'needsUpdate'
  | 'moved'
  /** Ein Schreiben in den Speicher ist gescheitert: Der Abgleich ruht, bis die App neu geladen ist. */
  | 'stopped';

/** `moved`: Unter dem Code liegt ein verlassener Raum – das andere Gerät ist auf einen neuen Code umgezogen. */
export type JoinResult = 'ok' | 'empty' | 'unreachable' | 'moved';
/**
 * `pending`: Der Umzug ist vorgemerkt und wird abgeschlossen, sobald der Server erreichbar ist.
 * `lost`: Das andere Gerät ist zuerst umgezogen; es gilt dessen neuer Code.
 */
export type MoveResult = 'moved' | 'pending' | 'lost';

const AFTER_CHANGE_MS = 2000;
const INTERVAL_MS = 30_000;
const MAX_BACKOFF_MS = 5 * 60_000;
/** Browser begrenzen Anfragen mit `keepalive` auf 64 KiB. */
const KEEPALIVE_CHARS = 60_000;
/** Kennung dieses App-Stands: Eine Schema-Sperre gilt, bis ein anderer Stand läuft. */
const BUILD = `${__BUILD_TIME__}·${__COMMIT__}`;

class SyncEngine {
  /** Der letzte Versuch hat den Server nicht erreicht. */
  failing = $state(false);
  running = $state(false);
  /** Daten einer neueren App gesehen: Der Abgleich ruht, bis diese App aktualisiert ist. */
  locked = $state(false);
  /** Der Server hat einen Zeitstempel abgelehnt: Die Uhr des Geräts geht falsch. */
  clockWarning = $state(false);
  /** Zahl der Datensätze, die der Server wegen ihrer Größe nicht annimmt. */
  tooLarge = $state(0);
  lastSyncAt = $state<number>();
  available = $state(false);

  #server: SyncServer | undefined;
  #pairing: Pairing | undefined;
  #sids = new Map<string, string>();
  #build = BUILD;
  #active: Promise<void> | undefined;
  /** Während eines Durchgangs kam ein weiterer Auslöser: Danach folgt gleich noch einer. */
  #again = false;
  /** Die Kopplung wird gerade geändert: Solange läuft kein Durchgang. */
  #paused = false;
  /**
   * Erst holen und prüfen, dann senden: nach einer Schema-Sperre in einem früheren App-Stand und
   * nach dem Beitreten, bis ein Durchgang gelungen ist.
   */
  #pullFirst = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #dueAt = Infinity;
  /** Wachsende Wartezeit nach Fehlschlägen. */
  #backoffUntil = 0;
  /** Vom Server verlangte Wartezeit (Mengenbegrenzung); „online“ hebt sie nicht auf. */
  #rateLimitedUntil = 0;
  #failures = 0;
  #stop: (() => void) | undefined;

  get paired(): boolean {
    return store.meta.pairing !== undefined;
  }

  /** Ein Umzug auf einen neuen Code ist vorgemerkt, aber noch nicht abgeschlossen. */
  get moving(): boolean {
    return store.meta.moving !== undefined;
  }

  get status(): SyncStatus {
    if (!this.available) return 'off';
    if (!this.paired) return 'unpaired';
    if (store.failed) return 'stopped';
    if (this.locked) return 'needsUpdate';
    if (store.meta.moved) return 'moved';
    if (this.failing) return 'offline';
    if (store.pendingCount > 0 || this.running || this.moving) return 'pending';
    return 'current';
  }

  /**
   * Startet den Abgleich. Ohne Server-Adresse (`VITE_SYNC_URL` fehlt im Build) bleibt er aus.
   * Im Test werden Server und App-Stand übergeben.
   */
  async start(server?: SyncServer, build: string = BUILD): Promise<void> {
    this.stop();
    const url = import.meta.env.VITE_SYNC_URL as string | undefined;
    this.#server = server ?? (url ? httpServer(url) : undefined);
    this.#build = build;
    this.available = this.#server !== undefined;
    this.failing = false;
    this.clockWarning = false;
    this.tooLarge = 0;
    this.#failures = 0;
    this.#backoffUntil = 0;
    this.#rateLimitedUntil = 0;
    this.#again = false;
    this.#paused = false;
    this.#pairing = undefined;
    this.#sids.clear();
    // Die Sperre übersteht den Neustart: Im selben App-Stand geht weiterhin nichts hinaus.
    const lockedBuild = store.meta.syncLockedBuild;
    this.locked = lockedBuild === build;
    this.#pullFirst = (lockedBuild !== undefined && lockedBuild !== build) || store.meta.pullFirst === true;
    if (!this.#server) return;

    const code = store.meta.pairing?.code;
    if (code) this.#pairing = await derivePairing(code);
    // Gekoppelt mit einem App-Stand, der das Zusammenführen noch nicht vermerkt hat: Steht der erste Abruf noch aus,
    // treffen dabei zwei fremde Bestände aufeinander; sonst haben beide schon denselben Ursprung.
    if (this.#pairing && store.meta.merged === undefined && !store.meta.merging) {
      if (store.meta.pullFirst) await store.setMeta('merging', []);
      else await store.setMeta('merged', this.#pairing.roomId);
    }

    const offChange = store.onChange((source) => {
      if (source === 'local') this.#request(AFTER_CHANGE_MS);
    });
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') this.#request(0);
      else void this.#flush();
    };
    const onOnline = (): void => {
      this.#backoffUntil = 0;
      this.#failures = 0;
      this.#request(0);
    };
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') this.#request(0);
    }, INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    this.#stop = () => {
      offChange();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
    this.#request(0);
  }

  stop(): void {
    this.#stop?.();
    this.#stop = undefined;
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#dueAt = Infinity;
  }

  /** Gleicht sofort ab und wartet auf das Ende des Durchgangs (auch eines schon laufenden). */
  async now(): Promise<void> {
    while (this.#active) await this.#active;
    await this.#run();
  }

  #request(delayMs: number): void {
    if (!this.#ready()) return;
    const due = Math.max(Date.now() + delayMs, this.#backoffUntil, this.#rateLimitedUntil);
    if (this.#timer !== undefined && due >= this.#dueAt) return;
    clearTimeout(this.#timer);
    this.#dueAt = due;
    this.#timer = setTimeout(
      () => {
        this.#timer = undefined;
        this.#dueAt = Infinity;
        void this.#run();
      },
      Math.max(0, due - Date.now()),
    );
  }

  #ready(): boolean {
    return (
      this.#server !== undefined &&
      this.#pairing !== undefined &&
      !this.#paused &&
      !this.locked &&
      !store.meta.moved &&
      store.ready &&
      // Nach einem gescheiterten Schreiben kann der Arbeitsspeicher vom Gespeicherten abweichen:
      // Bis zum Neuladen geht nichts hinaus.
      !store.failed
    );
  }

  #context(): PassContext {
    return {
      store,
      server: this.#server!,
      pairing: this.#pairing!,
      schemaVersion: store.schemaVersion,
      sids: this.#sids,
    };
  }

  #run(options: PassOptions = {}): Promise<void> {
    if (this.#active) {
      // Ein Durchgang zur Zeit. Was währenddessen auslöst, bekommt danach einen eigenen Durchgang –
      // der laufende hat die neue Änderung vielleicht schon verpasst.
      this.#again = true;
      return this.#active;
    }
    this.#active = this.#pass(options).finally(() => {
      this.#active = undefined;
      if (this.#again) {
        this.#again = false;
        this.#request(0);
      }
    });
    return this.#active;
  }

  async #pass(options: PassOptions): Promise<void> {
    if (!this.#ready()) return;
    // Dieser Durchgang erledigt, wofür ein Zeitgeber gestellt war.
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#dueAt = Infinity;
    this.running = true;
    try {
      // Ein vorgemerkter Umzug kommt zuerst: Im alten Raum wird nichts mehr abgeglichen.
      if (store.meta.moving && !(await this.#finishMove(store.meta.moving))) {
        this.#failures = 0;
        this.failing = false;
        return;
      }
      const outcome = await runPass(this.#context(), { ...options, pullFirst: this.#pullFirst });
      this.#failures = 0;
      this.failing = false;
      this.lastSyncAt = Date.now();
      this.tooLarge = outcome.tooLarge.size;
      if (outcome.clockRejected) this.clockWarning = true;
      else if (outcome.pushed > 0) this.clockWarning = false;
      if (outcome.state === 'needsUpdate') {
        await this.#lock();
      } else if (this.#pullFirst) {
        // Der gespeicherte Merker endet schon mit der letzten geholten Seite (`pull`).
        this.#pullFirst = store.meta.pullFirst === true;
        await store.setMeta('syncLockedBuild', undefined);
      }
      // Was der Durchgang nicht geschafft hat (oder währenddessen hinzukam), geht gleich weiter.
      if (outcome.state === 'ok' && store.pendingCount > outcome.tooLarge.size && !options.pushOnly) {
        this.#request(AFTER_CHANGE_MS);
      }
    } catch (error) {
      if (!(error instanceof UnreachableError)) throw error;
      if (options.keepalive) return; // der Sendeversuch beim Verlassen verlängert keine Wartezeit
      this.failing = true;
      if (error.retryAfterMs !== undefined) {
        // Mengenbegrenzung: genau so lange warten wie verlangt, ohne die Wartezeit zu verlängern.
        this.#rateLimitedUntil = Date.now() + error.retryAfterMs;
      } else {
        this.#failures += 1;
        this.#backoffUntil = Date.now() + Math.min(MAX_BACKOFF_MS, 1000 * 2 ** this.#failures);
      }
      this.#request(0);
    } finally {
      this.running = false;
    }
  }

  /** Daten einer neueren App gesehen: Der Abgleich ruht, bis diese App aktualisiert ist. */
  async #lock(): Promise<void> {
    this.locked = true;
    await store.setMeta('syncLockedBuild', this.#build);
    // Die neuere Version, die das andere Gerät schon hat, soll gleich gefunden werden.
    void checkForUpdate(true);
  }

  /** Beim Verlassen der App: ein Sendeversuch, der das Schließen der Seite überlebt. */
  async #flush(): Promise<void> {
    if (!this.#ready() || this.#active || store.pendingCount === 0) return;
    await this.#run({ pushOnly: true, keepalive: true, maxChars: KEEPALIVE_CHARS });
  }

  /** Führt eine Änderung der Kopplung aus, ohne dass währenddessen ein Durchgang läuft. */
  async #exclusive<T>(change: () => Promise<T>): Promise<T> {
    while (this.#active) await this.#active;
    this.#paused = true;
    try {
      return await change();
    } finally {
      this.#paused = false;
    }
  }

  /**
   * Zieht in einen Raum ein. Kopplung, Marke 0 und der ganze Bestand in der Warteschlange gehen in
   * einem Schritt in den Speicher: Nach einem Abbruch dazwischen holte das Gerät sonst im neuen Raum
   * ab der Marke des alten.
   */
  async #enter(code: string, pairing: Pairing, extra: MetaPatch = {}): Promise<void> {
    await store.enqueueAll({
      pairing: { code },
      moved: undefined,
      moving: undefined,
      foreignMarker: undefined,
      syncLockedBuild: undefined,
      pullFirst: undefined,
      merging: undefined,
      ...extra,
    });
    this.#pairing = pairing;
    this.#sids.clear();
    this.locked = false;
    this.#pullFirst = store.meta.pullFirst === true;
    this.failing = false;
    this.#failures = 0;
    this.#backoffUntil = 0;
    this.#rateLimitedUntil = 0;
  }

  /**
   * Schließt einen vorgemerkten Umzug ab: Vermerk in den alten Raum, dann mit allen Daten in den
   * neuen. Läuft innerhalb eines Durchgangs; scheitert der Vermerk, bleibt der Umzug vorgemerkt.
   * Liefert `false`, wenn das Gerät im alten Raum bleibt: Das andere ist zuerst umgezogen, oder
   * dort liegen Daten einer neueren App.
   */
  async #finishMove(moving: { code: string; at?: number }): Promise<boolean> {
    const { code } = moving;
    if (store.meta.pairing?.code === code) {
      // Der Umzug war schon vollzogen, nur der Merker blieb stehen (App während des Umzugs beendet).
      await store.enqueueAll();
      await store.setMeta('moving', undefined);
      return true;
    }
    const target = await derivePairing(code);
    // Kürzel dieses Umzugs: mit dem Schlüssel des neuen Raums gebildet, verrät den Code aber nicht.
    const tag = await blindId(target.keys, MOVED_ID);
    let at = moving.at;
    if (at === undefined) {
      at = Date.now();
      await store.setMeta('moving', { code, at });
    }
    let left = await leaveRoom(this.#context(), tag, at);
    if (left.state === 'clock') {
      // Die Uhr dieses Geräts geht weit vor: Der Vermerk bekommt die Zeit des Servers.
      this.clockWarning = true;
      at = left.now;
      await store.setMeta('moving', { code, at });
      left = await leaveRoom(this.#context(), tag, at);
      if (left.state === 'clock') throw new UnreachableError('Vermerk nicht gespeichert');
    }
    if (left.state === 'needsUpdate') {
      await this.#lock();
      return false;
    }
    if (left.state === 'lost') {
      // Das andere Gerät war schneller: Dieses braucht dessen neuen Code.
      await store.setMeta('moved', true);
      await store.setMeta('moving', undefined);
      return false;
    }
    await this.#enter(code, target, { merged: target.roomId });
    return true;
  }

  /**
   * Erzeugt einen Code und zieht in dessen Raum. Der Code darf erst gezeigt werden, wenn ein Durchgang
   * den Server erreicht hat (sonst fände das zweite Gerät nichts). Damit der Raum auch bei leerem
   * Bestand entsteht, legt das Erzeugen das Einzelstück Hochzeitsdatum an, falls es fehlt – ohne Datum
   * und mit Zeitstempel 1 wie ein Vorlagen-Eintrag, sodass jede echte Eingabe beider Geräte gewinnt.
   */
  async create(): Promise<string> {
    const code = generateCode();
    const pairing = await derivePairing(code);
    await this.#exclusive(async () => {
      await store.createIfAbsent([{ id: WEDDING_ID, type: 'wedding', data: {} }]);
      await this.#enter(code, pairing, { merged: pairing.roomId });
    });
    await this.now();
    return code;
  }

  /**
   * Tritt dem Raum eines geprüften Codes bei – nur, wenn dort schon Daten liegen. Nach der Prüfung
   * ist das Gerät gekoppelt; scheitert der erste Abgleich, holt es ihn von selbst nach.
   */
  async join(code: string): Promise<JoinResult> {
    if (!this.#server) return 'unreachable';
    const pairing = await derivePairing(code);
    try {
      const page = await this.#server.pull(pairing.roomId, 0);
      if (!(page.head > 0)) return 'empty';
    } catch (error) {
      if (error instanceof UnreachableError) return 'unreachable';
      throw error;
    }
    await this.#exclusive(async () => {
      // Die Daten des anderen Geräts kommen jetzt; das Angebot der Vorlage ist damit entschieden.
      // Erst holen, dann senden – vermerkt im selben Schritt wie die Kopplung, damit es auch nach
      // einem Neustart gilt: Ist der Code veraltet (im Raum liegt ein Umzugs-Vermerk) oder stammen
      // die Daten dort von einer neueren App, geht vom eigenen Bestand nichts hinein – der alte
      // Code gilt als in fremde Hände gelangt.
      // Ein Umzug des anderen Geräts führt nur weiter, was schon zusammengeführt ist – es sei denn, es kam nie
      // dazu. Dasselbe gilt für die Rückkehr in denselben Raum, nachdem die Kopplung gelöst war.
      const { merging: unfinished, moved, merged } = store.meta;
      const merging = unfinished ?? (moved || merged === pairing.roomId ? undefined : []);
      await this.#enter(code, pairing, { onboarded: true, pullFirst: true, merging });
    });
    await this.now();
    return store.meta.moved ? 'moved' : 'ok';
  }

  /**
   * Neuer Code (der alte ist z. B. bekannt geworden): Der Umzug wird vorgemerkt, dann hinterlässt
   * das Gerät im alten Raum einen Vermerk für das andere Gerät und zieht mit allen Daten um. Ist der
   * Server nicht erreichbar, bleibt der Umzug vorgemerkt und wird beim nächsten Durchgang abgeschlossen;
   * bis dahin gleicht das Gerät im alten Raum nichts mehr ab.
   */
  async move(): Promise<MoveResult | undefined> {
    // Ist das andere Gerät schon umgezogen, gilt dessen neuer Code.
    if (!this.#server || !this.#pairing || store.meta.moved) return undefined;
    await this.#exclusive(async () => {
      if (!store.meta.moving) await store.setMeta('moving', { code: generateCode() });
    });
    await this.now();
    if (store.meta.moved) return 'lost';
    return store.meta.moving ? 'pending' : 'moved';
  }

  /** Löst die Kopplung: Code, Schlüssel und Marke verschwinden, die Daten bleiben. */
  async unpair(): Promise<void> {
    await this.#exclusive(async () => {
      this.#pairing = undefined;
      this.#sids.clear();
      this.failing = false;
      this.locked = false;
      this.#pullFirst = false;
      this.clockWarning = false;
      this.tooLarge = 0;
      await store.setMeta('pairing', undefined);
      await store.setMeta('cursor', undefined);
      await store.setMeta('moved', undefined);
      await store.setMeta('moving', undefined);
      await store.setMeta('foreignMarker', undefined);
      await store.setMeta('syncLockedBuild', undefined);
      await store.setMeta('pullFirst', undefined);
      await store.setMeta('merging', undefined);
    });
  }
}

/** Der eine Abgleich der App. */
export const sync = new SyncEngine();
