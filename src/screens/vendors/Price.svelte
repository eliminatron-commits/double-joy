<script lang="ts">
  import { formatMoney } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { inBoth } from '../../lib/model/selectors';
  import type { OfferRecord } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';

  interface Props {
    offer: OfferRecord;
    large?: boolean;
    /** „ab …“: Es gibt weitere, teurere Angebote. */
    from?: boolean;
  }

  let { offer, large = false, from = false }: Props = $props();

  const both = $derived(inBoth(offer.price, offer.currency, currentRate()));
  const main = $derived(both ? formatMoney(both.EUR, 'EUR') : formatMoney(offer.price, offer.currency));
</script>

<!-- Mit Kurs groß in EUR und klein in VND, ohne Kurs wie eingegeben. -->
<span class="price" class:large>
  <span class="main">{from ? t('vendors.from', { price: main }) : main}</span>
  {#if both}<span class="sub">{formatMoney(both.VND, 'VND')}</span>{/if}
</span>

<style>
  .price {
    display: inline-flex;
    flex-direction: column;
    font-variant-numeric: tabular-nums;
    line-height: 1.3;
  }

  .main {
    font-weight: 600;
  }

  .sub {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .large .main {
    font-size: var(--fs-heading);
    line-height: 1.2;
  }

  .large .sub {
    font-size: var(--fs-small);
  }
</style>
