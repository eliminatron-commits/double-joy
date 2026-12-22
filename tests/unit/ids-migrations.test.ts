import { describe, expect, it } from 'vitest';
import schemaV1 from './fixtures/schema-v1.json';
import schemaV2 from './fixtures/schema-v2.json';
import schemaV3 from './fixtures/schema-v3.json';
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
import { RECORD_TYPES, SCHEMA_VERSION } from '../../src/lib/model/types';
import { isValidRecord } from '../../src/lib/model/validate';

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

  // Diese Typen kamen erst mit Version 3 dazu.
  const NEW_IN_V3 = ['event', 'list', 'listItem'];

  it('enthält je Version einen Datensatz je damaligem Typ', () => {
    const known = RECORD_TYPES.filter((type) => !NEW_IN_V3.includes(type)).sort();
    expect(schemaV1.schemaVersion).toBe(1);
    expect(records.map((record) => record.type).sort()).toEqual(known);
    expect(schemaV2.schemaVersion).toBe(2);
    expect(schemaV2.records.map((record) => record.type).sort()).toEqual(known);
    expect(schemaV3.schemaVersion).toBe(3);
    expect(schemaV3.records.map((record) => record.type).sort()).toEqual([...RECORD_TYPES].sort());
  });

  it.each([schemaV2, schemaV3])('lässt jeden Datensatz ab Version 2 unverändert: Seitdem kommt nur Neues dazu', (fixture) => {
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
