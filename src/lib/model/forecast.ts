// „Reicht das Geld?“: Der gemeinsame Topf Monat für Monat bis zum Fest. Gespeichert sind nur Rücklage, Monatsbetrag
// und der Tag, an dem sie eingetragen wurden; alles andere folgt aus Plan und Zahlungen.

import type { Obligation } from './instalments';
import { convert, isValidRate } from './money';
import type { Currency, DataOf, Day, PaymentRecord } from './types';

type Savings = DataOf<'savings'>;

export interface ForecastMonth {
  /** JJJJ-MM. */
  month: string;
  /** Was in diesem Monat dazukommt. */
  income: number;
  /** Was in diesem Monat zu zahlen ist. */
  due: number;
  /** Was am Ende des Monats übrig ist; negativ = fehlt. */
  balance: number;
  /** Woraus `due` besteht. */
  entries: Obligation[];
}

export interface Forecast {
  currency: Currency;
  /** Was heute im Topf ist: Rücklage und Monatsbeträge seit dem Eintragen, ohne das seitdem Gezahlte. */
  now: number;
  /** Vom laufenden Monat bis zum Fest oder zur letzten Zahlung, ohne Lücken. */
  months: ForecastMonth[];
  /** Beträge ohne Tag: Sie stehen im Monat der Hochzeit. */
  undated: { count: number; amount: number };
  /** Der Monat, in dem am wenigsten übrig bleibt. */
  tightest: ForecastMonth;
  /** Fehlt, wenn das Geld reicht. */
  short?: {
    /** Der erste Monat, in dem es nicht reicht. */
    month: string;
    /** Was dort fehlt. */
    amount: number;
    /** Was im schlechtesten Monat fehlt; größer als `amount`, wenn es danach noch enger wird. */
    most: number;
    /** So viel mehr im Monat reicht für alles. Fehlt, wenn es schon im laufenden Monat nicht reicht. */
    extra?: number;
  };
}

/** Mehrbeträge werden aufgerundet, wie man einen Dauerauftrag einrichtet. */
const EXTRA_STEP: Readonly<Record<Currency, number>> = { EUR: 10_00, VND: 100_000 };

const monthOf = (day: Day): string => day.slice(0, 7);

function monthIndex(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}

function monthAt(index: number): string {
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/**
 * Seit dem Eintragen aus dem Topf gezahlt, auch am selben Tag, wenn die Zahlung da noch nicht eingetragen war. Wer eine
 * gezählte Zahlung danach auf einen späteren Tag verlegt, zahlt sie erst dann.
 */
function spentSince({ asOf, counted }: Savings, payments: readonly PaymentRecord[], today: Day): PaymentRecord[] {
  return payments.filter(({ id, date }) => date <= today && (date > asOf || (date === asOf && !counted.includes(id))));
}

/** In die Währung des Topfs; undefined ohne Kurs. */
function valueIn(currency: Currency, amount: number, from: Currency, rate: number | undefined): number | undefined {
  if (from === currency) return amount;
  return isValidRate(rate) ? convert(amount, from, currency, rate) : undefined;
}

/** Was heute im Topf ist; der Monatsbetrag kommt ab dem Monat nach dem Eintragen dazu. */
export function potToday(
  savings: Savings,
  payments: readonly PaymentRecord[],
  rate: number | undefined,
  today: Day,
): number | undefined {
  const { saved, monthly, currency, asOf } = savings;
  let pot = saved + monthly * Math.max(0, monthIndex(monthOf(today)) - monthIndex(monthOf(asOf)));
  for (const { amount, currency: from, fixedRate } of spentSince(savings, payments, today)) {
    const value = valueIn(currency, amount, from, fixedRate ?? rate);
    if (value === undefined) return undefined;
    pot -= value;
  }
  return pot;
}

export interface ForecastInput {
  savings: Savings;
  /** Alles noch zu Zahlende, auch ohne Frist. */
  obligations: readonly Obligation[];
  payments: readonly PaymentRecord[];
  weddingDate: Day;
  rate: number | undefined;
  today: Day;
}

/** undefined, wenn sich ein Betrag ohne Kurs nicht in die Währung des Topfs umrechnen lässt. */
export function forecast({
  savings,
  obligations,
  payments,
  weddingDate,
  rate,
  today,
}: ForecastInput): Forecast | undefined {
  const { currency, monthly } = savings;
  const now = potToday(savings, payments, rate, today);
  const due = obligations.map((entry) => ({
    entry,
    amount:
      entry.currency !== currency && entry.counter !== undefined
        ? entry.counter
        : entry.rest === undefined
          ? undefined
          : valueIn(currency, entry.rest, entry.currency, rate),
  }));
  if (now === undefined || due.some(({ amount }) => amount === undefined)) return undefined;

  const first = monthIndex(monthOf(today));
  // Nach dem Fest bleibt für Beträge ohne Tag nur der laufende Monat.
  const wedding = Math.max(first, monthIndex(monthOf(weddingDate)));
  const placed = due.map(({ entry, amount }) => ({
    entry,
    amount: amount!,
    index: entry.dueDate ? Math.max(first, monthIndex(monthOf(entry.dueDate))) : wedding,
  }));
  const last = Math.max(wedding, ...placed.map(({ index }) => index));

  const months: ForecastMonth[] = [];
  let balance = now;
  for (let index = first; index <= last; index += 1) {
    const own = placed.filter((part) => part.index === index);
    const sum = own.reduce((all, part) => all + part.amount, 0);
    const income = index === first ? 0 : monthly;
    balance += income - sum;
    months.push({ month: monthAt(index), income, due: sum, balance, entries: own.map(({ entry }) => entry) });
  }

  const undated = placed.filter(({ entry }) => entry.dueDate === undefined);
  const tightest = months.reduce((low, month) => (month.balance < low.balance ? month : low));
  const missing = months.find((month) => month.balance < 0);
  const step = EXTRA_STEP[currency];
  const extra = missing
    ? Math.max(...months.map((month, index) => (month.balance < 0 ? -month.balance / index : 0)))
    : 0;
  return {
    currency,
    now,
    months,
    undated: { count: undated.length, amount: undated.reduce((sum, { amount }) => sum + amount, 0) },
    tightest,
    ...(missing && {
      short: {
        month: missing.month,
        amount: -missing.balance,
        most: -tightest.balance,
        ...(Number.isFinite(extra) && { extra: Math.ceil(extra / step) * step }),
      },
    }),
  };
}
