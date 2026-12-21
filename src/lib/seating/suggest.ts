// Sitzvorschlag für Gäste ohne Tisch. Reine Rechnung: gespeichert wird erst, wenn die Oberfläche
// den Vorschlag übernimmt.

import { partySize, seatingPlan } from '../model/selectors';
import { DEFAULT_TABLE_SEATS } from '../model/types';
import type { GuestRecord, SeatRecord, Side, TableRecord } from '../model/types';

export interface SeatAssignment {
  guestId: string;
  tableId: string;
}

export interface SeatingSuggestion {
  assign: SeatAssignment[];
  /** Gäste, für die die vorhandenen Plätze nicht reichen; Haushalte bis Tischgröße stehen ganz hier. */
  unplaced: GuestRecord[];
  /** So viele Tische fehlen. Wer allein größer als ein neuer Tisch ist, bleibt auch damit übrig. */
  newTables: { seats: number }[];
}

export interface SuggestOptions {
  /** Sprache für die Reihenfolge von `unplaced`. */
  locale?: string;
}

interface TableState {
  free: number;
  used: number;
  households: Set<string>;
  sides: Set<Side>;
}

interface Group {
  /** Leer bei Gästen ohne Haushalt. */
  household: string;
  side: Side;
  /** Größte Einträge zuerst. */
  guests: GuestRecord[];
  persons: number;
}

/** Wie beim Haushalts-Vorschlag: Tonzeichen zählen, „Nhà Bà Lan“ ist nicht „Nhà Ba Lan“. */
function householdKey(guest: GuestRecord): string {
  return guest.household.normalize('NFC').trim().toLowerCase();
}

function personsOf(guests: readonly GuestRecord[]): number {
  return guests.reduce((sum, guest) => sum + partySize(guest), 0);
}

// Vergleich nach Zeichenwert: Die Reihenfolge darf nicht von der Sprache des Geräts abhängen,
// sonst schlügen beide iPhones Verschiedenes vor.
function byId(a: GuestRecord, b: GuestRecord): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function groupGuests(guests: readonly GuestRecord[]): Group[] {
  const sorted = [...guests].sort((a, b) => partySize(b) - partySize(a) || byId(a, b));
  const members = new Map<string, GuestRecord[]>();
  for (const guest of sorted) {
    const household = householdKey(guest);
    const key = household === '' ? `id:${guest.id}` : `haushalt:${household}`;
    const list = members.get(key);
    if (list) list.push(guest);
    else members.set(key, [guest]);
  }
  const groups = [...members.values()].map((list): Group => {
    const sides = new Set(list.map((guest) => guest.side).filter((side) => side !== 'both'));
    return {
      household: householdKey(list[0]!),
      side: sides.size === 1 ? [...sides][0]! : 'both',
      guests: list,
      persons: personsOf(list),
    };
  });
  return groups.sort(
    (a, b) => b.persons - a.persons || partySize(b.guests[0]!) - partySize(a.guests[0]!) || byId(a.guests[0]!, b.guests[0]!),
  );
}

/** Kleiner ist besser: eigene Seite, dann neutral, leer, schon gemischt, nur die andere Seite. */
function sideRank(table: TableState, side: Side): number {
  if (side === 'both') return table.sides.has('both') ? 0 : table.used > 0 ? 1 : 2;
  const own = table.sides.has(side);
  const other = table.sides.has(side === 'bride' ? 'groom' : 'bride');
  if (other) return own ? 3 : 4;
  if (own) return 0;
  return table.used > 0 ? 1 : 2;
}

function compareRank(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i]! - b[i]!;
  }
  return 0;
}

function atHousehold(table: TableState, group: Group): boolean {
  return group.household !== '' && table.households.has(group.household);
}

/** Haushalt am Tisch, dann die Seite, dann möglichst wenig Rest; bei Gleichstand die Tischfolge. */
function rank(table: TableState, index: number, group: Group, persons: number, bySide: boolean): number[] {
  const side = bySide ? sideRank(table, group.side) : 0;
  return [atHousehold(table, group) ? 0 : 1, side, table.free - persons, index];
}

function bestTable(tables: readonly TableState[], group: Group, persons: number, bySide: boolean): number {
  let best = -1;
  let bestRank: number[] = [];
  tables.forEach((table, index) => {
    if (table.free < persons) return;
    const candidate = rank(table, index, group, persons, bySide);
    if (best < 0 || compareRank(candidate, bestRank) < 0) {
      best = index;
      bestRank = candidate;
    }
  });
  return best;
}

function sit(table: TableState, group: Group, guests: readonly GuestRecord[]): void {
  for (const guest of guests) {
    const size = partySize(guest);
    table.free -= size;
    table.used += size;
    table.sides.add(guest.side);
  }
  if (group.household !== '') table.households.add(group.household);
}

/** Wer von der Gruppe noch an einen Tisch mit so vielen freien Plätzen passt, Große zuerst. */
function fitting(guests: readonly GuestRecord[], free: number): GuestRecord[] {
  const chunk: GuestRecord[] = [];
  let left = free;
  for (const guest of guests) {
    if (partySize(guest) > left) continue;
    chunk.push(guest);
    left -= partySize(guest);
  }
  return chunk;
}

interface Placement {
  tables: TableState[];
  seated: { guest: GuestRecord; table: number }[];
  persons: number;
  /** Stücke, in denen die Gruppen sitzen; je kleiner, desto weniger ist getrennt. */
  parts: number;
}

/** Verteilt die Gruppen auf eine Kopie der Tische. */
function place(current: readonly TableState[], groups: readonly Group[], bySide: boolean): Placement {
  const tables = current.map(copyTable);
  const seated: Placement['seated'] = [];
  let parts = 0;

  const seat = (index: number, group: Group, guests: readonly GuestRecord[]) => {
    sit(tables[index]!, group, guests);
    parts += 1;
    for (const guest of guests) seated.push({ guest, table: index });
  };

  const split = (group: Group) => {
    let rest = group.guests;
    while (rest.length > 0) {
      const whole = bestTable(tables, group, personsOf(rest), bySide);
      if (whole >= 0) {
        seat(whole, group, rest);
        return;
      }
      let best = -1;
      let bestRank: number[] = [];
      let chunk: GuestRecord[] = [];
      tables.forEach((table, index) => {
        const candidate = fitting(rest, table.free);
        if (candidate.length === 0) return;
        const persons = personsOf(candidate);
        const candidateRank = [-persons, ...rank(table, index, group, persons, bySide)];
        if (best < 0 || compareRank(candidateRank, bestRank) < 0) {
          best = index;
          bestRank = candidateRank;
          chunk = candidate;
        }
      });
      if (best < 0) return;
      // Niemand soll als Einzige oder Einziger vom Haushalt getrennt sitzen, wenn zu zweit auch geht.
      const alone = rest.filter((guest) => !chunk.includes(guest));
      const last = chunk[chunk.length - 1]!;
      if (
        chunk.length >= 3 &&
        alone.length === 1 &&
        partySize(alone[0]!) === 1 &&
        tables.some((table, index) => index !== best && table.free >= partySize(last) + 1)
      ) {
        chunk = chunk.slice(0, -1);
      }
      seat(best, group, chunk);
      rest = rest.filter((guest) => !chunk.includes(guest));
    }
  };

  // Zuerst zu den schon gesetzten Haushaltsmitgliedern, bevor andere diese Plätze belegen.
  const open = groups.filter((group) => {
    if (!tables.some((table) => atHousehold(table, group))) return true;
    const index = bestTable(tables, group, group.persons, bySide);
    if (index < 0 || !atHousehold(tables[index]!, group)) return true;
    seat(index, group, group.guests);
    return false;
  });

  for (const group of open) {
    const index = bestTable(tables, group, group.persons, bySide);
    if (index >= 0) seat(index, group, group.guests);
    // Wer an einen neuen Tisch als Ganzes passt, wartet auf diesen, statt getrennt zu werden.
    else if (group.persons > DEFAULT_TABLE_SEATS) split(group);
  }
  return { tables, seated, persons: personsOf(seated.map((entry) => entry.guest)), parts };
}

/**
 * Erst mit Rücksicht auf die Seiten. Bleibt dabei etwas übrig, ein zweiter Versuch ohne sie:
 * Zusammensitzen geht vor, gemischt wird nur, wenn es mehr Personen oder weniger Trennungen bringt.
 */
function bestPlacement(tables: readonly TableState[], groups: readonly Group[]): Placement {
  const sided = place(tables, groups, true);
  if (sided.seated.length === groups.reduce((sum, group) => sum + group.guests.length, 0)) return sided;
  const mixed = place(tables, groups, false);
  const better = mixed.persons > sided.persons || (mixed.persons === sided.persons && mixed.parts < sided.parts);
  return better ? mixed : sided;
}

/** Untergrenze für neue Tische: Haushalte am Stück, größte zuerst in den ersten passenden Tisch. */
function firstFitCount(groups: readonly Group[]): number {
  const sizes = groups
    .flatMap((group) => (group.persons <= DEFAULT_TABLE_SEATS ? [group.persons] : group.guests.map(partySize)))
    .filter((size) => size <= DEFAULT_TABLE_SEATS)
    .sort((a, b) => b - a);
  const free: number[] = [];
  for (const size of sizes) {
    const index = free.findIndex((left) => left >= size);
    if (index < 0) free.push(DEFAULT_TABLE_SEATS - size);
    else free[index]! -= size;
  }
  return free.length;
}

function copyTable(table: TableState): TableState {
  return { ...table, households: new Set(table.households), sides: new Set(table.sides) };
}

function emptyTable(seats: number): TableState {
  return { free: seats, used: 0, households: new Set(), sides: new Set() };
}

/**
 * Ermittelt durch Probesetzen, mit wie vielen neuen Tischen alle übrigen Platz finden. Wer die
 * Tische anlegt und erneut vorschlagen lässt, bekommt damit genau diese Verteilung.
 */
function tablesNeeded(tables: readonly TableState[], rest: readonly GuestRecord[]): number {
  const seatable = rest.filter((guest) => partySize(guest) <= DEFAULT_TABLE_SEATS).length;
  if (seatable === 0) return 0;
  const groups = groupGuests(rest);
  for (let count = firstFitCount(groups); ; count++) {
    const trial = [...tables, ...Array.from({ length: count }, () => emptyTable(DEFAULT_TABLE_SEATS))];
    // Mit einem Tisch je Gast geht immer alles auf; die Schleife endet also.
    if (bestPlacement(trial, groups).seated.length >= seatable) return count;
  }
}

/** Schlägt Tische für alle nicht zugeordneten, nicht abgesagten Gäste vor; Gesetzte bleiben sitzen. */
export function suggestSeating(
  guests: readonly GuestRecord[],
  tables: readonly TableRecord[],
  seats: readonly SeatRecord[],
  opts: SuggestOptions = {},
): SeatingSuggestion {
  const plan = seatingPlan(guests, seats, tables, opts.locale);
  const states = plan.tables.map((seating): TableState => {
    const state = emptyTable(seating.table.seats);
    for (const guest of seating.guests) {
      const household = householdKey(guest);
      if (household !== '') state.households.add(household);
      state.sides.add(guest.side);
    }
    state.used = seating.occupied;
    state.free = Math.max(0, seating.table.seats - seating.occupied);
    return state;
  });

  const { seated, tables: filled } = bestPlacement(states, groupGuests(plan.unassigned));
  const placed = new Set(seated.map((entry) => entry.guest.id));
  const unplaced = plan.unassigned.filter((guest) => !placed.has(guest.id));

  return {
    assign: seated
      .sort((a, b) => a.table - b.table || byId(a.guest, b.guest))
      .map((entry) => ({ guestId: entry.guest.id, tableId: plan.tables[entry.table]!.table.id })),
    unplaced,
    newTables: Array.from({ length: tablesNeeded(filled, unplaced) }, () => ({ seats: DEFAULT_TABLE_SEATS })),
  };
}
