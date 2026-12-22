// Der Abgleich gegen einen Server im Arbeitsspeicher: mehrere Geräte, Ausfälle, falsche Uhren.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Store } from '../../src/lib/db/store.svelte';
import { clock } from '../../src/lib/clock.svelte';
import { obligations as openObligations, papers, plannedItems, planFor, setEstimate } from '../../src/lib/data.svelte';
import { store as appStore } from '../../src/lib/db/store.svelte';
import {
  budgetIdForStart,
  ESTIMATE_ID,
  OFFICE_ID,
  paperEventId,
  paperId,
  SAVINGS_ID,
  settledPaymentId,
  templateCategoryId,
  templateTaskId,
  WEDDING_ID,
} from '../../src/lib/model/ids';
import { MAX_LENGTH, SCHEMA_VERSION, type AnyRecord, type GuestRecord } from '../../src/lib/model/types';
import { dismissToast } from '../../src/lib/ui/toast.svelte';
import { settle as markPaid } from '../../src/screens/budget/settle';
import { tapPaper } from '../../src/screens/papers/edit';
import { MAX_RECORD_CHARS } from '../../src/lib/sync/client';
import { generateCode } from '../../src/lib/sync/code';
import { blindId, derivePairing, open, seal, type Pairing } from '../../src/lib/sync/crypto';
import { leaveRoom, movedId, pushMovedMarker, runPass, type PassContext } from '../../src/lib/sync/pass';
import { FakeServer } from './helpers/fake-server';

const T0 = Date.UTC(2027, 0, 1);
const HOUR = 3600 * 1000;
let run = 0;

interface Device {
  name: string;
  store: Store;
  ctx: PassContext;
  /** Abweichung der Geräteuhr von der wahren Zeit. */
  skew: number;
}

let server: FakeServer;
let pairing: Pairing;
let trueTime = T0;

/** Stellt die Uhr so, wie dieses Gerät sie sieht. */
function at(device: Device): void {
  vi.setSystemTime(trueTime + device.skew);
}

function tick(ms = 1000): void {
  trueTime += ms;
}

async function device(name: string, options: { skew?: number; schemaVersion?: number } = {}): Promise<Device> {
  const store = new Store();
  const schemaVersion = options.schemaVersion ?? 1;
  await store.init({ dbName: `sync-${run}-${name}`, schemaVersion });
  return {
    name,
    store,
    skew: options.skew ?? 0,
    ctx: { store, server, pairing, schemaVersion, sids: new Map() },
  };
}

/** Startet das Gerät neu: Alles kommt aus der Datenbank, nichts aus dem Arbeitsspeicher. */
async function restart(dev: Device): Promise<void> {
  dev.store.close();
  const store = new Store();
  await store.init({ dbName: `sync-${run}-${dev.name}`, schemaVersion: dev.ctx.schemaVersion });
  dev.store = store;
  dev.ctx = { ...dev.ctx, store, sids: new Map() };
}

async function pass(dev: Device) {
  at(dev);
  return runPass(dev.ctx);
}

/** Gleicht reihum ab, bis sich nichts mehr bewegt. */
async function settle(devices: Device[]): Promise<void> {
  for (let round = 0; round < 12; round += 1) {
    let moved = 0;
    for (const dev of devices) {
      tick();
      const outcome = await pass(dev);
      moved += outcome.pushed + outcome.pulled;
    }
    if (round > 0 && devices.every((dev) => dev.store.pendingCount === 0)) {
      // Eine Runde ohne neue Sendungen: Jedes Gerät hat alles gesehen.
      if (moved === 0 || devices.every((dev) => dev.store.meta.cursor === serverHead())) return;
    }
  }
}

function serverHead(): number {
  let head = 0;
  for (const row of server.rooms.get(pairing.roomId)?.values() ?? []) head = Math.max(head, row.seq);
  return head;
}

function snapshot(dev: Device): AnyRecord[] {
  return dev.store.everything().sort((a, b) => a.id.localeCompare(b.id));
}

const guest = (name: string) =>
  ({ name, side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false }) as const;

async function decryptServer(): Promise<AnyRecord[]> {
  const out: AnyRecord[] = [];
  for (const [sid, row] of server.rooms.get(pairing.roomId) ?? []) {
    out.push((await open(pairing, sid, row.updatedAt, row.data)).r);
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

beforeEach(async () => {
  run += 1;
  trueTime = T0;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  server = new FakeServer();
  server.now = () => trueTime;
  pairing = await derivePairing(generateCode());
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Zwei Geräte', () => {
  it('gleichen in beide Richtungen ab', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    const one = await a.store.create('guest', guest('Gast Eins'));
    await pass(a);
    await pass(b);
    expect(b.store.get('guest', one.id)).toEqual(one);

    tick();
    at(b);
    await b.store.update('guest', one.id, { status: 'yes', companions: 2 });
    const two = await b.store.create('guest', guest('Mẫu Ắng'));
    await pass(b);
    await pass(a);
    expect(a.store.get('guest', one.id)).toMatchObject({ status: 'yes', companions: 2 });
    expect(a.store.get('guest', two.id)).toEqual(two);
    expect(snapshot(a)).toEqual(snapshot(b));
    expect(a.store.pendingCount + b.store.pendingCount).toBe(0);
  });

  it('gleichen Löschungen ab und holen Gelöschtes nicht zurück', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    const one = await a.store.create('guest', guest('Gast Eins'));
    await settle([a, b]);
    tick();
    at(b);
    await b.store.remove(one.id);
    await settle([a, b]);
    expect(a.store.list('guest')).toEqual([]);
    expect(a.store.peek(one.id)).toEqual({ id: one.id, type: 'guest', updatedAt: b.store.peek(one.id)!.updatedAt, deleted: true });
  });

  it('holen nach einer Offline-Phase nach', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await a.store.create('guest', guest('Gast Eins'));
    await settle([a, b]);

    server.fault = () => 'before';
    tick();
    at(a);
    await a.store.create('guest', guest('Gast Zwei'));
    await a.store.create('task', { title: 'Saal Süd anfragen', done: false, note: '' });
    await expect(pass(a)).rejects.toThrow();
    expect(a.store.pendingCount).toBe(2);
    expect(b.store.list('guest')).toHaveLength(1);

    server.fault = () => 'none';
    await settle([a, b]);
    expect(b.store.list('guest')).toHaveLength(2);
    expect(b.store.list('task')).toHaveLength(1);
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  it('enden bei gleichzeitiger Änderung desselben Datensatzes im selben Stand: die letzte Änderung gewinnt', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    const one = await a.store.create('guest', guest('Gast Eins'));
    await settle([a, b]);

    tick();
    at(a);
    await a.store.update('guest', one.id, { note: 'von A, früher' });
    tick();
    at(b);
    await b.store.update('guest', one.id, { note: 'von B, später' });
    // B sendet zuerst, A danach: Trotzdem gewinnt die spätere Änderung.
    await pass(b);
    await pass(a);
    await settle([a, b]);
    expect(a.store.get('guest', one.id)?.note).toBe('von B, später');
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  it('laufen auch bei exakt gleichem Zeitstempel zusammen', async () => {
    for (const first of ['a', 'b'] as const) {
      const a = await device(`a-${first}`);
      const b = await device(`b-${first}`);
      at(a);
      const one = await a.store.create('guest', guest('Gast Eins'));
      await settle([a, b]);
      tick();
      at(a);
      await a.store.update('guest', one.id, { note: 'A' });
      at(b);
      await b.store.update('guest', one.id, { note: 'B' });
      expect(a.store.peek(one.id)!.updatedAt).toBe(b.store.peek(one.id)!.updatedAt);
      const order = first === 'a' ? [a, b] : [b, a];
      await settle(order);
      expect(snapshot(a)).toEqual(snapshot(b));
      expect(a.store.pendingCount + b.store.pendingCount).toBe(0);
    }
  });

  it('kommen zur Ruhe: ein weiterer Durchgang sendet und ändert nichts', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    for (let i = 0; i < 5; i += 1) await a.store.create('guest', guest(`Gast ${i}`));
    await settle([a, b]);
    const head = serverHead();
    const before = snapshot(a);
    for (let i = 0; i < 3; i += 1) {
      tick();
      expect(await pass(a)).toMatchObject({ pushed: 0, pulled: 0, state: 'ok' });
      expect(await pass(b)).toMatchObject({ pushed: 0, pulled: 0, state: 'ok' });
    }
    expect(serverHead()).toBe(head);
    expect(snapshot(a)).toEqual(before);
  });
});

describe('Uhren', () => {
  it('eine Uhr, die Tage vorgeht, wird abgelehnt, auf Serverzeit gestempelt und gemeldet', async () => {
    const a = await device('a', { skew: 3 * 24 * HOUR });
    const b = await device('b');
    at(a);
    const one = await a.store.create('guest', guest('Gast Eins'));
    expect(one.updatedAt).toBeGreaterThan(trueTime + 24 * HOUR);
    const outcome = await pass(a);
    expect(outcome.clockRejected).toBe(true);
    expect(a.store.pendingCount).toBe(0);
    expect(a.store.peek(one.id)!.updatedAt).toBe(trueTime);
    await settle([a, b]);
    expect(b.store.get('guest', one.id)?.name).toBe('Gast Eins');
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  it('eine Uhr, die Stunden nachgeht, verliert keine Änderung, die nach dem Abruf geschieht', async () => {
    const a = await device('a');
    const b = await device('b', { skew: -5 * HOUR });
    at(a);
    const one = await a.store.create('guest', guest('Gast Eins'));
    await settle([a, b]);
    tick();
    at(b);
    // B ändert später, aber mit einer Uhr, die fünf Stunden nachgeht.
    await b.store.update('guest', one.id, { note: 'spätere Änderung von B' });
    await settle([a, b]);
    expect(a.store.get('guest', one.id)?.note).toBe('spätere Änderung von B');
    expect(snapshot(a)).toEqual(snapshot(b));
  });
});

describe('Seiten, Abbrüche, Neustart', () => {
  it('holt viele Datensätze seitenweise und merkt sich die Marke', async () => {
    const a = await device('a');
    const b = await device('b');
    server.pageSize = 7;
    at(a);
    for (let i = 0; i < 40; i += 1) await a.store.create('guest', guest(`Gast ${i}`));
    await pass(a);
    const pullsBefore = server.pulls;
    await pass(b);
    expect(server.pulls - pullsBefore).toBeGreaterThanOrEqual(6);
    expect(b.store.list('guest')).toHaveLength(40);
    expect(b.store.meta.cursor).toBe(40);
  });

  it('sendet mehr als 100 wartende Datensätze in mehreren Anfragen', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    for (let i = 0; i < 230; i += 1) await a.store.create('guest', guest(`Gast ${i}`));
    await pass(a);
    expect(server.pushes).toBe(3);
    expect(a.store.pendingCount).toBe(0);
    await pass(b);
    expect(b.store.list('guest')).toHaveLength(230);
  });

  it('übersteht eine verlorene Antwort nach dem Senden ohne Verlust und ohne Doppelte', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await a.store.create('guest', guest('Gast Eins'));
    server.fault = (kind) => (kind === 'push' ? 'after' : 'none');
    await expect(pass(a)).rejects.toThrow();
    expect(a.store.pendingCount).toBe(1);
    server.fault = () => 'none';
    await restart(a);
    await settle([a, b]);
    expect(server.rooms.get(pairing.roomId)!.size).toBe(1);
    expect(b.store.list('guest')).toHaveLength(1);
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  it('setzt nach einem Abbruch mitten im Abruf an der gespeicherten Marke fort', async () => {
    const a = await device('a');
    const b = await device('b');
    server.pageSize = 5;
    at(a);
    for (let i = 0; i < 20; i += 1) await a.store.create('guest', guest(`Gast ${i}`));
    await pass(a);
    let pulls = 0;
    server.fault = (kind) => (kind === 'pull' && (pulls += 1) === 3 ? 'before' : 'none');
    await expect(pass(b)).rejects.toThrow();
    expect(b.store.meta.cursor).toBe(10);
    expect(b.store.list('guest')).toHaveLength(10);
    server.fault = () => 'none';
    await restart(b);
    expect(b.store.meta.cursor).toBe(10);
    await pass(b);
    expect(b.store.list('guest')).toHaveLength(20);
  });

  it('lädt alles neu hoch, wenn der Server hinter die eigene Marke zurückgefallen ist', async () => {
    const a = await device('a');
    at(a);
    for (let i = 0; i < 6; i += 1) await a.store.create('guest', guest(`Gast ${i}`));
    await pass(a);
    expect(a.store.meta.cursor).toBe(6);
    server.rooms.clear();
    tick();
    await pass(a);
    expect(server.rooms.get(pairing.roomId)!.size).toBe(6);
    expect(a.store.pendingCount).toBe(0);
    expect(await decryptServer()).toEqual(snapshot(a));
  });
});

describe('Schema und Umschlag', () => {
  it('hält an, wenn ein Datensatz aus einer neueren Schema-Version kommt, und übernimmt nichts von der Seite', async () => {
    const a = await device('a');
    const newer = await device('neu', { schemaVersion: 2 });
    at(a);
    await a.store.create('guest', guest('Gast Eins'));
    await pass(a);
    at(newer);
    await pass(newer);
    await newer.store.create('guest', guest('Gast aus der neuen App'));
    await pass(newer);

    const cursor = a.store.meta.cursor;
    tick();
    at(a);
    await a.store.create('guest', guest('Gast Drei'));
    const outcome = await pass(a);
    expect(outcome.state).toBe('needsUpdate');
    expect(a.store.meta.cursor).toBe(cursor);
    expect(a.store.list('guest').map((entry) => entry.name).sort()).toEqual(['Gast Drei', 'Gast Eins']);
  });

  it('hebt abgeholte Datensätze eines Geräts mit Schema 1 auf den eigenen Stand', async () => {
    const old = await device('alt', { schemaVersion: 1 });
    const current = await device('aktuell', { schemaVersion: 2 });
    at(old);
    // So schrieb die App mit Schema 1: Aufgaben mit Zuständigkeit, Profile mit Namen.
    const task = await old.store.create('task', { title: 'Aufgabe Eins', assignee: 'a', done: false, note: '' } as never);
    const profile = await old.store.create('profile', { name: 'Profil Eins' }, 'profile:a');
    await pass(old);

    tick();
    at(current);
    expect((await pass(current)).state).not.toBe('needsUpdate');
    expect(current.store.get('task', task.id)).toEqual({
      id: task.id,
      type: 'task',
      updatedAt: task.updatedAt,
      deleted: false,
      title: 'Aufgabe Eins',
      done: false,
      note: '',
    });
    expect(current.store.peek(profile.id)).toEqual({ id: profile.id, type: 'profile', updatedAt: profile.updatedAt, deleted: true });
  });

  it('behandelt eine unbekannte Umschlag-Fassung wie eine neuere Schema-Version', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    const one = await a.store.create('guest', guest('Gast Eins'));
    await pass(a);
    const room = server.rooms.get(pairing.roomId)!;
    const sid = await blindId(pairing.keys, one.id);
    const raw = Buffer.from(room.get(sid)!.data, 'base64');
    raw[0] = 2;
    room.get(sid)!.data = raw.toString('base64');
    expect((await pass(b)).state).toBe('needsUpdate');
    expect(b.store.list('guest')).toEqual([]);
    expect(b.store.meta.cursor ?? 0).toBe(0);
  });

  it('ersetzt eine unbrauchbare Zeile auf dem Server durch die eigene Kopie', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    const one = await a.store.create('guest', guest('Gast Eins'));
    await settle([a, b]);
    // Jemand, der nur die Raum-Kennung kennt, überschreibt die Zeile mit Müll.
    const sid = await blindId(pairing.keys, one.id);
    const room = server.rooms.get(pairing.roomId)!;
    const junk = Buffer.concat([Buffer.from([1]), Buffer.from('Müll'.repeat(20))]).toString('base64');
    room.set(sid, { seq: serverHead() + 1, updatedAt: trueTime + HOUR, data: junk });
    await settle([a, b]);
    expect(a.store.get('guest', one.id)?.name).toBe('Gast Eins');
    expect(b.store.get('guest', one.id)?.name).toBe('Gast Eins');
    expect(await decryptServer()).toEqual(snapshot(a));
  });

  it('stellt den neueren Stand wieder her, wenn der Server eine alte Fassung erneut ausliefert', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    const one = await a.store.create('guest', guest('Gast Eins'));
    await settle([a, b]);
    const sid = await blindId(pairing.keys, one.id);
    const room = server.rooms.get(pairing.roomId)!;
    const old = { ...room.get(sid)! };
    tick();
    at(a);
    await a.store.update('guest', one.id, { note: 'neuerer Stand' });
    await settle([a, b]);
    // Die alte, gültig verschlüsselte Zeile wird unter neuer Marke wieder eingespielt.
    room.set(sid, { ...old, seq: serverHead() + 1 });
    await settle([a, b]);
    expect(a.store.get('guest', one.id)?.note).toBe('neuerer Stand');
    expect(b.store.get('guest', one.id)?.note).toBe('neuerer Stand');
    expect(await decryptServer()).toEqual(snapshot(a));
  });

  it('übernimmt keinen Datensatz, der die Prüfung nicht besteht', async () => {
    const a = await device('a');
    const broken = { id: 'x-1', type: 'guest', updatedAt: trueTime, deleted: false, name: 42 } as unknown as AnyRecord;
    const sid = await blindId(pairing.keys, broken.id);
    await server.push(pairing.roomId, [{ id: sid, updatedAt: broken.updatedAt, data: await seal(pairing, sid, { v: 1, r: broken }) }]);
    const outcome = await pass(a);
    expect(outcome.state).toBe('ok');
    expect(a.store.everything()).toEqual([]);
    expect(a.store.meta.cursor).toBe(1);
  });

  it('meldet den Umzug des anderen Geräts', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await a.store.create('guest', guest('Gast Eins'));
    await settle([a, b]);
    tick();
    await pushMovedMarker({ server, pairing, schemaVersion: 1, sids: new Map() }, 'partner', trueTime);
    const outcome = await pass(b);
    expect(outcome.state).toBe('moved');
    expect(b.store.peek(movedId('partner'))).toBeUndefined();
    expect(b.store.list('guest')).toHaveLength(1);
  });

  describe('Zwei Geräte ziehen gleichzeitig um', () => {
    const leave = (dev: Device, tag: string) =>
      leaveRoom({ ...dev.ctx, server }, tag, trueTime);

    // Je Aufruf frische Geräte: Ein Test mit mehreren Durchläufen darf keinen Speicher wiederverwenden.
    let pairs = 0;
    async function pair(): Promise<[Device, Device]> {
      pairs += 1;
      const a = await device(`a${pairs}`);
      const b = await device(`b${pairs}`);
      at(a);
      await a.store.create('guest', guest('Gast Eins'));
      await settle([a, b]);
      return [a, b];
    }

    it('nacheinander: das zweite sieht den Vermerk des ersten und bleibt', async () => {
      const [a, b] = await pair();
      expect(await leave(a, 'a')).toEqual({ state: 'left' });
      expect(await leave(b, 'b')).toEqual({ state: 'lost' });
    });

    it('verschränkt: es zieht genau das Gerät um, dessen Vermerk zuerst gespeichert wurde', async () => {
      // Beide holen, bevor einer schreibt; dann schreibt erst der eine, danach der andere. Welches
      // Gerät zuerst schreibt, entscheidet der Zufall der Laufzeit – geprüft wird gegen den Server.
      for (const first of ['a', 'b'] as const) {
        for (const overlap of [true, false]) {
          server = new FakeServer();
          const [a, b] = await pair();
          const devices = { a, b };
          const other = first === 'a' ? 'b' : 'a';
          // Beide haben schon geholt (und nichts gesehen), bevor einer seinen Vermerk schreibt.
          let pulls = 0;
          let bothPulled!: () => void;
          const ready = new Promise<void>((resolve) => (bothPulled = resolve));
          let firstStored!: () => void;
          const stored = new Promise<void>((resolve) => (firstStored = resolve));
          let pushes = 0;
          server.gate = async (kind) => {
            if (kind === 'pull') {
              pulls += 1;
              if (pulls === 2) bothPulled();
              // Das zweite Holen des ersten Geräts liegt wahlweise vor oder nach dem Vermerk des anderen.
              if (pulls === 3 && !overlap) await new Promise((resolve) => setTimeout(resolve, 5));
              return;
            }
            pushes += 1;
            if (pushes === 1) {
              await ready;
              queueMicrotask(firstStored);
            } else {
              await stored;
            }
          };
          const [one, two] = await Promise.all([leave(devices[first], first), leave(devices[other], other)]);
          const states = { [first]: one.state, [other]: two.state };
          // Welcher Vermerk zuerst gespeichert wurde, sagt die Marke des Servers.
          const seqOf = async (tag: string): Promise<number> =>
            server.rooms.get(pairing.roomId)!.get(await blindId(pairing.keys, movedId(tag)))!.seq;
          const earlier = (await seqOf('a')) < (await seqOf('b')) ? 'a' : 'b';
          expect([overlap, states[earlier], states[earlier === 'a' ? 'b' : 'a']]).toEqual([overlap, 'left', 'lost']);
          // Wer zuerst war, gilt auch dann nicht als „das andere ist umgezogen“, wenn er den späteren
          // Vermerk noch gesehen hat – sonst stünde er nach einem Abbruch vor dem Einzug für immer.
          expect(devices[earlier].store.meta.moved).toBeUndefined();
        }
      }
    });

    it('eine verlorene Antwort schiebt den eigenen Vermerk nicht nach hinten', async () => {
      const [a, b] = await pair();
      // Der Vermerk von a liegt schon dort, die Antwort ging verloren.
      let pushes = 0;
      server.fault = (kind) => (kind === 'push' && (pushes += 1) === 1 ? 'after' : 'none');
      await expect(leave(a, 'a')).rejects.toThrow();
      expect(await leave(b, 'b')).toEqual({ state: 'lost' });
      // a wiederholt mit demselben Zeitstempel und gilt weiter als erstes.
      expect(await leave(a, 'a')).toEqual({ state: 'left' });
    });

    it('holt vor dem Verlassen alles, auch was hinter dem eigenen Vermerk liegt', async () => {
      const [a, b] = await pair();
      let pushes = 0;
      server.fault = (kind) => (kind === 'push' && (pushes += 1) === 1 ? 'after' : 'none');
      await expect(leave(a, 'a')).rejects.toThrow();
      server.fault = () => 'none';
      // Das andere Gerät sendet noch in den alten Raum, bevor es den Vermerk holt.
      at(b);
      tick();
      await b.store.create('guest', guest('Später Gast'));
      await pass(b);
      // Der eigene Vermerk und der späte Gast liegen auf verschiedenen Seiten.
      server.pageSize = 1;
      expect(await leave(a, 'a')).toEqual({ state: 'left' });
      expect(a.store.list('guest').map((entry) => entry.name).sort()).toEqual(['Gast Eins', 'Später Gast']);
    });

    describe('der Vermerk des anderen bleibt gesehen, auch wenn der eigene Versuch danach scheitert', () => {
      it('die eigene Sendung scheitert, der nächste Versuch gelingt', async () => {
        const [a, b] = await pair();
        expect(await leave(b, 'b')).toEqual({ state: 'left' });
        server.fault = (kind) => (kind === 'push' ? 'before' : 'none');
        await expect(leave(a, 'a')).rejects.toThrow();
        server.fault = () => 'none';
        expect(await leave(a, 'a')).toEqual({ state: 'lost' });
      });

      it('die Antwort auf den eigenen Vermerk geht verloren', async () => {
        const [a, b] = await pair();
        expect(await leave(b, 'b')).toEqual({ state: 'left' });
        let pushes = 0;
        server.fault = (kind) => (kind === 'push' && (pushes += 1) === 1 ? 'after' : 'none');
        await expect(leave(a, 'a')).rejects.toThrow();
        expect(await leave(a, 'a')).toEqual({ state: 'lost' });
      });

      it('die Uhr geht vor, und der zweite Versuch nimmt die Zeit des Servers', async () => {
        const [a, b] = await pair();
        expect(await leave(b, 'b')).toEqual({ state: 'left' });
        const first = await leaveRoom(a.ctx, 'a', trueTime + 3 * 24 * HOUR);
        expect(first.state).toBe('clock');
        expect(await leave(a, 'a')).toEqual({ state: 'lost' });
      });

      it('die App wird beendet, bevor die Entscheidung gespeichert ist', async () => {
        const [a, b] = await pair();
        expect(await leave(b, 'b')).toEqual({ state: 'left' });
        expect(await leave(a, 'a')).toEqual({ state: 'lost' });
        await restart(a);
        expect(await leave(a, 'a')).toEqual({ state: 'lost' });
      });

      it('im gewöhnlichen Durchgang steht „umgezogen“ im Speicher, sobald die Marke über den Vermerk hinaus ist', async () => {
        const [a, b] = await pair();
        expect(await leave(b, 'b')).toEqual({ state: 'left' });
        expect((await pass(a)).state).toBe('moved');
        // Auch nach einem Neustart: Die Marke und der Vermerk wurden zusammen gespeichert.
        await restart(a);
        expect(a.store.meta.moved).toBe(true);
        expect(a.store.meta.foreignMarker).toBeGreaterThan(0);
      });
    });

    it('meldet eine Uhr, die weit vorgeht, statt den Server als unerreichbar zu behandeln', async () => {
      const [a] = await pair();
      const ahead = trueTime + 3 * 24 * HOUR;
      const result = await leaveRoom(a.ctx, 'a', ahead);
      expect(result).toEqual({ state: 'clock', now: server.now() });
    });
  });
});

describe('Größe', () => {
  it('lässt einen zu großen Datensatz stehen, meldet ihn und sendet den Rest', async () => {
    const a = await device('a');
    at(a);
    const big = await a.store.create('guest', { ...guest('Gast Groß'), note: 'x'.repeat(MAX_RECORD_CHARS) });
    const small = await a.store.create('guest', guest('Gast Klein'));
    const outcome = await pass(a);
    expect([...outcome.tooLarge]).toEqual([big.id]);
    expect(a.store.isPending(big.id)).toBe(true);
    expect(a.store.isPending(small.id)).toBe(false);
    expect(server.rooms.get(pairing.roomId)!.size).toBe(1);
  });

  it('bleibt mit jedem Datensatz in den Längengrenzen der Eingabefelder unter der Servergrenze', async () => {
    // Schlimmster Fall: jedes Zeichen belegt in UTF-8 drei Bytes (z. B. „ễ“ als ein Zeichen).
    const fill = (length: number): string => 'ễ'.repeat(length);
    const base = { updatedAt: trueTime, deleted: false };
    const worst: AnyRecord[] = [
      { ...base, id: crypto.randomUUID(), type: 'guest', name: fill(MAX_LENGTH.name), side: 'groom', household: fill(MAX_LENGTH.name), status: 'open', companions: 20, note: fill(MAX_LENGTH.note), fromGermany: true, arrival: '2028-01-01', departure: '2028-01-31', lodging: fill(MAX_LENGTH.short) },
      { ...base, id: crypto.randomUUID(), type: 'task', title: fill(MAX_LENGTH.title), done: false, note: fill(MAX_LENGTH.note), categoryId: crypto.randomUUID(), due: { date: '2028-01-01' } },
      { ...base, id: crypto.randomUUID(), type: 'budgetItem', title: fill(MAX_LENGTH.title), plan: Number.MAX_SAFE_INTEGER, currency: 'VND', note: fill(MAX_LENGTH.note), categoryId: crypto.randomUUID(), vendorId: crypto.randomUUID() },
      { ...base, id: crypto.randomUUID(), type: 'vendor', name: fill(MAX_LENGTH.name), status: 'requested', categoryId: crypto.randomUUID(), rating: 5, phone: fill(MAX_LENGTH.short), zalo: fill(MAX_LENGTH.short), email: fill(MAX_LENGTH.short), address: fill(MAX_LENGTH.short), mapUrl: fill(MAX_LENGTH.note), notes: fill(MAX_LENGTH.note) },
      { ...base, id: crypto.randomUUID(), type: 'offer', vendorId: crypto.randomUUID(), title: fill(MAX_LENGTH.title), price: Number.MAX_SAFE_INTEGER, currency: 'VND', note: fill(MAX_LENGTH.note), values: Array.from({ length: MAX_LENGTH.offerValues }, () => ({ label: fill(MAX_LENGTH.name), value: fill(MAX_LENGTH.short) })) },
      { ...base, id: crypto.randomUUID(), type: 'gift', guestId: crypto.randomUUID(), amount: Number.MAX_SAFE_INTEGER, currency: 'VND', note: fill(MAX_LENGTH.note) },
    ] as unknown as AnyRecord[];
    for (const record of worst) {
      const data = await seal(pairing, await blindId(pairing.keys, record.id), { v: 1, r: record });
      expect(data.length, record.type).toBeLessThanOrEqual(MAX_RECORD_CHARS);
    }
  });
});

describe('Vorlage und Kopplung mit vorhandenen Daten', () => {
  it('Vorlagen-Einträge verlieren gegen jede echte Änderung, auch wenn sie später geladen werden', async () => {
    const a = await device('a');
    const b = await device('b');
    const entry = { id: templateTaskId('venue'), type: 'task' as const, data: { title: '', tpl: 'venue', done: false, note: '', due: { offsetDays: -300 } } };
    at(a);
    await a.store.createIfAbsent([entry]);
    await pass(a);
    await pass(b);
    tick();
    at(b);
    await b.store.update('task', entry.id, { done: true, note: 'erledigt von B' });
    await pass(b);
    // Ein drittes Gerät lädt die Vorlage erst jetzt und koppelt dann.
    const c = await device('c');
    tick(HOUR);
    at(c);
    await c.store.createIfAbsent([entry]);
    await c.store.enqueueAll();
    await settle([a, b, c]);
    for (const dev of [a, b, c]) {
      expect(dev.store.get('task', entry.id)).toMatchObject({ done: true, note: 'erledigt von B' });
    }
  });

  it('führt beim Koppeln die Bestände beider Geräte zusammen', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await a.store.create('guest', guest('Gast von A'));
    tick();
    at(b);
    await b.store.create('guest', guest('Gast von B'));
    await a.store.enqueueAll();
    await b.store.enqueueAll();
    await settle([a, b]);
    expect(a.store.list('guest').map((entry) => entry.name).sort()).toEqual(['Gast von A', 'Gast von B']);
    expect(snapshot(a)).toEqual(snapshot(b));
  });
});

describe('Hochzeitsdaten beim Beitreten', () => {
  const FULL = { date: '2028-03-04', nameA: 'Mẫu Ắng', nameB: 'Gast Eins', place: 'Hội An', birthA: '1998-05-06', birthB: '1995-07-08' };

  /** Gerät B tritt dem Raum von A bei, wie es `join` in der Engine tut. */
  async function join(dev: Device): Promise<void> {
    at(dev);
    await dev.store.enqueueAll({ pullFirst: true, merging: [] });
    await runPass(dev.ctx, { pullFirst: true });
  }

  it('ein vorher eingetragenes Datum löscht dem anderen Gerät weder Namen noch Ort noch Geburtstage', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await a.store.create('wedding', FULL, WEDDING_ID);
    await pass(a);
    tick();
    at(b);
    await b.store.create('wedding', { date: '2028-03-05', place: '' }, WEDDING_ID);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('wedding', WEDDING_ID)).toMatchObject({ ...FULL, date: '2028-03-05' });
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  it('auch ein beitretendes Gerät mit den vollständigeren, aber älteren Angaben verliert sie nicht', async () => {
    const a = await device('a');
    const b = await device('b');
    at(b);
    await b.store.create('wedding', FULL, WEDDING_ID);
    tick();
    at(a);
    await a.store.create('wedding', { date: '2028-03-05' }, WEDDING_ID);
    await pass(a);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('wedding', WEDDING_ID)).toMatchObject({ ...FULL, date: '2028-03-05' });
  });

  it('danach gilt wieder die letzte Änderung: Ein geleertes Feld bleibt leer', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await a.store.create('wedding', FULL, WEDDING_ID);
    await pass(a);
    await join(b);
    tick();
    at(b);
    await b.store.update('wedding', WEDDING_ID, { place: undefined });
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('wedding', WEDDING_ID)?.place).toBeUndefined();
  });
});

describe('Budget-Start auf beiden iPhones vor dem Beitreten', () => {
  const START = budgetIdForStart(templateCategoryId('catering'));
  const part = (plan: number) =>
    ({ title: '', categoryId: templateCategoryId('catering'), plan, currency: 'EUR', note: '' }) as const;
  const WORKED_OUT = { title: 'Bankett Haus Eins', plan: 8500_00, dueDate: '2028-01-10', note: 'Zehn Gänge' };

  async function join(dev: Device, merging = true): Promise<void> {
    at(dev);
    await dev.store.enqueueAll({ pullFirst: true, merging: merging ? [] : undefined });
    await runPass(dev.ctx, { pullFirst: true });
  }

  /** `first` füllt Gerät A und seinen Raum, `second` danach das noch ungekoppelte Gerät B; dann tritt B bei. */
  async function meet(first: (dev: Device) => Promise<unknown>, second: (dev: Device) => Promise<unknown>, merging = true) {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await first(a);
    await pass(a);
    tick();
    at(b);
    await second(b);
    await join(b, merging);
    await settle([a, b]);
    expect(snapshot(a)).toEqual(snapshot(b));
    return a.store.get('budgetItem', START);
  }
  const adopt = (plan: number) => (dev: Device) => dev.store.create('budgetItem', part(plan), START);
  const workedOut = (dev: Device) => dev.store.create('budgetItem', { ...part(0), ...WORKED_OUT }, START);
  const undone = (plan: number) => async (dev: Device) => {
    await adopt(plan)(dev);
    tick();
    await dev.store.remove(START);
  };

  it('ein Ausprobieren mit „Rückgängig“ löscht den ausgearbeiteten Posten des anderen nicht', async () => {
    expect(await meet(workedOut, undone(3500_00))).toMatchObject(WORKED_OUT);
  });

  it('ein bloß übernommener Plan überschreibt ihn auch nicht', async () => {
    expect(await meet(workedOut, adopt(3500_00))).toMatchObject(WORKED_OUT);
  });

  it('hat der Raum seinen Plan zurückgenommen, bleibt der eigene', async () => {
    expect(await meet(undone(7000_00), adopt(3500_00))).toMatchObject({ plan: 3500_00 });
  });

  it('auch eine jüngere Rücknahme im Raum löscht den eigenen Plan nicht', async () => {
    const a = await device('a');
    const b = await device('b');
    at(b);
    await adopt(3500_00)(b);
    tick();
    at(a);
    await undone(7000_00)(a);
    await pass(a);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('budgetItem', START)).toMatchObject({ plan: 3500_00 });
  });

  it('ist der eigene Posten ausgearbeitet, gilt die letzte Änderung', async () => {
    expect(await meet(adopt(7000_00), workedOut)).toMatchObject(WORKED_OUT);
  });

  it.each([
    ['je Person gerechnet', (dev: Device) => dev.store.update('budgetItem', START, { per: 'person', plan: 45_00 }), { per: 'person', plan: 45_00 }],
    [
      'angezahlt',
      (dev: Device) =>
        dev.store.create('payment', { budgetItemId: START, amount: 200_00, currency: 'EUR', date: '2027-01-01', kind: 'deposit' }),
      { plan: 3500_00 },
    ],
  ])('ausgearbeitet ist er auch, wenn er %s ist', async (_how, work, expected) => {
    const own = async (dev: Device) => {
      await adopt(3500_00)(dev);
      tick();
      await work(dev);
    };
    expect(await meet(adopt(7000_00), own)).toMatchObject(expected);
  });

  it('eine probeweise Rücknahme löscht auch nicht, was das andere Gerät erst später sendet', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await a.store.create('guest', guest('Gast Eins'));
    await pass(a);
    tick();
    // A arbeitet offline am Plan, B probiert den Budget-Start danach aus und tritt bei.
    await workedOut(a);
    tick();
    at(b);
    await undone(3500_00)(b);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('budgetItem', START)).toMatchObject(WORKED_OUT);
  });

  it('was nach dem Holen geändert wird, setzt der eigene, schon gesendete Stand nicht zurück', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await a.store.create('guest', guest('Gast Eins'));
    await pass(a);
    tick();
    at(b);
    await adopt(3500_00)(b);
    await b.store.create('wedding', { budget: { amount: 20_000_00, currency: 'EUR' } }, WEDDING_ID);
    // Das Senden kommt an, die Antwort nicht mehr.
    server.fault = (kind) => (kind === 'push' ? 'after' : 'none');
    await expect(join(b)).rejects.toThrow();
    server.fault = () => 'none';
    expect(b.store.meta.merged).toBe(pairing.roomId);
    expect(b.store.meta.merging).toBeUndefined();
    tick();
    at(b);
    await b.store.update('budgetItem', START, { plan: 5200_00 });
    await b.store.update('wedding', WEDDING_ID, { budget: { amount: 25_000_00, currency: 'EUR' } });
    await settle([a, b]);
    for (const dev of [a, b]) {
      expect(dev.store.get('budgetItem', START)).toMatchObject({ plan: 5200_00 });
      expect(dev.store.get('wedding', WEDDING_ID)).toMatchObject({ budget: { amount: 25_000_00 } });
    }
  });

  it('beim Folgen eines Umzugs gilt immer die letzte Änderung, auch eine Löschung', async () => {
    expect(await meet(workedOut, undone(3500_00), false)).toBeUndefined();
  });

  it('der Rahmen kommt wie die Posten aus dem Raum, die übrigen Angaben bleiben', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await a.store.create('wedding', { budget: { amount: 20_000_00, currency: 'EUR' } }, WEDDING_ID);
    await pass(a);
    tick();
    at(b);
    await b.store.create('wedding', { date: '2028-03-04', budget: { amount: 10_000_00, currency: 'EUR' } }, WEDDING_ID);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) {
      expect(dev.store.get('wedding', WEDDING_ID)).toMatchObject({
        date: '2028-03-04',
        budget: { amount: 20_000_00, currency: 'EUR' },
      });
    }
  });

  it.each([
    ['zurückgenommen', undone(3500_00)],
    ['übernommen', adopt(3500_00)],
  ])('auch ein erst nach dem Beitreten, aber vor dem ersten Abruf %s Probeplan weicht dem Raum', async (_how, trial) => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await workedOut(a);
    await pass(a);
    server.fault = () => 'before';
    await expect(join(b)).rejects.toThrow();
    tick();
    at(b);
    await trial(b);
    await restart(b);
    server.fault = () => 'none';
    await runPass(b.ctx, { pullFirst: true });
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('budgetItem', START)).toMatchObject(WORKED_OUT);
  });

  it('ein neu eingerichtetes iPhone löscht den gemeinsamen Plan auch dann nicht, wenn dieser selbst ein Probeplan war', async () => {
    const a = await device('a');
    const old = await device('alt');
    at(a);
    await a.store.create('guest', guest('Gast Eins'));
    await pass(a);
    at(old);
    await adopt(7000_00)(old);
    await join(old);
    await settle([a, old]);
    expect(a.store.get('budgetItem', START)).toMatchObject({ plan: 7000_00, updatedAt: 1 });
    const fresh = await device('neu');
    tick();
    at(fresh);
    await undone(3500_00)(fresh);
    await join(fresh);
    await settle([a, fresh]);
    for (const dev of [a, fresh]) expect(dev.store.get('budgetItem', START)).toMatchObject({ plan: 7000_00 });
  });

  it('eine Zahlung des anderen macht den eigenen Probeposten nicht zu einem ausgearbeiteten', async () => {
    server.pageSize = 1;
    const deposit = async (dev: Device) => {
      await dev.store.create('payment', { budgetItemId: START, amount: 2000_00, currency: 'EUR', date: '2027-01-01', kind: 'deposit' });
      await pass(dev);
      tick();
      // Erst danach ausgearbeitet: Der Posten liegt auf einer späteren Seite als seine Zahlung.
      await workedOut(dev);
    };
    expect(await meet(deposit, adopt(3500_00))).toMatchObject(WORKED_OUT);
  });

  it('was schon aus dem Raum kam, gilt nicht als eigenes: Löscht es das andere Gerät, bleibt es gelöscht', async () => {
    server.pageSize = 1;
    const a = await device('a');
    const b = await device('b');
    at(a);
    await adopt(7000_00)(a);
    await a.store.create('guest', guest('Gast Eins'));
    await pass(a);
    // Der erste Abruf bricht nach der ersten Seite ab.
    let pulls = 0;
    server.fault = (kind) => (kind === 'pull' && (pulls += 1) > 1 ? 'before' : 'none');
    await expect(join(b)).rejects.toThrow();
    expect(b.store.get('budgetItem', START)).toBeDefined();
    server.fault = () => 'none';
    tick();
    at(a);
    await a.store.remove(START);
    await pass(a);
    await runPass(b.ctx, { pullFirst: true });
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('budgetItem', START)).toBeUndefined();
  });

  it('eine Zahlung am gelöschten eigenen Probeposten zählt nicht am Posten des anderen', async () => {
    const paidThenRemoved = async (dev: Device) => {
      await adopt(3500_00)(dev);
      await dev.store.create('payment', { budgetItemId: START, amount: 500_00, currency: 'EUR', date: '2027-01-01', kind: 'deposit' });
      tick();
      await dev.store.remove(START);
    };
    const a = await device('a');
    const b = await device('b');
    at(a);
    await workedOut(a);
    await pass(a);
    at(b);
    await paidThenRemoved(b);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) {
      expect(dev.store.get('budgetItem', START)).toMatchObject(WORKED_OUT);
      expect(dev.store.list('payment')).toEqual([]);
    }
  });

  it('beim Folgen eines Umzugs gilt auch für den Rahmen die letzte Änderung', async () => {
    const a = await device('a');
    const b = await device('b');
    at(a);
    await a.store.create('wedding', { budget: { amount: 20_000_00, currency: 'EUR' } }, WEDDING_ID);
    await pass(a);
    tick();
    at(b);
    await b.store.create('wedding', { budget: { amount: 25_000_00, currency: 'EUR' } }, WEDDING_ID);
    await join(b, false);
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('wedding', WEDDING_ID)).toMatchObject({ budget: { amount: 25_000_00 } });
  });

  it('beim Folgen eines Umzugs bleibt ein inzwischen geleertes Hochzeitsfeld leer', async () => {
    const a = await device('a');
    const b = await device('b');
    at(b);
    await b.store.create('wedding', { place: 'Hội An', date: '2028-03-04' }, WEDDING_ID);
    tick();
    at(a);
    await a.store.create('wedding', { date: '2028-03-04' }, WEDDING_ID);
    await pass(a);
    await join(b, false);
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('wedding', WEDDING_ID)?.place).toBeUndefined();
  });
});

describe('Schätzung, Rücklage und „Bezahlt“ auf zwei iPhones', () => {
  const current = (name: string) => device(name, { schemaVersion: SCHEMA_VERSION });
  const SAVINGS = { saved: 3_000_00, monthly: 500_00, currency: 'EUR', asOf: '2027-01-01', counted: [] as string[] } as const;
  const FRAME = { amount: 20_000_00, currency: 'EUR' } as const;

  /** Zwei gekoppelte Geräte mit demselben Stand, in dem schon das Datum steht. */
  async function couple(): Promise<[Device, Device]> {
    const a = await current('a');
    const b = await current('b');
    at(a);
    await a.store.create('wedding', { date: '2028-03-04' }, WEDDING_ID);
    await settle([a, b]);
    tick();
    return [a, b];
  }

  it('die Schätzung des einen und der Rahmen des anderen bleiben beide', async () => {
    const [a, b] = await couple();
    at(a);
    await a.store.create('estimate', { total: 120 }, ESTIMATE_ID);
    tick();
    at(b);
    await b.store.update('wedding', WEDDING_ID, { budget: FRAME });
    await settle([a, b]);
    for (const dev of [a, b]) {
      expect(dev.store.get('estimate', ESTIMATE_ID)).toMatchObject({ total: 120 });
      expect(dev.store.get('wedding', WEDDING_ID)).toMatchObject({ date: '2028-03-04', budget: FRAME });
    }
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  it('die Rücklage des einen und die Schätzung des anderen bleiben beide', async () => {
    const [a, b] = await couple();
    at(a);
    await a.store.create('savings', { ...SAVINGS, counted: [] }, SAVINGS_ID);
    tick();
    at(b);
    await b.store.create('estimate', { total: 90 }, ESTIMATE_ID);
    await settle([b, a]);
    for (const dev of [a, b]) {
      expect(dev.store.get('savings', SAVINGS_ID)).toMatchObject({ saved: 3_000_00, monthly: 500_00 });
      expect(dev.store.get('estimate', ESTIMATE_ID)).toMatchObject({ total: 90 });
    }
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  /** Bedient auf diesem Gerät die App selbst: Ihre Knöpfe arbeiten auf dem Speicher der App. */
  async function onApp(dev: Device, act: () => Promise<unknown>): Promise<void> {
    at(dev);
    dev.store.close();
    await appStore.init({ dbName: `sync-${run}-${dev.name}`, schemaVersion: dev.ctx.schemaVersion });
    await act();
    dismissToast();
    await restart(dev);
  }

  /** Tippt „Bezahlt“ an der frühesten offenen Zahlung. */
  const tapPaid = (dev: Device) => onApp(dev, () => markPaid(openObligations()[0]!));

  it.each([
    ['dieselbe Rate', [{ id: 'a', percent: 30 }, { id: 'b' }], [300_00, 700_00]],
    ['denselben Rest ohne Raten', undefined, [1_000_00]],
  ])('beide tippen für %s „Bezahlt“: am Ende steht eine Zahlung', async (_what, instalments, amounts) => {
    const today = clock.today;
    clock.today = '2027-01-01';
    try {
      const [a, b] = await couple();
      at(a);
      const costs = { title: 'Saal Mẫu', plan: 1_000_00, currency: 'EUR', note: '', instalments } as const;
      const { id } = await a.store.create('budgetItem', { ...costs, instalments: instalments?.slice() });
      await settle([a, b]);
      // Jede Rate nacheinander, jedes Mal auf beiden Geräten vor dem Abgleich.
      for (const [index] of amounts.entries()) {
        tick();
        await tapPaid(a);
        tick();
        await tapPaid(b);
        await settle([a, b]);
        for (const dev of [a, b]) {
          const paid = dev.store.list('payment').map(({ budgetItemId, amount }) => [budgetItemId, amount]);
          expect(paid.sort((x, y) => (x[1] as number) - (y[1] as number))).toEqual(
            amounts.slice(0, index + 1).map((amount) => [id, amount]),
          );
        }
        expect(snapshot(a)).toEqual(snapshot(b));
      }
    } finally {
      clock.today = today;
    }
  });

  /** Tippt auf der Seite „Papierkram“ den Haken dieser Unterlagen. */
  const tapPapers = (dev: Device, ...keys: string[]) =>
    onApp(dev, async () => {
      for (const key of keys) {
        const paper = papers().find((entry) => entry.key === key)!;
        tapPaper(paper);
        await vi.waitFor(() => expect(appStore.get('paper', paperId(key))?.steps).toHaveLength(paper.done.length + 1));
      }
    });
  const stepsOf = (dev: Device) =>
    Object.fromEntries(dev.store.list('paper').map(({ tpl, title, steps }) => [tpl ?? title, steps]));

  it('haken beide verschiedene Unterlagen ab, stehen am Ende beide Haken und die eigene Unterlage (P9-A6)', async () => {
    const [a, b] = await couple();
    await tapPapers(a, 'passport', 'single', 'single');
    tick();
    await tapPapers(b, 'idCard', 'courtCosts');
    at(b);
    await b.store.create('paper', { title: 'Meldebescheinigung', steps: [], note: '' });
    await settle([a, b]);
    for (const dev of [a, b]) {
      expect(stepsOf(dev)).toEqual({
        passport: ['copied'],
        single: ['obtained', 'precertified'],
        idCard: ['copied'],
        courtCosts: ['signed'],
        Meldebescheinigung: [],
      });
    }
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  it('tragen beide Trautermin und Standesamt ein, gibt es beides einmal: das zuletzt Eingetragene (P9-A5)', async () => {
    const [a, b] = await couple();
    for (const [dev, day] of [[a, '2027-11-05'], [b, '2027-11-12']] as const) {
      tick();
      at(dev);
      const event = { title: '', tpl: 'ceremony', on: { date: day }, place: '', dress: '', note: '', appointment: true };
      await dev.store.create('event', event, paperEventId('ceremony'));
      await dev.store.create('paper', { title: `Standesamt ${day}`, steps: [], note: '' }, OFFICE_ID);
    }
    await settle([a, b]);
    for (const dev of [a, b]) {
      expect(dev.store.list('event').map(({ on }) => on)).toEqual([{ date: '2027-11-12' }]);
      expect(dev.store.list('paper').map(({ title }) => title)).toEqual(['Standesamt 2027-11-12']);
    }
  });

  /** Gerät B tritt dem Raum von A bei, wie es `join` in der Engine tut. */
  async function join(dev: Device): Promise<void> {
    at(dev);
    await dev.store.enqueueAll({ pullFirst: true, merging: [] });
    await runPass(dev.ctx, { pullFirst: true });
  }

  it('beim Koppeln gilt die Schätzung des Raums, auch gegen eine jüngere auf dem neuen Gerät; danach die letzte', async () => {
    const a = await current('a');
    const b = await current('b');
    at(a);
    await a.store.create('estimate', { total: 150 }, ESTIMATE_ID);
    await pass(a);
    tick();
    at(b);
    await b.store.create('estimate', { total: 80 }, ESTIMATE_ID);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('estimate', ESTIMATE_ID)).toMatchObject({ total: 150 });

    tick();
    at(b);
    await b.store.update('estimate', ESTIMATE_ID, { total: 160 });
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('estimate', ESTIMATE_ID)).toMatchObject({ total: 160 });
  });

  it('zahlt eines zwei Raten, das andere nur die zweite, steht am Ende jede einmal da', async () => {
    const [a, b] = await couple();
    at(a);
    const instalments = [{ id: 'x', percent: 30 }, { id: 'y', percent: 20 }, { id: 'z' }];
    await a.store.create('budgetItem', { title: 'Saal Mẫu', plan: 10_000_00, currency: 'EUR', note: '', instalments });
    await settle([a, b]);
    tick();
    await tapPaid(a);
    await tapPaid(a);
    tick();
    await onApp(b, () => markPaid(openObligations()[1]!));
    await settle([a, b]);
    for (const dev of [a, b]) {
      expect(dev.store.list('payment').map(({ amount }) => amount).sort((x, y) => x - y)).toEqual([2_000_00, 3_000_00]);
    }
  });

  it('beim Koppeln löscht eine nur ausprobierte und gelöschte Rücklage die des Raums nicht', async () => {
    const a = await current('a');
    const b = await current('b');
    at(a);
    await a.store.create('savings', { ...SAVINGS, counted: [] }, SAVINGS_ID);
    await pass(a);
    tick();
    at(b);
    await b.store.create('savings', { ...SAVINGS, saved: 100_00, counted: [] }, SAVINGS_ID);
    await b.store.remove(SAVINGS_ID);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('savings', SAVINGS_ID)).toMatchObject({ saved: 3_000_00 });
  });

  const FOOD = budgetIdForStart(templateCategoryId('catering'));
  const food = { title: '', plan: 6_000_00, currency: 'EUR', note: '', categoryId: templateCategoryId('catering') } as const;

  // Beide haben vor dem Koppeln den Budget-Start übernommen und dort „Bezahlt“ getippt: Die Kennungen sind gleich.
  it.each(['die Zahlung', 'den Posten'])('beim Koppeln bleibt eine echte Zahlung, auch wenn das neue Gerät %s zur Probe gelöscht hat', async (what) => {
    const id = settledPaymentId(FOOD, undefined, 0);
    const paid = { budgetItemId: FOOD, amount: 6_000_00, currency: 'EUR', date: '2027-01-01', kind: 'rest' } as const;
    const a = await current('a');
    const b = await current('b');
    for (const dev of [a, b]) {
      tick();
      at(dev);
      await dev.store.create('budgetItem', food, FOOD);
      await dev.store.create('payment', paid, id);
    }
    await pass(a);
    tick();
    at(b);
    await b.store.remove(what === 'die Zahlung' ? id : FOOD);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) {
      expect(dev.store.get('budgetItem', FOOD)).toMatchObject({ plan: 6_000_00 });
      expect(dev.store.list('payment')).toMatchObject([{ id, amount: 6_000_00 }]);
    }
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  it('das Essen wächst auch dann mit, wenn Budget-Start und Schätzung von verschiedenen Geräten kommen', async () => {
    const [a, b] = await couple();
    at(a);
    await a.store.create('budgetItem', food, FOOD);
    tick();
    at(b);
    await b.store.create('estimate', { total: 100 }, ESTIMATE_ID);
    await settle([a, b]);
    tick();
    await onApp(a, async () => {
      // 60 € je Person: Der Regler nennt für 200 Gäste das Doppelte, bevor etwas gespeichert ist …
      expect(planFor(100).native.EUR).toBe(6_000_00);
      expect(planFor(200).native.EUR).toBe(12_000_00);
      // … und die neue Schätzung rechnet genauso.
      const undo = await setEstimate({ total: 200 });
      expect(plannedItems().map(({ plan }) => plan)).toEqual([12_000_00]);
      await undo();
      expect(plannedItems().map(({ plan }) => plan)).toEqual([6_000_00]);
    });
  });

  it('Absagen senken das Essen auch dann, wenn die Schätzung vom anderen Gerät kommt', async () => {
    const [a, b] = await couple();
    at(a);
    await a.store.create('budgetItem', food, FOOD);
    tick();
    at(b);
    await b.store.create('estimate', { total: 100 }, ESTIMATE_ID);
    await settle([a, b]);
    tick();
    await onApp(a, async () => {
      await appStore.create('guest', { ...guest('Gast Eins'), companions: 19, status: 'no' });
      expect(plannedItems().map(({ plan }) => plan)).toEqual([4_800_00]);
      expect(planFor(100).native.EUR).toBe(6_000_00);
      // 120 geschätzt, 20 davon abgesagt: Es kommen wieder 100.
      await setEstimate({ total: 120 });
      expect(plannedItems().map(({ plan }) => plan)).toEqual([6_000_00]);
      expect(appStore.get('budgetItem', FOOD)).toMatchObject({ plan: 6_000_00, forGuests: 100 });
    });
  });

  // Beide haben vor dem Koppeln denselben Posten übernommen, mit verschiedenen Beträgen bezahlt und danach geändert.
  it.each([
    ['a, b, a, b', 4_000_00],
    ['a, b, b, a', 4_000_00],
    ['b, a, a, b', 6_000_00],
    ['b, a, b, a', 6_000_00],
  ])('haben beide gezahlt, gehören Posten und Zahlung zum selben Gerät (%s)', async (order, expected) => {
    const id = settledPaymentId(FOOD, undefined, 0);
    const devices = { a: await current('a'), b: await current('b') };
    const amounts = { a: 6_000_00, b: 4_000_00 };
    for (const [step, name] of (order.split(', ') as ('a' | 'b')[]).entries()) {
      const { store } = devices[name];
      const amount = amounts[name];
      tick();
      at(devices[name]);
      if (step < 2) await store.create('budgetItem', { ...food, plan: amount }, FOOD);
      else await store.create('payment', { budgetItemId: FOOD, amount, currency: 'EUR', date: '2027-01-01', kind: 'rest' }, id);
    }
    const { a, b } = devices;
    at(a);
    await pass(a);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) {
      expect(dev.store.get('budgetItem', FOOD)).toMatchObject({ plan: expected });
      expect(dev.store.list('payment')).toMatchObject([{ id, amount: expected }]);
    }
  });

  it('beim Koppeln lebt keine Zahlung wieder auf, die beide zurückgenommen haben', async () => {
    const id = settledPaymentId(FOOD, undefined, 0);
    const a = await current('a');
    const b = await current('b');
    for (const [dev, amount] of [[a, 6_000_00], [b, 3_000_00]] as const) {
      tick();
      at(dev);
      await dev.store.create('budgetItem', { ...food, plan: amount }, FOOD);
      await dev.store.create('payment', { budgetItemId: FOOD, amount, currency: 'EUR', date: '2027-01-01', kind: 'rest' }, id);
      // Das eine nimmt die Zahlung zurück, das andere löscht gleich den Posten.
      await dev.store.remove(dev === a ? id : FOOD);
    }
    await pass(a);
    at(b);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) {
      expect(dev.store.get('budgetItem', FOOD)).toMatchObject({ plan: 6_000_00 });
      expect(dev.store.list('payment')).toEqual([]);
    }
  });

  it.each([settledPaymentId(FOOD, undefined, 0), 'probe-zahlung'])(
    'beim Koppeln zählt die Zahlung %s am gelöschten Posten des Raums nicht am eigenen',
    async (id) => {
      const a = await current('a');
      const b = await current('b');
      at(a);
      await a.store.create('budgetItem', { ...food, plan: 3_000_00 }, FOOD);
      await a.store.create('payment', { budgetItemId: FOOD, amount: 3_000_00, currency: 'EUR', date: '2027-01-01', kind: 'rest' }, id);
      await a.store.remove(FOOD);
      await pass(a);
      tick();
      at(b);
      await b.store.create('budgetItem', food, FOOD);
      await join(b);
      await settle([a, b]);
      for (const dev of [a, b]) {
        expect(dev.store.get('budgetItem', FOOD)).toMatchObject({ plan: 6_000_00 });
        expect(dev.store.list('payment')).toEqual([]);
      }
      expect(snapshot(a)).toEqual(snapshot(b));
    },
  );

  it('hat der Raum keine Schätzung, bleibt die des neuen Geräts', async () => {
    const a = await current('a');
    const b = await current('b');
    at(a);
    await a.store.create('guest', guest('Gast Eins'));
    await pass(a);
    tick();
    at(b);
    await b.store.create('estimate', { total: 80 }, ESTIMATE_ID);
    await join(b);
    await settle([a, b]);
    for (const dev of [a, b]) expect(dev.store.get('estimate', ESTIMATE_ID)).toMatchObject({ total: 80 });
  });

  it('ein Gerät mit altem Schema bleibt heil und holt nach dem Update alles nach', async () => {
    const old = await device('alt', { schemaVersion: 4 });
    const fresh = await current('neu');
    at(old);
    const own = await old.store.create('guest', guest('Gast Eins'));
    await settle([old, fresh]);
    tick();
    at(fresh);
    await fresh.store.create('estimate', { total: 120 }, ESTIMATE_ID);
    await fresh.store.create('savings', { ...SAVINGS, counted: [] }, SAVINGS_ID);
    await pass(fresh);

    const before = snapshot(old);
    const cursor = old.store.meta.cursor;
    tick();
    expect((await pass(old)).state).toBe('needsUpdate');
    await restart(old);
    expect(snapshot(old)).toEqual(before);
    expect(old.store.meta.cursor).toBe(cursor);
    expect(old.store.get('guest', own.id)).toEqual(own);

    old.ctx = { ...old.ctx, schemaVersion: SCHEMA_VERSION };
    await restart(old);
    expect((await pass(old)).state).toBe('ok');
    expect(old.store.get('estimate', ESTIMATE_ID)).toMatchObject({ total: 120 });
    expect(old.store.get('savings', SAVINGS_ID)).toMatchObject({ saved: 3_000_00 });
    expect(snapshot(old)).toEqual(snapshot(fresh));
  });
});

describe('Kein Klartext auf dem Server', () => {
  const SECRETS = ['guest', 'wedding', 'category', 'task', 'setting:', 'tpl:', 'venue', 'Nguy', 'Haushalt', 'Geheime', '2028-03-04', 'Kategorie Eins', 'updatedAt', 'deleted'];

  /** Welche der Begriffe in Kennung oder Daten lesbar sind – roh oder nach Base64-Dekodierung. */
  function readable(rows: { sid: string; data: string }[]): string[] {
    const haystack = rows
      .map(({ sid, data }) => `${sid} ${data} ${Buffer.from(data, 'base64').toString('latin1')} ${Buffer.from(data, 'base64').toString('utf8')}`)
      .join('\n');
    return SECRETS.filter((secret) => haystack.includes(secret));
  }

  it('speichert weder Inhalte noch Typnamen noch feste Kennungen lesbar', async () => {
    const a = await device('a');
    at(a);
    await a.store.create('guest', { ...guest('Mẫu Nguyễn Ắng'), household: 'Haushalt Süd', note: 'Geheime Notiz' });
    await a.store.create('wedding', { date: '2028-03-04' }, 'setting:wedding');
    await a.store.create('category', { name: 'Kategorie Eins', order: 1 });
    await a.store.createIfAbsent([{ id: templateTaskId('venue'), type: 'task', data: { title: '', tpl: 'venue', done: false, note: '' } }]);
    await pass(a);
    const rows = [...server.rooms.get(pairing.roomId)!.entries()];
    expect(rows).toHaveLength(4);
    expect(readable(rows.map(([sid, row]) => ({ sid, data: row.data })))).toEqual([]);
    // Gegenprobe: Dieselbe Suche findet die Texte im entschlüsselten Bestand.
    expect(JSON.stringify(await decryptServer())).toContain('Geheime Notiz');
  });

  it('Gegenprobe: ein unverschlüsselter Umschlag fällt der Suche auf', () => {
    const record = { id: 'setting:wedding', type: 'wedding', updatedAt: 5, deleted: false, date: '2028-03-04' };
    // Gleicher Aufbau wie ein echter Umschlag (Versionsbyte, 12 Byte Nonce), aber der Inhalt steht offen da.
    const open = Buffer.concat([Buffer.from([1]), Buffer.alloc(12), Buffer.from(JSON.stringify({ v: 1, r: record }))]);
    expect(readable([{ sid: 'lkqqsXjPPY2T4EdTpdppri', data: open.toString('base64') }])).toEqual(
      ['wedding', 'setting:', '2028-03-04', 'updatedAt', 'deleted'],
    );
    // Auch eine lesbare Kennung allein reicht.
    expect(readable([{ sid: 'tpl:task:venue', data: '' }])).toEqual(['task', 'tpl:', 'venue']);
  });
});

describe('Zufällige Abläufe laufen immer zusammen', () => {
  /** Fester Startwert, damit ein Fehlschlag wiederholbar ist. */
  function random(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    it(`Startwert ${seed}`, async () => {
      const next = random(seed);
      const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
      const devices = [
        await device('a'),
        await device('b', { skew: Math.round((next() - 0.5) * 6 * HOUR) }),
        await device('c', { skew: Math.round((next() - 0.5) * 20 * 60 * 1000) }),
      ];
      server.pageSize = 2 + Math.floor(next() * 9);
      const ids: string[] = [];

      for (let step = 0; step < 160; step += 1) {
        // Meist vergeht Zeit; manchmal geschehen zwei Dinge in derselben Millisekunde.
        if (next() < 0.8) tick(1 + Math.floor(next() * 5000));
        const dev = pick(devices);
        at(dev);
        const roll = next();
        if (roll < 0.22 || ids.length === 0) {
          ids.push((await dev.store.create('guest', guest(`Gast ${step}`))).id);
        } else if (roll < 0.5) {
          await dev.store.update('guest', pick(ids), { note: `Schritt ${step} von ${dev.name}`, companions: step % 5 });
        } else if (roll < 0.58) {
          await dev.store.remove(pick(ids));
        } else if (roll < 0.62) {
          // Feste Kennung von mehreren Geräten: Einzelstück.
          await dev.store.create('wedding', { date: `2028-0${1 + (step % 9)}-15` }, 'setting:wedding');
        } else if (roll < 0.66) {
          await restart(dev);
        } else if (roll < 0.7) {
          dev.skew += Math.round((next() - 0.5) * 2 * HOUR);
        } else {
          // Abgleich, manchmal mit Ausfall vor oder nach der Verarbeitung.
          const failAt = next() < 0.3 ? 1 + Math.floor(next() * 4) : 0;
          const mode = next() < 0.5 ? 'before' : 'after';
          let calls = 0;
          server.fault = () => ((calls += 1) === failAt ? mode : 'none');
          await pass(dev).catch(() => undefined);
          server.fault = () => 'none';
        }
      }

      server.fault = () => 'none';
      await settle(devices);
      const [first, ...others] = devices.map(snapshot);
      for (const other of others) expect(other).toEqual(first);
      for (const dev of devices) expect(dev.store.pendingCount, dev.name).toBe(0);
      expect(await decryptServer()).toEqual(first);
    });
  }
});
