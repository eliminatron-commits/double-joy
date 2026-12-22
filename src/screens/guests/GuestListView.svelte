<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatNumber } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t, tn } from '../../lib/i18n/index.svelte';
  import { countGuests, filterGuests, NO_GUEST_FILTER } from '../../lib/model/selectors';
  import type { GuestRecord, GuestStatus, Side } from '../../lib/model/types';
  import Avatar from '../../lib/ui/Avatar.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import { dismissToast, showToast } from '../../lib/ui/toast.svelte';
  import Chip from '../../lib/ui/Chip.svelte';
  import { dietText, groupGuests, nextStatus } from './guest-logic';
  import { sideOptions, sideTone, statusLabel } from './labels';
  import { listView } from './list-view.svelte';

  interface Props {
    onedit: (id: string) => void;
  }

  let { onedit }: Props = $props();

  const filter = $derived(listView.filter);
  const active = $derived(filter.status !== 'all' || filter.side !== 'all' || filter.travel !== 'all');

  const all = $derived(store.list('guest'));
  const counts = $derived(countGuests(all));
  const shown = $derived(filterGuests(all, filter, dietText));
  const hasHouseholds = $derived(all.some((guest) => guest.household.trim() !== ''));
  const grouping = $derived(hasHouseholds ? (listView.grouping ?? 'household') : 'alphabet');
  // Einmal ableiten: Gruppiert und sortiert wird nur bei Änderung von Daten, Filter oder Sprache.
  const groups = $derived(groupGuests(shown, grouping, INTL_LOCALE[i18n.locale]));

  // Personen wie im Kopf darüber, nicht Einträge: Dasselbe Wort trägt auf einem Bildschirm dieselbe Zahl.
  const statuses = $derived<{ value: GuestStatus | 'all'; label: string; persons: number }[]>([
    { value: 'all', label: t('common.all'), persons: counts.persons },
    { value: 'open', label: statusLabel('open'), persons: counts.open },
    { value: 'yes', label: statusLabel('yes'), persons: counts.confirmed },
    { value: 'no', label: statusLabel('no'), persons: counts.declined },
  ]);

  function pickSide(side: Side): void {
    filter.side = filter.side === side ? 'all' : side;
  }

  function clearFilters(): void {
    listView.filter = { ...NO_GUEST_FILTER, query: filter.query };
  }

  /** Höchstens zwei Angaben; eine offene Einladung ist die wichtigste. */
  function subtitle(guest: GuestRecord): string {
    return [
      guest.invited && guest.status === 'open' ? t('guests.invitedOn', { day: formatDay(guest.invited, 'short') }) : '',
      guest.companions > 0 ? tn('guests.companions', guest.companions) : '',
      guest.fromGermany ? t('guests.fromGermanyShort') : '',
      dietText(guest.diet ?? ''),
    ]
      .filter((part) => part !== '')
      .slice(0, 2)
      .join(' · ');
  }

  function advance(guest: GuestRecord): void {
    const before = guest.status;
    const status = nextStatus(before);
    void store.update('guest', guest.id, { status });
    showToast(t('guests.statusChanged', { name: guest.name, status: statusLabel(status) }), t('common.undo'), () => {
      void store.update('guest', guest.id, { status: before });
      dismissToast();
    });
  }
</script>

<div class="tools">
  <SearchField label={t('guests.search')} bind:value={filter.query} />

  <!-- Läuft waagerecht über den Rand hinaus; data-scroll-x nennt der Layout-Prüfung die Absicht. -->
  <div class="chips" role="group" aria-label={t('guests.filters')} data-scroll-x>
    {#each statuses as status (status.value)}
      <Chip pressed={filter.status === status.value} onclick={() => (filter.status = status.value)}>
        {status.label}
        <span class="count">{formatNumber(status.persons)}</span>
      </Chip>
    {/each}
    <span class="gap"></span>
    {#each sideOptions() as side (side.value)}
      <Chip pressed={filter.side === side.value} onclick={() => pickSide(side.value)}>
        <!-- Dieselbe Farbe wie der Kreis vor dem Namen. -->
        <span class="dot {sideTone(side.value)}"></span>{side.label}
      </Chip>
    {/each}
    <span class="gap"></span>
    <Chip
      pressed={filter.travel === 'yes'}
      onclick={() => (filter.travel = filter.travel === 'yes' ? 'all' : 'yes')}
    >
      {t('guests.fromGermanyShort')}
    </Chip>
  </div>

  <div class="line">
    <span class="entries" role="status">{tn('guests.entries', shown.length)}</span>
    {#if active}
      <Button variant="plain" small onclick={clearFilters}>{t('guests.clearFilters')}</Button>
    {/if}
    {#if hasHouseholds}
      <div class="grouping">
        <Segmented
          label={t('guests.grouping.label')}
          options={[
            { value: 'household', label: t('guests.grouping.household') },
            { value: 'alphabet', label: t('guests.grouping.alphabet') },
          ]}
          bind:value={() => grouping, (value) => (listView.grouping = value)}
        />
      </div>
    {/if}
  </div>
</div>

{#if shown.length === 0}
  <p class="none">{t('guests.noMatches')}</p>
{/if}

{#each groups as group (group.key)}
  <List heading={group.label || t('guests.noHousehold')} large={grouping === 'alphabet'}>
    {#snippet trailing()}
      {#if grouping === 'household'}{tn('guests.persons', group.persons)}{/if}
    {/snippet}
    {#each group.guests as guest (guest.id)}
      <ListRow
        title={guest.name}
        subtitle={subtitle(guest)}
        muted={guest.status === 'no'}
        chevron={false}
        onclick={() => onedit(guest.id)}
      >
        {#snippet leading()}
          <Avatar name={guest.name} tone={sideTone(guest.side)} dim={guest.status === 'no'} />
        {/snippet}
        {#snippet action()}
          <button
            type="button"
            class="status"
            aria-label={t('guests.changeStatus', { status: statusLabel(guest.status), name: guest.name })}
            onclick={() => advance(guest)}
          >
            <span class="pill {guest.status}">{statusLabel(guest.status)}</span>
          </button>
        {/snippet}
      </ListRow>
    {/each}
  </List>
{/each}

<style>
  .tools {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .chips {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-inline: calc(-1 * var(--bleed-left)) calc(-1 * var(--bleed-right));
    padding-inline: var(--bleed-left) var(--bleed-right);
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }

  .chips::-webkit-scrollbar {
    display: none;
  }

  /* Trennt die Arten von Filtern: Innerhalb einer Art gilt einer, zwischen den Arten gelten alle zusammen. */
  .gap {
    flex: none;
    width: 1px;
    height: 20px;
    margin-inline: 4px;
    background: var(--c-line);
  }

  .count {
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }

  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }

  .dot.red {
    background: var(--c-accent);
  }

  .dot.jade {
    background: var(--c-ok);
  }

  .dot.gold {
    background: var(--c-gold);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    min-height: var(--tap);
  }

  .entries {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .grouping {
    margin-left: auto;
  }

  .none {
    color: var(--c-text-muted);
    text-align: center;
    padding: 24px 12px;
  }

  .status {
    display: flex;
    align-items: center;
    min-width: var(--tap);
    min-height: var(--tap);
    padding: 0 8px;
    background: none;
    border: 0;
  }

  /* Gleich breite Marken: Beim Weiterschalten springt der Name daneben nicht. */
  .pill {
    min-width: 96px;
    padding: 6px 10px;
    border-radius: 999px;
    font-size: var(--fs-caption);
    font-weight: 600;
    line-height: 1.4;
    text-align: center;
    white-space: nowrap;
    transition:
      background 200ms var(--ease),
      transform 160ms var(--ease);
  }

  .status:active .pill {
    transform: scale(0.94);
  }

  .pill.open {
    box-shadow: inset 0 0 0 1px var(--c-line);
    color: var(--c-text-muted);
  }

  .pill.yes {
    background: var(--c-ok-soft);
    color: var(--c-ok);
  }

  .pill.no {
    background: var(--c-danger-soft);
    color: var(--c-danger);
  }
</style>
