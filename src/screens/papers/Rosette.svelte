<script lang="ts">
  import { rosette } from './rosette';

  interface Props {
    done: number;
    total: number;
    size?: number;
    /** Nach der Trauung sind die Ringe in der Mitte golden gefüllt. */
    married?: boolean;
    /** Steht auf Lack statt auf hellem Grund. */
    onLack?: boolean;
  }

  let { done, total, size = 128, married = false, onLack = false }: Props = $props();

  const curves = $derived(rosette(done, total));
</script>

<!-- Zahl und Stand stehen immer als Text daneben. -->
<svg class:on-lack={onLack} class:married width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
  {#each curves as { angle, inked } (angle)}
    <g class:inked transform="rotate({angle} 50 50)">
      <ellipse cx="50" cy="50" rx="47" ry="19" />
      <ellipse cx="50" cy="50" rx="44" ry="15.5" />
    </g>
  {/each}
  <circle class="core" cx="50" cy="50" r="15" />
  <circle class="ring" cx="46" cy="50" r="6.5" />
  <circle class="ring" cx="54" cy="50" r="6.5" />
</svg>

<style>
  svg {
    display: block;
    flex: none;
    fill: none;
  }

  ellipse {
    stroke: var(--c-gold);
    stroke-width: 0.5;
    opacity: 0.42;
    transition:
      stroke 700ms var(--ease),
      opacity 700ms var(--ease),
      stroke-width 700ms var(--ease);
  }

  .inked ellipse {
    stroke: var(--c-accent);
    stroke-width: 0.8;
    opacity: 1;
  }

  .on-lack .inked ellipse {
    stroke: var(--c-gilt);
  }

  .core {
    fill: var(--c-surface);
    stroke: var(--c-gold);
    stroke-width: 0.8;
  }

  .on-lack .core {
    fill: var(--c-lack);
  }

  .ring {
    stroke: var(--c-gold);
    stroke-width: 1.8;
  }

  .married .core {
    fill: var(--c-accent);
  }

  .married .ring {
    stroke: var(--c-gilt);
  }
</style>
