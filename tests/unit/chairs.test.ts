import { describe, expect, it } from 'vitest';
import { seatingPlan, type TableSeating } from '../../src/lib/model/selectors';
import type { GuestRecord, TableRecord } from '../../src/lib/model/types';
import { chairRing, freeSeats, initialsOf } from '../../src/screens/guests/seating/chairs';
import { nextTableNames } from '../../src/screens/guests/seating/table-names';

const base = { updatedAt: 1, deleted: false } as const;

function guest(name: string, patch: Partial<GuestRecord> = {}): GuestRecord {
  return {
    ...base,
    id: name,
    type: 'guest',
    name,
    side: 'both',
    household: '',
    status: 'yes',
    companions: 0,
    note: '',
    fromGermany: false,
    ...patch,
  };
}

function table(id: string, seats: number): TableRecord {
  return { ...base, id, type: 'table', name: id, seats, order: 1 };
}

function seating(seats: number, guests: GuestRecord[]): TableSeating {
  const all = guests.map((entry) => ({ ...base, id: `seat:${entry.id}`, type: 'seat' as const, guestId: entry.id, tableId: 't' }));
  return seatingPlan(guests, all, [table('t', seats)]).tables[0]!;
}

describe('Stühle um den Tisch', () => {
  it('stellt je Platz einen Stuhl auf, gleich weit von der Mitte und ohne Berührung', () => {
    for (const seats of [1, 2, 3, 10, 18, 30]) {
      const { chairs, radius } = chairRing(seating(seats, []));
      expect(chairs).toHaveLength(seats);
      expect(radius).toBeGreaterThan(5);
      for (const chair of chairs) {
        const distance = Math.hypot(chair.x, chair.y);
        expect(distance).toBeCloseTo(Math.hypot(chairs[0]!.x, chairs[0]!.y));
        // Kein Stuhl ragt aus der Zeichnung.
        expect(distance + radius).toBeLessThanOrEqual(100);
      }
      for (let i = 0; i < chairs.length; i += 1) {
        for (let j = i + 1; j < chairs.length; j += 1) {
          expect(Math.hypot(chairs[i]!.x - chairs[j]!.x, chairs[i]!.y - chairs[j]!.y)).toBeGreaterThan(2 * radius);
        }
      }
    }
  });

  it('beginnt oben und zählt im Uhrzeigersinn', () => {
    const { chairs } = chairRing(seating(4, []));
    expect(chairs[0]!.x).toBeCloseTo(0);
    expect(chairs[0]!.y).toBeLessThan(0);
    expect(chairs[1]!.x).toBeGreaterThan(0);
    expect(chairs[1]!.y).toBeCloseTo(0);
  });

  it('besetzt je Person einen Stuhl; Begleitung sitzt daneben, ohne Initialen', () => {
    const { chairs } = chairRing(seating(5, [guest('Gast Eins', { side: 'bride', companions: 2 }), guest('Mẫu Ắng', { side: 'groom' })]));
    expect(chairs.map((chair) => [chair.side, chair.initials, chair.extra])).toEqual([
      ['bride', 'GE', false],
      ['bride', '', false],
      ['bride', '', false],
      ['groom', 'MẮ', false],
      [undefined, '', false],
    ]);
  });

  it('stellt bei Überbelegung Stühle dazu und kennzeichnet sie', () => {
    const { chairs } = chairRing(seating(2, [guest('Gast Eins', { companions: 3 })]));
    expect(chairs.map((chair) => chair.extra)).toEqual([false, false, true, true]);
  });

  it('zeigt Initialen nur, solange der Stuhl groß genug ist', () => {
    expect(chairRing(seating(10, [])).initials).toBe(true);
    expect(chairRing(seating(30, [])).initials).toBe(false);
  });
});

describe('Initialen', () => {
  it('nimmt ersten und letzten Namensteil', () => {
    expect(initialsOf('Mẫu Nguyễn Thị Ắng')).toBe('MẮ');
    expect(initialsOf('  gast ')).toBe('G');
    expect(initialsOf('')).toBe('');
  });
});

describe('Freie Plätze', () => {
  it('rechnet überbelegte Tische nicht gegen freie auf', () => {
    const guests = [guest('Gast Eins', { companions: 4 })];
    const seats = [{ ...base, id: 'seat:Gast Eins', type: 'seat' as const, guestId: 'Gast Eins', tableId: 'a' }];
    expect(freeSeats(seatingPlan(guests, seats, [table('a', 2), table('b', 8)]))).toBe(8);
  });
});

describe('Tischnamen', () => {
  const nameOf = (n: number) => `Tisch ${n}`;

  it('zählt hinter den vorhandenen weiter und überspringt vergebene Namen', () => {
    expect(nextTableNames([], 3, nameOf)).toEqual(['Tisch 1', 'Tisch 2', 'Tisch 3']);
    expect(nextTableNames(['Tisch 1', 'Tisch 3'], 2, nameOf)).toEqual(['Tisch 4', 'Tisch 5']);
  });
});
