<script lang="ts">
  // Der Preis, der als Plan gilt – und ob schon Gezahltes zu diesem Dienstleister gehört.
  import { head, itemTitle, payments, plannedItems } from '../../lib/data.svelte';
  import { formatMoney } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { isPlainPrice } from '../../lib/model/pricing';
  import { offerTotal, paymentsOf, sumPayments } from '../../lib/model/selectors';
  import type { OfferRecord, VendorRecord } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import { planAndPaid } from '../budget/amounts';
  import { paidShare } from '../budget/open-part';
  import { booking, createBudgetItem } from './booking.svelte';
  import { listPrice } from './vendor-logic';

  interface Props {
    vendor: VendorRecord;
    offers: readonly OfferRecord[];
  }

  let { vendor, offers }: Props = $props();

  /** Der Anteil der Kategorie, auf den schon gezahlt ist, mit seinem Rest als Planbetrag. */
  const share = $derived.by(() => {
    const paid = paidShare(vendor.categoryId);
    return paid && plannedItems().find(({ id }) => id === paid.id);
  });
  // Auch erst geplante Zahlungen ziehen mit um.
  const paidText = $derived.by(() => {
    if (!share) return '';
    const paid = sumPayments(paymentsOf(share.id, payments()), currentRate());
    return planAndPaid(paid, paid, share.currency).paid.main;
  });
  let takeover = $state(true);

  /** Der Endpreis, dahinter der genannte Preis, wenn er etwas anderes sagt. */
  function priceText(offer: OfferRecord): string {
    const total = offerTotal(offer, head());
    if (total === undefined || isPlainPrice(offer)) return listPrice(offer);
    return `${formatMoney(total, offer.currency)} · ${listPrice(offer)}`;
  }
</script>

<Sheet open title={t('vendors.budget.create')} onclose={() => (booking.picking = undefined)}>
  {#if share}
    <Toggle label={t('vendors.budget.takeover', { title: itemTitle(share), paid: paidText })} bind:checked={takeover} />
  {/if}
  <p>{t('vendors.budget.pickText')}</p>
  <List>
    {#each offers as offer (offer.id)}
      <ListRow
        title={offer.title}
        subtitle={priceText(offer)}
        onclick={() => void createBudgetItem(vendor.id, offer, takeover)}
      />
    {/each}
    <!-- Mit übernommenen Zahlungen gibt es schon einen Betrag: „0 geplant, 800 bezahlt“ hieße „über dem Plan“. -->
    {#if share && takeover && share.plan > 0}
      {@const { plan: price, currency } = share}
      <ListRow
        title={t('vendors.budget.asPlanned')}
        subtitle={formatMoney(price, currency)}
        onclick={() => void createBudgetItem(vendor.id, { price, currency }, true)}
      />
    {:else}
      <ListRow
        title={t('vendors.budget.noAmount')}
        onclick={() => void createBudgetItem(vendor.id, undefined, takeover)}
      />
    {/if}
  </List>
</Sheet>

<style>
  p {
    color: var(--c-text-muted);
  }
</style>
