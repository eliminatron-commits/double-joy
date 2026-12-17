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
  const byId = $derived(new Map(guests.map((guest) => [guest.id, guest])));
  /** Jede Zeile nennt die Seite des Gasts, dazu die Notiz – so sind alle Zeilen gleich aufgebaut. */
  function subtitle(guestId: string, note: string): string {
    const guest = byId.get(guestId);
    return [guest ? sideLabel(guest.side) : '', note.trim()].filter((part) => part !== '').join(' · ');
  }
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
                {@const sum = sums.bySide[side][currency]}
                <!-- Leere Felder zeigen einen Strich: Das Auge soll auf den Beträgen landen, die es gibt. -->
                <td class="num" class:zero={sum === 0}>
                  {#if sum === 0}
                    <span aria-hidden="true">–</span><span class="visually-hidden">{formatMoney(0, currency)}</span>
                  {:else}
                    {formatMoney(sum, currency)}
                  {/if}
                </td>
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
      <ListRow
        title={byId.get(gift.guestId)?.name ?? ''}
        subtitle={subtitle(gift.guestId, gift.note)}
        onclick={() => onedit(gift.id)}
      >
        {#snippet trailing()}
          <span class="amount">{formatMoney(gift.amount, gift.currency)}</span>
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
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text);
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

  .zero {
    color: var(--c-text-muted);
  }

  /* Die Gesamtzeile ist die Überschrift der Tabelle: größer und kräftiger als die Zeilen darüber. */
  .total th,
  .total td {
    font-size: var(--fs-body);
    font-weight: 700;
    color: var(--c-text);
    border-top: 2px solid var(--c-gold);
  }

  .amount {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
    font-variant-numeric: tabular-nums;
  }
</style>
