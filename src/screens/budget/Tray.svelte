<script lang="ts">
  // Das Budget als rundes Lacktablett (khay): Jedes Fach ist eine Kategorie, sein Winkel ihr Anteil am
  // Plan. Von innen füllt es sich mit Blattgold, flächentreu nach dem bezahlten Anteil.
  import type { Snippet } from 'svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import leaf from './blattgold.webp';
  import { OUTER, signPoint, traySegments, type TraySlice } from './tray';

  interface Props {
    slices: readonly TraySlice[];
    selected?: string;
    /** Macht die Fächer antippbar; `undefined` hebt die Auswahl auf (gewähltes Fach oder Mitte). */
    onselect?: (key: string | undefined) => void;
    /** Zeichen der Kategorien in den Fächern; das kleine Tablett der Startseite bleibt reines Bild. */
    signs?: boolean;
    /** Text in der Mitte. */
    children?: Snippet;
  }

  let { slices, selected, onselect, signs = !!onselect, children }: Props = $props();
  const uid = $props.id();

  const segments = $derived(traySegments(slices));
</script>

<div class="tray" class:picking={selected !== undefined} class:tappable={!!onselect}>
  <!-- Rein bildlich: Dieselben Kategorien stehen mit Beträgen als Liste darunter und sind dort tippbar. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <svg viewBox="-104 -104 208 208" aria-hidden="true" focusable="false">
    <defs>
      <pattern id="{uid}-leaf" patternUnits="userSpaceOnUse" x={-OUTER} y={-OUTER} width={OUTER * 2} height={OUTER * 2}>
        <image href={leaf} width={OUTER * 2} height={OUTER * 2} />
      </pattern>
      {#each segments as segment, index (segment.key)}
        <clipPath id="{uid}-{index}"><path d={segment.well} /></clipPath>
      {/each}
    </defs>
    <circle class="rim" r="102.5" />
    <circle class="bed" r="100.4" />
    <circle class="rim" r="99.2" />
    <circle class="bed" r="97.5" />
    {#each segments as segment, index (segment.key)}
      {@const at = signs && segment.icon ? signPoint(segment) : undefined}
      <g
        class="slice"
        class:selected={segment.key === selected}
        style:--k={segment.color}
        onclick={() => onselect?.(segment.key === selected ? undefined : segment.key)}
      >
        <!-- Das Gold ist eine Scheibe hinter dem Ausschnitt des Fachs: So wächst sie per Transform weich,
             was der Pfad selbst (Attribut „d“) in WebKit nicht kann. -->
        <g clip-path="url(#{uid}-{index})">
          <path class="well" d={segment.well} />
          <circle
            class="paid"
            class:over={segment.over}
            r={OUTER}
            style:transform="scale({segment.level / OUTER})"
            style:fill={segment.over ? undefined : `url(#${uid}-leaf)`}
          />
        </g>
        <path class="edge" d={segment.well} />
        {#if at}
          <g class="sign">
            <circle cx={at.x} cy={at.y} r="9.5" />
            <g transform="translate({at.x - 6.5} {at.y - 6.5})"><Icon name={segment.icon!} size={13} /></g>
          </g>
        {/if}
      </g>
    {/each}
    <circle class="hub" r="50" onclick={() => onselect?.(undefined)} />
    <circle class="ring" r="46.8" />
  </svg>
  {#if children}<div class="center">{@render children()}</div>{/if}
</div>

<style>
  .tray {
    position: relative;
    aspect-ratio: 1;
    width: 100%;
  }

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  /* iOS meldet einen Tipp auf ein Element ohne eigene Bedienrolle nur mit diesem Zeiger weiter
     nach oben, wo Svelte die Klicks einsammelt. */
  .tappable .slice,
  .tappable .hub {
    cursor: pointer;
  }

  .rim {
    fill: var(--c-gold);
  }

  .bed {
    fill: var(--c-lack-deep);
  }

  .hub {
    fill: var(--c-lack);
    stroke: var(--c-gold);
    stroke-width: 1.5;
  }

  .ring {
    fill: none;
    stroke: var(--c-lack-line);
    stroke-width: 0.7;
    pointer-events: none;
  }

  .slice {
    transition:
      opacity 220ms var(--ease),
      transform 320ms var(--ease-spring);
  }

  .slice.selected {
    transform: scale(1.045);
  }

  .picking .slice:not(.selected) {
    opacity: 0.42;
  }

  .well {
    fill: color-mix(in srgb, var(--k) 78%, var(--c-lack-deep));
  }

  .paid {
    transition: transform 600ms var(--ease);
  }

  .paid.over {
    fill: var(--c-lantern-core);
  }

  /* Dunkle Scheibe darunter: So bleibt das Zeichen auch über dem Gold lesbar. */
  .sign {
    color: var(--c-on-lack);
    pointer-events: none;
  }

  .sign circle {
    fill: var(--c-lack-deep);
    fill-opacity: 0.7;
  }

  .edge {
    fill: none;
    stroke: var(--c-gilt);
    stroke-width: 1.4;
    opacity: 0;
    transition: opacity 220ms var(--ease);
  }

  .selected .edge {
    opacity: 1;
  }

  .center {
    position: absolute;
    inset: 27%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    pointer-events: none;
    color: var(--c-on-lack);
  }
</style>
