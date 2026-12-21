<script lang="ts">
  import { head, wedding } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatDayHeading, formatNumber } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t, tn } from '../../lib/i18n/index.svelte';
  import { partySize } from '../../lib/model/selectors';
  import { dietSummary, travelBoard, type Lodging, type TravelEntry } from '../../lib/model/travel';
  import type { Day, GuestRecord } from '../../lib/model/types';
  import Avatar from '../../lib/ui/Avatar.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Icon, { type IconName } from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { currentPage, pop, selectTab } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import { showToast } from '../../lib/ui/toast.svelte';
  import GuestSheet from './GuestSheet.svelte';
  import { sideTone } from './labels';
  import Timeline from './Timeline.svelte';
  import { missingTravel, timelineDays } from './travel-logic';

  let selected = $state<Day>();
  let guestId = $state<string>();

  const locale = $derived(INTL_LOCALE[i18n.locale]);
  const guests = $derived(store.list('guest'));
  const date = $derived(wedding()?.date);
  const board = $derived(travelBoard(guests, wedding(), locale));
  const travellers = $derived(
    guests.filter((guest) => guest.fromGermany && guest.status !== 'no').reduce((sum, guest) => sum + partySize(guest), 0),
  );
  const timeline = $derived(
    timelineDays(board.days.map((entry) => entry.day), date).map((day) => ({ day, persons: board.present(day) })),
  );
  // Verschiebt sich die Achse, gilt eine Auswahl außerhalb nicht mehr.
  const day = $derived(timeline.some((entry) => entry.day === selected) ? selected : undefined);
  /** Der Tag, von dem die große Zahl spricht; ohne Reisetage nennt sie alle Reisenden. */
  const focus = $derived(timeline.length > 0 ? (day ?? date) : undefined);

  const shownDays = $derived(day ? board.days.filter((entry) => entry.day === day) : board.days);
  const gaps = $derived(missingTravel(board.missing));
  const diets = $derived(dietSummary(guests, locale));

  const names = (list: readonly GuestRecord[]): string => list.map((guest) => guest.name).join(', ');

  function stay({ from, to }: Lodging): string {
    if (from && to) return t('travel.range', { from: formatDay(from), to: formatDay(to) });
    if (from) return t('travel.from', { day: formatDay(from) });
    return to ? t('travel.until', { day: formatDay(to) }) : '';
  }

  function toGuests(): void {
    selectTab('guests');
    // Von einem anderen Tab aus kann im Gäste-Tab noch eine Unterseite offen sein.
    if (currentPage()) selectTab('guests');
  }

  async function copyDiets(): Promise<void> {
    const lines = diets.map((group) =>
      t('travel.copyLine', {
        label: group.label,
        persons: tn('guests.persons', group.persons),
        names: names(group.guests),
      }),
    );
    await navigator.clipboard.writeText([tn('travel.copyHead', head().expected), ...lines].join('\n'));
    showToast(t('common.copied'));
  }
</script>

{#snippet medal(icon: IconName)}
  <span class="medal"><Icon name={icon} size={22} /></span>
{/snippet}

{#snippet moves(entries: TravelEntry[], word: string)}
  {#each entries as entry (entry.guest.id)}
    <ListRow
      title={entry.guest.name}
      subtitle={[word, entry.lodging].filter(Boolean).join(' · ')}
      onclick={() => (guestId = entry.guest.id)}
    >
      {#snippet leading()}<Avatar name={entry.guest.name} tone={sideTone(entry.guest.side)} />{/snippet}
      {#snippet trailing()}{tn('guests.persons', entry.persons)}{/snippet}
    </ListRow>
  {/each}
{/snippet}

{#snippet timelineHero()}
  <p class="total">
    <span class="number type-display">{formatNumber(focus ? board.present(focus) : travellers)}</span>
    <span class="text">
      {#if day && day !== date}
        {tn('travel.presentOn', travellers, { day: formatDayHeading(day) })}
      {:else if focus}
        {tn('travel.presentAtWedding', travellers)}
      {:else}
        {tn('travel.arriving', travellers)}
      {/if}
    </span>
  </p>
  {#if timeline.length > 0}
    <Timeline
      days={timeline}
      wedding={date}
      selected={day}
      onselect={(next) => (selected = next === day ? undefined : next)}
    />
  {/if}
{/snippet}

<Screen title={t('travel.title')} onback={pop} hero={travellers > 0 ? timelineHero : undefined}>
  {#if travellers === 0}
    <EmptyState icon="arrival" title={t('travel.emptyTitle')} text={t('travel.emptyText')}>
      <Button variant="primary" onclick={toGuests}>{t('travel.toGuests')}</Button>
    </EmptyState>
  {:else}
    <section>
      <div class="heading">
        <h2 class="type-display">{t('travel.board')}</h2>
        {#if day}
          <Button variant="plain" small onclick={() => (selected = undefined)}>{t('travel.allDays')}</Button>
        {/if}
      </div>
      {#each shownDays as entry (entry.day)}
        <List heading={formatDayHeading(entry.day)}>
          {@render moves(entry.arrivals, t('guests.arrival'))}
          {@render moves(entry.departures, t('guests.departure'))}
        </List>
      {:else}
        <p class="muted">{day ? t('travel.noneOnDay') : t('travel.noDates')}</p>
      {/each}
    </section>

    {#if board.lodgings.length > 0}
      <List heading={t('travel.lodgings')} large>
        {#each board.lodgings as lodging (lodging.name)}
          <ListRow title={lodging.name} subtitle={stay(lodging)}>
            {#snippet leading()}{@render medal('bed')}{/snippet}
            {#snippet trailing()}{tn('guests.persons', lodging.persons)}{/snippet}
            {#snippet below()}<span class="muted">{names(lodging.guests)}</span>{/snippet}
          </ListRow>
        {/each}
      </List>
    {/if}

    {#if gaps.length > 0}
      <List heading={t('travel.missing')} large>
        {#each gaps as gap (gap.guest.id)}
          <ListRow
            title={gap.guest.name}
            subtitle={t('travel.missingFields', { fields: gap.fields.map((field) => t(`guests.${field}`)).join(', ') })}
            onclick={() => (guestId = gap.guest.id)}
          >
            {#snippet leading()}<Avatar name={gap.guest.name} tone={sideTone(gap.guest.side)} />{/snippet}
          </ListRow>
        {/each}
      </List>
    {/if}
  {/if}

  <section>
    {#if diets.length > 0}
      <List heading={t('travel.diet')} large>
        {#each diets as group (group.label)}
          <ListRow title={group.label} subtitle={names(group.guests)}>
            {#snippet leading()}{@render medal('diet')}{/snippet}
            {#snippet trailing()}{tn('guests.persons', group.persons)}{/snippet}
          </ListRow>
        {/each}
      </List>
      <p class="muted">{t('travel.dietHint')}</p>
      <Button onclick={() => void copyDiets()}><Icon name="copy" size={20} />{t('travel.copyText')}</Button>
    {:else}
      <h2 class="type-display">{t('travel.diet')}</h2>
      <p class="muted">{t('travel.dietNone')}</p>
    {/if}
  </section>
</Screen>

{#if guestId}
  <GuestSheet {guestId} onclose={() => (guestId = undefined)} />
{/if}

<style>
  .total {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 10px;
  }

  .number {
    font-size: 4.5rem;
    line-height: 0.95;
    color: var(--c-gilt);
  }

  .text {
    flex: 1;
    min-width: 0;
    max-width: 24ch;
    line-height: 1.35;
  }

  section {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 14px;
  }

  section > :global(.button) {
    align-self: flex-start;
  }

  .heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 var(--gap-small);
    min-height: var(--tap);
  }

  .muted {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }

  .medal {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--k-travel);
    color: var(--c-on-accent);
  }
</style>
