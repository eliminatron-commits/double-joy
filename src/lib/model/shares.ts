// Anteil einer Kategorie: Ein Posten ohne Titel (aus dem Budget-Start) sagt, wie viel für die Kategorie vorgesehen
// ist. Was das Paar darin einzeln einträgt oder bucht, ist davon schon verplant. Gespeichert bleibt der Anteil,
// der offene Rest wird immer ausgerechnet: So stimmt er nach jeder Preisänderung, jeder Zusage und jedem Löschen,
// und beim Abgleich gibt es keinen fortgeschriebenen Rest, der auseinanderlaufen könnte.

import { effectivePlan, type Headcount } from './headcount';
import { startCategoryId } from './ids';
import { budgetProgress, inBoth, paymentsOf, sumPayments, totalsFromNative } from './selectors';
import type { BudgetItemRecord, Currency, PaymentRecord } from './types';

export function isShare(item: BudgetItemRecord): boolean {
  return item.title.trim() === '' && !item.vendorId && item.categoryId !== undefined;
}

/** Wie die Zahlungen zu einem Betrag stehen; undefined, wenn sich beide ohne Kurs nicht vergleichen lassen. */
function standing(
  amount: number,
  currency: Currency,
  payments: readonly PaymentRecord[],
  rate: number | undefined,
): 'open' | 'paid' | 'over' | undefined {
  const plan = totalsFromNative({ EUR: 0, VND: 0, [currency]: amount }, rate);
  const progress = budgetProgress(plan, sumPayments(payments, rate));
  if (!progress) return undefined;
  if (progress.over) return 'over';
  return progress.rest[0]!.amount === 0 ? 'paid' : 'open';
}

/** Ob die Zahlungen den Anteil genau abschließen. `share` mit ausgerechnetem Planbetrag. */
export function closesShare(
  share: BudgetItemRecord,
  payments: readonly PaymentRecord[],
  rate: number | undefined,
): boolean {
  const own = paymentsOf(share.id, payments);
  return isShare(share) && share.plan > 0 && standing(share.plan, share.currency, own, rate) === 'paid';
}

/**
 * Der Betrag, mit dem ein ganz bezahlter Anteil feststeht: Das Geld ist ausgegeben, weitere Posten gehen nicht
 * mehr davon ab, und weder Tageskurs noch Absagen machen wieder einen kleinen fälligen Betrag daraus. Er hängt an
 * der Zahlung und gilt, solange die Zahlungen ihn decken: Fällt eine weg, ist der Anteil von selbst wieder offen.
 */
export function settledPlan(
  item: BudgetItemRecord,
  payments: readonly PaymentRecord[],
  rate: number | undefined,
): number | undefined {
  if (!isShare(item)) return undefined;
  const own = paymentsOf(item.id, payments);
  return own
    .flatMap((payment) => payment.settles ?? [])
    .sort((a, b) => b - a)
    .find((amount) => standing(amount, item.currency, own, rate) !== 'open');
}

/** Der Anteil, in dem ein Posten schon enthalten ist; undefined, wenn er obendrauf kommt. */
export function shareOf(item: BudgetItemRecord, items: readonly BudgetItemRecord[]): BudgetItemRecord | undefined {
  // Ein umbenannter oder umgezogener Anteil ist selbst ein Stück des Rahmens und steckt in keinem anderen.
  if (isShare(item) || startCategoryId(item.id) !== undefined) return undefined;
  return shareFor(item.categoryId, items);
}

/** Der Anteil, der eine Kategorie abdeckt. */
export function shareFor(
  categoryId: string | undefined,
  items: readonly BudgetItemRecord[],
): BudgetItemRecord | undefined {
  if (categoryId === undefined) return undefined;
  const shares = items
    .filter(isShare)
    // Auf beiden Geräten derselbe, gleich in welcher Reihenfolge die Datensätze ankamen.
    .sort((a, b) => a.id.localeCompare(b.id));
  return shares.find((share) => share.categoryId === categoryId) ?? shares.find((share) => share.includes === categoryId);
}

type Native = Record<Currency, number>;

/** Was je Anteil schon in anderen Posten steckt, in den eingegebenen Währungen. `shares`: wovon noch etwas abgeht. */
function plannedByShare(
  items: readonly BudgetItemRecord[],
  shares: readonly BudgetItemRecord[],
  head: Headcount,
): Map<string, Native> {
  const planned = new Map<string, Native>();
  for (const item of items) {
    const share = shareOf(item, shares);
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
  const native = plannedByShare(items, items, head).get(share.id);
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
  const settled = new Map(items.map((item) => [item.id, settledPlan(item, payments, rate)]));
  const open = items.filter(({ id }) => settled.get(id) === undefined);
  const byShare = plannedByShare(items, open, head);
  return items.flatMap((item) => {
    const full = settled.get(item.id) ?? effectivePlan(item, head);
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
