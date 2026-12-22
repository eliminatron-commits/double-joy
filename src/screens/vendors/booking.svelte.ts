// „Gebucht“ und der Budgetposten dazu. Der Posten entsteht nie von allein: Welcher Preis als Plan gilt,
// entscheidet das Paar – beim Buchen bietet der Hinweis am unteren Rand den Weg dorthin an.

import { store } from '../../lib/db/store.svelte';
import { t } from '../../lib/i18n/index.svelte';
import { budgetIdForVendor } from '../../lib/model/ids';
import { pricingOf } from '../../lib/model/pricing';
import { categoryOf, linkedBudgetItem, offersOf } from '../../lib/model/selectors';
import type { Money, OfferRecord, Pricing } from '../../lib/model/types';
import { currentPage, push } from '../../lib/ui/nav.svelte';
import { dismissToast, showToast } from '../../lib/ui/toast.svelte';
import { movePayments, paidShare, reducedCategory } from '../budget/open-part';

/** Dienstleister, für den gerade der Preis des Budgetpostens gewählt wird (Auswahl auf seiner Seite). */
export const booking = $state<{ picking: string | undefined }>({ picking: undefined });

function openItem(id: string): void {
  dismissToast();
  push('budgetItem', { id });
}

/**
 * Feste Kennung: Auch bei doppeltem Tippen oder auf zwei Telefonen entsteht genau ein Posten. `takeover`: Was auf
 * den Anteil der Kategorie schon gezahlt ist, gehört zu diesem Dienstleister.
 */
export async function createBudgetItem(
  vendorId: string,
  offer: ({ price: number; currency: Money['currency'] } & Pricing) | undefined,
  takeover = false,
): Promise<void> {
  booking.picking = undefined;
  const vendor = store.get('vendor', vendorId);
  if (!vendor || linkedBudgetItem(vendor.id, store.list('budgetItem'))) return;
  // Eine gelöschte Kategorie bleibt nicht als hängende Kennung am Posten.
  const category = categoryOf(vendor.categoryId, store.list('category'));
  const data = {
    title: vendor.name,
    categoryId: category?.id,
    plan: offer?.price ?? 0,
    currency: offer?.currency ?? 'EUR',
    // Der Posten rechnet wie das Angebot: Mit jeder Zusage oder Absage stimmt auch sein Betrag.
    ...pricingOf(offer ?? {}),
    note: '',
    vendorId: vendor.id,
  };
  const paid = takeover ? paidShare(category?.id) : undefined;
  const item = await store.create('budgetItem', data, budgetIdForVendor(vendor.id));
  if (paid) await movePayments(paid, item);
  const reduced = reducedCategory(item);
  let text = t('vendors.budget.created');
  if (paid) text = t('vendors.budget.createdPaid');
  else if (reduced) text = t('vendors.budget.createdAdjusted', { category: reduced });
  showToast(text, t('vendors.budget.open'), () => openItem(item.id));
}

/** Ist auf den Anteil der Kategorie schon gezahlt, muss das Paar sagen, ob das dieser Dienstleister war. */
function mayBePaid(vendorId: string): boolean {
  return paidShare(store.get('vendor', vendorId)?.categoryId) !== undefined;
}

/** Mit Angeboten fragt die Seite des Dienstleisters nach dem Preis, ohne entsteht der Posten sofort. */
export function requestBudgetItem(vendorId: string): void {
  if (offersOf(vendorId, store.list('offer')).length > 0 || mayBePaid(vendorId)) booking.picking = vendorId;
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
    if (offer && !mayBePaid(vendorId)) {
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
