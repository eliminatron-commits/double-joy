// Der noch nicht verplante Teil einer Kategorie ist ein Posten ohne Titel (meist aus dem Budget-Start). Was das
// Paar einzeln einträgt oder bucht, geht davon ab, und beim Löschen kommt es zurück. Sonst zählte derselbe
// Saal doppelt, und der Plan wüchse oder schrumpfte, ohne dass jemand weiß, warum.

import { categoryName, head } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { t } from '../../lib/i18n/index.svelte';
import { effectivePlan } from '../../lib/model/headcount';
import { budgetIdForStart, startCategoryId } from '../../lib/model/ids';
import { inBoth, isOpenPart } from '../../lib/model/selectors';
import type { BudgetItemRecord, CategoryRecord, Currency } from '../../lib/model/types';
import { currentRate } from '../../lib/rates/rates.svelte';
import { dismissToast, showToast } from '../../lib/ui/toast.svelte';

interface Adjustment {
  /** Die Kategorie, deren Planwert sich geändert hat. */
  category: CategoryRecord | undefined;
  undo: () => Promise<void>;
}

/** In Vietnam steckt der Saal oft im Tischpreis: Dann hat das Paar eine der beiden Kategorien ausgelassen. */
const COMBINED: Readonly<Record<string, string>> = { venue: 'catering', catering: 'venue' };

function openPartIn(categoryId: string, except: string): BudgetItemRecord | undefined {
  const payments = store.list('payment');
  return store
    .list('budgetItem')
    .find((item) => item.id !== except && item.categoryId === categoryId && isOpenPart(item, payments));
}

function openPartFor(item: BudgetItemRecord): BudgetItemRecord | undefined {
  const category = store.get('category', item.categoryId);
  if (!category) return undefined;
  const own = openPartIn(category.id, item.id);
  // Eine Löschmarke zählt: Ist der eigene Teil schon verbraucht, geht nichts von der anderen Kategorie ab.
  if (own || store.peek(budgetIdForStart(category.id))) return own;
  const partner = store.list('category').find(({ tpl }) => tpl !== undefined && tpl === COMBINED[category.tpl ?? '']);
  return partner && openPartIn(partner.id, item.id);
}

/** Schreibt einen Posten so zurück, wie er war, mit neuem Zeitstempel. */
async function putBack({ id, type, updatedAt: _updatedAt, deleted: _deleted, ...data }: BudgetItemRecord): Promise<void> {
  await store.create(type, data, id);
}

/** Zieht den Preis eines neuen Postens ab. Ohne Kurs für die andere Währung bleibt der Planwert stehen. */
export async function takeFromOpenPart(
  item: BudgetItemRecord,
  price: number,
  currency: Currency,
): Promise<Adjustment | undefined> {
  const open = openPartFor(item);
  if (!open) return undefined;
  const plan = effectivePlan(open, head());
  const booked = currency === open.currency ? price : inBoth(price, currency, currentRate())?.[open.currency];
  // „Je Tisch“ mit noch leerer Gästeliste ergibt 0: Der eingetragene Preis soll trotzdem stehen bleiben.
  if (!booked || plan === 0) return undefined;
  await Promise.all([
    plan > booked
      ? // Was übrig bleibt, ist ein Betrag und kein Preis je Person oder Tisch mehr.
        store.update('budgetItem', open.id, { plan: plan - booked, ...(open.per && { per: undefined }) })
      : store.remove(open.id),
    store.update('budgetItem', item.id, {
      taken: { id: open.id, amount: Math.min(plan, booked), currency: open.currency },
    }),
  ]);
  return {
    category: store.get('category', open.categoryId),
    undo: async () => {
      await Promise.all([putBack(open), store.update('budgetItem', item.id, { taken: undefined })]);
    },
  };
}

/** Gibt zurück, was beim Eintragen abging – nur, solange der Teil noch unverplant ist oder ganz verbraucht war. */
async function giveBack({ taken }: BudgetItemRecord): Promise<Adjustment | undefined> {
  if (!taken) return undefined;
  const open = store.get('budgetItem', taken.id);
  const category = store.get('category', open ? open.categoryId : startCategoryId(taken.id));
  if (!category) return undefined;
  if (!open) {
    const { id, amount, currency } = taken;
    await store.create('budgetItem', { title: '', categoryId: category.id, plan: amount, currency, note: '' }, id);
    return { category, undo: () => store.remove(id) };
  }
  if (!isOpenPart(open, store.list('payment')) || open.per || open.currency !== taken.currency) return undefined;
  await store.update('budgetItem', open.id, { plan: open.plan + taken.amount });
  return { category, undo: () => putBack(open) };
}

/** Löscht einen Posten; „Rückgängig“ stellt ihn und den Planwert seiner Kategorie wieder her. */
export async function removeBudgetItem(item: BudgetItemRecord): Promise<void> {
  // Gleichzeitig, auch beim Zurückholen: Die Summe springt dazwischen nicht.
  const [, back] = await Promise.all([store.remove(item.id), giveBack(item)]);
  const text = back ? t('budget.item.removedAdjusted', { category: categoryName(back.category) }) : t('common.deleted');
  showToast(text, t('common.undo'), () => {
    dismissToast();
    void back?.undo();
    void putBack(item);
  });
}
