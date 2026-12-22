// Was wann zu zahlen ist: der offene Rest eines Postens, aufgeteilt auf seine Raten. Gespeichert sind nur die
// vereinbarten Raten; was davon noch offen ist, ergibt sich immer aus Planbetrag und Zahlungen. So stimmt der Plan
// nach jeder Zahlung, jedem neuen Preis und jeder neuen Gästezahl, und niemand muss Raten einzeln nachführen.

import { effectiveDay } from './dates';
import { effectivePlan, type Headcount } from './headcount';
import { budgetProgress, inBoth, paymentsOf, sumPayments, totalsFromNative } from './selectors';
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
      const value = valueIn(currency, payment, rate);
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
  const states = partStates(item, own, head, rate);
  const parts = [...instalments.entries()].flatMap(([index, { id, due }]): Obligation[] =>
    states[index]!.open === 0
      ? []
      : [
          {
            key: `${item.id}:${id}`,
            item,
            dueDate: effectiveDay(due, weddingDate),
            rest: states[index]!.open,
            currency,
            ...(instalments.length > 1 && { part: { id, index, count: instalments.length } }),
          },
        ],
  );
  return [...planned, ...parts];
}

/** Der Stand einer Rate, in der Währung des Postens. */
interface PartState {
  id: string;
  /** Ihre Höhe beim heutigen Planbetrag. */
  height: number;
  /** Was Zahlungen davon tragen. */
  carried: number;
  /** undefined, solange ohne Kurs niemand weiß, was noch fehlt. */
  open: number | undefined;
}

/**
 * Jede Zahlung trägt die Raten, die an ihr vermerkt sind; Geld ohne Vermerk deckt die übrigen der Reihe nach. Eine
 * beglichene Rate bleibt es auch dann, wenn Gästezahl, Preis oder Kurs den Planbetrag danach verändern: Den
 * Unterschied trägt die letzte, sonst stünde eine längst bezahlte Anzahlung wieder als überfällig da. Zusammen ist
 * genau `rest` offen.
 */
function partStates(
  item: BudgetItemRecord,
  payments: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
): PartState[] {
  const instalments = item.instalments ?? [];
  const own = paymentsOf(item.id, payments);
  const { rest } = itemRest(item, own, head, rate);
  const carried = new Map(instalments.map(({ id }) => [id, 0]));
  const agreed = new Map<string, number>();
  let loose = 0;
  for (const payment of own) {
    if (!payment.parts?.length) loose += valueIn(item.currency, payment, rate) ?? 0;
    for (const { id, amount, of } of payment.parts ?? []) {
      const before = carried.get(id);
      // Die Rate gibt es nicht mehr: Ihr Geld deckt die übrigen.
      if (before === undefined) loose += amount;
      else carried.set(id, before + amount);
      if (of !== undefined) agreed.set(id, Math.min(of, agreed.get(id) ?? of));
    }
  }
  const states = instalmentAmounts(effectivePlan(item, head), instalments).map((height, index): PartState => {
    const { id } = instalments[index]!;
    const marked = carried.get(id)!;
    const target = agreed.get(id);
    const settled = target !== undefined && marked + loose >= target;
    const covered = Math.min(loose, Math.max(0, (settled ? target : height) - marked));
    // Die letzte bekommt unten den ganzen Unterschied.
    if (index < instalments.length - 1) loose -= covered;
    const open = settled ? 0 : rest === undefined ? undefined : Math.max(0, height - marked - covered);
    return { id, height, carried: marked + covered, open };
  });
  if (rest === undefined || states.length === 0) return states;
  states.at(-1)!.open = rest - states.slice(0, -1).reduce((sum, { open }) => sum + open!, 0);
  // Ist der Planbetrag stark gesunken, reicht der Rest nicht für alle Raten: Dann entfallen die letzten.
  for (let index = states.length - 1; states[index]!.open! < 0; index -= 1) {
    states[index - 1]!.open! += states[index]!.open!;
    states[index]!.open = 0;
  }
  return states;
}

/** Eine Zahlung in der Währung des Postens; undefined, wenn dafür der Kurs fehlt. */
function valueIn(currency: Currency, payment: PaymentRecord, rate: number | undefined): number | undefined {
  if (payment.currency === currency) return payment.amount;
  return inBoth(payment.amount, payment.currency, payment.fixedRate ?? rate)?.[currency];
}

/**
 * Wie sich `payment` auf die Raten verteilt. Was an ihr vermerkt ist, gilt weiter, solange ihr Geld dafür reicht; der
 * Rest geht zuerst an die Rate, für die sie eingetragen wird (`due`), dann der Reihe nach an das, was noch offen ist.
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
  const ids = (item.instalments ?? []).map(({ id }) => id);
  let left = valueIn(item.currency, payment, rate);
  if (ids.length < 2 || left === undefined) return [];
  // Was umgerechnet unter einem Cent liegt, hält keine Rate offen.
  const slack = item.currency === 'VND' ? Math.ceil((payment.fixedRate ?? rate ?? 0) / 100) : payment.currency === 'EUR' ? 0 : 1;
  const given = new Map<string, PaidPart>();
  for (const part of payment.parts ?? []) {
    if (!ids.includes(part.id)) continue;
    given.set(part.id, left + slack >= part.amount ? part : { id: part.id, amount: left });
    left = Math.max(0, left - part.amount);
  }
  const states = partStates(item, [...others, placed(item, { ...payment, parts: [...given.values()] })], head, rate);
  const first = [...given.keys(), due?.part?.id].flatMap((id) => states.find((state) => state.id === id) ?? []);
  for (const { id, height, carried, open = 0 } of new Set([...first, ...states])) {
    const before = given.get(id);
    const last = id === ids.at(-1);
    const more = Math.min(open, !last && left + slack >= open ? open : left);
    if (!before && more === 0) continue;
    // Die letzte trägt jeden Unterschied: Sie gilt nie als beglichen bei einer bestimmten Höhe.
    const of = before?.of ?? (!last && carried + more >= height ? height : undefined);
    given.set(id, { id, amount: (before?.amount ?? 0) + more, ...(of !== undefined && { of }) });
    left = Math.max(0, left - more);
  }
  return [...given.values()].filter(({ amount }) => amount > 0);
}

/** Von einer Zahlung nur, was schon auf Raten verteilt ist. */
function placed(item: BudgetItemRecord, { parts = [], ...payment }: PaymentRecord): PaymentRecord {
  return { ...payment, parts, amount: parts.reduce((sum, { amount }) => sum + amount, 0), currency: item.currency };
}

/**
 * Verteilt die Zahlungen eines Postens neu, wenn sich die Vereinbarung oder die Währung ändert. Zuerst gilt überall, was
 * noch vermerkt ist; erst dann verteilt sich das übrige Geld, nach Tag.
 */
export function spreadPayments(
  item: BudgetItemRecord,
  payments: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
): PaymentRecord[] {
  const own = paymentsOf(item.id, payments);
  const done = own.map((payment) => placed(item, payment));
  for (const [index, payment] of own.entries()) {
    // Ohne fixierten Kurs ist die Zahlung heute vielleicht weniger wert als damals; was sie beglichen hat, bleibt es.
    if ((valueIn(item.currency, payment, rate) ?? 0) <= done[index]!.amount && payment.parts?.length) {
      done[index] = { ...payment, parts: payment.parts.filter(({ amount }) => amount > 0) };
      continue;
    }
    const { parts: _, ...bare } = payment;
    const parts = partsPaidBy(item, payment, done.filter((_other, at) => at !== index), head, rate);
    done[index] = parts.length > 0 ? { ...bare, parts } : bare;
  }
  return done;
}

/**
 * Die Vermerke an den Zahlungen eines Postens, der von `from` nach `to` wechselt. Jede Zahlung rechnet mit ihrem eigenen
 * Kurs, und die vermerkte Höhe einer Rate folgt dem dafür Gezahlten: Zum heutigen Kurs umgerechnet ginge eine Rate
 * wieder auf, die mit einem niedrigeren fixierten Kurs beglichen ist.
 */
export function partsInCurrency(
  payments: readonly PaymentRecord[],
  from: Currency,
  to: Currency,
  rate: number | undefined,
): PaymentRecord[] {
  const converted = payments.map((payment) => ({
    ...payment,
    parts: (payment.parts ?? []).flatMap((part) => {
      const amount = inBoth(part.amount, from, payment.fixedRate ?? rate)?.[to];
      return amount === undefined ? [] : [{ ...part, amount }];
    }),
  }));
  const paidFor = (part: string, list: readonly PaymentRecord[]): number =>
    list.flatMap(({ parts = [] }) => parts.filter(({ id }) => id === part)).reduce((sum, { amount }) => sum + amount, 0);
  return converted.map((payment) => ({
    ...payment,
    parts: payment.parts.map(({ id, amount, of }) => ({
      id,
      amount,
      ...(of !== undefined && { of: Math.floor(of * (paidFor(id, converted) / paidFor(id, payments))) }),
    })),
  }));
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
