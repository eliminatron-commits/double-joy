// Beträge des Budgets als Text: welche Währung groß steht und was sich ohne Kurs noch sagen lässt.
// Gerechnet wird in selectors.ts und headcount.ts.

import { formatMoney, formatNumber } from '../../lib/i18n/format';
import { costPerPerson, openPayments, type Headcount } from '../../lib/model/headcount';
import type { BudgetProgress, Totals } from '../../lib/model/selectors';
import {
  CURRENCIES,
  type BudgetItemRecord,
  type Currency,
  type Day,
  type Money,
  type PaymentRecord,
} from '../../lib/model/types';

export interface AmountText {
  main: string;
  /** Dieselbe Summe in der anderen Währung. */
  sub?: string;
}

const otherOf = (currency: Currency): Currency => (currency === 'EUR' ? 'VND' : 'EUR');

/** Die einzige Währung, in der etwas eingegeben ist; undefined bei keiner oder beiden. */
function singleCurrency(totals: Totals): Currency | undefined {
  const used = CURRENCIES.filter((currency) => totals.native[currency] !== 0);
  return used.length === 1 ? used[0] : undefined;
}

function nativeText(totals: Totals, fallback: Currency): string {
  const used = CURRENCIES.filter((currency) => totals.native[currency] !== 0);
  return (used.length > 0 ? used : [fallback]).map((currency) => formatMoney(totals.native[currency], currency)).join(' + ');
}

/**
 * Plan und Bezahltes nebeneinander, immer in derselben Währung – sonst ließen sich die zwei Zahlen
 * nicht vergleichen. Ohne geltenden Kurs steht der Plan da, wie er eingegeben ist; dank fixierter
 * Kurse lässt sich das Bezahlte manchmal trotzdem in genau dieser Währung nennen.
 */
export function planAndPaid(plan: Totals, actual: Totals, lead: Currency): { plan: AmountText; paid: AmountText } {
  if (plan.total && actual.total) {
    const other = otherOf(lead);
    const text = (total: Record<Currency, number>): AmountText => ({
      main: formatMoney(total[lead], lead),
      sub: formatMoney(total[other], other),
    });
    return { plan: text(plan.total), paid: text(actual.total) };
  }
  const own = singleCurrency(plan);
  return {
    plan: { main: nativeText(plan, lead) },
    paid: { main: own && actual.total ? formatMoney(actual.total[own], own) : nativeText(actual, own ?? lead) },
  };
}

/** Rest oder Überschreitung; die große Währung zuerst, wenn sie dasselbe sagt wie die andere. */
export function restText(progress: BudgetProgress, lead: Currency): AmountText {
  const main = progress.rest.find((part) => part.currency === lead) ?? progress.rest[0]!;
  const sub = progress.rest.find((part) => part !== main);
  return {
    main: formatMoney(main.amount, main.currency),
    ...(sub && { sub: formatMoney(sub.amount, sub.currency) }),
  };
}

/** Geplante Kosten je Person; ohne Personen oder bei gemischten Währungen ohne Kurs gibt es keine. */
export function perPersonText(plan: Totals, persons: number, lead: Currency): string | undefined {
  const currency = plan.total ? lead : singleCurrency(plan);
  if (!currency) return undefined;
  const each = costPerPerson(plan.total ? plan.total[currency] : plan.native[currency], persons);
  return each === undefined ? undefined : formatMoney(each, currency);
}

/** Rund ein Euro: Was darunter liegt, stammt vom Umrechnen und nicht vom Planen. */
const NEGLIGIBLE: Readonly<Record<Currency, number>> = { EUR: 1_00, VND: 30_000 };

export interface FrameStanding {
  kind: 'over' | 'under' | 'within';
  amount: number;
}

/** Wie der Plan zum Rahmen des Paars steht, in dessen Währung. undefined, wenn sich beide ohne Kurs nicht vergleichen lassen. */
export function frameStanding(plan: Totals, frame: Money): FrameStanding | undefined {
  const { currency } = frame;
  const planned = plan.total ? plan.total[currency] : plan.native[currency];
  if (!plan.total && plan.native[otherOf(currency)] !== 0) return undefined;
  const amount = Math.abs(planned - frame.amount);
  if (amount < NEGLIGIBLE[currency]) return { kind: 'within', amount: 0 };
  return { kind: planned > frame.amount ? 'over' : 'under', amount };
}

/** Womit ein Betrag „je Person“ oder „je Tisch“ malgenommen wird. */
export function basisCount(per: NonNullable<BudgetItemRecord['per']>, head: Headcount): number {
  return per === 'person' ? head.expected : head.tables;
}

/** „52 × 18,00 €“ für einen gespeicherten Posten je Person oder Tisch. */
export function derivation(item: BudgetItemRecord, head: Headcount): string | undefined {
  if (!item.per) return undefined;
  return `${formatNumber(basisCount(item.per, head))} × ${formatMoney(item.plan, item.currency)}`;
}

/**
 * Der offene Rest eines Postens in seiner Währung – dieselbe Rechnung wie bei den fälligen Zahlungen,
 * auch ohne Fälligkeit. undefined, wenn er sich ohne Kurs nicht nennen lässt.
 */
export function openRest(
  item: BudgetItemRecord,
  payments: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
  today: Day,
): number | undefined {
  const [open] = openPayments([{ ...item, dueDate: item.dueDate ?? today }], payments, head, rate);
  return open ? open.rest : 0;
}

export interface QuickAmount {
  kind: 'rest' | 'half' | 'thirty';
  amount: number;
}

/** Schnellwahl für eine Zahlung: der Rest und übliche Anteile am Plan, solange sie nicht darüber liegen. */
export function quickAmounts(plan: number, rest: number | undefined): QuickAmount[] {
  const choices: QuickAmount[] = rest === undefined || rest === 0 ? [] : [{ kind: 'rest', amount: rest }];
  const shares: QuickAmount[] = [
    { kind: 'half', amount: Math.round(plan / 2) },
    { kind: 'thirty', amount: Math.round(plan * 0.3) },
  ];
  return [...choices, ...shares.filter(({ amount }) => amount > 0 && (rest === undefined || amount < rest))];
}
