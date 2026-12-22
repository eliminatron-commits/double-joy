// Personenzahl und daraus abgeleitete Beträge: Planbeträge „je Person“ und „je Tisch“ und Kosten je Person.
// Reine Funktionen wie in selectors.ts.

import { endPrice } from './pricing';
import { countGuests } from './selectors';
import { DEFAULT_TABLE_SEATS } from './types';
import type { BudgetItemRecord, GuestRecord, WeddingRecord } from './types';

export interface Headcount {
  confirmed: number;
  open: number;
  /** Personen, die zur Schätzung des Paars noch in der Liste fehlen. */
  missing: number;
  /** Womit geplant wird: Zusagen, noch Offene und die Fehlenden. */
  expected: number;
  tables: number;
}

/** Tische zu zehn Plätzen, wie sie Säle in Vietnam rechnen. */
export function tablesFor(persons: number): number {
  return Math.ceil(persons / DEFAULT_TABLE_SEATS);
}

/**
 * Die Schätzung gilt nur für Personen, die noch nicht in der Liste stehen. Eine Absage senkt die Zahl deshalb sofort,
 * und stehen so viele in der Liste wie geschätzt (oder gilt sie als vollständig), zählt nur noch die Liste.
 */
export function headcount(guests: readonly GuestRecord[], estimate?: WeddingRecord['estimate']): Headcount {
  const { confirmed, open, persons } = countGuests(guests);
  const missing = estimate && !estimate.closed ? Math.max(0, estimate.total - persons) : 0;
  const expected = confirmed + open + missing;
  return { confirmed, open, missing, expected, tables: tablesFor(expected) };
}

/** Dieselbe Liste, aber mit einer anderen Personenzahl gerechnet: für „Was wäre, wenn“. */
export function headFor(persons: number, head: Headcount): Headcount {
  return { ...head, expected: persons, tables: tablesFor(persons) };
}

/** Der Gesamt-Planbetrag eines Postens in seiner Währung. */
export function effectivePlan(item: BudgetItemRecord, head: Headcount): number {
  // Ein mitwachsender Anteil bleibt stehen, solange es keine Zahl gibt, an der er sich messen ließe.
  const plan =
    item.forGuests && head.expected > 0 && !item.per
      ? Math.round((item.plan * head.expected) / item.forGuests)
      : item.plan;
  return endPrice(plan, item, head);
}

/** Auf die kleinste Einheit gerundet; ohne Personen gibt es keinen Wert. */
export function costPerPerson(totalMinor: number, persons: number): number | undefined {
  return persons > 0 ? Math.round(totalMinor / persons) : undefined;
}
