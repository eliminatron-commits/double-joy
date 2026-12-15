<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    title: string;
    text?: string;
    /** Bedienelement unter dem Text, z. B. „Hinzufügen“. */
    children?: Snippet;
  }

  let { title, text, children }: Props = $props();
</script>

<div class="empty">
  <!-- Schmuckelement: zwei ineinandergreifende Ringe -->
  <svg width="84" height="56" viewBox="0 0 84 56" aria-hidden="true" focusable="false">
    <circle cx="30" cy="28" r="20" fill="none" stroke="var(--c-accent)" stroke-width="3" />
    <circle cx="54" cy="28" r="20" fill="none" stroke="var(--c-gold)" stroke-width="3" />
  </svg>
  <h2>{title}</h2>
  {#if text}<p>{text}</p>{/if}
  {#if children}<div class="action">{@render children()}</div>{/if}
</div>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 10px;
    padding: 48px 12px 24px;
  }

  h2 {
    font-size: var(--fs-title);
    font-weight: 600;
  }

  p {
    color: var(--c-text-muted);
    max-width: 30ch;
  }

  .action {
    margin-top: 8px;
  }
</style>
