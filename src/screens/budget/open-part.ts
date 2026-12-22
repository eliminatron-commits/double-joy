// Rückmeldungen dazu, dass ein Posten im Anteil seiner Kategorie steckt. Gerechnet wird in shares.ts.

import { categoryName, head } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { t } from '../../lib/i18n/index.svelte';
import { titleCategory } from '../../lib/model/selectors';
import { plannedBudget, shareOf } from '../../lib/model/shares';
import type { BudgetItemRecord } from '../../lib/model/types';
import { currentRate } from '../../lib/rates/rates.svelte';
import { dismissToast, showToast } from '../../lib/ui/toast.svelte';

/** Name der Kategorie, deren offener Rest um diesen Posten kleiner ist; undefined, wenn sich nichts ändert. */
export function reducedCategory(item: BudgetItemRecord): string | undefined {
  const items = store.list('budgetItem');
  const share = shareOf(item, items);
  if (!share) return undefined;
  const rest = (among: BudgetItemRecord[]): number =>
    plannedBudget(among, store.list('payment'), head(), currentRate()).find(({ id }) => id === share.id)?.plan ?? 0;
  if (rest(items) === rest(items.filter(({ id }) => id !== item.id))) return undefined;
  return categoryName(titleCategory(share, store.list('category')));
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
