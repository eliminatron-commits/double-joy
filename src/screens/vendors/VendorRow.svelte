<script lang="ts">
  import { head } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { offersOf } from '../../lib/model/selectors';
  import type { VendorRecord } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import Price from './Price.svelte';
  import Seal from './Seal.svelte';
  import Stars from './Stars.svelte';
  import type { Station } from './vendor-logic';
  import { cheapest } from './vendor-logic';

  interface Props {
    vendor: VendorRecord & { status: Station };
    /** Im Bereich ist jemand anderes gebucht: Der Preis tritt zurück, der gebuchte springt ins Auge. */
    quiet?: boolean;
  }

  let { vendor, quiet = false }: Props = $props();

  const offers = $derived(offersOf(vendor.id, store.list('offer')));
  const best = $derived(cheapest(offers, head(), currentRate())[0]);
</script>

<li class="row">
  <button type="button" onclick={() => push('vendor', { id: vendor.id })}>
    <span class="seal"><Seal station={vendor.status} size={36} /></span>
    <span class="text">
      <span class="name">{vendor.name}</span>
      <span class="sub">
        <span>{t(`vendors.status.${vendor.status}`)}</span>
        {#if vendor.rating}<span class="rating"><Stars rating={vendor.rating} /></span>{/if}
      </span>
    </span>
    {#if best}
      <span class="price" class:quiet><Price offer={best} from={offers.length > 1} /></span>
    {:else if offers.length > 0}
      <!-- Verschiedene Währungen ohne Kurs: Welches günstiger ist, lässt sich nicht sagen. -->
      <span class="price sub">{tn('vendors.standing.offers', offers.length)}</span>
    {/if}
    <span class="chevron"><Icon name="chevron" size={18} /></span>
  </button>
</li>

<style>
  .row {
    position: relative;
  }

  .row + :global(.row)::before {
    content: '';
    position: absolute;
    top: 0;
    left: calc(var(--bleed-left) + 52px);
    right: 0;
    border-top: 1px solid var(--c-line);
  }

  button {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 66px;
    padding: 11px var(--bleed-right) 11px var(--bleed-left);
    background: none;
    border: 0;
    text-align: left;
    color: inherit;
  }

  button:active {
    background: var(--c-surface-2);
  }

  .seal {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    color: var(--c-accent);
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .name {
    overflow-wrap: anywhere;
    line-height: 1.3;
  }

  .sub {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 10px;
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .rating {
    display: flex;
    color: var(--c-accent);
  }

  .price {
    flex: none;
    max-width: 48%;
    text-align: right;
  }

  .quiet {
    color: var(--c-text-muted);
  }

  .quiet :global(.main) {
    font-weight: 400;
  }

  .chevron {
    display: flex;
    margin: 0 -4px 0 -4px;
  }

  .chevron :global(svg) {
    stroke: var(--c-gold);
  }
</style>
