<script lang="ts">
  import { untrack } from 'svelte';
  import { clock } from '../../lib/clock.svelte';
  import { agendaInput, wedding } from '../../lib/data.svelte';
  import { formatDay, formatDayHeading, formatMonth } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { checkDay, type BirthDays } from '../../lib/lunar/day-check';
  import { formatLunar } from '../../lib/lunar/format';
  import { moonPhase } from '../../lib/lunar/lunar';
  import Moon from '../../lib/lunar/Moon.svelte';
  import { monthMap } from '../../lib/model/agenda';
  import type { Day } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { currentPage, pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import EventSheet from '../program/EventSheet.svelte';
  import TaskSheet from '../tasks/TaskSheet.svelte';
  import AgendaList from './AgendaList.svelte';
  import DayPanel from './DayPanel.svelte';
  import Explain from './Explain.svelte';
  import GoodDaysSheet from './GoodDaysSheet.svelte';
  import IcsSheet from './IcsSheet.svelte';
  import { dayInMonth, monthCells, monthOf, searchStart, shiftMonth } from './month';
  import MonthSheet from './MonthSheet.svelte';
  import Verdict from './Verdict.svelte';

  interface Props {
    params?: { day?: Day };
  }

  let { params = {} }: Props = $props();

  let day = $state<Day>(untrack(() => params.day ?? clock.today));
  let sheet = $state<'find' | 'share' | 'task' | 'appointment'>();
  let top = $state<HTMLElement>();

  // Der gewählte Tag steht auch im Seitenstapel: Wer von einem Eintrag zurückkommt, landet wieder dort.
  const page = untrack(currentPage);
  $effect(() => {
    if (page?.name === 'calendar') page.params = { day };
  });

  // Der gezeigte Monat ist immer der des gewählten Tages: Mond, Blatt und Tag gehören zusammen.
  const month = $derived(monthOf(day));
  const date = $derived(wedding()?.date);
  const births = $derived<BirthDays>({ birthA: wedding()?.birthA, birthB: wedding()?.birthB });
  const entries = $derived(monthMap(agendaInput(true), month));
  const cells = $derived(monthCells(month, entries, births));
  const check = $derived(checkDay(day, births));
  const today = $derived(entries.get(day) ?? []);
  const from = $derived(searchStart(month, clock.today));

  function turn(delta: 1 | -1): void {
    day = dayInMonth(shiftMonth(month, delta), clock.today);
  }

  function pick(next: Day): void {
    day = next;
    sheet = undefined;
    // Der Zugang zur Suche liegt unter dem Kalender; der gefundene Tag soll im Blatt zu sehen sein.
    top?.closest('[data-scroll]')?.scrollTo?.({ top: 0 });
  }
</script>

<Screen title={t('calendar.title')} onback={pop}>
  {#snippet actions()}
    <button class="icon-button" type="button" onclick={() => (sheet = 'share')} aria-label={t('calendar.ics.open')}>
      <Icon name="share" />
    </button>
  {/snippet}

  {#snippet hero()}
    <div class="top" bind:this={top}>
      <div class="words">
        <h2 class="month type-display" aria-live="polite">{formatMonth(month)}</h2>
        <p class="chosen">{formatDayHeading(day)}</p>
        <p class="phase">{t(`lunar.phase.${moonPhase(day).name}`)}</p>
      </div>
      <div class="halo"><Moon {day} size="96px" /></div>
    </div>
    <div class="turn">
      <button class="icon-button" type="button" onclick={() => turn(-1)} aria-label={t('calendar.previous')}>
        <Icon name="back" />
      </button>
      <button class="icon-button" type="button" onclick={() => turn(1)} aria-label={t('calendar.next')}>
        <Icon name="chevron" />
      </button>
      <span class="gap"></span>
      <button class="pill" type="button" onclick={() => (day = clock.today)}>{t('calendar.today')}</button>
      {#if date}
        <button class="pill" type="button" onclick={() => (day = date)}>{t('calendar.wedding')}</button>
      {/if}
    </div>
    <MonthSheet
      {month}
      {cells}
      selected={day}
      today={clock.today}
      wedding={date}
      onselect={(next) => (day = next)}
      onturn={turn}
    />
  {/snippet}

  <DayPanel
    {check}
    {births}
    isWedding={day === date}
    adoptable={day >= clock.today && day !== date && (check.rating === 'good' || !date)}
  />

  <section class="section">
    <div class="heading">
      <h2 class="type-display">{t('calendar.onThisDay')}</h2>
      <div class="add">
        <Button small onclick={() => (sheet = 'task')} aria-label={t('calendar.addTask')}>
          <Icon name="plus" size={18} />{t('calendar.kinds.task')}
        </Button>
        <Button small onclick={() => (sheet = 'appointment')} aria-label={t('calendar.addAppointment')}>
          <Icon name="plus" size={18} />{t('calendar.appointment')}
        </Button>
      </div>
    </div>
    {#if today.length > 0}
      <AgendaList entries={today} sameDay />
    {:else}
      <p class="muted">{t('calendar.nothing')}</p>
    {/if}
  </section>

  <div class="section">
    <List>
      <ListRow
        title={t('calendar.find.title')}
        subtitle={t('calendar.find.from', { date: formatDay(from, 'long') })}
        onclick={() => (sheet = 'find')}
      >
        {#snippet leading()}<span class="medal"><Icon name="moon" /></span>{/snippet}
      </ListRow>
    </List>
  </div>

  <!-- Ist der Hochzeitstag selbst gewählt, steht seine Prüfung schon oben. -->
  {#if date && day !== date}
    <section class="section" data-testid="wedding-check">
      <h2 class="type-display">{t('calendar.yourDay')}</h2>
      <div class="wedding">
        <Moon day={date} size="56px" />
        <div>
          <p class="date">{formatDay(date, 'full')}</p>
          <p class="muted lunar">{formatLunar(date)}</p>
        </div>
      </div>
      <Verdict check={checkDay(date, births)} {births} wholeYear />
    </section>
  {/if}

  <section class="section">
    <h2 class="type-display">{t('calendar.about')}</h2>
    <Explain />
  </section>
</Screen>

{#if sheet === 'find'}
  <GoodDaysSheet {from} {births} onpick={pick} onclose={() => (sheet = undefined)} />
{:else if sheet === 'share'}
  <IcsSheet onclose={() => (sheet = undefined)} />
{:else if sheet === 'task'}
  <TaskSheet {day} onclose={() => (sheet = undefined)} />
{:else if sheet === 'appointment'}
  <EventSheet on={{ date: day }} appointment onclose={() => (sheet = undefined)} />
{/if}

<style>
  .top {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 6px 4px 0 0;
  }

  .words {
    flex: 1;
    min-width: 0;
  }

  /* Eigener Mondschein statt `glow`: Das Kopfband sitzt 10 px über dem Mond und schnitte den Schein hart ab.
     Er beginnt deshalb erst dort und wird weich voll; rechts endet er am Bildschirmrand. */
  .halo {
    position: relative;
    flex: none;
    display: flex;
  }

  .halo::before {
    content: '';
    position: absolute;
    inset: -56px -22px -56px -56px;
    background: radial-gradient(circle 104px at 104px 104px, var(--c-moon-glow) 30%, transparent);
    mask-image: linear-gradient(transparent 46px, black 90px);
    pointer-events: none;
  }

  .month {
    font-size: var(--fs-display);
    color: var(--c-gilt);
  }

  /* Vietnamesisch beginnen Monatsname („tháng 3“) und Monddatum („mùng 9“) klein. */
  .month::first-letter,
  .chosen::first-letter,
  .lunar::first-letter {
    text-transform: uppercase;
  }

  .chosen {
    margin-top: 8px;
  }

  .phase {
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  /* Positioniert, damit die Knöpfe über dem Mondschein liegen. */
  .turn {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 18px;
  }

  .gap {
    flex: 1;
  }

  .pill {
    min-height: var(--tap);
    padding: 0 16px;
    border: 1px solid var(--c-lack-line);
    border-radius: 999px;
    background: var(--c-lack-well);
    color: var(--c-on-lack);
    font-size: var(--fs-small);
    font-weight: 600;
    transition: transform 160ms var(--ease);
  }

  .pill:active {
    transform: scale(0.95);
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 12px;
  }

  .heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--gap-small);
  }

  .add {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-small);
  }

  .muted {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .medal {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--c-accent-soft);
    color: var(--c-accent);
  }

  .wedding {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .date {
    font-weight: 600;
  }
</style>
