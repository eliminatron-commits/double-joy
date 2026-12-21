// Sitzvorschlag für die Oberfläche: Vorschau je Tisch, auf Wunsch samt fehlender Tische; Übernehmen und
// Zurücknehmen.

import { store } from '../../../lib/db/store.svelte';
import { newId, seatId } from '../../../lib/model/ids';
import { nextTableOrder, partySize, seatingPlan, type TableSeating } from '../../../lib/model/selectors';
import type { GuestRecord, SeatRecord, TableRecord } from '../../../lib/model/types';
import { suggestSeating, type SeatAssignment } from '../../../lib/seating/suggest';
import { seatGuest } from './seat';
import { nextTableNames } from './table-names';

export interface ProposalInput {
  guests: readonly GuestRecord[];
  tables: readonly TableRecord[];
  seats: readonly SeatRecord[];
}

export interface ProposalOptions {
  /** Fehlende Tische mit vorschlagen. */
  addTables: boolean;
  /** Name des n-ten Tisches. */
  tableName: (n: number) => string;
  locale: string;
}

export interface ProposedTable {
  /** Belegung nach dem Übernehmen. */
  seating: TableSeating;
  /** Gäste, die der Vorschlag hier neu setzt. */
  newcomers: GuestRecord[];
  isNew: boolean;
}

export interface Proposal {
  /** Tische, die mit dem Übernehmen entstehen. */
  newTables: TableRecord[];
  assign: SeatAssignment[];
  /** Nur Tische, an denen sich etwas ändert. */
  tables: ProposedTable[];
  /** Personen, die der Vorschlag setzt. */
  persons: number;
  unplaced: GuestRecord[];
  /** So viele Tische fehlen neben den vorhandenen, und für so viele Personen. */
  missingTables: number;
  missingPersons: number;
}

const personsOf = (guests: readonly GuestRecord[]): number => guests.reduce((sum, guest) => sum + partySize(guest), 0);

function withSeats(seats: readonly SeatRecord[], assign: readonly SeatAssignment[]): SeatRecord[] {
  const moved = new Set(assign.map(({ guestId }) => seatId(guestId)));
  return [
    ...seats.filter((seat) => !moved.has(seat.id)),
    ...assign.map(({ guestId, tableId }): SeatRecord => ({ id: seatId(guestId), type: 'seat', updatedAt: 0, deleted: false, guestId, tableId })),
  ];
}

export function propose({ guests, tables, seats }: ProposalInput, { addTables, tableName, locale }: ProposalOptions): Proposal {
  const first = suggestSeating(guests, tables, seats, { locale });
  let assign = first.assign;
  let unplaced = first.unplaced;

  const newTables: TableRecord[] = [];
  if (addTables && first.newTables.length > 0) {
    const names = nextTableNames(tables.map((table) => table.name), first.newTables.length, tableName);
    const order = nextTableOrder(tables);
    first.newTables.forEach((table, index) => {
      newTables.push({ id: newId(), type: 'table', updatedAt: 0, deleted: false, name: names[index]!, seats: table.seats, order: order + index });
    });
    // Zweiter Durchgang auf dem Stand des ersten: So kommen die Übrigen an die neuen Tische.
    const second = suggestSeating(guests, [...tables, ...newTables], withSeats(seats, assign), { locale });
    assign = [...assign, ...second.assign];
    unplaced = second.unplaced;
  }

  const placed = new Set(assign.map(({ guestId }) => guestId));
  const plan = seatingPlan(guests, withSeats(seats, assign), [...tables, ...newTables], locale);
  const preview = plan.tables
    .map((seating): ProposedTable => ({
      seating,
      newcomers: seating.guests.filter((guest) => placed.has(guest.id)),
      isNew: newTables.some((table) => table.id === seating.table.id),
    }))
    .filter((table) => table.newcomers.length > 0);

  return {
    newTables,
    assign,
    tables: preview,
    persons: preview.reduce((sum, table) => sum + personsOf(table.newcomers), 0),
    unplaced,
    missingTables: first.newTables.length,
    missingPersons: personsOf(first.unplaced),
  };
}

/** Schreibt den Vorschlag; das Ergebnis nimmt ihn zurück. */
export async function applyProposal({ newTables, assign }: Proposal): Promise<() => Promise<void>> {
  const before = assign.map(({ guestId }) => ({ id: seatId(guestId), seat: store.get('seat', seatId(guestId)) }));
  await Promise.all(newTables.map(({ id, name, seats, order }) => store.create('table', { name, seats, order }, id)));
  for (const { guestId, tableId } of assign) seatGuest(guestId, tableId);

  return async () => {
    // Wer vorher schon einen Sitzplatz-Datensatz hatte (ohne Tisch), behält ihn samt unbekannter Felder.
    const created = before.filter(({ seat }) => !seat).map(({ id }) => id);
    await Promise.all([
      ...before.map(({ id, seat }) => seat && store.update('seat', id, { tableId: seat.tableId })),
      store.removeMany([...created, ...newTables.map((table) => table.id)]),
    ]);
  };
}
