<script lang="ts">
  // Ein runder Tisch von oben: Lackscheibe mit Goldrand, darum die Stühle. Rein bildlich – Belegung und
  // Namen stehen immer als Text daneben. Die Stühle tragen dieselben Formen wie `SideMarker`.
  import type { TableSeating } from '../../../lib/model/selectors';
  import { chairRing } from './chairs';

  interface Props {
    seating: TableSeating;
    /** Initialen an den Stühlen; nur in groß lesbar. */
    named?: boolean;
  }

  let { seating, named = false }: Props = $props();

  const ring = $derived(chairRing(seating));
  const r = $derived(ring.radius);
</script>

<svg viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">
  <circle class="plate" r="62" />
  <circle class="rim" r="57.5" />
  {#each ring.chairs as chair, index (index)}
    <g class="chair {chair.side ?? 'free'}" class:extra={chair.extra} transform="translate({chair.x} {chair.y})">
      {#if chair.side === 'groom'}
        <!-- Steht immer gerade: Gekippt würde das Quadrat zur Raute, dem Zeichen für „Gemeinsam“. -->
        <rect x={-r * 0.85} y={-r * 0.85} width={r * 1.7} height={r * 1.7} rx={r * 0.25} />
      {:else if chair.side === 'both'}
        <rect x={-r * 0.76} y={-r * 0.76} width={r * 1.52} height={r * 1.52} rx={r * 0.2} transform="rotate(45)" />
      {:else}
        <circle r={chair.side ? r : r - 1.5} />
      {/if}
      {#if named && ring.initials && chair.initials}<text dy="0.36em">{chair.initials}</text>{/if}
    </g>
  {/each}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }

  .plate {
    fill: var(--c-lack);
    stroke: var(--c-lack-deep);
    stroke-width: 3;
  }

  .rim {
    fill: none;
    stroke: var(--c-gold);
    stroke-width: 2;
  }

  .chair {
    transition: fill 240ms var(--ease);
  }

  .free {
    fill: var(--c-surface);
    stroke: var(--c-gold);
    stroke-width: 2;
  }

  .bride {
    fill: var(--c-accent);
  }

  .groom {
    fill: var(--c-ok);
  }

  .both {
    fill: var(--c-warn);
  }

  /* Person ohne eigenen Platz: Der Stuhl steht zusätzlich da. */
  .extra {
    stroke: var(--c-lantern-core);
    stroke-width: 4;
  }

  text {
    fill: var(--c-on-accent);
    stroke: none;
    font-size: 12px;
    font-weight: 600;
    text-anchor: middle;
  }
</style>
