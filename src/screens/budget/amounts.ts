// Beträge des Budgets als Text: welche Währung groß steht und was sich ohne Kurs noch sagen lässt.
// Gerechnet wird in selectors.ts und headcount.ts.

import { formatMoney, formatNumber } from '../../lib/i18n/format';
import { t, tn } from '../../lib/i18n/index.svelte';
import { costPerPerson, type Headcount } from '../../lib/model/headcount';
import type { Obligation } from '../../lib/model/instalments';
import { isPlainPrice, priceCount } from '../../lib/model/pricing';
import type { BudgetProgress, Totals } from '../../lib/model/selectors';
import {
  CURRENCIES,
  type BudgetItemRecord,
  type Currency,
  type Pricing,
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

/** Der genannte Preis mit allem, was dazukommt: „4.500.000 ₫ je Tisch + 5 % Service, mindestens 30 Tische“. */
export function priceText(price: string, { per, min, extra, service, tax }: Pricing, currency: Currency): string {
  const sum = [
    price,
    extra && formatMoney(extra, currency),
    service && t('budget.pricing.lineService', { percent: formatNumber(service, 2) }),
    tax && t('budget.pricing.lineTax', { percent: formatNumber(tax, 2) }),
  ];
  const count = per && min && tn(per === 'person' ? 'budget.persons' : 'budget.tables', min, { n: formatNumber(min) });
  return sum.filter(Boolean).join(' + ') + (count ? `, ${t('budget.pricing.minimum', { count })}` : '');
}

/** „52 × 18,00 € + 10 % Steuer“ für einen gespeicherten Posten, dessen Preis erst ausgerechnet werden muss. */
export function derivation(item: BudgetItemRecord, head: Headcount): string | undefined {
  if (isPlainPrice(item)) return undefined;
  const price = formatMoney(item.plan, item.currency);
  // Die Mindestzahl steckt schon in der Zahl davor.
  const { min: _min, ...pricing } = item;
  return priceText(item.per ? `${formatNumber(priceCount(item, head))} × ${price}` : price, pricing, item.currency);
}

/** „2. Rate von 3“ oder „geplante Zahlung“; undefined beim einfachen Rest. */
export function obligationNote({ part, payment }: Pick<Obligation, 'part' | 'payment'>): string | undefined {
  if (payment) return t('budget.due.planned');
  return part && t('budget.due.part', { index: part.index + 1, count: part.count });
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
