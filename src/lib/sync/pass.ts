// Ein Durchgang des Abgleichs: erst die Warteschlange senden, dann ab der gemerkten Marke holen.
// Regeln (PLAN.md 8.3): Je Datensatz gewinnt die letzte Änderung; die Marke kommt nur aus
// Abruf-Antworten und wird zusammen mit der Seite gespeichert; entschlüsselt wird vor dem Schreiben.

import type { Store } from '../db/store.svelte';
import { MIGRATIONS, migrateRecord, type MigrationSteps, type StoredRecord } from '../model/migrations';
import type { AnyRecord } from '../model/types';
import { isValidRecord } from '../model/validate';
import {
  MAX_PUSH_CHARS,
  MAX_PUSH_RECORDS,
  MAX_RECORD_CHARS,
  UnreachableError,
  type OutgoingChange,
  type PushResult,
  type SyncServer,
} from './client';
import { blindId, open, seal, UnknownEnvelopeError, type Pairing } from './crypto';

/**
 * Kennung des Vermerks, den ein Gerät beim Umzug in einen neuen Raum im alten hinterlässt. Jeder
 * Umzug hat seinen eigenen Vermerk (Kennung mit einem Kürzel des Umzugs): Ziehen beide Geräte
 * gleichzeitig um, überschreibt keiner den Vermerk des anderen.
 */
export const MOVED_ID = 'sync:moved';
const MOVED_TYPE = 'moved';

export function movedId(tag: string): string {
  return `${MOVED_ID}:${tag}`;
}

export interface PassContext {
  store: Store;
  server: SyncServer;
  pairing: Pairing;
  schemaVersion: number;
  migrations?: MigrationSteps;
  /** Blinde Kennungen sind je Raum fest; der Zwischenspeicher spart die erneute Berechnung. */
  sids: Map<string, string>;
  /** Kennung des eigenen Umzugs-Vermerks: Er zählt nicht als Umzug des anderen Geräts. */
  ownMarker?: string;
}

export interface PassOptions {
  /** Nur senden (beim Verlassen der App). */
  pushOnly?: boolean;
  keepalive?: boolean;
  maxChars?: number;
  /** Erst holen, dann senden: nach einer Schema-Sperre, damit vor der Prüfung nichts hinausgeht. */
  pullFirst?: boolean;
}

export interface PassOutcome {
  /** `needsUpdate`: Daten einer neueren App gesehen; `moved`: das andere Gerät ist umgezogen. */
  state: 'ok' | 'needsUpdate' | 'moved';
  /** Der Server hat einen Zeitstempel als zu weit in der Zukunft abgelehnt: Die Uhr des Geräts geht falsch. */
  clockRejected: boolean;
  /** Datensätze, die der Server wegen ihrer Größe nicht annimmt. */
  tooLarge: Set<string>;
  pushed: number;
  pulled: number;
}

function emptyOutcome(): PassOutcome {
  return { state: 'ok', clockRejected: false, tooLarge: new Set(), pushed: 0, pulled: 0 };
}

/** Obergrenzen je Durchgang; was übrig bleibt, nimmt der nächste Durchgang. */
const MAX_PUSH_ROUNDS = 12;
const MAX_PULL_PAGES = 50;
const MAX_ATTEMPTS = 3;

async function sidOf(ctx: PassContext, id: string): Promise<string> {
  let sid = ctx.sids.get(id);
  if (sid === undefined) {
    sid = await blindId(ctx.pairing.keys, id);
    ctx.sids.set(id, sid);
  }
  return sid;
}

interface Sent {
  record: AnyRecord;
  change: OutgoingChange;
}

async function push(ctx: PassContext, outcome: PassOutcome, options: PassOptions): Promise<void> {
  const { store, pairing } = ctx;
  const maxChars = options.maxChars ?? MAX_PUSH_CHARS;
  for (let round = 0; round < MAX_PUSH_ROUNDS; round += 1) {
    const batch: Sent[] = [];
    let chars = 0;
    for (const record of store.pendingRecords()) {
      if (outcome.tooLarge.has(record.id)) continue;
      const id = await sidOf(ctx, record.id);
      const data = await seal(pairing, id, { v: ctx.schemaVersion, r: record });
      if (data.length > MAX_RECORD_CHARS) {
        outcome.tooLarge.add(record.id);
        continue;
      }
      if (batch.length > 0 && chars + data.length > maxChars) break;
      batch.push({ record, change: { id, updatedAt: record.updatedAt, data } });
      chars += data.length + 80;
      if (batch.length >= MAX_PUSH_RECORDS) break;
    }
    if (batch.length === 0) return;

    const response = await ctx.server.push(
      pairing.roomId,
      batch.map((sent) => sent.change),
      options.keepalive,
    );
    if (!Array.isArray(response.results) || response.results.length !== batch.length) {
      throw new UnreachableError('Antwort passt nicht zur Anfrage');
    }

    const cursor = store.meta.cursor ?? 0;
    const done: { id: string; updatedAt: number }[] = [];
    const restamps: { id: string; updatedAt: number }[] = [];
    batch.forEach(({ record }, index) => {
      const result = response.results[index]!;
      const sent = { id: record.id, updatedAt: record.updatedAt };
      // Seit dem Senden erneut geändert: Der neuere Stand wartet bereits und geht im nächsten Lauf.
      const unchanged = store.peek(record.id)?.updatedAt === record.updatedAt;
      if (result.status === 'stored') {
        done.push(sent);
      } else if (result.status === 'stale') {
        if (result.seq <= cursor) {
          // Die gespeicherte Fassung ist hier schon verarbeitet; die eigene Änderung ist die spätere.
          if (unchanged) restamps.push({ id: record.id, updatedAt: result.updatedAt + 1 });
        } else {
          // Die Gewinnerfassung kommt mit dem folgenden Abruf.
          done.push(sent);
        }
      } else if (result.reason === 'future') {
        outcome.clockRejected = true;
        if (unchanged) restamps.push({ id: record.id, updatedAt: response.now });
      } else {
        outcome.tooLarge.add(record.id);
      }
    });
    await store.restamp(restamps);
    await store.acknowledge(done);
    outcome.pushed += done.length;
    if (options.keepalive) return;
  }
}

/** Liefert `true`, wenn der Server hinter die eigene Marke zurückgefallen ist und alles neu eingereiht wurde. */
async function pull(ctx: PassContext, outcome: PassOutcome): Promise<boolean> {
  const { store, pairing } = ctx;
  for (let pageNumber = 0; pageNumber < MAX_PULL_PAGES; pageNumber += 1) {
    const cursor = store.meta.cursor ?? 0;
    const page = await ctx.server.pull(pairing.roomId, cursor);
    if (!Array.isArray(page.changes) || typeof page.seq !== 'number' || typeof page.head !== 'number') {
      throw new UnreachableError('unerwartete Antwort');
    }
    if (page.head < cursor) {
      await store.enqueueAll();
      return true;
    }

    const records: AnyRecord[] = [];
    const unreadable: string[] = [];
    /** Kleinste Marke eines fremden Umzugs-Vermerks auf dieser Seite. */
    let foreign: number | undefined;
    for (const change of page.changes) {
      let payload;
      try {
        payload = await open(pairing, change.id, change.updatedAt, change.data);
      } catch (error) {
        if (error instanceof UnknownEnvelopeError) {
          outcome.state = 'needsUpdate';
          return false;
        }
        unreadable.push(change.id);
        continue;
      }
      if (payload.v > ctx.schemaVersion) {
        // Von dieser Seite wird nichts übernommen; die Marke bleibt stehen.
        outcome.state = 'needsUpdate';
        return false;
      }
      if ((payload.r as { type: string }).type === MOVED_TYPE) {
        if ((payload.r as { id: string }).id !== ctx.ownMarker) foreign = Math.min(foreign ?? Infinity, change.seq);
        continue;
      }
      const record = migrateRecord(
        payload.r as unknown as StoredRecord,
        payload.v,
        ctx.schemaVersion,
        ctx.migrations ?? MIGRATIONS,
      );
      if (isValidRecord(record)) records.push(record);
      else unreadable.push(change.id);
    }

    if (foreign !== undefined) {
      // Der Vermerk wird in derselben Transaktion festgehalten wie die Marke, die über ihn hinausgeht:
      // Nach einem Abbruch dazwischen käme er sonst nie wieder vor, und beide Geräte liefen
      // unbemerkt in getrennten Räumen weiter. Wer selbst gerade umzieht, entscheidet erst nach dem
      // eigenen Vermerk, wer zuerst war – bis dahin gilt das andere Gerät nicht als umgezogen.
      await store.applyRemote(records, page.seq, {
        foreignMarker: Math.min(store.meta.foreignMarker ?? Infinity, foreign),
        ...(ctx.ownMarker === undefined ? { moved: true } : {}),
      });
    } else {
      // Mit der letzten Seite ist der Raum ganz geholt, im selben Schritt endet das Zusammenführen: Der eigene
      // Stand, den der nächste Abruf vom Server zurückbringt, ist nicht mehr der des anderen Geräts.
      const joined = store.meta.pullFirst === true && !page.more;
      if (joined || records.length > 0 || page.seq !== cursor) {
        const ends = { pullFirst: undefined, merging: undefined, ...(store.meta.merging && { merged: true }) };
        await store.applyRemote(records, page.seq, joined ? ends : undefined);
      }
    }
    outcome.pulled += records.length;
    if (unreadable.length > 0) await restoreUnreadable(ctx, unreadable);
    if (foreign !== undefined) {
      outcome.state = 'moved';
      return false;
    }
    if (!page.more) return false;
  }
  return false;
}

/** Unbrauchbare Zeilen auf dem Server ersetzt das Gerät durch seine eigene Kopie. */
async function restoreUnreadable(ctx: PassContext, sids: readonly string[]): Promise<void> {
  const wanted = new Set(sids);
  const local: string[] = [];
  for (const record of ctx.store.everything()) {
    if (wanted.has(await sidOf(ctx, record.id))) local.push(record.id);
  }
  await ctx.store.enqueue(local);
}

export async function runPass(ctx: PassContext, options: PassOptions = {}): Promise<PassOutcome> {
  const outcome = emptyOutcome();
  if (options.pullFirst) {
    await pull(ctx, outcome);
    if (outcome.state !== 'ok') return outcome;
  }
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    await push(ctx, outcome, options);
    if (options.pushOnly) break;
    const reset = await pull(ctx, outcome);
    if (outcome.state !== 'ok') break;
    // Der Abruf kann lokale Stände neu eingereiht haben; sie gehen im selben Durchgang hinaus.
    const waiting = ctx.store.pendingRecords().some((record) => !outcome.tooLarge.has(record.id));
    if (!reset && !waiting) break;
  }
  return outcome;
}

/** Schreibt den Vermerk eines Umzugs in den Raum und liefert die Antwort des Servers dazu. */
export async function pushMovedMarker(
  ctx: Omit<PassContext, 'store'>,
  tag: string,
  at: number,
): Promise<{ result: PushResult; now: number }> {
  const own = movedId(tag);
  const id = await blindId(ctx.pairing.keys, own);
  const record = { id: own, type: MOVED_TYPE, updatedAt: at, deleted: false } as unknown as AnyRecord;
  const data = await seal(ctx.pairing, id, { v: ctx.schemaVersion, r: record });
  const response = await ctx.server.push(ctx.pairing.roomId, [{ id, updatedAt: at, data }]);
  const result = response.results[0];
  if (!result) throw new UnreachableError('Antwort passt nicht zur Anfrage');
  return { result, now: response.now };
}

export type LeaveOutcome =
  | { state: 'left' }
  /** Das andere Gerät ist zuerst umgezogen: Dieses bleibt und braucht dessen neuen Code. */
  | { state: 'lost' }
  | { state: 'needsUpdate' }
  /** Der Server hat den Zeitstempel als zu weit in der Zukunft abgelehnt; `now` ist seine Zeit. */
  | { state: 'clock'; now: number };

/**
 * Verlässt den Raum für einen Umzug: holen, den eigenen Vermerk schreiben, noch einmal holen.
 * Gesendet wird sonst nichts mehr – der Code dieses Raums gilt als bekannt geworden.
 *
 * Ziehen beide Geräte zugleich um, gewinnt der Vermerk mit der kleineren Marke des Servers. Diese
 * Reihenfolge sehen beide gleich: Wer später schreibt, findet beim zweiten Holen den früheren
 * Vermerk und bleibt. Der eigene Vermerk behält über Wiederholungen seinen Zeitstempel (`at`),
 * damit eine verlorene Antwort seine Marke nicht nach hinten schiebt; ein gesehener fremder
 * Vermerk steht im Speicher (`foreignMarker`) und zählt auch nach einem gescheiterten Versuch.
 */
export async function leaveRoom(ctx: PassContext, tag: string, at: number): Promise<LeaveOutcome> {
  const own = movedId(tag);
  const leaving: PassContext = { ...ctx, ownMarker: own };
  const outcome = emptyOutcome();
  // `pull` ändert den Zustand; gelesen wird er deshalb jedes Mal frisch.
  const state = (): PassOutcome['state'] => outcome.state;
  await pull(leaving, outcome);
  if (state() === 'needsUpdate') return { state: 'needsUpdate' };

  const { result, now } = await pushMovedMarker(ctx, tag, at);
  if (result.status === 'rejected') {
    if (result.reason === 'future') return { state: 'clock', now };
    throw new UnreachableError('Vermerk nicht gespeichert');
  }
  // Was zwischen dem ersten Holen und dem eigenen Vermerk ankam. Nach einem fremden Vermerk ist
  // schon alles Nötige bekannt.
  if (state() === 'ok') await pull(leaving, outcome);
  if (state() === 'needsUpdate') return { state: 'needsUpdate' };
  // Gezählt wird der gespeicherte Vermerk, nicht nur der aus diesem Aufruf: Ein früherer Versuch
  // kann ihn gesehen haben, bevor er scheiterte.
  const foreign = ctx.store.meta.foreignMarker;
  return { state: foreign !== undefined && foreign < result.seq ? 'lost' : 'left' };
}
