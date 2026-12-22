import { describe, expect, it } from 'vitest';
import schemaV1 from './fixtures/schema-v1.json';
import schemaV2 from './fixtures/schema-v2.json';
import schemaV3 from './fixtures/schema-v3.json';
import schemaV4 from './fixtures/schema-v4.json';
import schemaV5 from './fixtures/schema-v5.json';
import { addDays } from '../../src/lib/model/dates';
import { headcount } from '../../src/lib/model/headcount';
import {
  budgetIdForVendor,
  newId,
  seatId,
  templateCategoryId,
  templateTaskId,
} from '../../src/lib/model/ids';
import {
  MIGRATIONS,
  migrateRecord,
  NewerSchemaError,
  type MigrationSteps,
  type StoredRecord,
} from '../../src/lib/model/migrations';
import { listProgress } from '../../src/lib/model/lists';
import { openPayments } from '../../src/lib/model/instalments';
import {
  countGuests,
  offerTotal,
  seatingPlan,
  sumGifts,
  summarizeBudget,
} from '../../src/lib/model/selectors';
import { plannedBudget } from '../../src/lib/model/shares';
import { papersOf } from '../../src/lib/model/papers';
import { plannedTasks } from '../../src/lib/model/task-standing';
import { RECORD_TYPES, SCHEMA_VERSION, type RecordOf, type RecordType } from '../../src/lib/model/types';
import { isValidRecord } from '../../src/lib/model/validate';
import { PAPERS } from '../../src/lib/template/papers';

describe('Kennungen', () => {
  it('erzeugt eindeutige Zufallskennungen', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newId()));
    expect(ids.size).toBe(500);
  });

  it('leitet Einzelstücke stabil ab', () => {
    expect(seatId('g1')).toBe(seatId('g1'));
    expect(seatId('g1')).not.toBe(seatId('g2'));
    expect(budgetIdForVendor('v1')).toBe(budgetIdForVendor('v1'));
    expect(budgetIdForVendor('v1')).not.toBe(seatId('v1'));
    expect(templateTaskId('venue')).not.toBe(templateCategoryId('venue'));
  });
});

describe('Migration je Datensatz', () => {
  // Beispielschritte: 1→2 benennt ein Feld um, 2→3 ergänzt ein Feld mit Vorgabewert.
  const steps: MigrationSteps = {
    1: (record) => {
      if (record.type !== 'guest') return record;
      const { plusOnes, ...rest } = record;
      return { ...rest, companions: plusOnes ?? 0 } as StoredRecord;
    },
    2: (record) => (record.type === 'guest' ? { ...record, fromGermany: false } : record),
  };
  const old: StoredRecord = { id: 'g1', type: 'guest', updatedAt: 5, deleted: false, name: 'Gast Eins', plusOnes: 2 };

  it('hebt einen Datensatz über zwei Versionen', () => {
    expect(migrateRecord(old, 1, 3, steps)).toEqual({
      id: 'g1',
      type: 'guest',
      updatedAt: 5,
      deleted: false,
      name: 'Gast Eins',
      companions: 2,
      fromGermany: false,
    });
  });

  it('wendet nur die fehlenden Schritte an', () => {
    const v2: StoredRecord = { id: 'g2', type: 'guest', updatedAt: 1, deleted: false, companions: 1 };
    expect(migrateRecord(v2, 2, 3, steps)).toMatchObject({ companions: 1, fromGermany: false });
  });

  it('lässt aktuelle Datensätze unverändert', () => {
    const current: StoredRecord = { id: 't1', type: 'task', updatedAt: 1, deleted: false, title: 'A' };
    expect(migrateRecord(current, 3, 3, steps)).toBe(current);
  });

  it('weist Datensätze aus einer neueren App ab', () => {
    expect(() => migrateRecord(old, 4, 3, steps)).toThrow(NewerSchemaError);
  });
});

describe('Fixture je veröffentlichter Schema-Version', () => {
  const records = schemaV1.records as StoredRecord[];
  const migrated = records.map((record) => migrateRecord(record, schemaV1.schemaVersion, SCHEMA_VERSION, MIGRATIONS));

  // Diese Typen kamen erst später dazu.
  const NEW_IN_V3 = ['event', 'list', 'listItem'];
  const NEW_IN_V5 = ['estimate', 'savings'];
  const NEW_IN_V6 = ['paper'];
  const BEFORE_V6 = RECORD_TYPES.filter((type) => !NEW_IN_V6.includes(type)).sort();
  const BEFORE_V5 = BEFORE_V6.filter((type) => !NEW_IN_V5.includes(type));

  it('enthält je Version einen Datensatz je damaligem Typ', () => {
    const known = BEFORE_V5.filter((type) => !NEW_IN_V3.includes(type));
    expect(schemaV1.schemaVersion).toBe(1);
    expect(records.map((record) => record.type).sort()).toEqual(known);
    expect(schemaV2.schemaVersion).toBe(2);
    expect(schemaV2.records.map((record) => record.type).sort()).toEqual(known);
    expect(schemaV3.schemaVersion).toBe(3);
    expect(schemaV3.records.map((record) => record.type).sort()).toEqual(BEFORE_V5);
    // Version 4 hat dieselben Typen; ihr Stand enthält mehrere Datensätze je Typ für die Auswertungen.
    expect(schemaV4.schemaVersion).toBe(4);
    expect([...new Set(schemaV4.records.map((record) => record.type))].sort()).toEqual(BEFORE_V5);
    expect(schemaV5.schemaVersion).toBe(5);
    expect([...new Set(schemaV5.records.map((record) => record.type))].sort()).toEqual(BEFORE_V6);
  });

  it.each([schemaV2, schemaV3, schemaV4, schemaV5])('lässt jeden Datensatz ab Version 2 unverändert: Seitdem kommt nur Neues dazu', (fixture) => {
    for (const record of fixture.records as StoredRecord[]) {
      const after = migrateRecord(record, fixture.schemaVersion, SCHEMA_VERSION, MIGRATIONS);
      expect(isValidRecord(after), record.id).toBe(true);
      expect(after).toEqual(record);
    }
  });

  it('hebt jeden Datensatz von Version 1 auf den aktuellen Stand', () => {
    for (const record of migrated) expect(isValidRecord(record), record.id).toBe(true);
    expect(migrated).toHaveLength(records.length);

    for (const [index, before] of records.entries()) {
      const after = migrated[index]!;
      expect(after.id).toBe(before.id);
      expect(after.updatedAt, before.id).toBe(before.updatedAt);
      if (before.type === 'task') {
        expect(after).not.toHaveProperty('assignee');
        const { assignee: _assignee, ...rest } = before;
        expect(after).toEqual(rest);
      } else if (before.type === 'payment') {
        expect(after).not.toHaveProperty('paidBy');
        const { paidBy: _paidBy, ...rest } = before;
        expect(after).toEqual(rest);
      } else if (before.type === 'profile') {
        // Profile fallen weg: Löschmarke ohne Inhalte. Der Zeitstempel bleibt; jedes Gerät migriert für sich.
        expect(after).toEqual({ id: before.id, type: 'profile', updatedAt: before.updatedAt, deleted: true });
      } else {
        expect(after).toEqual(before);
      }
    }
  });
});

describe('Stand aus Schema 4 (P8-A11)', () => {
  const before = schemaV4.records as StoredRecord[];
  const after = before.map((record) => migrateRecord(record, 4, SCHEMA_VERSION, MIGRATIONS));
  const of = <T extends RecordType>(type: T) =>
    after.filter((record) => record.type === type && !record.deleted) as unknown as RecordOf<T>[];

  it('enthält jedes Feld, das Schema 4 kannte', () => {
    const FIELDS: Record<RecordType, string> = {
      wedding: 'date nameA nameB place birthA birthB replyBy budget',
      rate: 'manual',
      // Gibt es erst seit Schema 5.
      estimate: '',
      savings: '',
      // Gibt es erst seit Schema 6.
      paper: '',
      profile: '',
      category: 'name tpl order',
      task: 'title tpl due categoryId done note',
      budgetItem: 'categoryId title plan per currency dueDate note vendorId includes',
      payment: 'budgetItemId amount currency date kind fixedRate settles',
      vendor: 'name categoryId phone zalo email address mapUrl status notes rating',
      offer: 'vendorId title price currency values note',
      guest: 'name side household status companions note fromGermany arrival departure lodging phone diet invited',
      gift: 'guestId amount currency note',
      table: 'name seats order',
      seat: 'guestId tableId',
      event: 'title tpl on start end place dress note appointment vendorId',
      list: 'name tpl order',
      listItem: 'listId title tpl done order',
    };
    const base = ['id', 'type', 'updatedAt', 'deleted'];
    for (const type of RECORD_TYPES) {
      const found = new Set(before.filter((record) => record.type === type).flatMap(Object.keys));
      expect([...found].filter((key) => !base.includes(key)).sort(), type).toEqual(
        FIELDS[type].split(' ').filter(Boolean).sort(),
      );
    }
  });

  it('meldet auf einem Gerät mit altem Stand „Update nötig“', () => {
    expect(SCHEMA_VERSION).toBeGreaterThan(4);
    expect(() => migrateRecord(before[0]!, SCHEMA_VERSION, 4, MIGRATIONS)).toThrow(NewerSchemaError);
  });

  const TODAY = '2027-12-01';
  const RATE = 27_000;
  const guests = of('guest');
  // Zusagen 3, offen 12, eine Absage mit 2 Personen: 15 erwartete Personen an 2 Tischen.
  const head = headcount(guests, of('estimate')[0]);
  const items = plannedBudget(of('budgetItem'), of('payment'), head, RATE, { today: TODAY });

  it('zählt Gäste, Tische und Geschenke wie vorher', () => {
    expect(head).toMatchObject({ confirmed: 3, open: 12, expected: 15, tables: 2 });
    expect(countGuests(guests)).toMatchObject({ persons: 17, declined: 2 });
    expect(seatingPlan(guests, of('seat'), of('table'))).toMatchObject({ occupied: 3, unassignedPersons: 12 });
    expect(sumGifts(of('gift'), guests).total).toEqual({ EUR: 0, VND: 2_000_000 });
    expect(listProgress('tpl:list:suitcase', of('listItem'), of('list'))).toEqual({ done: 1, total: 1 });
    expect(offerTotal(of('offer')[0]!, head)).toBe(81_000_000);
  });

  it('rechnet Soll, Ist und Anteile wie vorher', () => {
    expect(Object.fromEntries(items.map((item) => [item.id, item.plan]))).toEqual({
      // 5.000.000 ₫ je Tisch bei 2 Tischen.
      'budget:vendor-1': 10_000_000,
      // 5,00 € je Person bei 15 Personen.
      'budget-2': 75_00,
      // 10.000,00 € abzüglich der Torte.
      'budget:start:tpl:cat:catering': 9_925_00,
      // Mit der Zahlung steht der Anteil bei 200,00 €, nicht mehr bei 250,00 €.
      'budget:start:cat-1': 200_00,
    });
    const summary = summarizeBudget(items, of('payment'), of('category'), RATE);
    // Soll: 10.200,00 € und 10.000.000 ₫ (= 370,37 €).
    expect(summary.plan.native).toEqual({ EUR: 10_200_00, VND: 10_000_000 });
    expect(summary.plan.total).toEqual({ EUR: 10_570_37, VND: 285_400_000 });
    // Ist: 200,00 € (= 5.400.000 ₫) und 2.600.000 ₫ zum Kurs 26.000 (= 100,00 €).
    expect(summary.actual.total).toEqual({ EUR: 300_00, VND: 8_000_000 });
  });

  it('nennt dieselben offenen Zahlungen mit denselben Tagen', () => {
    const open = openPayments(items, of('payment'), head, RATE, { weddingDate: '2028-02-05', today: TODAY });
    expect(Object.fromEntries(open.map(({ item, dueDate, rest }) => [item.id, [dueDate, rest]]))).toEqual({
      'budget:vendor-1': ['2028-01-20', 7_400_000],
      'budget-2': ['2028-01-31', 75_00],
      'budget:start:tpl:cat:catering': ['2028-01-31', 9_925_00],
    });
    expect(open).toHaveLength(3);
  });

  it('lässt ohne Planbeginn die Tage der Vorlage, wie sie waren', () => {
    const tasks = plannedTasks(of('task'), {
      wedding: of('wedding')[0],
      estimate: of('estimate')[0],
      guests,
      vendors: of('vendor'),
      offers: of('offer'),
      categories: of('category'),
      items: of('budgetItem'),
      payments: of('payment'),
      obligations: [],
      lists: of('list'),
      listItems: of('listItem'),
      seats: of('seat'),
      tables: of('table'),
      papers: papersOf(PAPERS, of('paper')),
      events: of('event'),
    });
    expect(tasks.find(({ id }) => id === 'tpl:task:venue')!.due).toEqual({ date: addDays('2028-02-05', -540) });
    expect(tasks.find(({ id }) => id === 'task-1')).toMatchObject({ due: { date: '2027-07-01' }, done: true });
  });
});
