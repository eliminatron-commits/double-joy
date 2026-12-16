<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatMoney } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { budgetIdForVendor } from '../../lib/model/ids';
  import {
    categoryOf,
    inBoth,
    linkedBudgetItem,
    mailLink,
    mapLink,
    offersOf,
    phoneLink,
    sumPayments,
    vendorPayments,
    zaloLink,
  } from '../../lib/model/selectors';
  import type { OfferRecord, PaymentRecord } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import Badge from '../../lib/ui/Badge.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import DualMoney from '../../lib/ui/DualMoney.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import OfferSheet from './OfferSheet.svelte';
  import Stars from './Stars.svelte';
  import { STATUS_TONE } from './status';
  import VendorSheet from './VendorSheet.svelte';

  interface Props {
    params: { id: string };
  }

  let { params }: Props = $props();

  const vendor = $derived(store.get('vendor', params.id));
  const offers = $derived(offersOf(params.id, store.list('offer'), INTL_LOCALE[i18n.locale]));
  const budgetItems = $derived(store.list('budgetItem'));
  const linked = $derived(linkedBudgetItem(params.id, budgetItems));
  const payments = $derived(vendorPayments(params.id, budgetItems, store.list('payment')));
  const rate = $derived(currentRate());

  let editing = $state(false);
  /** undefined = Formular zu; { id: undefined } = neues Angebot. */
  let offerSheet = $state<{ id: string | undefined }>();
  let picking = $state(false);

  // Wurde der Dienstleister gelöscht (auch auf dem anderen Gerät), gibt es hier nichts mehr zu zeigen.
  $effect(() => {
    if (!vendor) pop();
  });

  function valuesLine(offer: OfferRecord): string {
    return offer.values
      .filter((entry) => entry.label.trim() !== '')
      .map((entry) => `${entry.label}: ${entry.value}`)
      .join(' · ');
  }

  // Feste Kennung: Auch bei doppeltem Tippen oder auf zwei Telefonen entsteht genau ein Posten.
  async function createItem(offer: OfferRecord | undefined): Promise<void> {
    picking = false;
    if (!vendor || linkedBudgetItem(vendor.id, store.list('budgetItem'))) return;
    await store.create(
      'budgetItem',
      {
        title: vendor.name,
        // Eine gelöschte Kategorie bleibt nicht als hängende Kennung am Posten.
        categoryId: categoryOf(vendor.categoryId, store.list('category'))?.id,
        plan: offer?.price ?? 0,
        currency: offer?.currency ?? 'EUR',
        note: '',
        vendorId: vendor.id,
      },
      budgetIdForVendor(vendor.id),
    );
  }

  function onCreate(): void {
    if (offers.length > 0) picking = true;
    else void createItem(undefined);
  }

  function paymentSubtitle(payment: PaymentRecord): string {
    return `${formatDay(payment.date)} · ${t(`budget.kind.${payment.kind}`)}`;
  }
</script>

{#snippet price(offer: OfferRecord)}
  {@const both = inBoth(offer.price, offer.currency, rate)}
  {#if both}
    <span class="main">{formatMoney(both.EUR, 'EUR')}</span>
    <span>{formatMoney(both.VND, 'VND')}</span>
  {:else}
    <span class="main">{formatMoney(offer.price, offer.currency)}</span>
  {/if}
{/snippet}

{#if vendor}
  {@const phone = vendor.phone.trim()}
  {@const zalo = vendor.zalo.trim()}
  {@const email = vendor.email.trim()}
  {@const address = vendor.address.trim()}
  {@const map = mapLink(vendor)}
  <Screen title={vendor.name} onback={pop}>
    {#snippet actions()}
      <button type="button" class="edit" onclick={() => (editing = true)}>{t('common.edit')}</button>
    {/snippet}

    <div class="card">
      <Badge label={t(`vendors.status.${vendor.status}`)} tone={STATUS_TONE[vendor.status]} />
      {#if vendor.rating}<Stars rating={vendor.rating} />{/if}
    </div>

    {#if phone || zalo || email || address || map}
      <List heading={t('vendors.contact')}>
        {#if phone}
          <ListRow title={phone} subtitle={t('vendors.phone')} href={phoneLink(phone)}>
            {#snippet leading()}<Icon name="phone" size={20} />{/snippet}
          </ListRow>
        {/if}
        {#if zalo}
          <ListRow title={zalo} subtitle={t('vendors.zalo')} href={zaloLink(zalo)}>
            {#snippet leading()}<Icon name="phone" size={20} />{/snippet}
          </ListRow>
        {/if}
        {#if email}
          <ListRow title={email} subtitle={t('vendors.email')} href={mailLink(email)}>
            {#snippet leading()}<Icon name="mail" size={20} />{/snippet}
          </ListRow>
        {/if}
        {#if address || map}
          <ListRow title={address || t('vendors.openMap')} subtitle={t('vendors.address')} href={map}>
            {#snippet leading()}<Icon name="map" size={20} />{/snippet}
          </ListRow>
        {/if}
      </List>
    {/if}

    {#if vendor.notes.trim() !== ''}
      <div class="card block">
        <h2>{t('vendors.notes')}</h2>
        <p class="notes">{vendor.notes}</p>
      </div>
    {/if}

    {#if offers.length > 0}
      <List heading={t('vendors.offers')}>
        {#each offers as offer (offer.id)}
          <ListRow
            title={offer.title}
            subtitle={valuesLine(offer)}
            onclick={() => (offerSheet = { id: offer.id })}
          >
            {#snippet trailing()}{@render price(offer)}{/snippet}
          </ListRow>
        {/each}
      </List>
    {:else}
      <p class="empty">{t('vendors.noOffers')}</p>
    {/if}
    <Button variant="secondary" block onclick={() => (offerSheet = { id: undefined })}>
      {t('vendors.addOffer')}
    </Button>

    {#if vendor.status === 'booked'}
      <section class="budget" aria-label={t('vendors.budget.heading')}>
        {#if linked}
          <p class="linked">{t('vendors.budget.linked', { title: linked.title })}</p>
          {#if payments.length > 0}
            <List heading={t('vendors.budget.payments')}>
              {#each payments as payment (payment.id)}
                <ListRow
                  title={formatMoney(payment.amount, payment.currency)}
                  subtitle={paymentSubtitle(payment)}
                  chevron={false}
                />
              {/each}
            </List>
            <div class="card sum">
              <span class="label">{t('vendors.budget.sum')}</span>
              <DualMoney totals={sumPayments(payments, rate)} strong />
            </div>
          {:else}
            <p class="empty">{t('vendors.budget.noPayments')}</p>
          {/if}
        {:else}
          <Button variant="primary" block onclick={onCreate}>{t('vendors.budget.create')}</Button>
        {/if}
      </section>
    {/if}
  </Screen>

  {#if editing}
    <VendorSheet vendorId={vendor.id} onclose={() => (editing = false)} />
  {/if}
  {#if offerSheet}
    {#key offerSheet.id}
      <OfferSheet vendorId={vendor.id} offerId={offerSheet.id} onclose={() => (offerSheet = undefined)} />
    {/key}
  {/if}
  {#if picking}
    <Sheet open title={t('vendors.budget.pickTitle')} onclose={() => (picking = false)}>
      <p class="empty">{t('vendors.budget.pickText')}</p>
      <List>
        {#each offers as offer (offer.id)}
          <ListRow title={offer.title} subtitle={formatMoney(offer.price, offer.currency)} onclick={() => void createItem(offer)} />
        {/each}
        <ListRow title={t('vendors.budget.noAmount')} onclick={() => void createItem(undefined)} />
      </List>
    </Sheet>
  {/if}
{/if}

<style>
  .edit {
    min-width: var(--tap);
    min-height: var(--tap);
    padding: 8px 10px;
    background: none;
    border: 0;
    color: inherit;
  }

  .card {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--gap-small);
    padding: var(--gap);
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius);
  }

  .card.block {
    flex-direction: column;
    align-items: stretch;
  }

  .card.sum {
    justify-content: space-between;
  }

  h2,
  .label {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text-muted);
  }

  .notes {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .empty {
    color: var(--c-text-muted);
    text-align: center;
  }

  .budget {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
  }

  .linked {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .main {
    color: var(--c-text);
    font-weight: 600;
  }
</style>
