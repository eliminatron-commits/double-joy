// Anteil einer Kategorie: Ein Posten ohne Titel (aus dem Budget-Start) sagt, wie viel für die Kategorie vorgesehen
// ist. Was das Paar darin einzeln einträgt oder bucht, ist davon schon verplant. Gespeichert bleibt der Anteil,
// der offene Rest wird immer ausgerechnet: So stimmt er nach jeder Preisänderung, jeder Zusage und jedem Löschen,
// und beim Abgleich gibt es keinen fortgeschriebenen Rest, der auseinanderlaufen könnte.

import { budgetIdForStart, startCategoryId, templateCategoryId, templateCategoryKey } from './ids';
import { inBoth, paymentsOf, sumPayments } from './selectors';
import type { BudgetItemRecord, Currency, PaymentRecord } from './types';

export function isShare(item: BudgetItemRecord): boolean {
  return item.title.trim() === '' && !item.vendorId && item.categoryId !== undefined;
}

/** In Vietnam steckt der Saal oft im Tischpreis: Dann hat das Paar eine der beiden Kategorien ausgelassen. */
const COMBINED: Readonly<Record<string, string>> = { venue: 'catering', catering: 'venue' };

/** Der Anteil, in dem ein Posten schon enthalten ist; undefined, wenn er obendrauf kommt. */
export function shareOf(item: BudgetItemRecord, items: readonly BudgetItemRecord[]): BudgetItemRecord | undefined {
  const { categoryId } = item;
  // Ein umbenannter oder umgezogener Anteil ist selbst ein Stück des Rahmens und steckt in keinem anderen.
  if (categoryId === undefined || isShare(item) || startCategoryId(item.id) !== undefined) return undefined;
  const shareIn = (id: string): BudgetItemRecord | undefined =>
    items
      .filter((entry) => entry.categoryId === id && isShare(entry))
      // Auf beiden Geräten derselbe, gleich in welcher Reihenfolge die Datensätze ankamen.
      .sort((a, b) => a.id.localeCompare(b.id))[0];
  const own = shareIn(categoryId);
  if (own || items.some((entry) => entry.id === budgetIdForStart(categoryId))) return own;
  const partner = COMBINED[templateCategoryKey(categoryId) ?? ''];
  return partner === undefined ? undefined : shareIn(templateCategoryId(partner));
}

type Native = Record<Currency, number>;

/** Was je Anteil schon in anderen Posten steckt, in den eingegebenen Währungen. */
function plannedByShare(items: readonly BudgetItemRecord[]): Map<string, Native> {
  const planned = new Map<string, Native>();
  for (const item of items) {
    const share = shareOf(item, items);
    if (!share) continue;
    const native = planned.get(share.id) ?? { EUR: 0, VND: 0 };
    native[item.currency] += item.plan;
    planned.set(share.id, native);
  }
  return planned;
}

/** Ohne Kurs lässt sich die andere Währung nicht vergleichen und zählt nicht. */
function sumIn(currency: Currency, native: Native, rate: number | undefined): number {
  const other = currency === 'EUR' ? 'VND' : 'EUR';
  return native[currency] + (inBoth(native[other], other, rate)?.[currency] ?? 0);
}

/** Was von einem Anteil schon in anderen Posten steckt, in der Währung `currency`; `items` mit ausgerechnetem Planbetrag. */
export function plannedFrom(
  share: BudgetItemRecord,
  items: readonly BudgetItemRecord[],
  currency: Currency,
  rate: number | undefined,
): number {
  const native = plannedByShare(items).get(share.id);
  return native ? sumIn(currency, native, rate) : 0;
}

/**
 * Ersetzt jeden Anteil durch das, was davon noch nicht verplant ist; ist nichts übrig, fehlt er.
 * `items` mit ausgerechnetem Planbetrag.
 */
export function withOpenShares(
  items: readonly BudgetItemRecord[],
  payments: readonly PaymentRecord[],
  rate: number | undefined,
): BudgetItemRecord[] {
  const byShare = plannedByShare(items);
  return items.flatMap((item) => {
    const native = byShare.get(item.id);
    const planned = native ? sumIn(item.currency, native, rate) : 0;
    if (planned === 0) return [item];
    // Was auf den Anteil selbst schon gezahlt ist, bleibt darin stehen.
    const actual = sumPayments(paymentsOf(item.id, payments), rate);
    const paid = actual.total?.[item.currency] ?? actual.native[item.currency];
    const plan = Math.max(item.plan - planned, paid);
    return plan === 0 ? [] : [{ ...item, plan }];
  });
}
