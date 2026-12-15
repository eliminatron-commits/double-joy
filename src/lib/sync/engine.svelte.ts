// Der Abgleich der App: Zustand für die Anzeige, Auslöser und Kopplung. Ein Durchgang zur Zeit.
//
// Auslöser: 2 s nach jeder Änderung, beim Start, bei Rückkehr in die App, alle 30 s solange
// sichtbar, bei „online“ – und beim Verlassen der App ein sofortiger Sendeversuch.

import { store } from '../db/store.svelte';
import { profileId } from '../model/ids';
import { SCHEMA_VERSION } from '../model/types';
import { httpServer, UnreachableError, type SyncServer } from './client';
import { generateCode } from './code';
import { derivePairing, type Pairing } from './crypto';
import { pushMovedMarker, runPass, type PassContext, type PassOptions } from './pass';

export type SyncStatus =
  /** Dieser Build kennt keinen Sync-Server. */
  | 'off'
  | 'unpaired'
  | 'current'
  | 'pending'
  | 'offline'
  | 'needsUpdate'
  | 'moved';

export type JoinResult = 'ok' | 'empty' | 'unreachable';

const AFTER_CHANGE_MS = 2000;
const INTERVAL_MS = 30_000;
const MAX_BACKOFF_MS = 5 * 60_000;
/** Browser begrenzen Anfragen mit `keepalive` auf 64 KiB. */
const KEEPALIVE_CHARS = 60_000;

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
  #active: Promise<void> | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #dueAt = Infinity;
  #blockedUntil = 0;
  #failures = 0;
  #stop: (() => void) | undefined;

  get paired(): boolean {
    return store.meta.pairing !== undefined;
  }

  get status(): SyncStatus {
    if (!this.available) return 'off';
    if (!this.paired) return 'unpaired';
    if (this.locked) return 'needsUpdate';
    if (store.meta.moved) return 'moved';
    if (this.failing) return 'offline';
    if (store.pendingCount > 0 || this.running) return 'pending';
    return 'current';
  }

  /**
   * Startet den Abgleich. Ohne Server-Adresse (`VITE_SYNC_URL` fehlt im Build) bleibt er aus.
   * Im Test wird der Server übergeben.
   */
  async start(server?: SyncServer): Promise<void> {
    this.stop();
    const url = import.meta.env.VITE_SYNC_URL as string | undefined;
    this.#server = server ?? (url ? httpServer(url) : undefined);
    this.available = this.#server !== undefined;
    this.failing = false;
    this.locked = false;
    this.clockWarning = false;
    this.tooLarge = 0;
    this.#failures = 0;
    this.#blockedUntil = 0;
    this.#pairing = undefined;
    this.#sids.clear();
    if (!this.#server) return;

    const code = store.meta.pairing?.code;
    if (code) this.#pairing = await derivePairing(code);

    const offChange = store.onChange((source) => {
      if (source === 'local') this.#request(AFTER_CHANGE_MS);
    });
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') this.#request(0);
      else void this.#flush();
    };
    const onOnline = (): void => {
      this.#blockedUntil = 0;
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
    if (this.#active) await this.#active;
    await this.#run();
  }

  #request(delayMs: number): void {
    if (!this.#ready()) return;
    const due = Math.max(Date.now() + delayMs, this.#blockedUntil);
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
    return this.#server !== undefined && this.#pairing !== undefined && !this.locked && !store.meta.moved && store.ready;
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
    // Ein Durchgang zur Zeit: Wer währenddessen auslöst, wartet auf den laufenden.
    this.#active ??= this.#pass(options).finally(() => {
      this.#active = undefined;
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
      const outcome = await runPass(this.#context(), options);
      this.#failures = 0;
      this.failing = false;
      this.lastSyncAt = Date.now();
      this.tooLarge = outcome.tooLarge.size;
      if (outcome.clockRejected) this.clockWarning = true;
      else if (outcome.pushed > 0) this.clockWarning = false;
      if (outcome.state === 'needsUpdate') this.locked = true;
      if (outcome.state === 'moved') await store.setMeta('moved', true);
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
        this.#blockedUntil = Date.now() + error.retryAfterMs;
      } else {
        this.#failures += 1;
        this.#blockedUntil = Date.now() + Math.min(MAX_BACKOFF_MS, 1000 * 2 ** this.#failures);
      }
      this.#request(0);
    } finally {
      this.running = false;
    }
  }

  /** Beim Verlassen der App: ein Sendeversuch, der das Schließen der Seite überlebt. */
  async #flush(): Promise<void> {
    if (!this.#ready() || this.#active || store.pendingCount === 0) return;
    await this.#run({ pushOnly: true, keepalive: true, maxChars: KEEPALIVE_CHARS });
  }

  async #enter(code: string, pairing: Pairing): Promise<void> {
    this.#pairing = pairing;
    this.#sids.clear();
    this.locked = false;
    this.failing = false;
    this.#failures = 0;
    this.#blockedUntil = 0;
    await store.setMeta('pairing', { code });
    await store.setMeta('moved', undefined);
    // Alles geht in den neuen Raum; geholt wird von vorn.
    await store.enqueueAll();
  }

  /**
   * Erzeugt einen Code und zieht in dessen Raum. Dieses Gerät ist Profil A. Der Code darf erst
   * gezeigt werden, wenn `now()` einmal erfolgreich gesendet hat (sonst fände das zweite Gerät nichts).
   */
  async create(): Promise<string> {
    const code = generateCode();
    const pairing = await derivePairing(code);
    await store.setMeta('myProfile', 'a');
    if (!store.get('profile', profileId('a'))) await store.create('profile', { name: '' }, profileId('a'));
    await this.#enter(code, pairing);
    await this.now();
    return code;
  }

  /** Tritt dem Raum eines geprüften Codes bei – nur, wenn dort schon Daten liegen. */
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
    await this.#enter(code, pairing);
    // Die Daten des anderen Geräts kommen jetzt; das Angebot der Vorlage ist damit entschieden.
    await store.setMeta('onboarded', true);
    await this.now();
    return this.failing ? 'unreachable' : 'ok';
  }

  /**
   * Neuer Code (der alte ist z. B. bekannt geworden): hinterlässt im alten Raum einen Vermerk für
   * das andere Gerät und zieht mit allen Daten um. Scheitert der Vermerk, bleibt alles beim Alten.
   */
  async move(): Promise<string | undefined> {
    if (!this.#server || !this.#pairing) return undefined;
    if (this.#active) await this.#active;
    try {
      await pushMovedMarker(
        { server: this.#server, pairing: this.#pairing, schemaVersion: SCHEMA_VERSION, sids: this.#sids },
        Date.now(),
      );
    } catch (error) {
      if (error instanceof UnreachableError) return undefined;
      throw error;
    }
    const code = generateCode();
    await this.#enter(code, await derivePairing(code));
    await this.now();
    return code;
  }

  /** Löst die Kopplung: Code, Schlüssel und Marke verschwinden, die Daten bleiben. */
  async unpair(): Promise<void> {
    if (this.#active) await this.#active;
    this.#pairing = undefined;
    this.#sids.clear();
    this.failing = false;
    this.locked = false;
    this.clockWarning = false;
    this.tooLarge = 0;
    await store.setMeta('pairing', undefined);
    await store.setMeta('cursor', undefined);
    await store.setMeta('moved', undefined);
  }
}

/** Der eine Abgleich der App. */
export const sync = new SyncEngine();
