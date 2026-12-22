// Was beim Eintragen, Buchen, Bezahlen und Löschen mit dem Anteil der Kategorie geschieht. Gerechnet wird in shares.ts.

import { clock } from '../../lib/clock.svelte';
import { categoryName, head, plannedItems } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { t } from '../../lib/i18n/index.svelte';
import { effectivePlan } from '../../lib/model/headcount';
import { paymentsOf, titleCategory } from '../../lib/model/selectors';
import { isShare, plannedBudget, plannedFrom, shareOf } from '../../lib/model/shares';
import type { BudgetItemRecord } from '../../lib/model/types';
import { currentRate } from '../../lib/rates/rates.svelte';
import { dismissToast, showToast } from '../../lib/ui/toast.svelte';
import { openRest } from './amounts';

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

/** Geht der Anteil ganz in einem neuen Posten auf, gilt seine Frist dort weiter: Mit der Zeile verschwände sie sonst. */
export async function inheritDue(item: BudgetItemRecord): Promise<void> {
  const share = shareOf(item, store.list('budgetItem'));
  if (!share?.dueDate || item.dueDate || plannedItems().some(({ id }) => id === share.id)) return;
  await store.update('budgetItem', item.id, { dueDate: share.dueDate });
}

/**
 * Ist der Rest eines Anteils ganz bezahlt, ist er ausgegeben und steht ab dann für sich. Sonst machte jeder neue
 * Tageskurs und jede Absage wieder einen kleinen fälligen Betrag daraus. Fällt die Zahlung weg, ist er wieder offen.
 * `item` mit ausgerechnetem Planbetrag.
 */
export async function settleShare({ id, plan, currency, dueDate }: BudgetItemRecord): Promise<void> {
  const share = store.get('budgetItem', id);
  if (!share || plan === 0 || !isShare({ ...share, standalone: undefined })) return;
  const shown = { ...share, plan, currency, dueDate, per: undefined };
  const paid = openRest(shown, store.list('payment'), head(), currentRate(), clock.today) === 0;
  if (paid === (share.standalone ?? false)) return;
  const reduced = plan !== effectivePlan(share, head());
  await store.update(
    'budgetItem',
    id,
    paid
      ? { standalone: true, ...(reduced && { plan, per: undefined }) }
      : { standalone: undefined, plan: wholeShare(share, store.list('budgetItem')) },
  );
}

/** Beim Abschließen blieb nur der Rest stehen; der ganze Anteil umfasst auch die übrigen Posten. */
function wholeShare(share: BudgetItemRecord, items: BudgetItemRecord[]): number {
  if (!share.standalone) return share.plan;
  const open: BudgetItemRecord = { ...share, standalone: undefined };
  const among = items.map((item) => (item.id === share.id ? open : item));
  return share.plan + plannedFrom(open, among, head(), currentRate());
}

/** Der Posten ohne Titel in dieser Kategorie, wenn darauf schon gezahlt ist. */
export function paidShare(categoryId: string | undefined): BudgetItemRecord | undefined {
  const paid = new Set(store.list('payment').map((payment) => payment.budgetItemId));
  return store
    .list('budgetItem')
    .find((item) => item.categoryId === categoryId && paid.has(item.id) && isShare({ ...item, standalone: undefined }));
}

/** Zahlungen und Frist ziehen zum neuen Posten um; der Anteil ist danach wieder offen und enthält ihn. */
export async function movePayments(from: BudgetItemRecord, to: BudgetItemRecord): Promise<void> {
  const { id, dueDate } = from;
  const plan = wholeShare(from, store.list('budgetItem').filter((item) => item.id !== to.id));
  await Promise.all([
    ...paymentsOf(id, store.list('payment')).map((payment) =>
      store.update('payment', payment.id, { budgetItemId: to.id }),
    ),
    store.update('budgetItem', id, { plan, standalone: undefined, dueDate: undefined }),
    ...(dueDate ? [store.update('budgetItem', to.id, { dueDate })] : []),
  ]);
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
