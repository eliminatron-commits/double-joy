// „Gebucht“ und der Budgetposten dazu. Der Posten entsteht nie von allein: Welcher Preis als Plan gilt,
// entscheidet das Paar – beim Buchen bietet der Hinweis am unteren Rand den Weg dorthin an.

import { categoryName } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { t } from '../../lib/i18n/index.svelte';
import { budgetIdForVendor } from '../../lib/model/ids';
import { categoryOf, linkedBudgetItem, offersOf } from '../../lib/model/selectors';
import type { OfferRecord } from '../../lib/model/types';
import { currentPage, push } from '../../lib/ui/nav.svelte';
import { dismissToast, showToast } from '../../lib/ui/toast.svelte';
import { takeFromOpenPart } from '../budget/open-part';

/** Dienstleister, für den gerade der Preis des Budgetpostens gewählt wird (Auswahl auf seiner Seite). */
export const booking = $state<{ picking: string | undefined }>({ picking: undefined });

function openItem(id: string): void {
  dismissToast();
  push('budgetItem', { id });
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
  const adjusted = offer && (await takeFromOpenPart(item, offer.price, offer.currency));
  const text = adjusted
    ? t('vendors.budget.createdAdjusted', { category: categoryName(adjusted.category) })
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

/** Rückmeldung nach dem Zurücknehmen einer Buchung: Der Posten bleibt, denn eine Anzahlung kann schon weg sein. */
export function announceUnbooked(vendorId: string): void {
  const linked = linkedBudgetItem(vendorId, store.list('budgetItem'));
  if (linked) showToast(t('vendors.budget.kept'), t('vendors.budget.open'), () => openItem(linked.id));
}
