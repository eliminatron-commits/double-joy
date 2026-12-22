<script lang="ts">
  import type { Snippet } from 'svelte';
  import { slide } from 'svelte/transition';
  import Icon from '../../lib/ui/Icon.svelte';
  import { splitTitle } from './view';

  interface Props {
    title: string;
    summary?: string;
    /** Pfad der Zeichnung im 24er Raster. */
    symbol: string;
    open: boolean;
    ontoggle: () => void;
    children: Snippet;
  }

  let { title, summary, symbol, open, ontoggle, children }: Props = $props();
  const id = $props.id();

  const parts = $derived(splitTitle(title));

  function unfold(node: Element): ReturnType<typeof slide> {
    const still = typeof node.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    return still ? { duration: 0 } : slide(node, { duration: 300 });
  }
</script>

<div class="entry" class:open>
  <h3>
    <!-- Die Fläche des Knopfs reicht über Zeichnung und Kurzfassung (::after); vorgelesen wird nur der Titel. -->
    <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} onclick={ontoggle}>
      <span class="name">{parts.name}</span>
      {#if parts.gloss}<span class="gloss">{parts.gloss}</span>{/if}
    </button>
  </h3>
  <span class="medal" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="34" height="34" focusable="false"><path d={symbol} /></svg>
  </span>
  <span class="arrow"><Icon name="down" size={18} /></span>
  {#if summary}<p class="summary">{summary}</p>{/if}
  {#if open}
    <div {id} class="panel" transition:unfold>
      <div class="inner">{@render children()}</div>
    </div>
  {/if}
</div>

<style>
  .entry {
    position: relative;
    display: grid;
    grid-template-columns: 58px minmax(0, 1fr) 18px;
    column-gap: 14px;
    padding: 16px var(--bleed-right) 16px var(--bleed-left);
  }

  h3 {
    grid-area: 1 / 2;
    font-size: inherit;
    font-weight: 400;
  }

  button {
    display: flex;
    flex-direction: column;
    justify-content: center;
    width: 100%;
    min-height: var(--tap);
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    overflow-wrap: anywhere;
  }

  /* Reicht bis zum aufgeklappten Text; der liegt darüber und bleibt auswählbar. */
  button::after {
    content: '';
    position: absolute;
    /* Im Querformat endet sie vor der Dynamic Island. */
    inset: 0 var(--safe-right) 0 var(--safe-left);
  }

  button:focus-visible {
    outline: none;
  }

  button:focus-visible::after {
    outline: 3px solid var(--c-gold);
    outline-offset: -3px;
  }

  .name {
    font-size: 1.125rem;
    font-weight: 600;
    line-height: 1.3;
  }

  .gloss {
    color: var(--c-accent);
    line-height: 1.35;
  }

  .medal {
    grid-area: 1 / 1 / span 2;
    display: grid;
    place-items: center;
    width: 58px;
    height: 58px;
    border-radius: 50%;
    background: var(--c-accent-soft);
    color: var(--c-accent);
    transition:
      background 300ms var(--ease),
      color 300ms var(--ease);
  }

  /* Aufgeklappt wird die Zeichnung zu Gold auf Lack. */
  .open .medal {
    background: var(--c-lack);
    color: var(--c-gilt);
    box-shadow:
      inset 0 0 0 2px var(--c-lack),
      inset 0 0 0 3px var(--c-gold);
  }

  svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .arrow {
    grid-area: 1 / 3;
    align-self: center;
    display: flex;
    transition: transform 300ms var(--ease);
  }

  .open .arrow {
    transform: rotate(180deg);
  }

  .arrow :global(svg) {
    stroke: var(--c-gold);
  }

  .summary {
    grid-area: 2 / 2 / auto / span 2;
    margin-top: 4px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  .panel {
    grid-column: 1 / -1;
    position: relative;
  }

  /* Lesetext: volle Breite, ruhiger Zeilenabstand, höchstens gut 60 Zeichen je Zeile. */
  .inner {
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-width: 62ch;
    padding-top: 18px;
    line-height: 1.6;
    text-wrap: pretty;
  }
</style>
