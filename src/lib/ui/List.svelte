<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Überschrift über der Liste. */
    heading?: string;
    /** Rechts neben der Überschrift, z. B. eine Summe. */
    trailing?: Snippet;
    /** Stellt `trailing` unter die Überschrift statt daneben (für mehrzeilige Zwischensummen). */
    stacked?: boolean;
    /** Ohne eigene Fläche: für eine Liste, die schon auf einer Fläche liegt. */
    plain?: boolean;
    /** Große Überschrift in der Schmuckschrift: für die Hauptabschnitte eines Bildschirms. */
    large?: boolean;
    children: Snippet;
  }

  let { heading, trailing, stacked = false, plain = false, large = false, children }: Props = $props();
</script>

<section class="group" class:large>
  {#if heading || trailing}
    <div class="head" class:stacked>
      {#if heading}<h2 class:type-display={large}>{heading}</h2>{/if}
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
    gap: 8px;
  }

  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--gap-small);
  }

  .head.stacked {
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
  }

  .head.stacked .trailing {
    text-align: left;
  }

  h2:not(.type-display) {
    font-size: var(--fs-body);
    font-weight: 600;
  }

  .trailing {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-align: right;
  }

  /* Weiße Bahn über die ganze Breite statt eines Kastens; oben und unten eine Haarlinie. */
  .list {
    list-style: none;
    margin: 0 calc(-1 * var(--bleed-right, 0px)) 0 calc(-1 * var(--bleed-left, 0px));
    padding: 0;
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  /* Auf einer Fläche: nur Trennlinien, die Zeilen stehen auf der linken Kante der Fläche. */
  .list.plain {
    --row-inset: 0px;
    margin: 0;
    background: none;
    border: 0;
  }
</style>
