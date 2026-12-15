<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    label: string;
    /** id des Eingabeelements. */
    for?: string;
    hint?: string;
    error?: string;
    children: Snippet;
  }

  let { label, for: htmlFor, hint, error, children }: Props = $props();
</script>

<div class="field" class:invalid={!!error}>
  <label for={htmlFor}>{label}</label>
  {@render children()}
  {#if error}
    <p class="message error" role="alert">{error}</p>
  {:else if hint}
    <p class="message">{hint}</p>
  {/if}
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  label {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text-muted);
  }

  .message {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .message.error {
    color: var(--c-danger);
  }

  .field :global(.control) {
    width: 100%;
    min-height: var(--tap);
    padding: 10px 12px;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius-small);
  }

  .field.invalid :global(.control) {
    border-color: var(--c-danger);
  }
</style>
