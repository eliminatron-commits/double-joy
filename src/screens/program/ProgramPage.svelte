<script lang="ts">
  import { untrack } from 'svelte';
  import { wedding } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { formatLunar } from '../../lib/lunar/format';
  import { useMinute } from '../../lib/minute.svelte';
  import { liveState } from '../../lib/model/program';
  import type { Due } from '../../lib/model/types';
  import { applyProgramTemplate, programTemplateUsed } from '../../lib/template/program';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyStage from '../../lib/ui/EmptyStage.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import { currentPage, pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import WeddingSheet from '../settings/WeddingSheet.svelte';
  import DayArc from './DayArc.svelte';
  import DayStrip from './DayStrip.svelte';
  import EventSheet from './EventSheet.svelte';
  import { dayTitle, offsetLabel } from './labels';
  import LiveBlock from './LiveBlock.svelte';
  import ShareSheet from './ShareSheet.svelte';
  import TemplatePreview from './TemplatePreview.svelte';
  import { dayKey, dayRows, liveDayKey, programDays } from './timeline';
  import Timeline from './Timeline.svelte';

  interface Props {
    /** `day`: der Schlüssel des Tages, der zu sehen sein soll. */
    params?: { day?: string };
    /** Die Uhr; Tests geben eine eigene vor. */
    now?: () => Date;
  }

  let { params = {}, now = () => new Date() }: Props = $props();

  const minute = useMinute(untrack(() => now));
  let sheet = $state<'new' | 'share' | 'wedding' | { eventId: string }>();
  let chosen = $state(untrack(() => params.day));

  // Der gewählte Tag steht auch im Seitenstapel: Wer von einem Brauch zurückkommt, landet wieder dort.
  // Ohne eigene Wahl bleibt die Seite beim laufenden Tag.
  const page = untrack(currentPage);
  $effect(() => {
    if (page?.name === 'program' && chosen) page.params = { day: chosen };
  });
  let nothingNew = $state(false);

  const days = $derived(programDays(store.list('event'), wedding()));
  const live = $derived(liveState(store.list('event'), wedding(), minute.day, minute.time));
  const liveKey = $derived(liveDayKey(live, wedding()?.date, minute.day));

  const selected = $derived(
    days.find((day) => day.key === chosen) ??
      days.find((day) => day.key === (liveKey ?? minute.day)) ??
      days.find((day) => day.offset === 0) ??
      days[0],
  );
  const rows = $derived(selected ? dayRows(selected, live, minute) : []);
  const facts = $derived.by(() => {
    if (!selected) return '';
    const relation = selected.day && selected.offset !== undefined ? offsetLabel(selected.offset) : '';
    return [relation, tn('program.points', selected.events.length)].filter(Boolean).join(', ');
  });
  /** Ein neuer Punkt beginnt am gewählten Tag. */
  const newOn = $derived<Due>(
    selected?.offset !== undefined ? { offsetDays: selected.offset } : selected?.day ? { date: selected.day } : { offsetDays: 0 },
  );

  async function loadTemplate(): Promise<void> {
    nothingNew = (await applyProgramTemplate()) === 0;
  }

  function close(): void {
    sheet = undefined;
  }

  /** Der gespeicherte Punkt soll zu sehen sein, auch wenn er an einem anderen Tag liegt. */
  function onsaved(on: Due): void {
    chosen = dayKey(on, wedding()?.date);
  }
</script>

{#snippet hero()}
  {#if selected}
    {#if liveKey}<LiveBlock {live} />{/if}
    <DayStrip {days} selected={selected.key} onselect={(key) => (chosen = key)} />
    <div class="day">
      <h2 class="type-display">{dayTitle(selected)}</h2>
      <p>{facts}</p>
      {#if selected.day}<p class="lunar">{formatLunar(selected.day)}</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet emptyHero()}
  <EmptyStage title={t('program.emptyTitle')} text={t('program.emptyText')}>
    {#snippet art()}<DayArc />{/snippet}
    <Button variant="primary" onclick={() => void loadTemplate()}>{t('program.loadTemplate')}</Button>
    <Button onclick={() => (sheet = 'new')}>{t('program.createOwn')}</Button>
    <p class="nothing" role="status">{nothingNew ? t('program.templateNothing') : ''}</p>
  </EmptyStage>
{/snippet}

<Screen title={t('program.title')} onback={pop} hero={selected ? hero : emptyHero}>
  {#snippet actions()}
    {#if selected}
      <button class="icon-button" type="button" onclick={() => (sheet = 'share')} aria-label={t('program.share.title')}>
        <Icon name="share" />
      </button>
    {/if}
    <button class="icon-button" type="button" onclick={() => (sheet = 'new')} aria-label={t('program.add')}>
      <Icon name="plus" />
    </button>
  {/snippet}

  {#if selected}
    {#if !wedding()?.date}
      <div class="missing">
        <p>{t('program.noDateText')}</p>
        <Button small onclick={() => (sheet = 'wedding')}>{t('program.setDate')}</Button>
      </div>
    {/if}
    <Timeline {rows} time={minute.time} onopen={(eventId) => (sheet = { eventId })} />
    {#if selected.events.some((event) => event.tpl)}
      <p class="hint">{t('program.timesHint')}</p>
    {/if}
    {#if !programTemplateUsed()}
      <!-- Ein erster eigener Punkt, auch vom anderen Gerät, soll den Weg zur Vorlage nicht verstellen. -->
      <div class="offer">
        <p class="hint">{t('program.templateOffer')}</p>
        <Button small onclick={() => void loadTemplate()}>{t('program.loadTemplate')}</Button>
      </div>
    {/if}
  {:else}
    <TemplatePreview />
  {/if}
</Screen>

{#if sheet === 'new'}
  <EventSheet on={newOn} {onsaved} onclose={close} />
{:else if sheet === 'share' && selected}
  <ShareSheet {days} {selected} onclose={close} />
{:else if sheet === 'wedding'}
  <WeddingSheet onclose={close} />
{:else if typeof sheet === 'object'}
  <EventSheet eventId={sheet.eventId} {onsaved} onclose={close} />
{/if}

<style>
  .day {
    margin-top: 14px;
    font-size: var(--fs-small);
  }

  .day h2 {
    margin-bottom: 4px;
  }

  .lunar {
    color: var(--c-on-lack-muted);
  }

  /* Die Zeile steht allein, „mùng …“ beginnt sie deshalb groß. */
  .lunar::first-letter {
    text-transform: uppercase;
  }

  .missing {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    margin-bottom: 8px;
  }

  .offer {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    margin-top: 14px;
  }

  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  .nothing {
    flex-basis: 100%;
    font-size: var(--fs-small);
  }
</style>
