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
    min-height: 48px;
    padding: 11px 14px;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius-small);
  }

  /* Ohne eigenes Aussehen zeichnet WebKit ein graues Systemfeld. Der Pfeil liegt in der Hülle `.select`. */
  .field :global(.select) {
    position: relative;
    display: flex;
  }

  .field :global(.select > select) {
    appearance: none;
    -webkit-appearance: none;
    padding-right: 44px;
    text-overflow: ellipsis;
  }

  .field :global(.select > .icon) {
    position: absolute;
    inset: 0 14px 0 auto;
    display: flex;
    align-items: center;
    color: var(--c-text-muted);
    pointer-events: none;
  }

  .field :global(.select > .icon > svg) {
    rotate: 90deg;
  }

  .field.invalid :global(.control) {
    border-color: var(--c-danger);
  }
</style>
