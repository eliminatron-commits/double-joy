// Was wann zu zahlen ist: der offene Rest eines Postens, aufgeteilt auf seine Raten. Gespeichert sind nur die
// vereinbarten Raten; was davon noch offen ist, ergibt sich immer aus Planbetrag und Zahlungen. So stimmt der Plan
// nach jeder Zahlung, jedem neuen Preis und jeder neuen Gästezahl, und niemand muss Raten einzeln nachführen.

import { effectiveDay } from './dates';
import { effectivePlan, type Headcount } from './headcount';
import { budgetProgress, inBoth, paymentsOf, sumPayments, totalsFromNative } from './selectors';
import type { BudgetItemRecord, Currency, Day, Instalment, PaymentRecord } from './types';

export interface ItemRest {
  /**
   * Noch zu zahlen, in der Währung des Postens; 0, wenn nichts mehr offen ist. undefined, wenn in der anderen
   * Währung ohne fixierten Kurs gezahlt wurde, auch kein geltender Kurs vorliegt und die Zahlungen in der
   * Postenwährung allein nicht reichen.
   */
  rest: number | undefined;
  /**
   * Derselbe Rest in der anderen Währung, wie ihn die Budget-Ansicht nennt. Mit fixierten Kursen ist das nicht
   * `rest` zum geltenden Kurs; fehlt er, darf zum geltenden umgerechnet werden.
   */
  counter?: number;
}

/** Der offene Rest eines Postens; `payments` ohne künftige Zahlungen. */
export function itemRest(
  item: BudgetItemRecord,
  payments: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
): ItemRest {
  const { currency } = item;
  const plan = effectivePlan(item, head);
  const own = paymentsOf(item.id, payments);
  const actual = sumPayments(own, rate);
  // Ob noch etwas offen ist, entscheidet dieselbe Rechnung wie in der Budget-Ansicht, und zwar in der Währung des
  // Postens: Wer den hier genannten Rest zahlt, ist fertig.
  const progress = budgetProgress(totalsFromNative({ EUR: 0, VND: 0, [currency]: plan }, rate), actual);
  if (progress) {
    const lead = progress.rest[0]!;
    if (progress.over || lead.amount === 0) return { rest: 0 };
    const counter = progress.rest.find((part) => part.currency !== currency)?.amount;
    return { rest: lead.amount, ...(counter !== undefined && { counter }) };
  }
  // Gemischt und ohne Kurs: Die Postenwährung zählt direkt, die andere nur mit fixiertem Kurs.
  const foreign = sumPayments(own.filter((payment) => payment.currency !== currency), rate).total?.[currency];
  if (foreign !== undefined) return { rest: Math.max(0, plan - actual.native[currency] - foreign) };
  return { rest: actual.native[currency] >= plan ? 0 : undefined };
}

/** Die Höhe jeder Rate. Zusammen ergeben sie immer den Planbetrag: Die letzte trägt, was die davor übrig lassen. */
export function instalmentAmounts(plan: number, instalments: readonly Instalment[]): number[] {
  let left = plan;
  return instalments.map(({ amount = 0, percent }, index) => {
    const wanted = percent === undefined ? amount : Math.round((plan * percent) / 100);
    const own = index === instalments.length - 1 ? left : Math.min(left, wanted);
    left -= own;
    return own;
  });
}

/**
 * Feste Beträge als Anteile am Plan. Raten stehen in der Währung ihres Postens: Wechselt er sie, wären 30 Millionen
 * Đồng sonst 300.000 €.
 */
export function inPercent(plan: number, instalments: readonly Instalment[]): Instalment[] {
  return instalments.map(({ amount, ...rest }) =>
    amount === undefined || plan <= 0
      ? rest
      : { ...rest, percent: Math.min(100, Math.round((amount * 10_000) / plan) / 100) },
  );
}

/** Etwas, das noch zu zahlen ist. */
export interface Obligation extends ItemRest {
  /** Eindeutig über alle Posten, für Listen. */
  key: string;
  /** Der gespeicherte Posten, unverändert. */
  item: BudgetItemRecord;
  /** Ohne Frist oder, bei einem Abstand zum Hochzeitstag, ohne Datum: undefined. */
  dueDate: Day | undefined;
  currency: Currency;
  /** Welche Rate das ist; fehlt beim einfachen Rest. */
  part?: { id: string; index: number; count: number };
  /** Eine schon eingetragene Zahlung mit künftigem Datum: Sie zählt erst ab diesem Tag als bezahlt. */
  payment?: PaymentRecord;
}

export interface OpenPayment extends Obligation {
  dueDate: Day;
}

export interface When {
  weddingDate?: Day;
  /** Zahlungen nach diesem Tag gelten als geplant, nicht als bezahlt. Ohne Angabe zählen alle als bezahlt. */
  today?: Day;
}

/** Was an einem Posten noch zu zahlen ist, in der Reihenfolge seiner Raten. */
function obligationsOf(
  item: BudgetItemRecord,
  payments: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
  { weddingDate, today }: When,
): Obligation[] {
  const { currency } = item;
  const own = paymentsOf(item.id, payments);
  const paid = own.filter((payment) => today === undefined || payment.date <= today);
  const { rest, counter } = itemRest(item, paid, head, rate);
  if (rest === 0) return [];

  const planned = own
    .filter((payment) => !paid.includes(payment))
    .map((payment): Obligation => {
      const { amount, date } = payment;
      const foreign = payment.currency !== currency;
      const value = foreign ? inBoth(amount, payment.currency, payment.fixedRate ?? rate)?.[currency] : amount;
      return { key: payment.id, item, dueDate: date, rest: value, currency, payment, ...(foreign && { counter: amount }) };
    });
  const spoken = planned.reduce((sum, entry) => sum + (entry.rest ?? 0), 0);
  let open = rest === undefined ? undefined : Math.max(0, rest - spoken);
  if (open === 0) return planned;

  const instalments = item.instalments ?? [];
  if (instalments.length === 0) {
    const plain = { key: item.id, item, dueDate: item.dueDate, rest: open, currency };
    return [...planned, { ...plain, ...(counter !== undefined && spoken === 0 && { counter }) }];
  }

  // Gezahltes deckt die Raten der Reihe nach: Offen sind also immer die letzten.
  const amounts = instalmentAmounts(effectivePlan(item, head), instalments);
  const parts: Obligation[] = [];
  for (const [index, { id, due }] of [...instalments.entries()].reverse()) {
    const own = open === undefined ? undefined : Math.min(amounts[index]!, open);
    if (own === 0) continue;
    if (open !== undefined) open -= own!;
    parts.unshift({
      key: `${item.id}:${id}`,
      item,
      dueDate: effectiveDay(due, weddingDate),
      rest: own,
      currency,
      ...(instalments.length > 1 && { part: { id, index, count: instalments.length } }),
    });
  }
  return [...planned, ...parts];
}

/** Alles, was noch zu zahlen ist, auch ohne Frist. */
export function obligations(
  items: readonly BudgetItemRecord[],
  payments: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
  when: When = {},
): Obligation[] {
  return items.flatMap((item) => obligationsOf(item, payments, head, rate, when));
}

/** Davon alles mit einem Tag; Früheres zuerst. */
export function openPayments(
  items: readonly BudgetItemRecord[],
  payments: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
  when: When = {},
): OpenPayment[] {
  return obligations(items, payments, head, rate, when)
    .filter((entry): entry is OpenPayment => entry.dueDate !== undefined)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.item.id.localeCompare(b.item.id));
}
