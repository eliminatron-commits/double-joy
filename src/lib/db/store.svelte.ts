// Der Speicher der App: alle Datensätze im Arbeitsspeicher (reaktiv), jede Nutzeraktion sofort
// in IndexedDB – Datensatz und Warteschlangen-Eintrag in derselben Transaktion.
//
// Reihenfolge-Regel: Jede Entscheidung (alter Stand lesen, neuen Stand bilden) und die Änderung
// im Arbeitsspeicher geschehen ohne `await` dazwischen; die IndexedDB-Transaktionen laufen in
// derselben Reihenfolge. Schlägt ein Schreiben fehl, zeigt die App „Neu laden“.

import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { ESTIMATE_ID, newId, SAVINGS_ID, settledItemId, startCategoryId } from '../model/ids';
import { isPlainPrice } from '../model/pricing';
import {
  MIGRATIONS,
  migrateRecord,
  type MigrationSteps,
  type StoredRecord,
} from '../model/migrations';
import {
  RECORD_TYPES,
  SCHEMA_VERSION,
  type AnyRecord,
  type DataOf,
  type RecordOf,
  type RecordType,
} from '../model/types';
import { Database, DB_NAME } from './idb';

export type Locale = 'de' | 'vi';

export interface CachedRate {
  /** VND je 1 EUR. */
  rate: number;
  /** Tag, für den die Quelle den Kurs nennt. */
  sourceDate: string;
  fetchedAt: number;
  source: string;
}

/** Werte, die nur auf diesem Gerät gelten und nicht abgeglichen werden. */
export interface MetaValues {
  schemaVersion: number;
  locale: Locale;
  /** Der Paar-Code (zum erneuten Anzeigen); Raum und Schlüssel werden beim Start daraus abgeleitet. */
  pairing: { code: string };
  /** Das andere Gerät ist in einen neuen Raum umgezogen; der Abgleich ruht bis zum neuen Code. */
  moved: boolean;
  /**
   * Ein begonnener Umzug in einen neuen Raum: wird abgeschlossen, sobald der Vermerk im alten Raum
   * liegt. `at` ist der Zeitstempel des Vermerks; er bleibt über Wiederholungen gleich.
   */
  moving: { code: string; at?: number };
  /**
   * Kleinste Marke eines fremden Umzugs-Vermerks, der in diesem Raum gesehen wurde. Sie wird zusammen
   * mit der Marke gespeichert, die über den Vermerk hinausgeht – sonst wäre er nach einem Abbruch
   * für immer übersehen.
   */
  foreignMarker: number;
  /** App-Stand, in dem der Abgleich wegen neuerer Daten angehalten hat; er ruht, bis ein anderer Stand läuft. */
  syncLockedBuild: string;
  /**
   * Beigetreten, aber den Raum noch nicht ganz geholt: Der nächste Durchgang holt zuerst und sendet danach –
   * auch nach einem Neustart. Ist der Code veraltet, ginge der eigene Bestand sonst in den
   * verlassenen Raum.
   */
  pullFirst: boolean;
  /**
   * Gesetzt beim Beitreten in einen fremden Raum, bis er einmal ganz geholt ist: Dann treffen zwei getrennt
   * begonnene Bestände aufeinander. Die Liste nennt, was vom Budget-Start schon aus einem Raum kam; dafür gilt
   * wieder die letzte Änderung. Nicht gesetzt, wenn das Gerät nur dem Umzug des anderen folgt.
   */
  merging: string[];
  /** Der Raum, dessen Bestand denselben Ursprung hat wie der eigene, auch nach dem Lösen der Kopplung. */
  merged: string;
  /** Marke, bis zu der Änderungen vom Server geholt sind. */
  cursor: number;
  rate: CachedRate;
  rateAttemptAt: number;
  lastBackupAt: number;
  /** Der erste Start (Vorlage ja/nein) ist entschieden. */
  onboarded: boolean;
}

export interface StoreOptions {
  dbName?: string;
  schemaVersion?: number;
  migrations?: MigrationSteps;
}

export type ChangeSource = 'local' | 'remote';
type ChangeListener = (source: ChangeSource) => void;

/** Was beim Übernehmen empfangener Datensätze geschah. */
export interface ApplyResult {
  /** Übernommen (lokal fehlte er, war älter oder gleich alt und nicht in der Warteschlange). */
  applied: number;
  /** Lokaler Stand war gleich alt und wartet auf den Versand: neu gestempelt, damit er gewinnt. */
  restamped: number;
  /** Lokaler Stand ist neuer und war nicht eingereiht: erneut eingereiht. */
  requeued: number;
  /** Lokaler Stand ist neuer und wartet bereits auf den Versand. */
  kept: number;
}

/** Datensatzarten, die eine Wiederherstellung nicht löscht, wenn die Sicherung sie nicht enthält. */
const KEPT_ON_RESTORE: ReadonlySet<RecordType> = new Set(['wedding', 'rate', 'estimate', 'savings']);

function normalizeStrings<T>(value: T): T {
  if (typeof value === 'string') return value.normalize('NFC') as T;
  if (Array.isArray(value)) return value.map(normalizeStrings) as T;
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value)) out[key] = normalizeStrings(inner);
    return out as T;
  }
  return value;
}

/** Löschmarken tragen nur die Verwaltungsfelder, keine Inhalte. */
function tombstone(record: AnyRecord, updatedAt: number): AnyRecord {
  return { id: record.id, type: record.type, updatedAt, deleted: true } as AnyRecord;
}

/** Gerätewerte, die zusammen mit Datensätzen geschrieben werden; `undefined` löscht den Wert. */
export type MetaPatch = { [K in keyof MetaValues]?: MetaValues[K] | undefined };

interface Batch {
  puts: AnyRecord[];
  enqueue: string[];
  dequeue: string[];
  cursor?: number;
  /** In derselben Transaktion: Was zusammengehört, übersteht einen Abbruch nur gemeinsam. */
  meta?: MetaPatch;
}

/** Womit das Paar sein Budget beginnt: Posten des Budget-Starts, Schätzung und Rücklage. */
function isBudgetStart(id: string): boolean {
  return startCategoryId(id) !== undefined || id === ESTIMATE_ID || id === SAVINGS_ID;
}

/** „Bezahlt“ an einem Posten des Budget-Starts: Auch diese Kennung kann es auf beiden iPhones geben. */
function isStartPayment(id: string): boolean {
  return startCategoryId(settledItemId(id) ?? '') !== undefined;
}

/**
 * Wer die App auf dem zweiten iPhone öffnet, trägt oft zuerst das Datum ein und koppelt dann. Nach der
 * Regel „die letzte Änderung gewinnt“ nähme dieser fast leere Datensatz dem anderen Gerät Namen, Ort und
 * Geburtstage. Treffen zwei fremde Bestände aufeinander, füllt deshalb der ältere Stand die Lücken des jüngeren.
 * Der Budgetrahmen gehört zu den Posten des Budget-Starts und kommt wie sie aus dem Raum. Ohne Unterschied zum
 * jüngeren: undefined.
 */
function joinWedding(local: AnyRecord, incoming: AnyRecord): AnyRecord | undefined {
  if (local.type !== 'wedding' || incoming.type !== 'wedding' || local.deleted || incoming.deleted) return undefined;
  const [older, newer] = incoming.updatedAt > local.updatedAt ? [local, incoming] : [incoming, local];
  const known = Object.entries(newer).filter(([, value]) => value !== undefined && value !== '');
  const merged = { ...older, ...Object.fromEntries(known), ...(incoming.budget && { budget: incoming.budget }) };
  if (Object.keys(merged).length === known.length && merged.budget === newer.budget) return undefined;
  return { ...merged, updatedAt: newer.updatedAt + 1 };
}

export class Store {
  /** Daten sind geladen. */
  ready = $state(false);
  /** Speichern ist fehlgeschlagen; die Oberfläche bittet um ein Neuladen. */
  failed = $state(false);
  /** Die Datenbank stammt aus einer neueren App-Version. */
  needsUpdate = $state(false);
  meta = $state.raw<Partial<MetaValues>>({});

  #db: Database = new Database(DB_NAME);
  #schemaVersion = SCHEMA_VERSION;
  #byType = Object.fromEntries(
    RECORD_TYPES.map((type) => [type, new SvelteMap<string, AnyRecord>()]),
  ) as Record<RecordType, SvelteMap<string, AnyRecord>>;
  #typeOf = new Map<string, RecordType>();
  #outbox = new SvelteSet<string>();
  #listeners = new Set<ChangeListener>();

  /** Öffnet die Datenbank, migriert bei Bedarf und lädt alles in den Arbeitsspeicher. */
  async init(options: StoreOptions = {}): Promise<void> {
    this.#db.close();
    this.#db = new Database(options.dbName ?? DB_NAME);
    this.#schemaVersion = options.schemaVersion ?? SCHEMA_VERSION;
    const steps = options.migrations ?? MIGRATIONS;
    const target = this.#schemaVersion;

    for (const map of Object.values(this.#byType)) map.clear();
    this.#typeOf.clear();
    this.#outbox.clear();
    this.ready = false;
    this.failed = false;
    this.needsUpdate = false;

    const loaded = await this.#db.run(async (db) => {
      const tx = db.transaction(['records', 'outbox', 'meta'], 'readwrite');
      const metaStore = tx.objectStore('meta');
      const meta: Record<string, unknown> = {};
      let cursor = await metaStore.openCursor();
      while (cursor) {
        meta[String(cursor.key)] = cursor.value;
        cursor = await cursor.continue();
      }

      const stored = typeof meta.schemaVersion === 'number' ? meta.schemaVersion : target;
      if (stored > target) {
        await tx.done;
        return { meta, records: [] as StoredRecord[], outbox: [] as string[], newer: true };
      }

      const recordStore = tx.objectStore('records');
      let records = await recordStore.getAll();
      if (stored < target) {
        // Die Migration ändert weder Zeitstempel noch Warteschlange.
        records = records.map(
          (record) => migrateRecord(record, stored, target, steps) as unknown as StoredRecord,
        );
        for (const record of records) await recordStore.put(record);
      }
      if (meta.schemaVersion !== target) {
        await metaStore.put(target, 'schemaVersion');
        meta.schemaVersion = target;
      }
      const outbox = await tx.objectStore('outbox').getAllKeys();
      await tx.done;
      return { meta, records, outbox, newer: false };
    });

    this.meta = loaded.meta as Partial<MetaValues>;
    if (loaded.newer) {
      this.needsUpdate = true;
      return;
    }
    for (const record of loaded.records) this.#remember(record as unknown as AnyRecord);
    for (const id of loaded.outbox) this.#outbox.add(id);
    this.ready = true;
  }

  close(): void {
    this.#db.close();
  }

  get schemaVersion(): number {
    return this.#schemaVersion;
  }

  #remember(record: AnyRecord): void {
    const map = this.#byType[record.type];
    if (!map) return; // unbekannter Typ: bleibt in der Datenbank, wird nicht angezeigt
    map.set(record.id, record);
    this.#typeOf.set(record.id, record.type);
  }

  #forget(record: AnyRecord): void {
    this.#byType[record.type]?.delete(record.id);
    this.#typeOf.delete(record.id);
  }

  #emit(source: ChangeSource): void {
    for (const listener of this.#listeners) listener(source);
  }

  /** Meldet jede Änderung am Datenbestand (z. B. für den verzögerten Abgleich). */
  onChange(listener: ChangeListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Alle nicht gelöschten Datensätze eines Typs (reaktiv). */
  list<T extends RecordType>(type: T): RecordOf<T>[] {
    const out: RecordOf<T>[] = [];
    for (const record of this.#byType[type].values()) {
      if (!record.deleted) out.push(record as RecordOf<T>);
    }
    return out;
  }

  /** Ein nicht gelöschter Datensatz (reaktiv). */
  get<T extends RecordType>(type: T, id: string | undefined): RecordOf<T> | undefined {
    if (id === undefined) return undefined;
    const record = this.#byType[type].get(id);
    return record && !record.deleted ? (record as RecordOf<T>) : undefined;
  }

  /** Ein Datensatz in jedem Zustand, auch gelöscht. */
  peek(id: string): AnyRecord | undefined {
    const type = this.#typeOf.get(id);
    return type ? this.#byType[type].get(id) : undefined;
  }

  /** Alle Datensätze samt Löschmarken (für Sicherung und Abgleich). */
  everything(): AnyRecord[] {
    const out: AnyRecord[] = [];
    for (const map of Object.values(this.#byType)) out.push(...map.values());
    return out;
  }

  /** Zahl der Datensätze, die noch auf den Abgleich warten (reaktiv). */
  get pendingCount(): number {
    return this.#outbox.size;
  }

  isPending(id: string): boolean {
    return this.#outbox.has(id);
  }

  pendingRecords(): AnyRecord[] {
    const out: AnyRecord[] = [];
    for (const id of this.#outbox) {
      const record = this.peek(id);
      if (record) out.push(record);
    }
    return out;
  }

  #stamp(previous: AnyRecord | undefined): number {
    return Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1);
  }

  /** Ändert den Arbeitsspeicher sofort und schreibt alles in einer Transaktion. */
  async #commit(batch: Batch, source: ChangeSource): Promise<void> {
    const { puts, enqueue, dequeue, cursor } = batch;
    // Die Marke ist auch nur ein Gerätewert: Sie läuft mit den übrigen durch dieselbe Stelle.
    const patch = Object.entries({ ...batch.meta, ...(cursor === undefined ? {} : { cursor }) }) as [
      keyof MetaValues,
      MetaValues[keyof MetaValues] | undefined,
    ][];
    if (puts.length === 0 && enqueue.length === 0 && dequeue.length === 0 && patch.length === 0) return;
    const queuedAt = Date.now();
    // Für den Fall, dass das Schreiben scheitert: der Stand davor.
    const before = {
      records: puts.map((record) => [record, this.peek(record.id)] as const),
      enqueued: enqueue.filter((id) => !this.#outbox.has(id)),
      dequeued: dequeue.filter((id) => this.#outbox.has(id)),
      meta: patch.map(([key]) => [key, this.meta[key]] as const),
    };
    for (const record of puts) this.#remember(record);
    for (const id of enqueue) this.#outbox.add(id);
    for (const id of dequeue) this.#outbox.delete(id);
    if (patch.length > 0) {
      const meta: Record<string, unknown> = { ...this.meta };
      for (const [key, value] of patch) {
        if (value === undefined) delete meta[key];
        else meta[key] = value;
      }
      this.meta = meta as Partial<MetaValues>;
    }
    try {
      await this.#db.run(async (db) => {
        const tx = db.transaction(['records', 'outbox', 'meta'], 'readwrite');
        for (const record of puts) void tx.objectStore('records').put(record as unknown as StoredRecord);
        for (const id of enqueue) void tx.objectStore('outbox').put({ id, queuedAt });
        for (const id of dequeue) void tx.objectStore('outbox').delete(id);
        for (const [key, value] of patch) {
          if (value === undefined) void tx.objectStore('meta').delete(key);
          else void tx.objectStore('meta').put(value, key);
        }
        await tx.done;
      });
    } catch (error) {
      // Was nicht gespeichert ist, darf auch nicht im Arbeitsspeicher stehen: Sonst zeigte die App
      // Einträge, die ein Neuladen verschwinden ließe, und ein erneuter Versuch legte sie doppelt an.
      // Ein späterer Schreibvorgang, der sich mit diesem überschnitten hat, kann denselben Datensatz
      // inzwischen ersetzt (und gespeichert) haben: Sein Stand bleibt stehen.
      const replaced = new Set<string>();
      for (const [record, previous] of before.records) {
        if (this.peek(record.id) !== record) replaced.add(record.id);
        else if (previous) this.#remember(previous);
        else this.#forget(record);
      }
      for (const id of before.enqueued) if (!replaced.has(id)) this.#outbox.delete(id);
      for (const id of before.dequeued) this.#outbox.add(id);
      if (patch.length > 0) {
        const meta: Record<string, unknown> = { ...this.meta };
        patch.forEach(([key, value], index) => {
          // Nur was noch so dasteht, wie dieser Vorgang es gesetzt hat.
          if (meta[key] !== value) return;
          const previous = before.meta[index]![1];
          if (previous === undefined) delete meta[key];
          else meta[key] = previous;
        });
        this.meta = meta as Partial<MetaValues>;
      }
      this.failed = true;
      throw error;
    }
    if (puts.length > 0 || enqueue.length > 0) this.#emit(source);
  }

  #local(records: AnyRecord[]): Promise<void> {
    return this.#commit({ puts: records, enqueue: records.map((record) => record.id), dequeue: [] }, 'local');
  }

  /**
   * Legt einen Datensatz an. Mit fester Kennung ersetzt er einen vorhandenen (auch gelöschten)
   * Datensatz derselben Kennung vollständig – so entstehen Einzelstücke nie doppelt.
   */
  async create<T extends RecordType>(type: T, data: DataOf<T>, id: string = newId()): Promise<RecordOf<T>> {
    const record = {
      ...normalizeStrings(data),
      id,
      type,
      updatedAt: this.#stamp(this.peek(id)),
      deleted: false,
    } as unknown as RecordOf<T>;
    await this.#local([record]);
    return record;
  }

  /**
   * Legt Datensätze mit fester Kennung und festem, niedrigem Zeitstempel an – aber nur, wo es die
   * Kennung noch nicht gibt (eine Löschmarke zählt als vorhanden). Für Vorlagen-Einträge: Sie
   * verlieren beim Abgleich gegen jede echte Änderung und holen Gelöschtes nicht zurück.
   */
  async createIfAbsent(
    entries: readonly { id: string; type: RecordType; data: Record<string, unknown> }[],
    updatedAt = 1,
  ): Promise<number> {
    const records: AnyRecord[] = [];
    for (const entry of entries) {
      if (this.peek(entry.id)) continue;
      records.push({
        ...normalizeStrings(entry.data),
        id: entry.id,
        type: entry.type,
        updatedAt,
        deleted: false,
      } as unknown as AnyRecord);
    }
    await this.#local(records);
    return records.length;
  }

  /** Ändert Felder eines Datensatzes; unbekannte Felder bleiben erhalten. */
  async update<T extends RecordType>(
    type: T,
    id: string,
    patch: Partial<DataOf<T>>,
  ): Promise<RecordOf<T> | undefined> {
    const previous = this.#byType[type].get(id);
    if (!previous || previous.deleted) return undefined;
    // Ohne geändertes Feld entsteht kein neuer Zeitstempel, der beim Abgleich eine fremde Änderung überstimmen könnte.
    if (Object.keys(patch).length === 0) return previous as RecordOf<T>;
    const record = {
      ...previous,
      ...normalizeStrings(patch),
      updatedAt: this.#stamp(previous),
    } as RecordOf<T>;
    await this.#local([record]);
    return record;
  }

  /** Setzt die Löschmarke. */
  async remove(id: string): Promise<void> {
    await this.removeMany([id]);
  }

  /** Setzt die Löschmarke bei mehreren Datensätzen in einer Transaktion. */
  async removeMany(ids: Iterable<string>): Promise<void> {
    const records: AnyRecord[] = [];
    for (const id of ids) {
      const previous = this.peek(id);
      if (previous && !previous.deleted) records.push(tombstone(previous, this.#stamp(previous)));
    }
    await this.#local(records);
  }

  /** Eine Schätzung, eine gelöschte Rücklage oder ein Posten des Budget-Starts, der gelöscht oder nur übernommen ist. */
  #isTrial(item: AnyRecord): boolean {
    if (item.type === 'estimate') return true;
    if (item.type === 'savings') return item.deleted;
    if (item.type !== 'budgetItem' || item.deleted) return item.type === 'budgetItem';
    if (item.title || item.note || item.dueDate || item.instalments || !isPlainPrice(item) || item.vendorId) return false;
    // Nur eigene Zahlungen: Die des anderen Geräts können mit einer früheren Seite schon da sein, warten aber nicht.
    return !this.list('payment').some((payment) => payment.budgetItemId === item.id && this.#outbox.has(payment.id));
  }

  /**
   * Haben beide iPhones vor dem Koppeln den Budget-Start ausprobiert, tragen ihre Posten dieselben Kennungen. Nach
   * der Regel „die letzte Änderung gewinnt“ löschte das „Rückgängig“ des einen den ausgearbeiteten Plan des anderen.
   * Treffen zwei fremde Bestände aufeinander, verliert deshalb jede Löschmarke gegen den bestehenden Posten, und
   * ein bloß ausprobierter eigener weicht dem aus dem Raum. Ebenso die Gästeschätzung, an der die Beträge hängen,
   * und eine gelöschte Rücklage. Sonst undefined: Es gilt die letzte Änderung.
   */
  #startWinner(local: AnyRecord, incoming: AnyRecord, remote: readonly AnyRecord[]): 'own' | 'room' | undefined {
    if (isStartPayment(local.id)) {
      const itemId = settledItemId(local.id)!;
      const ours = this.peek(itemId);
      const theirs = remote.find(({ id }) => id === itemId);
      // An einem gelöschten Posten zählt eine Zahlung nirgends: Sie ist so gut wie gelöscht.
      const own = !local.deleted && !ours?.deleted;
      const room = !incoming.deleted && !theirs?.deleted;
      if (own !== room) return own ? 'own' : 'room';
      if (!own) return incoming.deleted ? 'room' : 'own';
      // Haben beide gezahlt, gehört die Zahlung zu dem Posten, der gilt: Sonst stünde am Plan des einen das Geld des anderen.
      return ours && theirs ? (theirs.updatedAt > ours.updatedAt ? 'room' : 'own') : undefined;
    }
    if (!isBudgetStart(local.id)) return undefined;
    if (incoming.deleted) return local.deleted ? undefined : 'own';
    return this.#isTrial(local) ? 'room' : undefined;
  }

  /**
   * Übernimmt Datensätze vom anderen Gerät und schreibt sie zusammen mit der neuen Marke in einer
   * Transaktion. Je Datensatz gewinnt die letzte Änderung:
   * – lokal fehlend oder älter: übernehmen (ein wartender lokaler Stand hat verloren);
   * – gleich alt: übernehmen, außer der lokale Stand wartet auf den Versand – dann wird er
   *   um eins höher gestempelt und gewinnt beim nächsten Senden;
   * – lokal neuer: behalten; wartet er nicht auf den Versand, wird er erneut eingereiht.
   * Ausnahmen gibt es nur, solange zwei fremde Bestände zusammengeführt werden (`merging`), siehe `joinWedding`
   * und `#startWinner`. Beendet `meta` das Zusammenführen, bekommen die übrigen eigenen Probeposten wie
   * Vorlagen-Einträge den Zeitstempel 1: Sie verlieren gegen alles, was das andere Gerät dazu noch sendet.
   */
  async applyRemote(remote: readonly AnyRecord[], cursor?: number, meta?: MetaPatch): Promise<ApplyResult> {
    const result: ApplyResult = { applied: 0, restamped: 0, requeued: 0, kept: 0 };
    const batch: Batch = { puts: [], enqueue: [], dequeue: [], cursor, meta };
    const known = this.meta.merging && new Set(this.meta.merging);
    // Vom Raum gelöschte Posten, die hier bestehen: Seine Zahlungen daran zählten dort nirgends, am eigenen täten sie es.
    const revived = remote.filter(
      ({ id, deleted }) => deleted && known?.has(id) === false && startCategoryId(id) && this.peek(id)?.deleted === false,
    );
    for (const incoming of remote) {
      const local = this.peek(incoming.id);
      const pending = this.#outbox.has(incoming.id);
      const joined = known && pending && local ? joinWedding(local, incoming) : undefined;
      const winner = local && known?.has(incoming.id) === false ? this.#startWinner(local, incoming, remote) : undefined;
      if (isBudgetStart(incoming.id) || isStartPayment(incoming.id)) known?.add(incoming.id);
      if (joined) {
        batch.puts.push(joined);
        batch.enqueue.push(joined.id);
        result.applied += 1;
      } else if (!local && incoming.type === 'payment' && revived.some(({ id }) => id === incoming.budgetItemId)) {
        batch.puts.push(tombstone(incoming, incoming.updatedAt + 1));
        batch.enqueue.push(incoming.id);
        result.applied += 1;
      } else if (local && winner === 'own' && incoming.updatedAt >= local.updatedAt) {
        batch.puts.push({ ...local, updatedAt: incoming.updatedAt + 1 });
        batch.enqueue.push(local.id);
        result.restamped += 1;
      } else if (!local || winner === 'room' || incoming.updatedAt > local.updatedAt) {
        batch.puts.push(incoming);
        if (pending) batch.dequeue.push(incoming.id);
        if (winner === 'room' && local?.deleted) {
          // Zahlungen am gelöschten eigenen Posten zählten nirgends; am Posten des Raums täten sie es wieder.
          // Zeitstempel 1: Dieselbe Kennung kann im Raum eine echte Zahlung tragen, die noch ankommt.
          const orphans = this.list('payment').filter(
            ({ id, budgetItemId }) =>
              budgetItemId === incoming.id && this.#outbox.has(id) && !remote.some((record) => record.id === id),
          );
          batch.puts.push(...orphans.map((payment) => tombstone(payment, 1)));
        }
        result.applied += 1;
      } else if (incoming.updatedAt === local.updatedAt) {
        if (pending) {
          batch.puts.push({ ...local, updatedAt: incoming.updatedAt + 1 });
          batch.enqueue.push(local.id);
          result.restamped += 1;
        } else {
          batch.puts.push(incoming);
          result.applied += 1;
        }
      } else if (pending) {
        result.kept += 1;
      } else {
        batch.enqueue.push(local.id);
        result.requeued += 1;
      }
    }
    if (known && meta && 'merging' in meta) {
      const trials = this.everything().filter(
        (record) => isBudgetStart(record.id) && !known.has(record.id) && this.#isTrial(record),
      );
      batch.puts.push(...trials.map((record) => ({ ...record, updatedAt: 1 })));
      batch.enqueue.push(...trials.map(({ id }) => id));
    } else if (known) {
      batch.meta = { ...meta, merging: [...known] };
    }
    await this.#commit(batch, 'remote');
    return result;
  }

  /** Schreibt nur die Marke fort (leere Seite). */
  async setCursor(cursor: number): Promise<void> {
    await this.#commit({ puts: [], enqueue: [], dequeue: [], cursor }, 'remote');
  }

  /** Gibt wartenden Datensätzen einen bestimmten Zeitstempel; sie bleiben eingereiht. */
  async restamp(stamps: Iterable<{ id: string; updatedAt: number }>): Promise<void> {
    const batch: Batch = { puts: [], enqueue: [], dequeue: [] };
    for (const { id, updatedAt } of stamps) {
      const current = this.peek(id);
      if (!current) continue;
      batch.puts.push({ ...current, updatedAt });
      batch.enqueue.push(id);
    }
    await this.#commit(batch, 'local');
  }

  /** Reiht vorhandene Datensätze erneut ein, ohne sie zu ändern. */
  async enqueue(ids: Iterable<string>): Promise<void> {
    const list = [...ids].filter((id) => this.peek(id) !== undefined);
    await this.#commit({ puts: [], enqueue: list, dequeue: [] }, 'local');
  }

  /**
   * Reiht den gesamten Bestand ein und setzt die Marke zurück (Koppeln, Umzug in einen neuen Raum).
   * Die Gerätewerte des neuen Raums gehen in derselben Transaktion mit: Stünde die Kopplung schon,
   * die Marke aber noch nicht, holte das Gerät nach einem Abbruch im neuen Raum ab der alten Marke.
   */
  async enqueueAll(meta?: MetaPatch): Promise<void> {
    const ids = this.everything().map((record) => record.id);
    await this.#commit({ puts: [], enqueue: ids, dequeue: [], cursor: 0, meta }, 'local');
  }

  /**
   * Nimmt gesendete Datensätze aus der Warteschlange – aber nur, wenn der Datensatz seit dem
   * Senden nicht erneut geändert wurde.
   */
  async acknowledge(sent: Iterable<{ id: string; updatedAt: number }>): Promise<void> {
    const done: string[] = [];
    for (const { id, updatedAt } of sent) {
      const current = this.peek(id);
      if (!current || current.updatedAt === updatedAt) done.push(id);
    }
    await this.#commit({ puts: [], enqueue: [], dequeue: done }, 'local');
  }

  /**
   * Stellt eine Sicherung wieder her: Danach gilt der Stand der Sicherung. Was lokal zusätzlich
   * besteht, erhält die Löschmarke – ausgenommen die Einzelstücke (Hochzeit, Kurs, Schätzung, Rücklage).
   *
   * `keepStamps` (nicht gekoppeltes Gerät): Die Datensätze behalten ihre Zeitstempel; nach einem
   * späteren Koppeln gewinnt je Datensatz weiterhin die letzte echte Änderung.
   * `restamp` (gekoppeltes Gerät): Alles wird neu gestempelt und gewinnt auch auf dem anderen Gerät.
   */
  async restore(records: readonly AnyRecord[], mode: 'keepStamps' | 'restamp'): Promise<void> {
    const incoming = new Set(records.map((record) => record.id));
    const next: AnyRecord[] = [];
    for (const record of records) {
      const clean = normalizeStrings(record);
      next.push(mode === 'restamp' ? { ...clean, updatedAt: this.#stamp(this.peek(record.id)) } : clean);
    }
    for (const existing of this.everything()) {
      if (incoming.has(existing.id) || existing.deleted || KEPT_ON_RESTORE.has(existing.type)) continue;
      next.push(tombstone(existing, this.#stamp(existing)));
    }
    await this.#local(next);
  }

  async setMeta<K extends keyof MetaValues>(key: K, value: MetaValues[K] | undefined): Promise<void> {
    const next = { ...this.meta };
    if (value === undefined) delete next[key];
    else next[key] = value;
    this.meta = next;
    try {
      await this.#db.run(async (db) => {
        if (value === undefined) await db.delete('meta', key);
        else await db.put('meta', value, key);
      });
    } catch (error) {
      this.failed = true;
      throw error;
    }
  }
}

/** Der eine Speicher der App. */
export const store = new Store();
