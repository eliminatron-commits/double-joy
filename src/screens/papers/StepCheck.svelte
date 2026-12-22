<script lang="ts">
  import { ringArcs } from '../lists/ring';

  interface Props {
    done: number;
    total: number;
    /** Vollständig, für Hilfstechnik: Unterlage, Schritt und was ein Tipp bewirkt. */
    label: string;
    onclick: () => void;
  }

  let { done, total, label, onclick }: Props = $props();

  const RADIUS = 15.5;
  const LENGTH = 2 * Math.PI * RADIUS;

  const complete = $derived(done === total);
  const arcs = $derived(ringArcs(done, total));
</script>

<!-- Ein Abschnitt je Schritt; ist alles erledigt, sitzt der rote Amtsstempel darauf. -->
<button type="button" class:complete aria-label={label} {onclick}>
  <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true" focusable="false">
    {#each arcs as arc, index (index)}
      <circle
        class="arc"
        class:done={arc.done}
        cx="19"
        cy="19"
        r={RADIUS}
        stroke-dasharray="{arc.length * LENGTH} {LENGTH}"
        transform="rotate({arc.from * 360 - 90} 19 19)"
      />
    {/each}
    <g class="stamp">
      <circle class="face" cx="19" cy="19" r="17" />
      <circle class="rim" cx="19" cy="19" r="14" />
      <path class="tick" d="m12.5 19.5 4.5 4.5 9-10" />
    </g>
  </svg>
</button>

<style>
  button {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--tap);
    min-height: var(--tap);
    padding: 0;
    border: 0;
    background: none;
  }

  svg {
    overflow: visible;
    fill: none;
    transition: transform 420ms var(--ease-spring);
  }

  button:active svg {
    transform: scale(0.88);
  }

  .arc {
    stroke: var(--c-text-muted);
    stroke-width: 1.6;
    opacity: 0.75;
    transition: stroke 260ms var(--ease);
  }

  .arc.done {
    stroke: var(--c-accent);
    stroke-width: 4;
    opacity: 1;
  }

  .complete .arc {
    opacity: 0;
  }

  /* Der Stempel kommt von oben: groß und schräg, dann sitzt er. */
  .stamp {
    transform: rotate(-24deg) scale(1.5);
    transform-origin: 19px 19px;
    opacity: 0;
    transition:
      transform 320ms var(--ease-spring),
      opacity 90ms linear;
  }

  .complete .stamp {
    transform: rotate(-9deg);
    opacity: 1;
  }

  .face {
    fill: var(--c-accent);
  }

  .rim {
    stroke: var(--c-lack-line);
    stroke-width: 1;
  }

  .tick {
    stroke: var(--c-on-accent);
    stroke-width: 2.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
