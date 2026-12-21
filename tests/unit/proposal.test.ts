import { describe, expect, it } from 'vitest';
import { seatId } from '../../src/lib/model/ids';
import type { GuestRecord, SeatRecord, TableRecord } from '../../src/lib/model/types';
import { propose, type ProposalInput } from '../../src/screens/guests/seating/proposal';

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

const table = (id: string, seats: number, order: number): TableRecord => ({ ...base, id, type: 'table', name: id, seats, order });
const seat = (guestId: string, tableId?: string): SeatRecord => ({ ...base, id: seatId(guestId), type: 'seat', guestId, tableId });

const run = (input: ProposalInput, addTables: boolean) =>
  propose(input, { addTables, tableName: (n) => `Tisch ${n}`, locale: 'de-DE' });

describe('Sitzvorschlag mit Vorschau', () => {
  const crowd: ProposalInput = {
    guests: Array.from({ length: 27 }, (_, i) => guest(String(i).padStart(2, '0'), { household: `Haus ${i % 6}` })),
    tables: [table('Tisch 1', 6, 1)],
    seats: [seat('00', 'Tisch 1'), seat('01', 'gelöscht'), seat('02')],
  };

  it('setzt mit den fehlenden Tischen alle, ohne einen Platz doppelt zu vergeben', () => {
    const result = run(crowd, true);
    expect(result.unplaced).toEqual([]);
    expect(result.newTables).toHaveLength(result.missingTables);
    expect(result.newTables.map((entry) => entry.order)).toEqual(result.newTables.map((_, i) => i + 2));
    expect(new Set(result.newTables.map((entry) => entry.name)).size).toBe(result.newTables.length);
    // Jeder Gast ohne Platz genau einmal; der Gesetzte bleibt, wo er ist.
    expect(result.assign.map((entry) => entry.guestId).sort()).toEqual(crowd.guests.map((entry) => entry.id).slice(1));
    expect(result.persons).toBe(26);
    for (const entry of result.tables) expect(entry.seating.over).toBe(false);
    expect(result.tables.filter((entry) => entry.isNew)).toHaveLength(result.newTables.length);
    const first = result.tables.find((entry) => entry.seating.table.id === 'Tisch 1');
    if (first) expect(first.newcomers.map((entry) => entry.id)).not.toContain('00');
  });

  it('lässt ohne neue Tische übrig, wer nicht passt, und nennt den Bedarf trotzdem', () => {
    const result = run(crowd, false);
    expect(result.newTables).toEqual([]);
    expect(result.missingTables).toBe(run(crowd, true).missingTables);
    expect(result.unplaced).toHaveLength(result.missingPersons);
    expect(result.assign.length + result.unplaced.length).toBe(26);
    expect(result.assign.every((entry) => entry.tableId === 'Tisch 1')).toBe(true);
  });

  it('zeigt nur Tische, an denen sich etwas ändert', () => {
    const result = run({ guests: [guest('a'), guest('b')], tables: [table('voll', 1, 1), table('frei', 4, 2)], seats: [seat('a', 'voll')] }, true);
    expect(result.tables.map((entry) => [entry.seating.table.id, entry.seating.occupied, entry.newcomers.map((g) => g.id)])).toEqual([
      ['frei', 1, ['b']],
    ]);
    expect(result.missingTables).toBe(0);
  });
});
