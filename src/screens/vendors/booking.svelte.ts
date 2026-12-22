// „Gebucht“ und der Budgetposten dazu. Der Posten entsteht nie von allein: Welcher Preis als Plan gilt,
// entscheidet das Paar – beim Buchen bietet der Hinweis am unteren Rand den Weg dorthin an.

import { categoryName, head } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { t } from '../../lib/i18n/index.svelte';
import { effectivePlan } from '../../lib/model/headcount';
import { budgetIdForVendor } from '../../lib/model/ids';
import { categoryOf, inBoth, linkedBudgetItem, offersOf, paymentsOf } from '../../lib/model/selectors';
import type { Currency, OfferRecord } from '../../lib/model/types';
import { currentRate } from '../../lib/rates/rates.svelte';
import { currentPage, push } from '../../lib/ui/nav.svelte';
import { dismissToast, showToast } from '../../lib/ui/toast.svelte';

/** Dienstleister, für den gerade der Preis des Budgetpostens gewählt wird (Auswahl auf seiner Seite). */
export const booking = $state<{ picking: string | undefined }>({ picking: undefined });

function openItem(id: string): void {
  dismissToast();
  push('budgetItem', { id });
}

/**
 * Ein Posten ohne Titel ist der noch nicht verplante Teil seiner Kategorie. Was gebucht ist, geht davon ab;
 * sonst zählte derselbe Saal doppelt. Ohne Kurs für die andere Währung bleibt er stehen.
 */
export async function takeFromOpenPart(categoryId: string, price: number, currency: Currency): Promise<boolean> {
  const payments = store.list('payment');
  const open = store
    .list('budgetItem')
    .find(
      (item) =>
        item.categoryId === categoryId &&
        item.title.trim() === '' &&
        !item.vendorId &&
        paymentsOf(item.id, payments).length === 0,
    );
  if (!open) return false;
  const plan = effectivePlan(open, head());
  const booked = currency === open.currency ? price : inBoth(price, currency, currentRate())?.[open.currency];
  // „Je Tisch“ mit noch leerer Gästeliste ergibt 0: Der eingetragene Preis soll trotzdem stehen bleiben.
  if (!booked || plan === 0) return false;
  // Was übrig bleibt, ist ein Betrag und kein Preis je Person oder Tisch mehr.
  if (plan > booked) await store.update('budgetItem', open.id, { plan: plan - booked, ...(open.per && { per: undefined }) });
  else await store.remove(open.id);
  return true;
}

/** Feste Kennung: Auch bei doppeltem Tippen oder auf zwei Telefonen entsteht genau ein Posten. */
export async function createBudgetItem(vendorId: string, offer: OfferRecord | undefined): Promise<void> {
  booking.picking = undefined;
  const vendor = store.get('vendor', vendorId);
  if (!vendor || linkedBudgetItem(vendor.id, store.list('budgetItem'))) return;
  // Eine gelöschte Kategorie bleibt nicht als hängende Kennung am Posten.
  const category = categoryOf(vendor.categoryId, store.list('category'));
  const item = await store.create(
    'budgetItem',
    {
      title: vendor.name,
      categoryId: category?.id,
      plan: offer?.price ?? 0,
      currency: offer?.currency ?? 'EUR',
      note: '',
      vendorId: vendor.id,
    },
    budgetIdForVendor(vendor.id),
  );
  const adjusted = category && offer && (await takeFromOpenPart(category.id, offer.price, offer.currency));
  const text = adjusted
    ? t('vendors.budget.createdAdjusted', { category: categoryName(category) })
    : t('vendors.budget.created');
  showToast(text, t('vendors.budget.open'), () => openItem(item.id));
}

/** Mit Angeboten fragt die Seite des Dienstleisters nach dem Preis, ohne entsteht der Posten sofort. */
export function requestBudgetItem(vendorId: string): void {
  if (offersOf(vendorId, store.list('offer')).length > 0) booking.picking = vendorId;
  else void createBudgetItem(vendorId, undefined);
}

/** Rückmeldung nach dem Buchen; `offer` ist das im Vergleich gewählte Angebot. */
export function announceBooked(vendorId: string, offer?: OfferRecord): void {
  const linked = linkedBudgetItem(vendorId, store.list('budgetItem'));
  if (linked) {
    showToast(t('vendors.status.booked'), t('vendors.budget.open'), () => openItem(linked.id));
    return;
  }
  showToast(t('vendors.status.booked'), t('vendors.budget.create'), () => {
    dismissToast();
    if (offer) {
      void createBudgetItem(vendorId, offer);
      return;
    }
    requestBudgetItem(vendorId);
    // Der Hinweis steht auch noch da, wenn die Seite schon verlassen ist; die Auswahl liegt auf ihr.
    const page = currentPage();
    const there = page?.name === 'vendor' && page.params?.id === vendorId;
    if (booking.picking && !there) push('vendor', { id: vendorId });
  });
}
