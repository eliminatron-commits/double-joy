<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Überschrift über der Liste. */
    heading?: string;
    /** Rechts neben der Überschrift, z. B. eine Summe. */
    trailing?: Snippet;
    children: Snippet;
  }

  let { heading, trailing, children }: Props = $props();
</script>

<section class="group">
  {#if heading || trailing}
    <div class="head">
      {#if heading}<h2>{heading}</h2>{/if}
      {#if trailing}<div class="trailing">{@render trailing()}</div>{/if}
    </div>
  {/if}
  <ul class="list">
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
    padding: 0 6px;
  }

  h2 {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text-muted);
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

  .list :global(li + li) {
    border-top: 1px solid var(--c-line);
  }
</style>
