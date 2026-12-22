// Personenzahl und daraus abgeleitete Beträge: Planbeträge „je Person“ und „je Tisch“, Kosten je
// Person und offene Zahlungen. Reine Funktionen wie in selectors.ts.

import { budgetProgress, countGuests, inBoth, paymentsOf, sumPayments, totalsFromNative } from './selectors';
import { DEFAULT_TABLE_SEATS } from './types';
import type { BudgetItemRecord, Currency, Day, GuestRecord, PaymentRecord } from './types';

export interface Headcount {
  confirmed: number;
  open: number;
  /** Womit geplant wird: Zusagen und noch Offene. */
  expected: number;
  tables: number;
}

export function headcount(guests: readonly GuestRecord[]): Headcount {
  const { confirmed, open } = countGuests(guests);
  const expected = confirmed + open;
  return { confirmed, open, expected, tables: Math.ceil(expected / DEFAULT_TABLE_SEATS) };
}

/** Der Gesamt-Planbetrag eines Postens in seiner Währung. */
export function effectivePlan(item: BudgetItemRecord, head: Headcount): number {
  if (item.per === 'person') return item.plan * head.expected;
  if (item.per === 'table') return item.plan * head.tables;
  return item.plan;
}

/**
 * Kopien der Posten mit dem Gesamtbetrag in `plan`, nur zum Rechnen. `per` fällt weg, damit ein
 * zweites Auflösen nicht noch einmal vervielfacht; Formulare brauchen deshalb den Originalposten.
 */
export function withEffectivePlans(items: readonly BudgetItemRecord[], head: Headcount): BudgetItemRecord[] {
  return items.map((item) => {
    const copy: BudgetItemRecord = { ...item, plan: effectivePlan(item, head) };
    delete copy.per;
    return copy;
  });
}

/** Auf die kleinste Einheit gerundet; ohne Personen gibt es keinen Wert. */
export function costPerPerson(totalMinor: number, persons: number): number | undefined {
  return persons > 0 ? Math.round(totalMinor / persons) : undefined;
}

export interface OpenPayment {
  /** Der gespeicherte Posten, unverändert. */
  item: BudgetItemRecord;
  dueDate: Day;
  /**
   * Noch zu zahlen, in der Währung des Postens. undefined, wenn in der anderen Währung ohne
   * fixierten Kurs gezahlt wurde, auch kein geltender Kurs vorliegt und die Zahlungen in der
   * Postenwährung allein nicht reichen.
   */
  rest: number | undefined;
  currency: Currency;
  /**
   * Derselbe Rest in der anderen Währung, wie ihn die Budget-Ansicht nennt. Mit fixierten Kursen
   * ist das nicht `rest` zum geltenden Kurs; fehlt er, darf zum geltenden umgerechnet werden.
   */
  counter?: number;
}

/** Posten mit Fälligkeit, bei denen noch etwas offen ist; früheste zuerst. */
export function openPayments(
  items: readonly BudgetItemRecord[],
  payments: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
): OpenPayment[] {
  const open: OpenPayment[] = [];
  for (const item of items) {
    if (!item.dueDate) continue;
    const { currency } = item;
    const plan = effectivePlan(item, head);
    const own = paymentsOf(item.id, payments);
    const actual = sumPayments(own, rate);
    // Ob noch etwas offen ist, entscheidet dieselbe Rechnung wie in der Budget-Ansicht: Bei
    // gemischten Währungen zählt EUR, ein VND-Rest aus Rundung oder fixiertem Kurs also nicht.
    const progress = budgetProgress(totalsFromNative({ EUR: 0, VND: 0, [currency]: plan }, rate), actual);
    let rest: number | undefined;
    let counter: number | undefined;
    if (progress) {
      const lead = progress.rest[0]!;
      if (progress.over || lead.amount === 0) continue;
      // Die Postenwährung fehlt, wenn sie wegen fixierter Kurse das Gegenteil sagt (schon
      // überzahlt): dann den offenen EUR-Betrag umrechnen.
      rest =
        progress.rest.find((part) => part.currency === currency)?.amount ??
        inBoth(lead.amount, lead.currency, rate)![currency];
      counter = progress.rest.find((part) => part.currency !== currency)?.amount;
    } else {
      // Gemischt und ohne Kurs: Die Postenwährung zählt direkt, die andere nur mit fixiertem Kurs.
      const foreign = sumPayments(own.filter((payment) => payment.currency !== currency), rate).total?.[currency];
      if (foreign !== undefined) rest = Math.max(0, plan - actual.native[currency] - foreign);
      else if (actual.native[currency] >= plan) rest = 0;
      if (rest === 0) continue;
    }
    open.push({ item, dueDate: item.dueDate, rest, currency, ...(counter !== undefined && { counter }) });
  }
  return open.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.item.id.localeCompare(b.item.id));
}
