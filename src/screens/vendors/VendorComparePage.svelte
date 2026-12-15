<script lang="ts">
  import { categoryName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatMoney } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { categoryOf, compareVendors } from '../../lib/model/selectors';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop, push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';

  interface Props {
    /** Leer = ohne Kategorie. */
    params: { categoryId: string };
  }

  let { params }: Props = $props();

  const category = $derived(categoryOf(params.categoryId || undefined, store.list('category')));
  // Ein Dienstleister mit gelöschter Kategorie gilt als „ohne Kategorie“.
  const vendors = $derived(
    store.list('vendor').map((vendor) => ({
      ...vendor,
      categoryId: categoryOf(vendor.categoryId, store.list('category'))?.id,
    })),
  );
  const comparison = $derived(
    compareVendors(vendors, store.list('offer'), category?.id, currentRate(), INTL_LOCALE[i18n.locale]),
  );
  const hasRate = $derived(comparison.columns.every((column) => column.price !== null));
  const NO_VALUE = '–';
</script>

<Screen title={t('vendors.compareView.title', { category: categoryName(category) })} onback={pop}>
  {#if comparison.columns.length === 0}
    <EmptyState title={t('vendors.compareView.emptyTitle')} text={t('vendors.compareView.emptyText')} />
  {:else}
    <div class="scroller" role="region" aria-label={t('vendors.compareView.table')}>
      <table>
        <thead>
          <tr>
            <td class="corner"></td>
            {#each comparison.columns as column (column.offer.id)}
              <th scope="col">
                <span class="vendor">{column.vendor.name}</span>
                <span class="offer">{column.offer.title}</span>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#if hasRate}
            <tr>
              <th scope="row">{t('vendors.compareView.priceEur')}</th>
              {#each comparison.columns as column (column.offer.id)}
                <td>{formatMoney(column.price!.EUR, 'EUR')}</td>
              {/each}
            </tr>
            <tr>
              <th scope="row">{t('vendors.compareView.priceVnd')}</th>
              {#each comparison.columns as column (column.offer.id)}
                <td>{formatMoney(column.price!.VND, 'VND')}</td>
              {/each}
            </tr>
          {:else}
            <tr>
              <th scope="row">{t('vendors.compareView.price')}</th>
              {#each comparison.columns as column (column.offer.id)}
                <td>{formatMoney(column.offer.price, column.offer.currency)}</td>
              {/each}
            </tr>
          {/if}
          {#each comparison.labels as label, index (label)}
            <tr>
              <th scope="row">{label}</th>
              {#each comparison.columns as column (column.offer.id)}
                <td>{column.values[index] ?? NO_VALUE}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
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

<style>
  .scroller {
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius);
  }

  table {
    border-collapse: separate;
    border-spacing: 0;
    font-variant-numeric: tabular-nums;
  }

  th,
  td {
    min-width: 140px;
    padding: 10px 12px;
    text-align: left;
    vertical-align: top;
    border-bottom: 1px solid var(--c-line);
    background: var(--c-surface);
  }

  /* Die Zeilenbeschriftung bleibt beim seitlichen Wischen stehen. */
  th[scope='row'],
  .corner {
    position: sticky;
    left: 0;
    z-index: 1;
    min-width: 110px;
    font-weight: 600;
    color: var(--c-text-muted);
    border-right: 1px solid var(--c-line);
  }

  thead th {
    background: var(--c-surface-2);
  }

  .vendor,
  .offer {
    display: block;
    overflow-wrap: anywhere;
  }

  .vendor {
    font-weight: 600;
  }

  .offer {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .note {
    color: var(--c-text-muted);
    font-size: var(--fs-small);
  }
</style>
