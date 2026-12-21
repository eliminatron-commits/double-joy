<script lang="ts">
  // Die Festwoche als Balken: je Tag, wie viele Angereiste vor Ort sind. Tippen wählt einen Tag.
  import { onMount } from 'svelte';
  import { dayParts, formatDayHeading, formatNumber } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import type { Day } from '../../lib/model/types';
  import Icon from '../../lib/ui/Icon.svelte';

  interface Props {
    days: { day: Day; persons: number }[];
    wedding: Day | undefined;
    selected: Day | undefined;
    onselect: (day: Day) => void;
  }

  let { days, wedding, selected, onselect }: Props = $props();

  const most = $derived(Math.max(1, ...days.map((entry) => entry.persons)));
  let strip = $state<HTMLElement>();

  // Bei mehr Tagen als auf den Bildschirm passen, steht der Hochzeitstag in der Mitte.
  onMount(() => {
    const mark = strip?.querySelector<HTMLElement>('.wedding');
    if (strip && mark) strip.scrollLeft = mark.offsetLeft - (strip.clientWidth - mark.offsetWidth) / 2;
  });

  function label(entry: { day: Day; persons: number }): string {
    const text = tn('travel.dayLabel', entry.persons, { day: formatDayHeading(entry.day) });
    return entry.day === wedding ? t('travel.weddingDay', { label: text }) : text;
  }
</script>

<div class="strip" role="group" aria-label={t('travel.timeline')} bind:this={strip} data-scroll-x>
  {#each days as entry (entry.day)}
    {@const parts = dayParts(entry.day)}
    <button
      type="button"
      class:wedding={entry.day === wedding}
      aria-pressed={entry.day === selected}
      onclick={() => onselect(entry.day)}
    >
      <span class="visually-hidden">{label(entry)}</span>
      <span class="column" aria-hidden="true">
        <span class="persons">{formatNumber(entry.persons)}</span>
        <span class="bar" style:--share={entry.persons / most}></span>
      </span>
      <span class="day" aria-hidden="true">{parts.day}</span>
      <span class="weekday" aria-hidden="true">{parts.weekday}</span>
      <span class="mark">{#if entry.day === wedding}<Icon name="heart" size={16} filled />{/if}</span>
    </button>
  {/each}
</div>

<style>
  .strip {
    position: relative;
    display: flex;
    margin-inline: calc(-1 * var(--gap));
    padding-inline: calc(var(--gap) - 4px);
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }

  .strip::-webkit-scrollbar {
    display: none;
  }

  button {
    flex: 1 0 48px;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 8px 2px 6px;
    background: none;
    border: 0;
    border-radius: var(--radius-small);
    color: var(--c-on-lack);
    font-size: var(--fs-small);
    line-height: 1.25;
    transition: background 200ms var(--ease);
  }

  button[aria-pressed='true'] {
    background: var(--c-lack-well);
    box-shadow: inset 0 0 0 1px var(--c-lack-line);
  }

  .column {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    height: 112px;
    width: 100%;
    margin-bottom: 8px;
    border-bottom: 1px solid var(--c-lack-line);
  }

  .persons,
  .day {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .bar {
    width: 22px;
    height: calc(var(--share) * 84px);
    border-radius: 6px 6px 0 0;
    background: var(--c-on-lack-muted);
    opacity: 0.6;
    transition:
      height 400ms var(--ease),
      opacity 200ms var(--ease);
  }

  .wedding .bar {
    background: var(--c-gilt);
    opacity: 1;
  }

  button[aria-pressed='true'] .bar {
    opacity: 1;
  }

  .weekday {
    color: var(--c-on-lack-muted);
  }

  .mark {
    display: flex;
    height: 20px;
    align-items: center;
    color: var(--c-gilt);
  }
</style>
