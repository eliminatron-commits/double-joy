<script lang="ts">
  import { head } from '../../lib/data.svelte';
  import { formatMoney } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { isPlainPrice } from '../../lib/model/pricing';
  import { inBoth, offerTotal } from '../../lib/model/selectors';
  import type { OfferRecord } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import { listPrice } from './vendor-logic';

  interface Props {
    offer: OfferRecord;
    large?: boolean;
    /** „ab …“: Es gibt weitere, teurere Angebote. */
    from?: boolean;
    /** Mit dem genannten Preis darunter, wenn erst die Gästezahl oder Steuer den Endpreis ergibt. */
    detail?: boolean;
  }

  let { offer, large = false, from = false, detail = false }: Props = $props();

  const total = $derived(offerTotal(offer, head()));
  const both = $derived(total === undefined ? null : inBoth(total, offer.currency, currentRate()));
  const main = $derived(
    total === undefined
      ? listPrice(offer)
      : both
        ? formatMoney(both.EUR, 'EUR')
        : formatMoney(total, offer.currency),
  );
</script>

<!-- Mit Kurs groß in EUR und klein in VND, ohne Kurs wie eingegeben. Groß steht immer der Endpreis. -->
<span class="price" class:large>
  <span class="main">{from ? t('vendors.from', { price: main }) : main}</span>
  {#if both}<span class="sub">{formatMoney(both.VND, 'VND')}</span>{/if}
  {#if detail && total === undefined}
    <span class="sub">{t('vendors.needsGuests')}</span>
  {:else if detail && !isPlainPrice(offer)}
    <span class="sub">{listPrice(offer)}</span>
  {/if}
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
