// Was wann zu zahlen ist: der offene Rest eines Postens, aufgeteilt auf seine Raten. Gespeichert sind nur die
// vereinbarten Raten; was davon noch offen ist, ergibt sich immer aus Planbetrag und Zahlungen. So stimmt der Plan
// nach jeder Zahlung, jedem neuen Preis und jeder neuen Gästezahl, und niemand muss Raten einzeln nachführen.

import { effectiveDay } from './dates';
import { effectivePlan, type Headcount } from './headcount';
import { budgetProgress, inBoth, paymentsOf, sumPayments, totalsFromNative } from './selectors';
import { standing } from './shares';
import type { BudgetItemRecord, Currency, Day, Instalment, PaidPart, PaymentRecord } from './types';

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

/** Was nach `payments` an einem Posten offen bleibt. */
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
  const planned = own
    .filter((payment) => today !== undefined && payment.date > today)
    .map((payment): Obligation => {
      const { amount, date, fixedRate } = payment;
      const foreign = payment.currency !== currency;
      const value = foreign ? inBoth(amount, payment.currency, fixedRate ?? rate)?.[currency] : amount;
      const other = currency === 'EUR' ? 'VND' : 'EUR';
      const counter = foreign ? amount : inBoth(amount, currency, fixedRate)?.[other];
      return { key: payment.id, item, dueDate: date, rest: value, currency, payment, ...(counter !== undefined && { counter }) };
    });
  // Was für später eingetragen ist, steht schon für sich da und gehört nicht noch einmal in den Rest.
  const { rest, counter } = itemRest(item, own, head, rate);
  if (rest === 0) return planned;

  const instalments = item.instalments ?? [];
  if (instalments.length === 0) {
    const plain = { key: item.id, item, dueDate: item.dueDate, rest, currency };
    return [...planned, { ...plain, ...(counter !== undefined && { counter }) }];
  }
  const amounts = openAmounts(item, own, head, rest);
  const parts = [...instalments.entries()].flatMap(([index, { id, due }]): Obligation[] =>
    amounts[index] === 0
      ? []
      : [
          {
            key: `${item.id}:${id}`,
            item,
            dueDate: effectiveDay(due, weddingDate),
            rest: amounts[index],
            currency,
            ...(instalments.length > 1 && { part: { id, index, count: instalments.length } }),
          },
        ],
  );
  return [...planned, ...parts];
}

/**
 * Was von jeder Rate noch offen ist, zusammen genau `rest`. Gezahltes deckt die Raten der Reihe nach. Eine
 * beglichene bleibt es auch dann, wenn Gästezahl oder Kurs den Planbetrag danach verändern: Den Unterschied trägt
 * die letzte Rate, sonst stünde eine längst bezahlte Anzahlung wieder als überfällig da.
 */
function openAmounts(
  item: BudgetItemRecord,
  payments: readonly PaymentRecord[],
  head: Headcount,
  rest: number | undefined,
): (number | undefined)[] {
  const instalments = item.instalments ?? [];
  const paid = paidParts(instalments, payments);
  if (rest === undefined) return instalments.map(({ id }) => (paid.has(id) ? 0 : undefined));
  const plan = effectivePlan(item, head);
  let free = Math.max(0, plan - rest - [...paid.values()].reduce((sum, amount) => sum + amount, 0));
  const open = instalmentAmounts(plan, instalments)
    .slice(0, -1)
    .map((amount, index) => {
      if (paid.has(instalments[index]!.id)) return 0;
      const covered = Math.min(free, amount);
      free -= covered;
      return amount - covered;
    });
  open.push(rest - open.reduce((sum, amount) => sum + amount, 0));
  // Ist der Planbetrag stark gesunken, reicht der Rest nicht für alle Raten: Dann entfallen die letzten.
  for (let index = open.length - 1; open[index]! < 0; index -= 1) {
    open[index - 1]! += open[index]!;
    open[index] = 0;
  }
  return open;
}

/** Die beglichenen Raten mit ihrer Höhe. Was sich auf eine entfernte Rate bezieht, zählt nicht mehr. */
function paidParts(instalments: readonly Instalment[], payments: readonly PaymentRecord[]): Map<string, number> {
  const known = new Set(instalments.map(({ id }) => id));
  return new Map(
    payments.flatMap(({ parts = [] }) => parts.filter(({ id }) => known.has(id)).map(({ id, amount }) => [id, amount])),
  );
}

/** Raten, die gedeckt, aber an keiner Zahlung vermerkt sind. Ohne die letzte: Sie trägt immer, was übrig ist. */
export function coveredParts(
  item: BudgetItemRecord,
  payments: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
): PaidPart[] {
  const instalments = item.instalments ?? [];
  const own = paymentsOf(item.id, payments);
  const known = paidParts(instalments, own);
  const amounts = instalmentAmounts(effectivePlan(item, head), instalments);
  const open = openAmounts(item, own, head, itemRest(item, own, head, rate).rest);
  return instalments
    .slice(0, -1)
    .map(({ id }, index) => ({ id, amount: amounts[index]! }))
    .filter(({ id, amount }, index) => amount > 0 && open[index] === 0 && !known.has(id));
}

/**
 * Welche Raten `payment` begleicht: die, für die sie eingetragen wird (`due`), sonst alle, die mit ihr gedeckt sind.
 * `others`: die übrigen Zahlungen.
 */
export function partsPaidBy(
  item: BudgetItemRecord,
  payment: PaymentRecord,
  others: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
  due?: Obligation,
): PaidPart[] {
  if (due?.part && due.rest && standing(due.rest, due.currency, [payment], rate) !== 'open') {
    const { id, index } = due.part;
    return [{ id, amount: instalmentAmounts(effectivePlan(item, head), item.instalments ?? [])[index]! }];
  }
  return coveredParts(item, [...others, payment], head, rate);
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
