<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    tone?: 'info' | 'warn';
    children: Snippet;
    /** Bedienelement rechts. */
    action?: Snippet;
  }

  let { tone = 'info', children, action }: Props = $props();
</script>

<div class="banner {tone}" role="status">
  <div class="text">{@render children()}</div>
  {#if action}<div class="action">{@render action()}</div>{/if}
</div>

<style>
  .banner {
    display: flex;
    align-items: center;
    gap: var(--gap-small);
    padding: 8px 12px;
    padding-left: calc(12px + var(--safe-left));
    padding-right: calc(12px + var(--safe-right));
    background: var(--c-gold-soft);
    color: var(--c-text);
    border-bottom: 1px solid var(--c-gold);
    font-size: var(--fs-small);
  }

  .banner.warn {
    background: var(--c-surface-2);
  }

  .text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
