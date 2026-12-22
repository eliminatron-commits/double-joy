import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { Store } from '../../src/lib/db/store.svelte';
import { BackupError, backupFile, createBackup, parseBackup } from '../../src/lib/export/json';
import { ESTIMATE_ID, paperId, SAVINGS_ID, seatId } from '../../src/lib/model/ids';
import type { MigrationSteps, StoredRecord } from '../../src/lib/model/migrations';
import { RECORD_TYPES, SCHEMA_VERSION, type AnyRecord } from '../../src/lib/model/types';
import { isValidRecord } from '../../src/lib/model/validate';

let n = 0;
async function openStore(): Promise<Store> {
  n += 1;
  const store = new Store();
  await store.init({ dbName: `backup-${n}` });
  return store;
}

/** Legt von jedem Datensatztyp mindestens einen Eintrag an. */
async function fill(store: Store): Promise<void> {
  await store.create('wedding', { date: '2028-02-05' }, 'setting:wedding');
  await store.create('rate', { manual: 27_000 }, 'setting:rate');
  // Profile gibt es nur noch als Altlast (Löschmarke), der Typ bleibt aber bekannt.
  const profile = await store.create('profile', { name: 'Profil Eins' }, 'profile:a');
  await store.remove(profile.id);
  const category = await store.create('category', { name: 'Kategorie Ắ', order: 1 });
  await store.create('task', { title: 'Aufgabe', due: { offsetDays: -90 }, categoryId: category.id, done: false, note: 'Notiz ễ' });
  const vendor = await store.create('vendor', { name: 'Saal Süd', categoryId: category.id, phone: '+84 000', zalo: '', email: '', address: 'Musterweg 1', status: 'booked', notes: '', rating: 4 });
  await store.create('offer', { vendorId: vendor.id, title: 'Paket', price: 81_000_000, currency: 'VND', values: [{ label: 'Kapazität', value: '30 Tische' }], note: '' });
  const item = await store.create('budgetItem', { title: 'Saal', plan: 200_000, currency: 'EUR', note: '', vendorId: vendor.id });
  await store.create('payment', { budgetItemId: item.id, amount: 13_000_000, currency: 'VND', date: '2027-06-01', kind: 'deposit', fixedRate: 26_000 });
  const guest = await store.create('guest', { name: 'Mẫu Ắng', side: 'bride', household: 'Haus Eins', status: 'yes', companions: 2, note: '', fromGermany: true, arrival: '2028-02-01', departure: '2028-02-10', lodging: 'Hotel Muster' });
  await store.create('gift', { guestId: guest.id, amount: 2_000_000, currency: 'VND', note: '' });
  const table = await store.create('table', { name: 'Tisch 1', seats: 10, order: 1 });
  await store.create('seat', { guestId: guest.id, tableId: table.id }, seatId(guest.id));
  await store.create('event', { title: 'Empfang', on: { offsetDays: 0 }, start: '10:30', end: '12:00', place: 'Saal Süd', dress: '', note: '' });
  const list = await store.create('list', { name: 'Koffer', order: 1 });
  await store.create('listItem', { listId: list.id, title: 'Reisepass', done: false, order: 1 });
  await store.create('estimate', { total: 150, split: { bride: 90, groom: 50, both: 10 } }, ESTIMATE_ID);
  await store.create('savings', { saved: 500_000, monthly: 50_000, currency: 'EUR', asOf: '2027-01-01', counted: ['zahlung-1'] }, SAVINGS_ID);
  await store.create('paper', { tpl: 'single', title: '', steps: ['obtained'], note: 'Bestellt', day: '2027-01-02' }, paperId('single'));
  const gone = await store.create('guest', { name: 'Gast Weg', side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false });
  await store.remove(gone.id);
}

const byId = (records: AnyRecord[]) => [...records].sort((a, b) => a.id.localeCompare(b.id));

describe('Sicherung', () => {
  it('enthält jeden Datensatztyp, Löschmarken, Schema-Version und Datum – aber keine Gerätewerte', async () => {
    const store = await openStore();
    await fill(store);
    await store.setMeta('pairing', { code: 'GEHEIMER-CODE-0000' });
    await store.setMeta('cursor', 99);
    const backup = createBackup(store.everything());

    expect(backup.format).toBe('double-joy-backup');
    expect(backup.schemaVersion).toBe(SCHEMA_VERSION);
    expect(Number.isNaN(Date.parse(backup.exportedAt))).toBe(false);
    expect(new Set(backup.records.map((record) => record.type))).toEqual(new Set(RECORD_TYPES));
    expect(backup.records.filter((record) => record.deleted)).toHaveLength(2); // Gast und Profil

    const text = JSON.stringify(backup);
    expect(text).not.toContain('GEHEIMER-CODE');
    expect(text).not.toContain('a'.repeat(64));
    expect(text).not.toContain('cursor');
  });

  it('Export → Daten leeren → Import ergibt den identischen Stand', async () => {
    const source = await openStore();
    await fill(source);
    const before = byId(source.everything());
    const file = backupFile(createBackup(source.everything()));
    expect(file.name).toMatch(/^double-joy-\d{4}-\d{2}-\d{2}\.json$/);
    expect(file.type).toBe('application/json');

    // Ein leeres Gerät (wie nach dem Leeren der Daten oder einer Neuinstallation).
    const target = await openStore();
    expect(target.everything()).toEqual([]);
    await target.restore(parseBackup(await file.text()), 'keepStamps');
    expect(byId(target.everything())).toEqual(before);

    // Auch nach erneutem Öffnen der Datenbank.
    target.close();
    const reopened = new Store();
    await reopened.init({ dbName: `backup-${n}` });
    expect(byId(reopened.everything())).toEqual(before);
  });

  it('ersetzt beim Einspielen den vorhandenen Stand', async () => {
    const store = await openStore();
    await fill(store);
    const backup = JSON.stringify(createBackup(store.everything()));
    const extra = await store.create('task', { title: 'nach der Sicherung', done: false, note: '' });
    const guest = store.list('guest')[0]!;
    await store.update('guest', guest.id, { status: 'no' });

    await store.restore(parseBackup(backup), 'keepStamps');
    expect(store.get('task', extra.id)).toBeUndefined();
    expect(store.get('guest', guest.id)!.status).toBe('yes');
  });

  it('lehnt fremde, beschädigte und zu neue Dateien ab', () => {
    const problem = (text: string) => {
      try {
        parseBackup(text);
        return 'kein Fehler';
      } catch (error) {
        return error instanceof BackupError ? error.problem : `anderer Fehler: ${String(error)}`;
      }
    };
    const valid = { id: 'g', type: 'guest', updatedAt: 5, deleted: false, name: 'Gast', side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false };
    const wrap = (records: unknown[], schemaVersion = SCHEMA_VERSION) => JSON.stringify({ format: 'double-joy-backup', schemaVersion, exportedAt: '2027-01-01T00:00:00Z', records });

    expect(problem('kein json')).toBe('not-json');
    expect(problem('{"irgendwas":1}')).toBe('wrong-format');
    expect(problem('null')).toBe('wrong-format');
    expect(problem(wrap([valid], SCHEMA_VERSION + 1))).toBe('newer');
    expect(problem(wrap([{ ...valid, status: 'vielleicht' }]))).toBe('invalid-record');
    expect(problem(wrap([{ ...valid, companions: -1 }]))).toBe('invalid-record');
    expect(problem(wrap([{ ...valid, type: 'unbekannt' }]))).toBe('invalid-record');
    expect(problem(wrap([{ ...valid, updatedAt: 'gestern' }]))).toBe('invalid-record');
    expect(problem(wrap([valid, valid]))).toBe('invalid-record'); // doppelte Kennung
    // Werte, an denen Auswertungen oder der Abgleich später scheitern würden.
    const task = { id: 't', type: 'task', updatedAt: 5, deleted: false, title: 'Aufgabe', done: false, note: '' };
    expect(problem(wrap([task]))).toBe('kein Fehler');
    expect(problem(wrap([{ ...task, due: null }]))).toBe('invalid-record');
    expect(problem(wrap([{ ...task, due: { offsetDays: 10_000_000_000 } }]))).toBe('invalid-record');
    expect(problem(wrap([{ ...task, due: { date: '2027-02-30' } }]))).toBe('invalid-record');
    expect(problem(wrap([{ ...valid, arrival: null }]))).toBe('invalid-record');
    expect(problem(wrap([{ ...valid, updatedAt: 1_700_000_000_000.5 }]))).toBe('invalid-record');
    expect(problem(wrap([{ ...valid, updatedAt: 2 ** 60 }]))).toBe('invalid-record');
    expect(problem(wrap(['text']))).toBe('invalid-record');
    expect(problem(wrap([valid]))).toBe('kein Fehler');
  });

  it('hebt eine Sicherung aus einer älteren Schema-Version', () => {
    const steps: MigrationSteps = {
      1: (record) => {
        if (record.type !== 'guest') return record;
        const { plusOnes, ...rest } = record;
        return { ...rest, companions: plusOnes ?? 0 } as StoredRecord;
      },
    };
    const old = { id: 'g', type: 'guest', updatedAt: 5, deleted: false, name: 'Gast', side: 'both', household: '', status: 'open', plusOnes: 2, note: '', fromGermany: false };
    const text = JSON.stringify({ format: 'double-joy-backup', schemaVersion: 1, exportedAt: '2027-01-01T00:00:00Z', records: [old] });
    const [migrated] = parseBackup(text, 2, steps);
    expect(migrated).toMatchObject({ id: 'g', companions: 2, updatedAt: 5 });
    expect(migrated).not.toHaveProperty('plusOnes');
  });

  it('spielt eine Sicherung aus Schema-Version 1 mit den echten Schritten ein', async () => {
    const task = { id: 't', type: 'task', updatedAt: 5, deleted: false, title: 'Aufgabe', assignee: 'a', done: false, note: '' };
    const profile = { id: 'profile:a', type: 'profile', updatedAt: 7, deleted: false, name: 'Profil Eins' };
    const text = JSON.stringify({ format: 'double-joy-backup', schemaVersion: 1, exportedAt: '2027-01-01T00:00:00Z', records: [task, profile] });

    const records = parseBackup(text);
    const store = await openStore();
    await store.restore(records, 'keepStamps');

    const { assignee: _assignee, ...taskNow } = task;
    expect(store.get('task', 't')).toEqual(taskNow);
    expect(store.peek('profile:a')).toEqual({ id: 'profile:a', type: 'profile', updatedAt: 7, deleted: true });
    expect(store.list('profile')).toEqual([]);
  });
});

describe('Prüfung einzelner Datensätze', () => {
  it('lässt Löschmarken ohne Inhalte gelten', () => {
    expect(isValidRecord({ id: 'x', type: 'vendor', updatedAt: 3, deleted: true })).toBe(true);
  });

  it('verlangt die Felder des Typs', () => {
    expect(isValidRecord({ id: 'x', type: 'payment', updatedAt: 3, deleted: false, budgetItemId: 'b', amount: 100, currency: 'EUR', date: '2027-01-31', kind: 'rest' })).toBe(true);
    expect(isValidRecord({ id: 'x', type: 'payment', updatedAt: 3, deleted: false, budgetItemId: 'b', amount: 100.5, currency: 'EUR', date: '2027-01-31', kind: 'rest' })).toBe(false);
    expect(isValidRecord({ id: 'x', type: 'payment', updatedAt: 3, deleted: false, budgetItemId: 'b', amount: 100, currency: 'USD', date: '2027-01-31', kind: 'rest' })).toBe(false);
    expect(isValidRecord({ id: 'x', type: 'payment', updatedAt: 3, deleted: false, budgetItemId: 'b', amount: 100, currency: 'EUR', date: '2027-02-31', kind: 'rest' })).toBe(false);
    expect(isValidRecord({ id: '', type: 'profile', updatedAt: 3, deleted: false, name: 'x' })).toBe(false);
    expect(isValidRecord({ id: 'x', type: 'wedding', updatedAt: 3, deleted: false, replyBy: '2028-01-31' })).toBe(true);
    expect(isValidRecord({ id: 'x', type: 'wedding', updatedAt: 3, deleted: false, replyBy: 'bald' })).toBe(false);
    expect(isValidRecord({ id: 'x', type: 'wedding', updatedAt: 3, deleted: false, budget: { amount: 100, currency: 'EUR' } })).toBe(true);
    expect(isValidRecord({ id: 'x', type: 'wedding', updatedAt: 3, deleted: false, budget: { amount: 100 } })).toBe(false);
  });
});
