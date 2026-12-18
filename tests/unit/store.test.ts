import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Database } from '../../src/lib/db/idb';
import { Store } from '../../src/lib/db/store.svelte';
import { seatId } from '../../src/lib/model/ids';
import type { MigrationSteps, StoredRecord } from '../../src/lib/model/migrations';
import { SCHEMA_VERSION, type GuestRecord } from '../../src/lib/model/types';

let counter = 0;
let dbName = '';

beforeEach(() => {
  counter += 1;
  dbName = `store-test-${counter}`;
});

const guest = (name: string) =>
  ({ name, side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false }) as const;

async function openStore(options: { schemaVersion?: number; migrations?: MigrationSteps } = {}): Promise<Store> {
  const store = new Store();
  await store.init({ dbName, ...options });
  return store;
}

async function rawOutbox(): Promise<string[]> {
  const db = await openDB(dbName);
  const keys = (await db.getAllKeys('outbox')) as string[];
  db.close();
  return keys;
}

describe('Anlegen, Ändern, Löschen', () => {
  it('legt einen Datensatz an und reiht ihn ein', async () => {
    const store = await openStore();
    const created = await store.create('guest', guest('Gast Eins'));
    expect(created.type).toBe('guest');
    expect(created.deleted).toBe(false);
    expect(created.updatedAt).toBeGreaterThan(0);
    expect(store.list('guest')).toEqual([created]);
    expect(store.pendingCount).toBe(1);
    expect(await rawOutbox()).toEqual([created.id]);
  });

  it('ändert Felder, behält unbekannte Felder und stempelt streng aufsteigend', async () => {
    const store = await openStore();
    const created = await store.create('guest', { ...guest('Gast Eins'), futureField: 'bleibt' } as never);
    const updated = await store.update('guest', created.id, { status: 'yes', companions: 2 });
    expect(updated).toMatchObject({ name: 'Gast Eins', status: 'yes', companions: 2, futureField: 'bleibt' });
    expect(updated!.updatedAt).toBeGreaterThan(created.updatedAt);
    const again = await store.update('guest', created.id, { note: 'x' });
    expect(again!.updatedAt).toBeGreaterThan(updated!.updatedAt);
  });

  it('hält je Datensatz höchstens einen Warteschlangen-Eintrag', async () => {
    const store = await openStore();
    const created = await store.create('guest', guest('Gast Eins'));
    await store.update('guest', created.id, { note: 'a' });
    await store.update('guest', created.id, { note: 'b' });
    expect(await rawOutbox()).toEqual([created.id]);
    expect(store.pendingCount).toBe(1);
  });

  it('löscht mit Löschmarke statt zu entfernen', async () => {
    const store = await openStore();
    const created = await store.create('guest', guest('Gast Eins'));
    await store.remove(created.id);
    expect(store.list('guest')).toEqual([]);
    expect(store.get('guest', created.id)).toBeUndefined();
    const tombstone = store.peek(created.id)!;
    expect(tombstone.updatedAt).toBeGreaterThan(created.updatedAt);
    // Die Löschmarke trägt nur die Verwaltungsfelder, keine Inhalte.
    expect(tombstone).toEqual({ id: created.id, type: 'guest', updatedAt: tombstone.updatedAt, deleted: true });
    expect(store.everything()).toHaveLength(1);
  });

  it('ändert gelöschte oder unbekannte Datensätze nicht', async () => {
    const store = await openStore();
    const created = await store.create('guest', guest('Gast Eins'));
    await store.remove(created.id);
    expect(await store.update('guest', created.id, { note: 'x' })).toBeUndefined();
    expect(await store.update('guest', 'gibt-es-nicht', { note: 'x' })).toBeUndefined();
  });

  it('legt Einzelstücke mit fester Kennung nie doppelt an, auch nicht nach dem Löschen', async () => {
    const store = await openStore();
    const id = seatId('g1');
    await store.create('seat', { guestId: 'g1', tableId: 't1' }, id);
    await store.create('seat', { guestId: 'g1', tableId: 't2' }, id);
    expect(store.list('seat')).toHaveLength(1);
    expect(store.get('seat', id)!.tableId).toBe('t2');
    await store.remove(id);
    const deletedAt = store.peek(id)!.updatedAt;
    const revived = await store.create('seat', { guestId: 'g1', tableId: 't3' }, id);
    expect(store.list('seat')).toEqual([revived]);
    expect(revived.updatedAt).toBeGreaterThan(deletedAt);
    expect(revived).toEqual({ id, type: 'seat', updatedAt: revived.updatedAt, deleted: false, guestId: 'g1', tableId: 't3' });
  });

  it('normalisiert Texte nach NFC', async () => {
    const store = await openStore();
    const nfd = 'Mẫu Ắng'.normalize('NFD');
    const created = await store.create('guest', guest(nfd));
    expect(created.name).toBe('Mẫu Ắng'.normalize('NFC'));
    expect(created.name).not.toBe(nfd);
  });
});

describe('Dauerhaftigkeit', () => {
  it('lädt Datensätze, Warteschlange und Meta nach dem erneuten Öffnen', async () => {
    const first = await openStore();
    const a = await first.create('guest', guest('Gast Eins'));
    const b = await first.create('guest', guest('Gast Zwei'));
    await first.remove(b.id);
    await first.setMeta('locale', 'vi');
    await first.setMeta('cursor', 42);
    first.close();

    const second = await openStore();
    expect(second.list('guest').map((g) => g.id)).toEqual([a.id]);
    expect(second.peek(b.id)!.deleted).toBe(true);
    expect(second.pendingCount).toBe(2);
    expect(second.meta.locale).toBe('vi');
    expect(second.meta.cursor).toBe(42);
    expect(second.meta.schemaVersion).toBe(SCHEMA_VERSION);
  });

  it('schreibt weiter, nachdem die Verbindung geschlossen wurde', async () => {
    const store = await openStore();
    await store.create('guest', guest('Gast Eins'));
    store.close(); // wie ein Verbindungsverlust im Hintergrund
    const later = await store.create('guest', guest('Gast Zwei'));
    store.close();
    const reopened = await openStore();
    expect(reopened.list('guest').map((g) => g.name).sort()).toEqual(['Gast Eins', 'Gast Zwei']);
    expect(reopened.peek(later.id)).toBeDefined();
  });

  it('entfernt Meta-Werte', async () => {
    const store = await openStore();
    await store.setMeta('cursor', 7);
    await store.setMeta('cursor', undefined);
    store.close();
    expect((await openStore()).meta.cursor).toBeUndefined();
  });
});

describe('Migration beim Start', () => {
  const steps: MigrationSteps = {
    1: (record) => {
      if (record.type !== 'guest') return record;
      const { plusOnes, ...rest } = record;
      return { ...rest, companions: plusOnes ?? 0 } as StoredRecord;
    },
  };

  it('hebt vorhandene Daten von Schema 1 auf 2, ohne Zeitstempel oder Warteschlange zu ändern', async () => {
    const v1 = await openStore({ schemaVersion: 1 });
    const created = await v1.create('guest', { ...guest('Gast Eins'), plusOnes: 3, companions: undefined } as never);
    const task = await v1.create('task', { title: 'Aufgabe', done: false, note: '' });
    await v1.acknowledge([{ id: task.id, updatedAt: task.updatedAt }]);
    v1.close();

    const v2 = await openStore({ schemaVersion: 2, migrations: steps });
    const migrated = v2.get('guest', created.id) as GuestRecord & { plusOnes?: number };
    expect(migrated.companions).toBe(3);
    expect(migrated.plusOnes).toBeUndefined();
    expect(migrated.updatedAt).toBe(created.updatedAt);
    expect(v2.get('task', task.id)).toEqual(task);
    expect(v2.meta.schemaVersion).toBe(2);
    expect(v2.pendingCount).toBe(1);
    v2.close();

    // Ein zweiter Start migriert nicht erneut.
    const again = await openStore({ schemaVersion: 2, migrations: steps });
    expect((again.get('guest', created.id) as GuestRecord).companions).toBe(3);
  });

  it('hebt mit den echten Schritten eine Datenbank von Schema 1 auf 2: „zuständig“ fällt weg, Zeitstempel und Warteschlange bleiben', async () => {
    const v1 = await openStore({ schemaVersion: 1 });
    // So hat die App in Version 1 geschrieben: Aufgabe mit Feld `assignee`.
    const old = await v1.create('task', { title: 'Aufgabe', assignee: 'a', done: false, note: 'Notiz' } as never);
    await v1.acknowledge([{ id: old.id, updatedAt: old.updatedAt }]);
    v1.close();

    const current = await openStore({ schemaVersion: 2 });
    const migrated = current.get('task', old.id)!;
    expect(migrated).not.toHaveProperty('assignee');
    const { assignee: _assignee, ...expected } = old as typeof old & { assignee: string };
    expect(migrated).toEqual(expected);
    expect(migrated.updatedAt).toBe(old.updatedAt);
    expect(current.meta.schemaVersion).toBe(2);
    expect(current.pendingCount).toBe(0);
    expect(await rawOutbox()).toEqual([]);
  });

  it('rührt eine Datenbank aus einer neueren App nicht an', async () => {
    const v2 = await openStore({ schemaVersion: 2 });
    await v2.create('guest', guest('Gast Eins'));
    v2.close();
    const old = await openStore({ schemaVersion: 1 });
    expect(old.needsUpdate).toBe(true);
    expect(old.ready).toBe(false);
    expect(old.list('guest')).toEqual([]);
  });
});

describe('Schnittstelle für den Abgleich', () => {
  it('übernimmt fremde Datensätze ohne Warteschlange', async () => {
    const store = await openStore();
    await store.applyRemote([
      { id: 'r1', type: 'guest', updatedAt: 1000, deleted: false, ...guest('Gast Fern') } as GuestRecord,
    ]);
    expect(store.list('guest')).toHaveLength(1);
    expect(store.pendingCount).toBe(0);
    expect(await rawOutbox()).toEqual([]);
  });

  it('stempelt lokale Änderungen später als die bekannte fremde Version', async () => {
    const store = await openStore();
    const future = Date.now() + 60_000; // Uhr des anderen Geräts geht vor
    await store.applyRemote([
      { id: 'r1', type: 'guest', updatedAt: future, deleted: false, ...guest('Gast Fern') } as GuestRecord,
    ]);
    const updated = await store.update('guest', 'r1', { note: 'lokal' });
    expect(updated!.updatedAt).toBe(future + 1);
  });

  it('bestätigt nur, was seit dem Senden unverändert ist', async () => {
    const store = await openStore();
    const a = await store.create('guest', guest('Gast Eins'));
    const b = await store.create('guest', guest('Gast Zwei'));
    const sent = store.pendingRecords().map(({ id, updatedAt }) => ({ id, updatedAt }));
    await store.update('guest', b.id, { note: 'während des Sendens geändert' });
    await store.acknowledge(sent);
    expect(store.isPending(a.id)).toBe(false);
    expect(store.isPending(b.id)).toBe(true);
    expect(await rawOutbox()).toEqual([b.id]);
  });

  it('reiht den gesamten Bestand samt Löschmarken ein und setzt die Marke zurück', async () => {
    const store = await openStore();
    const a = await store.create('guest', guest('Gast Eins'));
    const b = await store.create('guest', guest('Gast Zwei'));
    await store.remove(b.id);
    await store.acknowledge(store.pendingRecords());
    await store.setCursor(77);
    expect(store.pendingCount).toBe(0);
    await store.enqueueAll();
    expect(store.pendingCount).toBe(2);
    expect(store.pendingRecords().map((r) => r.id).sort()).toEqual([a.id, b.id].sort());
    expect(store.meta.cursor).toBe(0);
  });

  it('meldet Änderungen mit ihrer Herkunft', async () => {
    const store = await openStore();
    const seen: string[] = [];
    const off = store.onChange((source) => seen.push(source));
    const a = await store.create('guest', guest('Gast Eins'));
    await store.applyRemote([{ ...a, updatedAt: a.updatedAt + 5, note: 'fern' }]);
    off();
    await store.remove(a.id);
    expect(seen).toEqual(['local', 'remote']);
  });

  it('stellt auf einem gekoppelten Gerät so wieder her, dass die Sicherung überall gewinnt', async () => {
    const store = await openStore();
    const keep = await store.create('guest', guest('Gast Eins'));
    const drop = await store.create('guest', guest('Gast Zwei'));
    const wedding = await store.create('wedding', { date: '2028-02-05' }, 'setting:wedding');
    await store.acknowledge(store.pendingRecords());
    const backup: GuestRecord[] = [
      { ...keep, name: 'Gast Eins (alt)', updatedAt: 1 },
      { id: 'neu', type: 'guest', updatedAt: 1, deleted: false, ...guest('Gast Drei') },
    ];
    await store.restore(backup, 'restamp');
    expect(store.list('guest').map((g) => g.name).sort()).toEqual(['Gast Drei', 'Gast Eins (alt)']);
    expect(store.peek(drop.id)!.deleted).toBe(true);
    expect(store.peek(keep.id)!.updatedAt).toBeGreaterThan(keep.updatedAt);
    expect(store.peek('neu')!.updatedAt).toBeGreaterThan(1);
    // Einstellungen (Hochzeitstag, Kurs) bleiben, auch wenn die Sicherung sie nicht enthält.
    expect(store.get('wedding', 'setting:wedding')).toEqual(wedding);
    expect(store.pendingCount).toBe(3);
  });

  it('behält auf einem nicht gekoppelten Gerät die Zeitstempel der Sicherung', async () => {
    const store = await openStore();
    const keep = await store.create('guest', guest('Gast Eins'));
    const drop = await store.create('guest', guest('Gast Zwei'));
    const backup: GuestRecord[] = [
      { ...keep, name: 'Gast Eins (alt)', updatedAt: 500 },
      { id: 'neu', type: 'guest', updatedAt: 700, deleted: false, ...guest('Gast Drei') },
      { id: 'weg', type: 'guest', updatedAt: 800, deleted: true } as GuestRecord,
    ];
    await store.restore(backup, 'keepStamps');
    expect(store.peek(keep.id)).toEqual(backup[0]);
    expect(store.peek('neu')).toEqual(backup[1]);
    expect(store.peek('weg')).toEqual(backup[2]);
    expect(store.peek(drop.id)!.deleted).toBe(true);
    expect(store.list('guest')).toHaveLength(2);
  });
});

describe('Übernehmen empfangener Datensätze', () => {
  const remote = (id: string, updatedAt: number, name: string): GuestRecord => ({
    id,
    type: 'guest',
    updatedAt,
    deleted: false,
    ...guest(name),
  });

  it('übernimmt Neueres und verwirft einen wartenden älteren lokalen Stand', async () => {
    const store = await openStore();
    const local = await store.create('guest', guest('lokal'));
    const result = await store.applyRemote([remote(local.id, local.updatedAt + 10, 'fern')]);
    expect(result).toEqual({ applied: 1, restamped: 0, requeued: 0, kept: 0 });
    expect(store.get('guest', local.id)!.name).toBe('fern');
    expect(store.isPending(local.id)).toBe(false);
    expect(await rawOutbox()).toEqual([]);
  });

  it('stempelt einen wartenden, gleich alten lokalen Stand höher, damit er gewinnt', async () => {
    const store = await openStore();
    const local = await store.create('guest', guest('lokal'));
    const result = await store.applyRemote([remote(local.id, local.updatedAt, 'fern')]);
    expect(result).toEqual({ applied: 0, restamped: 1, requeued: 0, kept: 0 });
    const now = store.get('guest', local.id)!;
    expect(now.name).toBe('lokal');
    expect(now.updatedAt).toBe(local.updatedAt + 1);
    expect(store.isPending(local.id)).toBe(true);
  });

  it('übernimmt einen gleich alten Stand, wenn lokal nichts wartet', async () => {
    const store = await openStore();
    const local = await store.create('guest', guest('lokal'));
    await store.acknowledge([local]);
    const result = await store.applyRemote([remote(local.id, local.updatedAt, 'fern')]);
    expect(result.applied).toBe(1);
    expect(store.get('guest', local.id)!.name).toBe('fern');
  });

  it('behält einen neueren lokalen Stand und reiht ihn erneut ein, wenn er nicht wartet', async () => {
    const store = await openStore();
    const local = await store.create('guest', guest('lokal'));
    await store.acknowledge([local]);
    const result = await store.applyRemote([remote(local.id, local.updatedAt - 5, 'fern')]);
    expect(result).toEqual({ applied: 0, restamped: 0, requeued: 1, kept: 0 });
    expect(store.get('guest', local.id)!.name).toBe('lokal');
    expect(store.isPending(local.id)).toBe(true);

    const again = await store.applyRemote([remote(local.id, local.updatedAt - 5, 'fern')]);
    expect(again.kept).toBe(1);
  });

  it('schreibt Datensätze und Marke gemeinsam fest', async () => {
    const store = await openStore();
    await store.applyRemote([remote('r1', 1000, 'fern')], 12);
    store.close();
    const reopened = await openStore();
    expect(reopened.meta.cursor).toBe(12);
    expect(reopened.get('guest', 'r1')!.name).toBe('fern');
  });

  it('gibt wartenden Datensätzen auf Anweisung einen bestimmten Zeitstempel', async () => {
    const store = await openStore();
    const local = await store.create('guest', guest('lokal'));
    await store.restamp([{ id: local.id, updatedAt: 42 }]);
    expect(store.peek(local.id)!.updatedAt).toBe(42);
    expect(store.isPending(local.id)).toBe(true);
  });
});

describe('Vorlagen-Einträge', () => {
  const entries = [
    { id: 'tpl:task:a', type: 'task' as const, data: { title: '', tpl: 'a', done: false, note: '' } },
    { id: 'tpl:task:b', type: 'task' as const, data: { title: '', tpl: 'b', done: false, note: '' } },
  ];

  it('entstehen mit festem, niedrigem Zeitstempel', async () => {
    const store = await openStore();
    expect(await store.createIfAbsent(entries)).toBe(2);
    expect(store.list('task').map((task) => task.updatedAt)).toEqual([1, 1]);
    expect(store.pendingCount).toBe(2);
  });

  it('überschreiben nichts und holen Gelöschtes nicht zurück', async () => {
    const store = await openStore();
    await store.createIfAbsent(entries);
    await store.update('task', 'tpl:task:a', { done: true, title: 'eigener Titel' });
    await store.remove('tpl:task:b');
    expect(await store.createIfAbsent(entries)).toBe(0);
    expect(store.get('task', 'tpl:task:a')).toMatchObject({ done: true, title: 'eigener Titel' });
    expect(store.get('task', 'tpl:task:b')).toBeUndefined();
  });

  it('verlieren beim Abgleich gegen jede echte Änderung des anderen Geräts', async () => {
    const edited = await openStore();
    await edited.createIfAbsent(entries);
    const done = (await edited.update('task', 'tpl:task:a', { done: true }))!;

    // Das zweite Gerät lädt die Vorlage später und erhält danach den Stand des ersten.
    dbName = `${dbName}-b`;
    const late = await openStore();
    await late.createIfAbsent(entries);
    await late.applyRemote([done]);
    expect(late.get('task', 'tpl:task:a')!.done).toBe(true);
    // Umgekehrt ändert die frische Vorlage am ersten Gerät nichts: Der bearbeitete Eintrag bleibt,
    // der unberührte ist inhaltsgleich.
    const freshA = { ...late.get('task', 'tpl:task:b')!, id: 'tpl:task:a', tpl: 'a' };
    const result = await edited.applyRemote([freshA, late.get('task', 'tpl:task:b')!]);
    expect(result).toEqual({ applied: 0, restamped: 1, requeued: 0, kept: 1 });
    expect(edited.get('task', 'tpl:task:a')!.done).toBe(true);
    expect(edited.get('task', 'tpl:task:b')).toMatchObject({ tpl: 'b', done: false });
  });
});

describe('Scheitert das Schreiben', () => {
  it('steht der Eintrag auch nicht im Arbeitsspeicher, und ein zweiter Versuch legt ihn genau einmal an', async () => {
    const store = await openStore();
    const kept = await store.create('guest', guest('Gast Eins'));
    const failing = vi.spyOn(Database.prototype, 'run').mockRejectedValueOnce(new Error('Speicher voll'));

    await expect(store.create('guest', guest('Gast Zwei'))).rejects.toThrow('Speicher voll');
    expect(store.failed).toBe(true);
    expect(store.list('guest')).toEqual([kept]);
    expect(store.pendingCount).toBe(1);

    // Auch eine Änderung und eine Löschung nehmen ihren alten Stand wieder ein.
    failing.mockRejectedValueOnce(new Error('Speicher voll'));
    await expect(store.update('guest', kept.id, { note: 'geht verloren' })).rejects.toThrow();
    expect(store.get('guest', kept.id)).toEqual(kept);
    failing.mockRejectedValueOnce(new Error('Speicher voll'));
    await expect(store.remove(kept.id)).rejects.toThrow();
    expect(store.get('guest', kept.id)).toEqual(kept);

    failing.mockRestore();
    await store.create('guest', guest('Gast Zwei'));
    expect(store.list('guest').map((entry) => entry.name).sort()).toEqual(['Gast Eins', 'Gast Zwei']);
    expect(store.pendingCount).toBe(2);
    expect(await rawOutbox()).toHaveLength(2);
  });

  it('bleibt eine spätere, gespeicherte Änderung eingereiht, und eine spätere Marke bleibt stehen', async () => {
    const store = await openStore();
    const mine = await store.create('guest', guest('Gast Eins'));
    await store.acknowledge([{ id: mine.id, updatedAt: mine.updatedAt }]);
    await store.setMeta('cursor', 5);
    expect(store.isPending(mine.id)).toBe(false);

    const real = Database.prototype.run;
    const hold = (): { release: () => void; run: ReturnType<typeof vi.spyOn> } => {
      let release!: () => void;
      const held = new Promise<void>((resolve) => (release = resolve));
      const run = vi.spyOn(Database.prototype, 'run').mockImplementationOnce(async () => {
        await held;
        throw new Error('Speicher voll');
      });
      return { release, run };
    };

    // Zwei eigene Änderungen überschneiden sich: Die erste scheitert, die zweite ist gespeichert.
    let step = hold();
    const first = store.update('guest', mine.id, { note: 'erste' });
    step.run.mockImplementation(real);
    const second = await store.update('guest', mine.id, { companions: 2 });
    step.release();
    await expect(first).rejects.toThrow('Speicher voll');
    expect(store.get('guest', mine.id)).toEqual(second);
    expect(store.isPending(mine.id)).toBe(true);

    // Eine Seite scheitert, nachdem eine spätere Marke gespeichert ist.
    step = hold();
    const page = store.applyRemote([], 9);
    step.run.mockImplementation(real);
    await store.setCursor(12);
    step.release();
    await expect(page).rejects.toThrow('Speicher voll');
    expect(store.meta.cursor).toBe(12);

    step.run.mockRestore();
    const reopened = await openStore();
    expect(reopened.isPending(mine.id)).toBe(true);
    expect(reopened.meta.cursor).toBe(12);
  });

  it('bleibt eine spätere, gespeicherte Änderung desselben Eintrags stehen', async () => {
    const store = await openStore();
    const mine = await store.create('guest', guest('Gast Eins'));
    await store.acknowledge([{ id: mine.id, updatedAt: mine.updatedAt }]);
    await store.setMeta('cursor', 5);

    // Die Seite vom Server scheitert erst, nachdem die eigene Änderung gespeichert ist.
    const real = Database.prototype.run;
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const run = vi.spyOn(Database.prototype, 'run').mockImplementationOnce(async () => {
      await held;
      throw new Error('Speicher voll');
    });
    const remote = store.applyRemote([{ ...mine, updatedAt: mine.updatedAt + 1, note: 'vom Partner' }], 9);
    run.mockImplementation(real);
    const saved = await store.update('guest', mine.id, { companions: 2 });
    release();
    await expect(remote).rejects.toThrow('Speicher voll');

    expect(store.failed).toBe(true);
    // Im Arbeitsspeicher steht, was auch in der Datenbank steht: die eigene Änderung, eingereiht.
    expect(store.get('guest', mine.id)).toEqual(saved);
    expect(store.isPending(mine.id)).toBe(true);
    expect(store.meta.cursor).toBe(5);
    run.mockRestore();
    const reopened = await openStore();
    expect(reopened.get('guest', mine.id)).toEqual(saved);
    expect(reopened.isPending(mine.id)).toBe(true);
    expect(reopened.meta.cursor).toBe(5);
  });
});
