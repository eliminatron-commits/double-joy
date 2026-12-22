<script lang="ts">
  import { dayParts } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { dayTitle, offsetLabel } from './labels';
  import Icon from '../../lib/ui/Icon.svelte';
  import type { ProgramDay } from './timeline';

  interface Props {
    days: readonly ProgramDay[];
    selected: string;
    onselect: (key: string) => void;
  }

  let { days, selected, onselect }: Props = $props();

  let strip = $state<HTMLElement>();

  // Bei mehr Tagen als Platz: das gewählte Blatt in den sichtbaren Teil holen.
  $effect(() => {
    const leaf = strip?.querySelector<HTMLElement>(`[data-key="${selected}"]`);
    if (!strip || !leaf) return;
    const left = leaf.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft || left + leaf.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollLeft = left - (strip.clientWidth - leaf.offsetWidth) / 2;
    }
  });

  function spoken(day: ProgramDay): string {
    const relation = day.day && day.offset !== undefined ? offsetLabel(day.offset) : '';
    return [dayTitle(day), relation, tn('program.points', day.events.length)].filter(Boolean).join(', ');
  }
</script>

<div class="strip" role="group" aria-label={t('program.days')} bind:this={strip}>
  {#each days as day (day.key)}
    {@const parts = day.day ? dayParts(day.day) : undefined}
    <button
      type="button"
      class="leaf"
      class:wedding={day.offset === 0}
      data-key={day.key}
      aria-pressed={day.key === selected}
      onclick={() => onselect(day.key)}
    >
      <span class="visually-hidden">{spoken(day)}</span>
      {#if parts}
        <span class="weekday" aria-hidden="true">{parts.weekday}</span>
        <span class="number type-display" aria-hidden="true">{parts.day}</span>
        <!-- Die Festtage können Wochen auseinanderliegen: Die Zahl allein sagt den Tag nicht. -->
        <span class="month" aria-hidden="true">{parts.month}</span>
      {:else if day.offset === 0}
        <span class="number"><Icon name="heart" size={30} filled /></span>
      {:else}
        <span class="words" aria-hidden="true">{offsetLabel(day.offset!)}</span>
      {/if}
      <!-- Ein Knoten je Programmpunkt: Volle Tage sieht man, bevor man sie öffnet. -->
      <span class="knots">
        {#each day.events as event (event.id)}<i></i>{/each}
      </span>
    </button>
  {/each}
</div>

<style>
  .strip {
    display: flex;
    gap: 8px;
    margin: 0 calc(-1 * (var(--gap) + var(--safe-right))) 0 calc(-1 * (var(--gap) + var(--safe-left)));
    padding: 6px calc(var(--gap) + var(--safe-right)) 6px calc(var(--gap) + var(--safe-left));
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }

  .leaf {
    /* Fünf Tage passen nebeneinander, mehr lassen sich schieben. */
    flex: 1 0 60px;
    max-width: 88px;
    min-height: 124px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    padding: 9px 3px 10px;
    border: 1px solid var(--c-lack-line);
    border-radius: var(--radius-small);
    background: var(--c-lack-well);
    color: var(--c-on-lack);
    transition:
      background 220ms var(--ease),
      color 220ms var(--ease),
      transform 160ms var(--ease);
  }

  .leaf:active {
    transform: scale(0.95);
  }

  .weekday,
  .words {
    font-size: var(--fs-small);
    line-height: 1.25;
  }

  .words {
    margin-block: auto;
  }

  .number {
    font-size: 2.25rem;
    line-height: 1;
  }

  .month {
    font-size: var(--fs-caption);
    line-height: 1;
  }

  .knots {
    display: flex;
    flex-wrap: wrap;
    align-content: start;
    justify-content: center;
    gap: 3px 2.5px;
    max-width: 50px;
    /* Drei Reihen: Der Monat steht bis 24 Punkte auf einer Linie mit den Nachbarn. */
    min-height: 18px;
  }

  i {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: currentColor;
  }

  /* Der 2-px-Rand darf keine Knotenbreite kosten: Acht je Reihe müssen passen, sonst rutscht der Monat hoch. */
  .wedding {
    padding: 8px 1px 9px;
    border: 2px solid var(--c-gold);
    color: var(--c-gilt);
  }

  .leaf[aria-pressed='true'] {
    background: var(--c-on-lack);
    color: var(--c-accent-strong);
  }

  .wedding[aria-pressed='true'] {
    background: var(--c-gold);
    color: var(--c-lack-deep);
  }
</style>
