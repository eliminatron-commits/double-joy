<script lang="ts">
  // Der Tag als Goldfaden: Jeder Programmpunkt ist ein Knoten, die Länge dazwischen folgt der Dauer.
  import { eventTitle } from '../../lib/data.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import type { Time } from '../../lib/model/types';
  import Icon from '../../lib/ui/Icon.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import { durationText, templateOf } from './labels';
  import ProgramSymbol from './ProgramSymbol.svelte';
  import { SYMBOL_OF } from './symbols';
  import type { TimelineRow } from './timeline';

  interface Props {
    rows: readonly TimelineRow[];
    /** Uhrzeit für die Jetzt-Linie. */
    time: Time;
    onopen: (eventId: string) => void;
    /** Verweise auf die Bräuche; auf der Startseite zu viel. */
    customs?: boolean;
  }

  let { rows, time, onopen, customs = true }: Props = $props();
</script>

{#snippet line(at: number | undefined)}
  <span class="line" style:--at={at}>
    <span class="clock" aria-hidden="true">{time}</span>
    <span class="visually-hidden">{t('program.live.line', { time })}</span>
  </span>
{/snippet}

<ol>
  {#each rows as row (row.kind === 'event' ? row.event.id : row.kind === 'gap' ? `gap-${rows.indexOf(row)}` : 'now')}
    {#if row.kind === 'event'}
      {@const { event } = row}
      {@const template = templateOf(event)}
      <!-- Die Erklärung gehört zum Vorlagen-Titel, siehe `EventRecord.tpl`. -->
      {@const custom = customs && event.title.trim() === '' ? template?.custom : undefined}
      <li class="event {row.state ?? ''}" style:--tail="{row.tail}px" aria-current={row.state === 'now' ? 'time' : undefined}>
        <button type="button" class="open" onclick={() => onopen(event.id)}>
          <span class="time">
            {#if event.start}<span class="start type-display">{event.start}</span>{/if}
            {#if event.start && event.end}<span class="end">{t('program.untilTime', { time: event.end })}</span>{/if}
          </span>
          <span class="knot" class:plain={!template}>
            {#if template}<ProgramSymbol name={SYMBOL_OF[template.key]} />{/if}
          </span>
          <span class="text">
            <span class="title">{eventTitle(event)}</span>
            {#if row.state === 'past'}<span class="visually-hidden">{t('program.live.done')}</span>{/if}
            {#if event.place}<span class="detail">{event.place}</span>{/if}
            {#if event.dress}<span class="detail dress">{event.dress}</span>{/if}
          </span>
          <span class="chevron"><Icon name="chevron" size={18} /></span>
        </button>
        {#if custom}
          <button
            type="button"
            class="custom"
            aria-label="{t('program.aboutCustom')}: {eventTitle(event)}"
            onclick={() => push('culture', { view: 'customs', custom })}
          >
            <Icon name="culture" size={20} />{t('program.aboutCustom')}
          </button>
        {/if}
        {#if row.nowAt !== undefined}{@render line(row.nowAt)}{/if}
      </li>
    {:else if row.kind === 'gap'}
      <li class="gap" style:min-height="{row.height}px">
        <span class="free">{t('program.gap', { time: durationText(row.minutes) })}</span>
        {#if row.nowAt !== undefined}{@render line(row.nowAt)}{/if}
      </li>
    {:else}
      <li class="between">{@render line(0.5)}</li>
    {/if}
  {/each}
</ol>

<style>
  ol {
    --times: 68px;
    --knot: 46px;
    --between: 8px;
    /* Mitte des Fadens, von der linken Kante aus. */
    --thread: calc(var(--times) + var(--between) + var(--knot) / 2);
    list-style: none;
    margin: 0;
    padding: 0;
  }

  li {
    position: relative;
  }

  /* Der Faden: durchgehend, solange etwas stattfindet, gepunktet in freier Zeit. */
  li::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: calc(var(--thread) - 1.5px);
    border-left: 3px solid var(--c-gold);
  }

  .gap::before,
  .between::before {
    border-left-style: dotted;
  }

  /* Oben und unten endet der Faden im ersten Knoten und am Ende des letzten Punkts. */
  .event:first-child::before {
    top: calc(var(--knot) / 2);
  }

  .event:last-child::before {
    border-bottom-left-radius: 2px;
  }

  .event {
    padding-bottom: var(--tail);
  }

  .open {
    position: relative;
    display: grid;
    grid-template-columns: var(--times) var(--knot) minmax(0, 1fr) auto;
    column-gap: var(--between);
    width: 100%;
    min-height: var(--knot);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
  }

  .time {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-top: 10px;
    text-align: right;
  }

  /* Mit Verweis, aber ohne Ort bestimmte die Zeitspalte die Zeilenhöhe: Zwischen Titel und Verweis klaffte
     eine leere Zeile. „bis …“ ragt neben den Verweis, nie in den nächsten Punkt. */
  .event:has(> .custom) .time {
    margin-bottom: -20px;
  }

  .start {
    line-height: 1;
    color: var(--c-accent);
  }

  .end {
    font-size: var(--fs-caption);
    line-height: 1.2;
    color: var(--c-text-muted);
  }

  .knot {
    display: grid;
    place-items: center;
    width: var(--knot);
    height: var(--knot);
    border-radius: 50%;
    background: var(--c-lack);
    /* Goldrand, dahinter ein Ring im Grundton: Der Knoten sitzt auf dem Faden. */
    box-shadow:
      inset 0 0 0 1.5px var(--c-lack),
      inset 0 0 0 2.5px var(--c-gold),
      0 0 0 3px var(--c-bg);
    color: var(--c-gilt);
    transition: transform 200ms var(--ease-spring);
  }

  .open:active .knot {
    transform: scale(0.92);
  }

  /* Eigene Punkte ohne Symbol: ein kleiner Knoten auf derselben Höhe. */
  .knot.plain {
    width: 18px;
    height: 18px;
    margin: 14px;
    box-shadow:
      inset 0 0 0 4px var(--c-gold),
      0 0 0 3px var(--c-bg);
  }

  .text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding: 10px 0 4px 6px;
    overflow-wrap: anywhere;
  }

  .title {
    font-weight: 600;
    line-height: 1.35;
  }

  .detail {
    font-size: var(--fs-small);
  }

  .dress {
    color: var(--c-text-muted);
  }

  .chevron {
    display: flex;
    height: var(--knot);
    align-items: center;
  }

  .chevron :global(svg) {
    stroke: var(--c-gold);
  }

  .custom {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: var(--tap);
    /* Das Tippziel ist höher als die Schrift; ohne den Zug stünde der Verweis verloren unter dem Titel. */
    margin: -8px 0 0 calc(var(--times) + var(--knot) + 2 * var(--between) + 6px);
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-accent);
    font-size: var(--fs-small);
    font-weight: 600;
    text-align: left;
  }

  /* Vorbei: Lack und Schrift treten zurück, lesbar bleibt es. */
  .past .knot {
    background: var(--c-surface-2);
    color: var(--c-text-muted);
    box-shadow:
      inset 0 0 0 1px var(--c-line),
      0 0 0 3px var(--c-bg);
  }

  .past .title {
    font-weight: 400;
  }

  .past .title,
  .past .start,
  .past .detail,
  .past .custom {
    color: var(--c-text-muted);
  }

  .now .knot {
    box-shadow:
      inset 0 0 0 1.5px var(--c-lack),
      inset 0 0 0 2.5px var(--c-gold),
      0 0 0 3px var(--c-bg),
      0 0 0 6px var(--c-gold);
  }

  .now .title {
    color: var(--c-accent);
  }

  /* Platz für die Jetzt-Linie unter der Uhrzeit. */
  .now {
    min-height: 116px;
  }

  .gap {
    display: flex;
    align-items: center;
  }

  /* Eigener Grund: Die Jetzt-Linie läuft hinter der Angabe durch. */
  .free {
    position: relative;
    z-index: 1;
    margin-left: calc(var(--times) + var(--knot) + 2 * var(--between));
    padding-inline: 6px;
    background: var(--c-bg);
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .between {
    height: 40px;
  }

  /* Die Jetzt-Linie. In freier Zeit läuft sie über die ganze Breite; in einem Punkt endet sie am Faden,
     damit sie keinen Text durchstreicht, und wandert vom Knoten bis zum Ende der Strecke. */
  .line {
    position: absolute;
    top: calc(var(--at) * 100%);
    left: 0;
    right: 0;
    border-top: 2px solid var(--c-accent);
    transform: translateY(-50%);
    pointer-events: none;
  }

  .event .line {
    top: calc(68px + var(--at) * (100% - 80px));
    right: auto;
    width: var(--thread);
  }

  .line::after {
    content: '';
    position: absolute;
    top: -7px;
    left: calc(var(--thread) - 6px);
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--c-accent);
    box-shadow: 0 0 0 2px var(--c-bg);
  }

  .clock {
    position: absolute;
    left: 0;
    top: -1px;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--c-accent);
    color: var(--c-on-accent);
    font-size: var(--fs-caption);
    font-weight: 600;
    line-height: 1.3;
    font-variant-numeric: tabular-nums;
    transform: translateY(-50%);
  }
</style>
