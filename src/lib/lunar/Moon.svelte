<script lang="ts">
  import disc from '../../assets/lack/mond.webp';
  import type { Day } from '../model/types';
  import { moonPhase } from './lunar';

  interface Props {
    day: Day;
    /** Kantenlänge als CSS-Länge. */
    size?: string;
    glow?: boolean;
  }

  let { day, size = '40px', glow = false }: Props = $props();

  const phase = $derived(moonPhase(day));
  // Schattenfläche auf einer Scheibe mit Radius 50: links der halbe Rand, zurück über die Licht-Schatten-
  // Grenze (eine halbe Ellipse). Bis Halbmond wölbt sie sich zum Licht hin, danach vom Licht weg.
  const shadow = $derived.by(() => {
    const k = phase.illumination;
    const rx = Math.abs(1 - 2 * k) * 50;
    return `M50 0A50 50 0 0 0 50 100A${rx.toFixed(2)} 50 0 0 ${k < 0.5 ? 0 : 1} 50 0Z`;
  });
</script>

<!-- Die Scheibe aus Eierschalen-Einlage; der Schatten zeigt die wirkliche Mondphase dieses Tages. -->
<span class="moon" class:glow style:--size={size} style:--light={phase.illumination} aria-hidden="true">
  <img src={disc} alt="" width="132" height="132" />
  {#if phase.illumination < 0.985}
    <svg viewBox="0 0 100 100" class:waning={!phase.waxing} focusable="false"><path d={shadow} /></svg>
  {/if}
</span>

<style>
  .moon {
    position: relative;
    display: inline-block;
    flex: none;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
  }

  .glow {
    box-shadow: 0 0 calc(var(--size) * 0.55) calc(var(--size) * 0.12 * var(--light)) var(--c-moon-glow);
  }

  img,
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border-radius: 50%;
  }

  svg {
    fill: var(--c-moon-dark);
    overflow: hidden;
  }

  .waning {
    transform: scaleX(-1);
  }
</style>
