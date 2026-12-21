import { describe, expect, it } from 'vitest';
import { seatId } from '../../src/lib/model/ids';
import { partySize, seatingPlan } from '../../src/lib/model/selectors';
import { DEFAULT_TABLE_SEATS } from '../../src/lib/model/types';
import type { GuestRecord, SeatRecord, Side, TableRecord } from '../../src/lib/model/types';
import { suggestSeating, type SeatingSuggestion } from '../../src/lib/seating/suggest';

const base = { updatedAt: 1, deleted: false } as const;

function guest(id: string, patch: Partial<GuestRecord> = {}): GuestRecord {
  return {
    ...base,
    id,
    type: 'guest',
    name: `Gast ${id}`,
    side: 'both',
    household: '',
    status: 'yes',
    companions: 0,
    note: '',
    fromGermany: false,
    ...patch,
  };
}

function table(id: string, seats = 10, order = 0): TableRecord {
  return { ...base, id, type: 'table', name: id, seats, order };
}

function seat(guestId: string, tableId: string): SeatRecord {
  return { ...base, id: seatId(guestId), type: 'seat', guestId, tableId };
}

function many(prefix: string, count: number, patch: Partial<GuestRecord> = {}): GuestRecord[] {
  return Array.from({ length: count }, (_, i) => guest(`${prefix}${String(i).padStart(3, '0')}`, patch));
}

function tableOf(result: SeatingSuggestion): Map<string, string> {
  return new Map(result.assign.map((entry) => [entry.guestId, entry.tableId]));
}

function tablesUsed(result: SeatingSuggestion, guests: GuestRecord[]): string[] {
  const map = tableOf(result);
  return [...new Set(guests.map((g) => map.get(g.id)!))];
}

describe('suggestSeating', () => {
  it('lässt gesetzte Gäste sitzen und übergeht Abgesagte', () => {
    const guests = [guest('a'), guest('b'), guest('c', { status: 'no' }), guest('d', { status: 'open' })];
    const result = suggestSeating(guests, [table('t1'), table('t2', 10, 1)], [seat('a', 't2')]);
    expect(result.assign.map((e) => e.guestId).sort()).toEqual(['b', 'd']);
    expect(result.unplaced).toEqual([]);
    expect(result.newTables).toEqual([]);
  });

  it('behandelt einen Sitzplatz an einem gelöschten Tisch als offen', () => {
    const result = suggestSeating([guest('a')], [table('t1')], [seat('a', 'weg')]);
    expect(result.assign).toEqual([{ guestId: 'a', tableId: 't1' }]);
  });

  it('hält Haushalte zusammen', () => {
    const one = many('a', 6, { household: 'Haus Eins' });
    const two = many('b', 6, { household: 'Haus Zwei' });
    const singles = many('c', 8);
    const result = suggestSeating([...singles, ...one, ...two], [table('t1'), table('t2', 10, 1)], []);
    expect(tablesUsed(result, one)).toHaveLength(1);
    expect(tablesUsed(result, two)).toHaveLength(1);
    expect(result.assign).toHaveLength(20);
  });

  it('unterscheidet Haushalte mit anderem Tonzeichen', () => {
    const a = many('a', 6, { household: 'Nhà Bà Lan' });
    const b = many('b', 6, { household: 'Nhà Ba Lan' });
    const result = suggestSeating([...a, ...b], [table('t1'), table('t2', 10, 1)], []);
    expect(tablesUsed(result, a)).toHaveLength(1);
    expect(tablesUsed(result, b)).toHaveLength(1);
    expect(result.unplaced).toEqual([]);
  });

  it('setzt Angehörige zum schon sitzenden Haushaltsmitglied', () => {
    const first = guest('a', { household: 'Haus Eins' });
    const rest = many('b', 3, { household: 'Haus Eins' });
    const others = many('c', 7);
    const result = suggestSeating(
      [first, ...rest, ...others],
      [table('t1', 8), table('t2', 4, 1), table('t3', 10, 2)],
      [seat('a', 't3')],
    );
    expect(tablesUsed(result, rest)).toEqual(['t3']);
  });

  it('teilt einen zu großen Haushalt auf möglichst wenige Tische und lässt niemanden allein', () => {
    const family = many('a', 11, { household: 'Haus Eins' });
    const result = suggestSeating(family, [table('t1'), table('t2', 10, 1)], []);
    const sizes = tablesUsed(result, family).map((id) => result.assign.filter((e) => e.tableId === id).length);
    expect(sizes.sort()).toEqual([2, 9]);
  });

  it('bevorzugt Tische derselben Seite und mischt die Seiten nicht unnötig', () => {
    const seated = [guest('s1', { side: 'bride' }), guest('s2', { side: 'groom' })];
    const bride = many('a', 4, { side: 'bride' });
    const groom = many('b', 4, { side: 'groom' });
    const result = suggestSeating(
      [...seated, ...bride, ...groom],
      [table('t1'), table('t2', 10, 1), table('t3', 10, 2)],
      [seat('s1', 't2'), seat('s2', 't3')],
    );
    expect(tablesUsed(result, bride)).toEqual(['t2']);
    expect(tablesUsed(result, groom)).toEqual(['t3']);
  });

  it('mischt die Seiten, wenn sonst jemand stehen bliebe', () => {
    const result = suggestSeating(
      [...many('a', 5, { side: 'bride' }), ...many('b', 5, { side: 'groom' })],
      [table('t1')],
      [],
    );
    expect(result.assign).toHaveLength(10);
  });

  it('füllt einen angefangenen Tisch, bevor ein neuer beginnt', () => {
    const guests = many('a', 10);
    const result = suggestSeating(guests, [table('t1'), table('t2', 10, 1)], [seat('a000', 't2')]);
    expect(tablesUsed(result, guests.slice(1))).toEqual(['t2']);
  });

  it('zählt Begleitpersonen mit und nennt die fehlenden Tische', () => {
    const guests = many('a', 12, { companions: 1 });
    const result = suggestSeating(guests, [table('t1')], []);
    expect(result.assign).toHaveLength(5);
    expect(result.unplaced).toHaveLength(7);
    expect(result.newTables).toEqual([{ seats: DEFAULT_TABLE_SEATS }, { seats: DEFAULT_TABLE_SEATS }]);
  });

  it('lässt einen Haushalt, der an keinen Tisch mehr passt, ganz für einen neuen Tisch übrig', () => {
    const nine = many('a', 9, { household: 'Haus Eins' });
    const pair = many('b', 2, { household: 'Haus Zwei' });
    const result = suggestSeating([...nine, ...pair], [table('t1')], []);
    expect(tablesUsed(result, nine)).toEqual(['t1']);
    expect(result.assign).toHaveLength(9);
    expect(result.unplaced.map((g) => g.id).sort()).toEqual(['b000', 'b001']);
    expect(result.newTables).toHaveLength(1);
  });

  // Je Seite ein Fünferhaushalt: Wer nur nach Seiten setzt, belegt beide Tische halb.
  const mixed = [
    ...many('a', 5, { household: 'A', side: 'bride' }),
    ...many('b', 5, { household: 'B', side: 'groom' }),
    ...many('c', 3, { household: 'C', side: 'bride' }),
    ...many('d', 3, { household: 'D', side: 'groom' }),
    ...many('e', 3, { household: 'E', side: 'bride' }),
  ];

  it('mischt die Seiten, bevor ein Haushalt stehen bleibt', () => {
    const result = suggestSeating(mixed, [table('t1'), table('t2', 10, 1)], []);
    expect(result.unplaced).toEqual([]);
    for (const prefix of ['a', 'b', 'c', 'd', 'e']) {
      expect(tablesUsed(result, mixed.filter((g) => g.id.startsWith(prefix)))).toHaveLength(1);
    }
  });

  it('meldet wegen der Seiten keinen Tisch zu viel', () => {
    expect(suggestSeating(mixed, [], []).newTables).toHaveLength(2);
  });

  it('rechnet neue Tische so, dass Haushalte zusammenbleiben', () => {
    const guests = [...many('a', 6, { household: 'A' }), ...many('b', 6, { household: 'B' }), ...many('c', 6, { household: 'C' })];
    expect(suggestSeating(guests, [], []).newTables).toHaveLength(3);
  });

  it('meldet für eine Gruppe, die größer als ein Tisch ist, keinen Tisch', () => {
    const result = suggestSeating([guest('a', { companions: DEFAULT_TABLE_SEATS })], [], []);
    expect(result.unplaced.map((g) => g.id)).toEqual(['a']);
    expect(result.newTables).toEqual([]);
  });
});

/** mulberry32: fester Zufall, damit ein Fehlschlag wiederholbar ist. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function scenario(seed: number, guestCount?: number) {
  const next = random(seed);
  const int = (max: number) => Math.floor(next() * max);
  const sides: Side[] = ['bride', 'groom', 'both'];
  const count = guestCount ?? int(70);
  const guests = Array.from({ length: count }, (_, i) =>
    guest(`g${i}`, {
      side: sides[int(3)]!,
      household: next() < 0.6 ? `Haus ${int(Math.max(1, count / 4))}` : '',
      status: next() < 0.1 ? 'no' : next() < 0.5 ? 'open' : 'yes',
      companions: next() < 0.7 ? 0 : int(4),
    }),
  );
  const tables = Array.from({ length: guestCount ? 30 : int(8) }, (_, i) => table(`t${i}`, 1 + int(12), i));
  const seats = tables.length
    ? guests.filter(() => next() < 0.15).map((g) => seat(g.id, tables[int(tables.length)]!.id))
    : [];
  return { guests, tables, seats, int };
}

function shuffled<T>(list: readonly T[], int: (max: number) => number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = int(i + 1);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

describe('suggestSeating mit Zufallsdaten', () => {
  it('überbelegt nie, setzt niemanden doppelt und rührt Gesetzte nicht an', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const { guests, tables, seats, int } = scenario(seed);
      const before = seatingPlan(guests, seats, tables);
      const result = suggestSeating(guests, tables, seats);
      const open = before.unassigned.map((g) => g.id).sort();
      const assigned = result.assign.map((e) => e.guestId);
      expect([...assigned, ...result.unplaced.map((g) => g.id)].sort(), `Zahl ${seed}`).toEqual(open);

      const added = result.assign.map((e) => seat(e.guestId, e.tableId));
      const replaced = new Set(added.map((s) => s.id));
      const after = seatingPlan(guests, [...seats.filter((s) => !replaced.has(s.id)), ...added], tables);
      for (const [i, seating] of after.tables.entries()) {
        const earlier = before.tables[i]!;
        expect(seating.occupied, `Zahl ${seed}`).toBeLessThanOrEqual(Math.max(earlier.occupied, seating.table.seats));
        for (const g of earlier.guests) expect(seating.guests).toContain(g);
      }
      // Haushalte bis Tischgröße sitzen ganz oder gar nicht; wer übrig bleibt, passt nirgends mehr,
      // bei zu großen Haushalten gilt das je Eintrag.
      const households = new Map<string, GuestRecord[]>();
      for (const g of before.unassigned) {
        const key = g.household || g.id;
        households.set(key, [...(households.get(key) ?? []), g]);
      }
      const left = new Set(result.unplaced.map((g) => g.id));
      for (const members of households.values()) {
        const persons = members.reduce((sum, g) => sum + partySize(g), 0);
        const rest = members.filter((g) => left.has(g.id));
        const whole = persons <= DEFAULT_TABLE_SEATS;
        if (whole) expect([0, members.length], `Zahl ${seed}`).toContain(rest.length);
        for (const size of whole && rest.length > 0 ? [persons] : rest.map(partySize)) {
          for (const seating of after.tables) {
            expect(size, `Zahl ${seed}`).toBeGreaterThan(seating.table.seats - seating.occupied);
          }
        }
      }

      expect(
        suggestSeating(shuffled(guests, int), shuffled(tables, int), shuffled(seats, int)),
        `Zahl ${seed}`,
      ).toEqual(result);

      // Mit den genannten Tischen geht beim nächsten Vorschlag alles auf.
      const more = result.newTables.map((t, i) => table(`neu${String(i).padStart(3, '0')}`, t.seats, 100 + i));
      const again = suggestSeating(guests, [...tables, ...more], [...seats.filter((s) => !replaced.has(s.id)), ...added]);
      expect(again.unplaced, `Zahl ${seed}`).toEqual([]);
    }
  });

  it('braucht für 300 Gäste weniger als 50 ms', () => {
    for (const seed of [1, 2, 3]) {
      const { guests, tables, seats } = scenario(seed, 300);
      for (const list of [tables, []]) {
        // Bestwert aus drei Läufen, damit eine ausgelastete Maschine nicht zählt.
        const times = [0, 1, 2].map(() => {
          const start = performance.now();
          suggestSeating(guests, list, list.length ? seats : []);
          return performance.now() - start;
        });
        expect(Math.min(...times), `Zahl ${seed}, ${list.length} Tische`).toBeLessThan(50);
      }
    }
  });
});
