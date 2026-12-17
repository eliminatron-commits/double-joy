<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    subtitle?: string;
    /** Hervorgehobener Anfang der Unterzeile, z. B. „überfällig“ – als Wort, nicht nur als Farbe. */
    flag?: string;
    /** Macht die Zeile tippbar. */
    onclick?: () => void;
    /** Externe Adresse (Telefon, E-Mail, Karte): die Zeile wird ein Link, der außerhalb der App öffnet. */
    href?: string;
    /** Links vor dem Text, z. B. ein Haken. */
    leading?: Snippet;
    /** Rechts, z. B. ein Betrag. */
    trailing?: Snippet;
    /** Unter Text und Betrag über die ganze Zeilenbreite, z. B. ein Fortschrittsbalken. */
    below?: Snippet;
    /** Durchgestrichen und gedämpft (erledigt, abgesagt). */
    muted?: boolean;
    chevron?: boolean;
  }

  let { title, subtitle, flag, onclick, href, leading, trailing, below, muted = false, chevron = true }: Props = $props();

  // Der Trenner bleibt am Zeilenende: Bricht die Unterzeile um, beginnt die neue Zeile nie mit „·“.
  const SEPARATOR = '\u00a0· ';
  const subline = $derived(subtitle?.replaceAll(' · ', SEPARATOR) ?? '');
</script>

{#snippet body()}
  <span class="text">
    <span class="title" class:muted>{title}</span>
    {#if flag || subtitle}
      <span class="subtitle">
        {#if flag}<span class="flag danger">{flag}</span>{#if subtitle}<span aria-hidden="true">{SEPARATOR}</span>{/if}{/if}{subline}
      </span>
    {/if}
  </span>
  {#if trailing}<span class="trailing">{@render trailing()}</span>{/if}
  {#if below}<span class="below">{@render below()}</span>{/if}
{/snippet}

<li class="row">
  {#if leading}<span class="leading">{@render leading()}</span>{/if}
  {#if href}
    <a class="main" {href} target="_blank" rel="noopener noreferrer">
      {@render body()}
      {#if chevron}<span class="chevron"><Icon name="chevron" size={18} /></span>{/if}
    </a>
  {:else if onclick}
    <button type="button" class="main" {onclick}>
      {@render body()}
      {#if chevron}<span class="chevron"><Icon name="chevron" size={18} /></span>{/if}
    </button>
  {:else}
    <div class="main">{@render body()}</div>
  {/if}
</li>

<style>
  .row {
    display: flex;
    align-items: stretch;
    min-height: 52px;
  }

  .leading {
    display: flex;
    align-items: center;
    padding-left: 6px;
  }

  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--gap-small);
    padding: 10px var(--row-inset, 14px);
    background: none;
    border: 0;
    text-align: left;
    color: inherit;
    text-decoration: none;
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .title {
    overflow-wrap: anywhere;
  }

  .title.muted {
    color: var(--c-text-muted);
    text-decoration: line-through;
  }

  .subtitle {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
    /* Bricht der Untertitel um, dann in etwa gleich lange Zeilen statt eines einzelnen Restworts. */
    text-wrap: balance;
  }

  .flag {
    font-weight: 600;
    color: var(--c-danger);
  }

  /* Eigene Zeile unter Text, Betrag und Pfeil: Alle Balken einer Liste sind gleich breit. */
  .below {
    order: 1;
    flex: 0 0 100%;
  }

  .trailing {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-align: right;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
  }

  .chevron {
    display: flex;
  }

  /* Gold ist eine Linienfarbe, keine Textfarbe: Sie hängt am Strich des Icons. */
  .chevron :global(svg) {
    stroke: var(--c-gold);
  }
</style>
