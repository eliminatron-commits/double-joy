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
  type SyncServer,
} from './client';
import { blindId, open, seal, UnknownEnvelopeError, type Pairing } from './crypto';

/** Kennung des Vermerks, den ein Gerät beim Umzug in einen neuen Raum im alten hinterlässt. */
export const MOVED_ID = 'sync:moved';
const MOVED_TYPE = 'moved';

export interface PassContext {
  store: Store;
  server: SyncServer;
  pairing: Pairing;
  schemaVersion: number;
  migrations?: MigrationSteps;
  /** Blinde Kennungen sind je Raum fest; der Zwischenspeicher spart die erneute Berechnung. */
  sids: Map<string, string>;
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
    let moved = false;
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
        moved = true;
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

    if (records.length > 0 || page.seq !== cursor) await store.applyRemote(records, page.seq);
    outcome.pulled += records.length;
    if (unreadable.length > 0) await restoreUnreadable(ctx, unreadable);
    if (moved) {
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
  const outcome: PassOutcome = { state: 'ok', clockRejected: false, tooLarge: new Set(), pushed: 0, pulled: 0 };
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

/**
 * Schreibt den Umzugs-Vermerk in den (alten) Raum. Liegt dort schon einer (die Antwort eines
 * früheren Versuchs ging verloren), gilt das ebenfalls als geschafft.
 */
export async function pushMovedMarker(ctx: Omit<PassContext, 'store'>, now: number): Promise<void> {
  const id = await blindId(ctx.pairing.keys, MOVED_ID);
  const record = { id: MOVED_ID, type: MOVED_TYPE, updatedAt: now, deleted: false } as unknown as AnyRecord;
  const data = await seal(ctx.pairing, id, { v: ctx.schemaVersion, r: record });
  const response = await ctx.server.push(ctx.pairing.roomId, [{ id, updatedAt: now, data }]);
  const status = response.results[0]?.status;
  if (status !== 'stored' && status !== 'stale') throw new UnreachableError('Vermerk nicht gespeichert');
}
