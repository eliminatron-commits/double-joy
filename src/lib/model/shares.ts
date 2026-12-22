// Anteil einer Kategorie: Ein Posten ohne Titel (aus dem Budget-Start) sagt, wie viel für die Kategorie vorgesehen
// ist. Was das Paar darin einzeln einträgt oder bucht, ist davon schon verplant. Gespeichert bleibt der Anteil,
// der offene Rest wird immer ausgerechnet: So stimmt er nach jeder Preisänderung, jeder Zusage und jedem Löschen,
// und beim Abgleich gibt es keinen fortgeschriebenen Rest, der auseinanderlaufen könnte.

import { effectivePlan, type Headcount } from './headcount';
import { startCategoryId } from './ids';
import { inBoth } from './selectors';
import type { BudgetItemRecord, Currency, PaymentRecord } from './types';

export function isShare(item: BudgetItemRecord): boolean {
  return item.title.trim() === '' && !item.vendorId && !item.standalone && item.categoryId !== undefined;
}

/** Der Anteil, in dem ein Posten schon enthalten ist; undefined, wenn er obendrauf kommt. */
export function shareOf(item: BudgetItemRecord, items: readonly BudgetItemRecord[]): BudgetItemRecord | undefined {
  const { categoryId } = item;
  // Ein umbenannter oder umgezogener Anteil ist selbst ein Stück des Rahmens und steckt in keinem anderen.
  if (categoryId === undefined || isShare(item) || startCategoryId(item.id) !== undefined) return undefined;
  const shares = items
    .filter(isShare)
    // Auf beiden Geräten derselbe, gleich in welcher Reihenfolge die Datensätze ankamen.
    .sort((a, b) => a.id.localeCompare(b.id));
  return shares.find((share) => share.categoryId === categoryId) ?? shares.find((share) => share.includes === categoryId);
}

type Native = Record<Currency, number>;

/** Was je Anteil schon in anderen Posten steckt, in den eingegebenen Währungen. */
function plannedByShare(items: readonly BudgetItemRecord[], head: Headcount): Map<string, Native> {
  const planned = new Map<string, Native>();
  for (const item of items) {
    const share = shareOf(item, items);
    if (!share) continue;
    const native = planned.get(share.id) ?? { EUR: 0, VND: 0 };
    native[item.currency] += effectivePlan(item, head);
    planned.set(share.id, native);
  }
  return planned;
}

/** Ohne Kurs lässt sich die andere Währung nicht vergleichen und zählt nicht. */
function sumIn(currency: Currency, native: Native, rate: number | undefined): number {
  const other = currency === 'EUR' ? 'VND' : 'EUR';
  return native[currency] + (inBoth(native[other], other, rate)?.[currency] ?? 0);
}

/** Was von einem Anteil schon in anderen Posten steckt, in der Währung `currency`. */
export function plannedFrom(
  share: BudgetItemRecord,
  items: readonly BudgetItemRecord[],
  head: Headcount,
  rate: number | undefined,
  currency: Currency = share.currency,
): number {
  const native = plannedByShare(items, head).get(share.id);
  return native ? sumIn(currency, native, rate) : 0;
}

/**
 * Die Posten mit ausgerechnetem Planbetrag (`per` aufgelöst), jeder Anteil ohne das schon Verplante. Ein ganz
 * verplanter Anteil fehlt, solange keine Zahlung an ihm hängt.
 */
export function plannedBudget(
  items: readonly BudgetItemRecord[],
  payments: readonly PaymentRecord[],
  head: Headcount,
  rate: number | undefined,
): BudgetItemRecord[] {
  const byShare = plannedByShare(items, head);
  return items.flatMap((item) => {
    const full = effectivePlan(item, head);
    const native = byShare.get(item.id);
    const planned = native ? sumIn(item.currency, native, rate) : 0;
    const plan = planned === 0 ? full : Math.max(0, full - planned);
    // „Je Person“ ohne Gäste ergibt 0, ist aber nicht verbraucht: Die Zeile bleibt, damit sich das ändern lässt.
    const waiting = full === 0 && item.plan > 0;
    if (planned > 0 && plan === 0 && !waiting && !payments.some((payment) => payment.budgetItemId === item.id)) return [];
    const copy: BudgetItemRecord = { ...item, plan };
    // Fällige Zahlungen rechnen `per` selbst aus und vervielfachten sonst ein zweites Mal.
    delete copy.per;
    return [copy];
  });
}
