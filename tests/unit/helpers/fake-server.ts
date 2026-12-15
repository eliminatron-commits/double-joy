// Ein Server im Arbeitsspeicher mit den Regeln des echten Workers (PLAN.md 8.3): Marke je Raum,
// letzte Änderung gewinnt, gleich alt oder älter ist „stale“, Ablehnung je Datensatz, Seiten.

import {
  MAX_RECORD_CHARS,
  UnreachableError,
  type OutgoingChange,
  type PullPage,
  type PushResponse,
  type PushResult,
  type RemoteChange,
  type SyncServer,
} from '../../../src/lib/sync/client';

interface Row {
  seq: number;
  updatedAt: number;
  data: string;
}

/** `limit`: Mengenbegrenzung mit verlangter Wartezeit von 30 s. */
export type Fault = 'none' | 'before' | 'after' | 'limit';

export class FakeServer implements SyncServer {
  rooms = new Map<string, Map<string, Row>>();
  pageSize = 200;
  /** Serverzeit. */
  now: () => number = () => Date.now();
  /** Entscheidet je Anfrage: Fehler vor der Verarbeitung oder nach ihr (Antwort geht verloren). */
  fault: (kind: 'pull' | 'push') => Fault = () => 'none';
  pushes = 0;
  pulls = 0;
  /** Je Sendung: ob sie das Schließen der Seite überleben sollte. */
  keepalives: boolean[] = [];
  /** Hält eine Anfrage auf, bis die Zusage erfüllt ist (für Abläufe, die sich überschneiden). */
  gate: (kind: 'pull' | 'push') => Promise<void> = async () => undefined;

  #head(room: Map<string, Row> | undefined): number {
    let head = 0;
    for (const row of room?.values() ?? []) head = Math.max(head, row.seq);
    return head;
  }

  async pull(roomId: string, since: number): Promise<PullPage> {
    this.pulls += 1;
    await this.gate('pull');
    const fault = this.fault('pull');
    if (fault === 'limit') throw new UnreachableError('Status 429', 30_000);
    if (fault !== 'none') throw new UnreachableError('Test: nicht erreichbar');
    const room = this.rooms.get(roomId);
    const rows: RemoteChange[] = [...(room?.entries() ?? [])]
      .filter(([, row]) => row.seq > since)
      .sort((a, b) => a[1].seq - b[1].seq)
      .map(([id, row]) => ({ id, seq: row.seq, updatedAt: row.updatedAt, data: row.data }));
    const changes = rows.slice(0, this.pageSize);
    return {
      changes,
      seq: changes.at(-1)?.seq ?? since,
      more: rows.length > changes.length,
      head: this.#head(room),
      now: this.now(),
    };
  }

  async push(roomId: string, changes: readonly OutgoingChange[], keepalive = false): Promise<PushResponse> {
    this.pushes += 1;
    this.keepalives.push(keepalive);
    await this.gate('push');
    const fault = this.fault('push');
    if (fault === 'limit') throw new UnreachableError('Status 429', 30_000);
    if (fault === 'before') throw new UnreachableError('Test: nicht erreichbar');
    if (changes.length > 100) throw new UnreachableError('Status 413');
    let room = this.rooms.get(roomId);
    if (!room) {
      room = new Map();
      this.rooms.set(roomId, room);
    }
    const now = this.now();
    const results: PushResult[] = [];
    for (const change of changes) {
      if (change.data.length > MAX_RECORD_CHARS) {
        results.push({ id: change.id, status: 'rejected', reason: 'too_large' });
        continue;
      }
      if (change.updatedAt > now + 24 * 3600 * 1000) {
        results.push({ id: change.id, status: 'rejected', reason: 'future' });
        continue;
      }
      const stored = room.get(change.id);
      if (stored && change.updatedAt <= stored.updatedAt) {
        results.push({ id: change.id, status: 'stale', seq: stored.seq, updatedAt: stored.updatedAt });
        continue;
      }
      const seq = this.#head(room) + 1;
      room.set(change.id, { seq, updatedAt: change.updatedAt, data: change.data });
      results.push({ id: change.id, status: 'stored', seq });
    }
    if (fault === 'after') throw new UnreachableError('Test: Antwort verloren');
    return { results, head: this.#head(room), now };
  }
}
