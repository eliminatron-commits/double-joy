<script lang="ts">
  // Der Bogen eines Festtags vom Ankleiden bis zur Nacht, darin das Datum der Hochzeit. Uhrzeiten und Symbole
  // kommen aus der Vorlage.
  import { weddingDate } from '../../lib/data.svelte';
  import { formatDayHeading } from '../../lib/i18n/format';
  import { formatLunar } from '../../lib/lunar/format';
  import { PROGRAM_TEMPLATE, type ProgramKey } from '../../lib/template/program';
  import { SYMBOL_OF, SYMBOLS } from './symbols';

  const STOPS: readonly ProgramKey[] = ['makeup', 'tea', 'photos', 'banquet', 'afterParty'];
  const RX = 146;
  const RY = 116;
  const spots = STOPS.map((key, index) => {
    const turn = Math.PI * (1 - (index + 0.12) / (STOPS.length - 0.76));
    return {
      key,
      x: 180 + RX * Math.cos(turn),
      y: 152 - RY * Math.sin(turn),
      time: PROGRAM_TEMPLATE.find((entry) => entry.key === key)!.start,
    };
  });

  const date = $derived(weddingDate());
</script>

<div class="arc">
  <svg viewBox="0 0 360 212" focusable="false">
    <path class="line" d="M{spots[0]!.x} {spots[0]!.y}A{RX} {RY} 0 0 1 {spots.at(-1)!.x} {spots.at(-1)!.y}" />
    {#each spots as spot (spot.key)}
      <g transform="translate({spot.x} {spot.y})">
        <circle class="disc" r="25" />
        <circle class="ring" r="22" />
        <path class="symbol" transform="translate(-13.8 -13.8) scale(1.15)" d={SYMBOLS[SYMBOL_OF[spot.key]]} />
        <text y="42">{spot.time}</text>
      </g>
    {/each}
  </svg>
  {#if date}
    <p class="date">
      <span class="type-display">{formatDayHeading(date)}</span>
      <span class="lunar">{formatLunar(date, 'short')}</span>
    </p>
  {/if}
</div>

<style>
  .arc {
    position: relative;
    width: min(100%, 372px);
    aspect-ratio: 360 / 212;
  }

  .date {
    position: absolute;
    inset: 40% 20% 8%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    text-wrap: balance;
  }

  .date .type-display {
    font-size: var(--fs-heading);
    line-height: 1.1;
    color: var(--c-gilt);
  }

  .lunar {
    font-size: var(--fs-caption);
    color: var(--c-on-lack-muted);
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .line {
    stroke: var(--c-gold);
    stroke-width: 2;
  }

  .disc {
    fill: var(--c-lack-knob);
    stroke: var(--c-gold);
    stroke-width: 1.5;
  }

  .ring {
    stroke: var(--c-lack-line);
  }

  .symbol {
    stroke: var(--c-gilt);
    stroke-width: 1.4;
  }

  text {
    fill: var(--c-on-lack);
    font-size: 13px;
    font-weight: 600;
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
</style>
