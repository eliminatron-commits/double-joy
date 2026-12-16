<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Überschrift über der Liste. */
    heading?: string;
    /** Rechts neben der Überschrift, z. B. eine Summe. */
    trailing?: Snippet;
    /** Stellt `trailing` unter die Überschrift statt daneben (für mehrzeilige Zwischensummen). */
    stacked?: boolean;
    /** Ohne eigenen Rahmen: für eine Liste, die schon in einer Karte liegt. */
    plain?: boolean;
    children: Snippet;
  }

  let { heading, trailing, stacked = false, plain = false, children }: Props = $props();
</script>

<section class="group">
  {#if heading || trailing}
    <div class="head" class:stacked>
      {#if heading}<h2>{heading}</h2>{/if}
      {#if trailing}<div class="trailing">{@render trailing()}</div>{/if}
    </div>
  {/if}
  <ul class="list" class:plain>
    {@render children()}
  </ul>
</section>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--gap-small);
    /* Dieselbe linke Kante wie der Text der Zeilen (Rand 1 px + Innenabstand 14 px). */
    padding: 0 15px;
  }

  .head.stacked {
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
  }

  .head.stacked .trailing {
    text-align: left;
  }

  h2 {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text);
  }

  .trailing {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-align: right;
  }

  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius);
    overflow: hidden;
  }

  /* In einer Karte: nur Trennlinien, die Zeilen stehen auf der linken Kante der Karte. */
  .list.plain {
    --row-inset: 0px;
    background: none;
    border: 0;
    border-top: 1px solid var(--c-line);
    border-radius: 0;
  }

  .list :global(li + li) {
    border-top: 1px solid var(--c-line);
  }
</style>
