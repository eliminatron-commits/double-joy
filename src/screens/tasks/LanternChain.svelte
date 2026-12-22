<script lang="ts">
  import { LANTERN_SPOTS, lanternGlow, STRING_PATH } from './lanterns';

  interface Props {
    done: number;
    total: number;
  }

  let { done, total }: Props = $props();
</script>

<!-- Der Fortschritt als Lichterkette; die Zahlen dazu stehen als Text darunter. Laternenform wie TaskCheck. -->
<div class="chain" aria-hidden="true">
  <svg class="string" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
    <path d={STRING_PATH} vector-effect="non-scaling-stroke" />
  </svg>
  {#each LANTERN_SPOTS as spot, index (index)}
    {@const glow = lanternGlow(done, total, index)}
    <svg
      class="lantern"
      class:lit={glow === 1}
      style:--glow={glow}
      style:left={`${spot.x}%`}
      style:top={`${spot.y + spot.cord}px`}
      width="26"
      height="34"
      viewBox="0 0 26 34"
      focusable="false"
    >
      <path class="cord" d="M13 2V{-spot.cord}" />
      <g>
        <path class="body" d="M9 5h8c4 2.5 6.5 6 6.5 10s-2.5 7.5-6.5 10H9c-4-2.5-6.5-6-6.5-10S5 7.5 9 5Z" />
        <path class="core" d="M9.5 5c-2.700 6-2.700 14 0 20h7c2.700-6 2.700-14 0-20Z" />
        <path class="cap" d="M9 5h8M9 25h8M13 25v7M13 5V2" />
      </g>
    </svg>
  {/each}
</div>

<style>
  /* Randlos: Die Schnur kommt von der einen Bildschirmkante und läuft in die andere. */
  .chain {
    position: relative;
    height: 84px;
    margin-inline: calc(-1 * (var(--gap) + var(--safe-left))) calc(-1 * (var(--gap) + var(--safe-right)));
    overflow: hidden;
  }

  svg {
    position: absolute;
    overflow: visible;
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .string {
    inset: 0;
    width: 100%;
    height: 100px;
    stroke: var(--c-gold);
    stroke-width: 1.5;
  }

  /* Alles Leuchten hängt an --glow (0 aus, 1 voll): Eine angebrochene Laterne liegt dazwischen. */
  .lantern {
    margin-left: -13px;
    stroke: var(--c-lack-line);
    stroke-width: 1.4;
    filter: drop-shadow(
      0 0 calc(7px * var(--glow)) color-mix(in srgb, var(--c-lantern-glow) calc(var(--glow) * 100%), transparent)
    );
    transition: filter 420ms var(--ease);
  }

  .cord {
    stroke: var(--c-gold);
    stroke-width: 1;
  }

  /* Übergänge laufen nur, wenn sich der Zustand ändert – beim Öffnen des Bildschirms steht die Kette still. */
  g {
    transform: scale(calc(0.86 + 0.14 * var(--glow)));
    transform-origin: 13px 2px;
    transition: transform 420ms var(--ease-spring);
  }

  .body,
  .core,
  .cap {
    transition:
      fill 260ms var(--ease),
      stroke 260ms var(--ease);
  }

  .body {
    fill: color-mix(in oklab, var(--c-lantern) calc(var(--glow) * 100%), var(--c-lack-well));
    stroke: color-mix(in oklab, var(--c-lantern-core) calc(var(--glow) * 100%), var(--c-lack-line));
  }

  .core {
    fill: color-mix(in oklab, var(--c-lantern-core) calc(var(--glow) * 100%), transparent);
    stroke: color-mix(in oklab, var(--c-gilt) calc(var(--glow) * 100%), var(--c-lack-line));
    stroke-width: calc(1.4px - 0.6px * var(--glow));
  }

  .cap {
    stroke: color-mix(in oklab, var(--c-gilt) calc(var(--glow) * 100%), var(--c-lack-line));
  }
</style>
