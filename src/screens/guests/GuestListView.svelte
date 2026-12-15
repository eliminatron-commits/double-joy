<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { t, tn, i18n, INTL_LOCALE } from '../../lib/i18n/index.svelte';
  import { countGuests, filterGuests, sortGuests, type GuestFilter } from '../../lib/model/selectors';
  import type { GuestRecord, GuestStatus } from '../../lib/model/types';
  import Badge from '../../lib/ui/Badge.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import { sideLabel, sideOptions, statusLabel, statusOptions } from './labels';

  interface Props {
    filter: GuestFilter;
    onadd: () => void;
    onedit: (id: string) => void;
  }

  let { filter = $bindable(), onadd, onedit }: Props = $props();

  // Die drei Filter liegen hinter einem Knopf: So beginnt die Liste weit oben auf dem Bildschirm.
  let filtersOpen = $state(false);
  const activeFilters = $derived(
    [filter.side, filter.status, filter.travel].filter((value) => value !== 'all').length,
  );

  const all = $derived(store.list('guest'));
  const counts = $derived(countGuests(all));
  // Einmal ableiten: Gefiltert und sortiert wird nur bei Änderung von Daten, Filter oder Sprache.
  const shown = $derived(sortGuests(filterGuests(all, filter), INTL_LOCALE[i18n.locale]));

  const sideFilter = $derived([{ value: 'all' as const, label: t('common.all') }, ...sideOptions()]);
  const statusFilter = $derived([{ value: 'all' as const, label: t('common.all') }, ...statusOptions()]);
  const travelFilter = $derived([
    { value: 'all' as const, label: t('common.all') },
    { value: 'yes' as const, label: t('common.yes') },
    { value: 'no' as const, label: t('common.no') },
  ]);

  function subtitle(guest: GuestRecord): string {
    return [
      sideLabel(guest.side),
      guest.household,
      guest.companions > 0 ? tn('guests.companions', guest.companions) : '',
      guest.fromGermany ? t('guests.fromGermanyShort') : '',
    ]
      .filter((part) => part !== '')
      .join(' · ');
  }

  function tone(status: GuestStatus): 'ok' | 'danger' | 'neutral' {
    if (status === 'yes') return 'ok';
    if (status === 'no') return 'danger';
    return 'neutral';
  }
</script>

{#if all.length === 0}
  <EmptyState title={t('guests.emptyTitle')} text={t('guests.emptyText')}>
    <Button variant="primary" onclick={onadd}>{t('common.add')}</Button>
  </EmptyState>
{:else}
  <p class="counters">
    {t('guests.counters', {
      confirmed: counts.confirmed,
      open: counts.open,
      declined: counts.declined,
      guests: counts.guests,
    })}
  </p>
  <SearchField label={t('guests.search')} bind:value={filter.query} />
  <button
    type="button"
    class="filter-toggle"
    class:open={filtersOpen}
    aria-expanded={filtersOpen}
    onclick={() => (filtersOpen = !filtersOpen)}
  >
    <span>{activeFilters > 0 ? tn('guests.filtersActive', activeFilters) : t('guests.filters')}</span>
    <Icon name="chevron" size={18} />
  </button>
  {#if filtersOpen}
    <Segmented label={t('guests.filterSide')} showLabel options={sideFilter} bind:value={filter.side} />
    <Segmented label={t('guests.filterStatus')} showLabel options={statusFilter} bind:value={filter.status} />
    <Segmented label={t('guests.filterTravel')} showLabel options={travelFilter} bind:value={filter.travel} />
  {/if}

  {#if shown.length === 0}
    <p class="none">{t('guests.noMatches')}</p>
  {:else}
    <List>
      {#each shown as guest (guest.id)}
        <ListRow
          title={guest.name}
          subtitle={subtitle(guest)}
          muted={guest.status === 'no'}
          onclick={() => onedit(guest.id)}
        >
          {#snippet trailing()}
            <Badge label={statusLabel(guest.status)} tone={tone(guest.status)} />
          {/snippet}
        </ListRow>
      {/each}
    </List>
  {/if}
{/if}

<style>
  .counters {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }

  .filter-toggle {
    align-self: flex-start;
    min-height: var(--tap);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius-small);
    color: var(--c-accent);
    font-weight: 600;
  }

  .filter-toggle :global(svg) {
    transform: rotate(90deg);
    transition: transform 150ms ease;
  }

  .filter-toggle.open :global(svg) {
    transform: rotate(-90deg);
  }

  .none {
    color: var(--c-text-muted);
    text-align: center;
    padding: 24px 12px;
  }
</style>
