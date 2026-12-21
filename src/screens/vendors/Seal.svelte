<script lang="ts">
  import { formatNumber } from '../../lib/i18n/format';
  import leaf from '../budget/blattgold.webp';
  import { WAX_PATH } from './seal';
  import type { Station } from './vendor-logic';

  /** Zeichen im Siegel, solange keine Zahl darin steht: Einfall, Brief, Preisliste, Haken. */
  const SIGNS: Record<Station, string> = {
    idea: 'M28.5 36c-2.2-1.4-3.5-3.5-3.5-6a7 7 0 0 1 14 0c0 2.5-1.3 4.6-3.5 6h-7ZM29.5 40.5h5',
    requested: 'M22.5 25.5h19v13.5h-19v-13.5ZM23 26l9 7.5 9-7.5',
    offer: 'M24.5 25.5h15M24.5 32h15M24.5 38.5h8',
    booked: 'm22.5 33 6.8 6.8L42 25.5',
  };

  interface Props {
    station: Station;
    size?: number;
    /** Zahl im Siegel. */
    count?: number;
    /** Noch nicht erreicht oder leer. */
    faint?: boolean;
  }

  let { station, size = 60, count, faint = false }: Props = $props();
  const id = $props.id();
</script>

<!-- Von der losen Idee zum Siegel: Pinselring, Poststempel, eckiger Namensstempel, vergoldetes Siegel.
     Die Linien haben die Schriftfarbe der Umgebung. Der Status steht immer als Wort daneben. -->
<span class="seal {station}" class:faint style:--size="{size}px" aria-hidden="true">
  <svg viewBox="0 0 64 64" focusable="false">
    {#if station === 'idea'}
      <path class="thick" d="M43.98 13.55A22 22 0 1 0 52.67 24.48" />
      <path d="M41 17.7A18 18 0 0 0 14.5 36" />
      <circle class="dot" cx="50" cy="17.5" r="2" />
    {:else if station === 'requested'}
      <circle class="thick" cx="32" cy="32" r="23.5" />
      <circle class="stitch" cx="32" cy="32" r="19" />
    {:else if station === 'offer'}
      <g transform="rotate(-4 32 32)">
        <rect class="thick" x="9.5" y="9.5" width="45" height="45" rx="8" />
        <rect x="14" y="14" width="36" height="36" rx="4.5" />
      </g>
    {:else}
      <clipPath id="{id}-wax"><path d={WAX_PATH} /></clipPath>
      <image href={leaf} x="-40" y="-24" width="170" height="170" clip-path="url(#{id}-wax)" />
      <circle class="press" cx="32" cy="32" r="22" />
    {/if}
    {#if count === undefined}<path class="sign" d={SIGNS[station]} />{/if}
  </svg>
  {#if count !== undefined}<span class="count type-display">{formatNumber(count)}</span>{/if}
</span>

<style>
  .seal {
    position: relative;
    flex: none;
    display: grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: opacity 260ms var(--ease);
  }

  .faint svg {
    opacity: 0.5;
  }

  .thick {
    stroke-width: 2.6;
  }

  .stitch {
    stroke-dasharray: 1.2 3.9;
    stroke-width: 2;
  }

  .dot {
    fill: currentColor;
    stroke: none;
  }

  .sign {
    stroke-width: 2.2;
  }

  .press,
  .booked .sign {
    stroke: var(--c-accent-strong);
  }

  .booked .sign {
    stroke-width: 4;
  }

  .count {
    position: relative;
    font-size: 1.75rem;
    line-height: 1;
  }

  .booked .count {
    color: var(--c-lack-deep);
  }
</style>
