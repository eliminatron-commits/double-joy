// Was beim Eintragen, Buchen, Bezahlen und Löschen mit dem Anteil der Kategorie geschieht. Gerechnet wird in shares.ts.

import { categoryName, head, plannedItems } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { t } from '../../lib/i18n/index.svelte';
import { paymentsOf, titleCategory } from '../../lib/model/selectors';
import { isShare, plannedBudget, settledPlan, shareFor, shareOf } from '../../lib/model/shares';
import type { BudgetItemRecord } from '../../lib/model/types';
import { currentRate } from '../../lib/rates/rates.svelte';
import { dismissToast, showToast } from '../../lib/ui/toast.svelte';

/** Ein Anteil, von dem andere Posten abgehen: noch nicht ganz bezahlt. */
export function isOpenShare(item: BudgetItemRecord): boolean {
  return isShare(item) && settledPlan(item, store.list('payment'), currentRate()) === undefined;
}

/** Der offene Anteil, in dem ein Posten steckt. */
function openShareOf(item: BudgetItemRecord): BudgetItemRecord | undefined {
  return shareOf(item, store.list('budgetItem').filter(isOpenShare));
}

/** Name der Kategorie, deren offener Rest um diesen Posten kleiner ist; undefined, wenn sich nichts ändert. */
export function reducedCategory(item: BudgetItemRecord): string | undefined {
  const items = store.list('budgetItem');
  const share = openShareOf(item);
  if (!share) return undefined;
  const rest = (among: BudgetItemRecord[]): number =>
    plannedBudget(among, store.list('payment'), head(), currentRate()).find(({ id }) => id === share.id)?.plan ?? 0;
  if (rest(items) === rest(items.filter(({ id }) => id !== item.id))) return undefined;
  return categoryName(titleCategory(share, store.list('category')));
}

/**
 * Legt einen Posten an oder ändert ihn. Geht der Anteil dabei ganz in ihm auf, gilt dessen Frist hier weiter: Mit dem
 * Rest verschwände sie sonst aus allen Terminansichten.
 */
export async function keepingDue<T extends BudgetItemRecord | undefined>(change: () => Promise<T>): Promise<T> {
  const withRest = (): Set<string> =>
    new Set(plannedItems().flatMap((item) => (item.plan > 0 && isOpenShare(item) ? [item.id] : [])));
  const before = withRest();
  const item = await change();
  const share = item && openShareOf(item);
  if (!item || !share?.dueDate || item.dueDate || !before.has(share.id) || withRest().has(share.id)) return item;
  await store.update('budgetItem', item.id, { dueDate: share.dueDate });
  return item;
}

/** Ein anderer Betrag im Formular macht einen ganz bezahlten Anteil wieder auf. */
export async function reopenShare(id: string): Promise<void> {
  for (const payment of paymentsOf(id, store.list('payment'))) {
    if (payment.settles !== undefined) await store.update('payment', payment.id, { settles: undefined });
  }
}

/** Der Anteil, der diese Kategorie abdeckt, wenn darauf schon gezahlt ist. */
export function paidShare(categoryId: string | undefined): BudgetItemRecord | undefined {
  const share = shareFor(categoryId, store.list('budgetItem'));
  return share && paymentsOf(share.id, store.list('payment')).length > 0 ? share : undefined;
}

/** Zahlungen und Frist ziehen zum neuen Posten um; der Anteil ist danach wieder offen und enthält ihn. */
export async function movePayments({ id, dueDate }: BudgetItemRecord, to: BudgetItemRecord): Promise<void> {
  for (const payment of paymentsOf(id, store.list('payment'))) {
    await store.update('payment', payment.id, { budgetItemId: to.id, settles: undefined });
  }
  // Ohne Betrag wird an einem Posten nie etwas fällig: Dann bleibt die Frist, wo noch etwas offen ist.
  if (!dueDate || to.plan === 0) return;
  await store.update('budgetItem', id, { dueDate: undefined });
  await store.update('budgetItem', to.id, { dueDate });
}

/** Löscht einen Posten; „Rückgängig“ schreibt ihn mit neuem Zeitstempel zurück. */
export async function removeBudgetItem(item: BudgetItemRecord): Promise<void> {
  const category = reducedCategory(item);
  await store.remove(item.id);
  const text = category ? t('budget.item.removedAdjusted', { category }) : t('common.deleted');
  showToast(text, t('common.undo'), () => {
    dismissToast();
    const { id, type, updatedAt: _updatedAt, deleted: _deleted, ...data } = item;
    void store.create(type, data, id);
  });
}
