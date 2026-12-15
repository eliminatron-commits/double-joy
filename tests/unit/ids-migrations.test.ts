import { describe, expect, it } from 'vitest';
import {
  budgetIdForVendor,
  newId,
  profileId,
  seatId,
  templateCategoryId,
  templateTaskId,
} from '../../src/lib/model/ids';
import {
  migrateRecord,
  NewerSchemaError,
  type MigrationSteps,
  type StoredRecord,
} from '../../src/lib/model/migrations';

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
    expect(profileId('a')).not.toBe(profileId('b'));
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
