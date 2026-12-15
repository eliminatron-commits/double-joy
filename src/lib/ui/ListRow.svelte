<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    subtitle?: string;
    /** Macht die Zeile tippbar. */
    onclick?: () => void;
    /** Externe Adresse (Telefon, E-Mail, Karte): die Zeile wird ein Link, der außerhalb der App öffnet. */
    href?: string;
    /** Links vor dem Text, z. B. ein Haken. */
    leading?: Snippet;
    /** Rechts, z. B. ein Betrag. */
    trailing?: Snippet;
    /** Durchgestrichen und gedämpft (erledigt, abgesagt). */
    muted?: boolean;
    chevron?: boolean;
  }

  let { title, subtitle, onclick, href, leading, trailing, muted = false, chevron = true }: Props = $props();
</script>

{#snippet body()}
  <span class="text">
    <span class="title" class:muted>{title}</span>
    {#if subtitle}<span class="subtitle">{subtitle}</span>{/if}
  </span>
  {#if trailing}<span class="trailing">{@render trailing()}</span>{/if}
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
    gap: var(--gap-small);
    padding: 10px 14px;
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
    color: var(--c-gold);
  }
</style>
