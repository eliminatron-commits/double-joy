<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { formatMoney } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { giftsOf, sortGuests, sumGifts } from '../../lib/model/selectors';
  import { CURRENCIES, type Side } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { sideLabel } from './labels';

  interface Props {
    onadd: () => void;
    onedit: (id: string) => void;
  }

  let { onadd, onedit }: Props = $props();

  const guests = $derived(store.list('guest'));
  const sums = $derived(sumGifts(store.list('gift'), guests));
  // Geschenke ohne bestehenden Gast zählen nirgends (auch nicht in der Liste).
  const rows = $derived.by(() => {
    const gifts = store.list('gift');
    return sortGuests(guests, INTL_LOCALE[i18n.locale]).flatMap((guest) => giftsOf(guest.id, gifts));
  });
  const names = $derived(new Map(guests.map((guest) => [guest.id, guest.name])));
  const sides: Side[] = ['bride', 'groom', 'both'];
</script>

{#if rows.length === 0}
  {#if guests.length === 0}
    <EmptyState title={t('gifts.needGuestsTitle')} text={t('gifts.needGuestsText')} />
  {:else}
    <EmptyState title={t('gifts.emptyTitle')} text={t('gifts.emptyText')}>
      <Button variant="primary" onclick={onadd}>{t('common.add')}</Button>
    </EmptyState>
  {/if}
{:else}
  <div class="card">
    <div class="scroller">
      <table>
        <caption>{t('gifts.summary')}</caption>
        <thead>
          <tr>
            <th scope="col"><span class="visually-hidden">{t('gifts.sideColumn')}</span></th>
            {#each CURRENCIES as currency (currency)}
              <th scope="col" class="num">{currency}</th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each sides as side (side)}
            <tr>
              <th scope="row">{sideLabel(side)}</th>
              {#each CURRENCIES as currency (currency)}
                <td class="num">{formatMoney(sums.bySide[side][currency], currency)}</td>
              {/each}
            </tr>
          {/each}
          <tr class="total">
            <th scope="row">{t('gifts.total')}</th>
            {#each CURRENCIES as currency (currency)}
              <td class="num">{formatMoney(sums.total[currency], currency)}</td>
            {/each}
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <List>
    {#each rows as gift (gift.id)}
      <ListRow title={names.get(gift.guestId) ?? ''} subtitle={gift.note} onclick={() => onedit(gift.id)}>
        {#snippet trailing()}
          {formatMoney(gift.amount, gift.currency)}
        {/snippet}
      </ListRow>
    {/each}
  </List>
{/if}

<style>
  .card {
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius);
    padding: var(--gap-small) var(--gap);
  }

  .scroller {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-small);
  }

  caption {
    text-align: left;
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
    padding-bottom: 6px;
  }

  th,
  td {
    padding: 8px 6px;
    border-top: 1px solid var(--c-line);
    text-align: left;
    font-weight: 400;
    white-space: nowrap;
  }

  thead th {
    border-top: 0;
    font-weight: 600;
  }

  tbody th {
    font-weight: 600;
  }

  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .total th,
  .total td {
    font-weight: 700;
    border-top: 2px solid var(--c-gold);
  }
</style>
