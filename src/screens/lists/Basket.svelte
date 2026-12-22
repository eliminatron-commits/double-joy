<script lang="ts">
  import { ringArcs } from './ring';
  import { listSymbol } from './symbols';

  interface Props {
    done: number;
    total: number;
    /** Vorlage der Liste; bestimmt das Bild in der Mitte. */
    tpl?: string;
    size?: number;
    /** Steht auf Lack statt auf hellem Grund. */
    onLack?: boolean;
    /** Ohne Ring: `space` lässt seinen Platz frei, `tight` schneidet das Bild auf das Tablett zu. */
    bare?: 'space' | 'tight';
  }

  let { done, total, tpl, size = 60, onLack = false, bare }: Props = $props();

  const RADIUS = 28.5;
  const LENGTH = 2 * Math.PI * RADIUS;

  // Eine leere Liste hat einen geschlossenen blassen Ring: So springt das Bild beim ersten Eintrag nicht.
  const arcs = $derived(bare ? [] : total === 0 ? [{ from: 0, length: 1, done: false }] : ringArcs(done, total));
</script>

<!-- Ein Tablett von oben, wie man die Brautgaben trägt; die Zahlen dazu stehen als Text daneben. -->
<svg
  class:on-lack={onLack}
  width={size}
  height={size}
  viewBox={bare === 'tight' ? '9 9 46 46' : '0 0 64 64'}
  aria-hidden="true"
  focusable="false"
>
  {#each arcs as arc, index (index)}
    <circle
      class="arc"
      class:done={arc.done}
      cx="32"
      cy="32"
      r={RADIUS}
      stroke-dasharray="{arc.length * LENGTH} {LENGTH}"
      transform="rotate({arc.from * 360 - 90} 32 32)"
    />
  {/each}
  <circle class="plate" cx="32" cy="32" r="22" />
  <circle class="rim" cx="32" cy="32" r="20" />
  <path class="symbol" transform="translate(18.8 18.8) scale(1.1)" d={listSymbol(tpl)} />
</svg>

<style>
  svg {
    display: block;
    flex: none;
    fill: none;
  }

  .arc {
    stroke: var(--c-line);
    stroke-width: 5;
    transition:
      stroke 400ms var(--ease),
      stroke-dasharray 400ms var(--ease);
  }

  .on-lack .arc {
    stroke: var(--c-lack-line);
  }

  .arc.done {
    stroke: var(--c-gold);
  }

  .on-lack .arc.done {
    stroke: var(--c-gilt);
  }

  .plate {
    fill: var(--c-lack);
  }

  .on-lack .plate {
    fill: var(--c-lack-deep);
  }

  .rim {
    stroke: var(--c-gold);
    stroke-width: 1;
  }

  .symbol {
    stroke: var(--c-gilt);
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
