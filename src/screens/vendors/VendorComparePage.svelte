<script lang="ts">
  import { categoryName, head } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t, tn } from '../../lib/i18n/index.svelte';
  import { categoryOf, compareVendors, offerTotal, type ComparisonColumn } from '../../lib/model/selectors';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop, push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import EstimateSheet from '../guests/EstimateSheet.svelte';
  import { announceBooked } from './booking.svelte';
  import Price from './Price.svelte';
  import Seal from './Seal.svelte';
  import { cheapest } from './vendor-logic';

  interface Props {
    /** Leer = ohne Kategorie. */
    params: { categoryId: string };
  }

  let { params }: Props = $props();

  const category = $derived(categoryOf(params.categoryId || undefined, store.list('category')));
  const comparison = $derived(
    compareVendors(
      store.list('vendor'),
      store.list('offer'),
      category?.id,
      currentRate(),
      INTL_LOCALE[i18n.locale],
      store.list('category'),
      head(),
    ),
  );
  const columns = $derived(comparison.columns);
  /** Ein Preis je Tisch ohne Gästezahl lässt sich nicht vergleichen. */
  const waiting = $derived(columns.some(({ offer }) => offerTotal(offer, head()) === undefined));
  const hasRate = $derived(waiting || columns.every((column) => column.price !== null));
  const counted = $derived(!waiting && head().expected > 0 && columns.some(({ offer }) => offer.per));
  let estimating = $state(false);
  const best = $derived.by(() => {
    if (columns.length < 2) return [];
    const offers = cheapest(columns.map((column) => column.offer), head(), currentRate());
    return columns.filter((column) => offers.includes(column.offer));
  });

  async function book({ vendor, offer }: ComparisonColumn): Promise<void> {
    await store.update('vendor', vendor.id, { status: 'booked' });
    announceBooked(vendor.id, offer);
  }
</script>

{#snippet hero()}
  <div class="summary">
    <CategoryMark {category} size={44} />
    <div>
      {#if best.length === 1}
        <p>{t('vendors.compareView.cheapest')}</p>
        <p class="winner type-display">{best[0]!.vendor.name}</p>
      {/if}
      <p class="count">{tn('vendors.standing.offers', columns.length)}</p>
    </div>
  </div>
{/snippet}

<Screen
  title={t('vendors.compareView.title', { category: categoryName(category) })}
  onback={pop}
  hero={columns.length > 0 ? hero : undefined}
>
  {#if columns.length === 0}
    <EmptyState
      icon="vendors"
      title={t('vendors.compareView.emptyTitle')}
      text={t('vendors.compareView.emptyText')}
    />
  {:else}
    <!-- Der Bereich scrollt seitlich und muss dafür auch mit der Tastatur erreichbar sein. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroller" role="region" aria-label={t('vendors.compareView.table')} tabindex="0">
      <table class:pair={columns.length === 2}>
        <thead>
          <tr>
            <td class="corner"></td>
            {#each columns as column (column.offer.id)}
              <th scope="col">
                <span class="vendor">{column.vendor.name}</span>
                <span class="offer">{column.offer.title}</span>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{t('vendors.compareView.price')}</th>
            {#each columns as column (column.offer.id)}
              <td class:best={best.includes(column)}>
                <Price offer={column.offer} detail />
                {#if best.includes(column)}
                  <span class="tag">{t('vendors.cheapest')}</span>
                {/if}
              </td>
            {/each}
          </tr>
          {#each comparison.labels as label, index (label)}
            <tr>
              <th scope="row">{label}</th>
              {#each columns as column (column.offer.id)}
                <td>{column.values[index] ?? t('vendors.noValue')}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
        <tfoot>
          <tr>
            <td class="corner"></td>
            {#each columns as column (column.offer.id)}
              <td>
                {#if column.vendor.status === 'booked'}
                  <span class="booked"><Seal station="booked" size={26} />{t('vendors.status.booked')}</span>
                {:else}
                  <Button
                    small
                    aria-label={t('vendors.compareView.bookNamed', {
                      vendor: column.vendor.name,
                      offer: column.offer.title,
                    })}
                    onclick={() => void book(column)}
                  >
                    {t('vendors.compareView.book')}
                  </Button>
                {/if}
              </td>
            {/each}
          </tr>
        </tfoot>
      </table>
    </div>
    {#if waiting}
      <div class="ask">
        <p>{t('budget.pricing.needsGuests')}</p>
        <Button small onclick={() => (estimating = true)}>{t('budget.pricing.estimate')}</Button>
      </div>
    {:else if counted}
      {@const { expected, tables } = head()}
      <p class="note">
        {tn('vendors.compareView.basedOn', expected, {
          n: formatNumber(expected),
          tables: tn('budget.tables', tables, { n: formatNumber(tables) }),
        })}
      </p>
    {/if}
    {#if !hasRate}
      <p class="note">{t('common.rateMissing')}</p>
    {/if}
  {/if}

  {#if comparison.withoutOffer.length > 0}
    <List heading={t('vendors.compareView.withoutOffer')}>
      {#each comparison.withoutOffer as vendor (vendor.id)}
        <ListRow title={vendor.name} onclick={() => push('vendor', { id: vendor.id })} />
      {/each}
    </List>
  {/if}
</Screen>

{#if estimating}<EstimateSheet onclose={() => (estimating = false)} />{/if}

<style>
  .summary {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .summary div {
    min-width: 0;
  }

  .winner {
    color: var(--c-gilt);
    overflow-wrap: anywhere;
  }

  .count {
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  /* Randlos: Angeschnittene Spalten zeigen, dass es seitlich weitergeht. */
  .scroller {
    margin: 0 calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    overflow-x: auto;
    overscroll-behavior-x: contain;
    -webkit-overflow-scrolling: touch;
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  .scroller:focus-visible {
    outline-offset: -3px;
  }

  table {
    min-width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    font-variant-numeric: tabular-nums;
  }

  th,
  td {
    min-width: 158px;
    max-width: 220px;
    padding: 12px;
    text-align: left;
    vertical-align: top;
    overflow-wrap: anywhere;
    border-bottom: 1px solid var(--c-line);
    background: var(--c-surface);
  }

  /* Zwei Angebote passen nebeneinander auf den Bildschirm; ab drei wird gewischt. */
  .pair {
    table-layout: fixed;
    width: 100%;
  }

  .pair th,
  .pair td {
    min-width: 0;
    max-width: none;
  }

  .pair .corner {
    width: calc(92px + var(--bleed-left));
  }

  tfoot td {
    border-bottom: 0;
  }

  /* Die Zeilenbeschriftung bleibt beim seitlichen Wischen stehen. */
  th[scope='row'],
  .corner {
    position: sticky;
    left: 0;
    z-index: 1;
    min-width: calc(96px + var(--bleed-left));
    max-width: calc(116px + var(--bleed-left));
    padding-left: var(--bleed-left);
    font-size: var(--fs-small);
    font-weight: 400;
    color: var(--c-text-muted);
    border-right: 1px solid var(--c-line);
  }

  .vendor,
  .offer {
    display: block;
  }

  .vendor {
    font-weight: 600;
    line-height: 1.3;
  }

  .offer {
    margin-top: 2px;
    font-size: var(--fs-caption);
    font-weight: 400;
    color: var(--c-text-muted);
  }

  td.best {
    background: var(--c-ok-soft);
  }

  .tag {
    display: block;
    margin-top: 6px;
    font-size: var(--fs-caption);
    font-weight: 600;
    color: var(--c-ok);
  }

  .booked {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: var(--tap);
    font-weight: 600;
  }

  .ask {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .ask p,
  .note {
    color: var(--c-text-muted);
    font-size: var(--fs-small);
  }
</style>
