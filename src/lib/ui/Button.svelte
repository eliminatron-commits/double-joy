<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends HTMLButtonAttributes {
    variant?: 'primary' | 'secondary' | 'danger' | 'plain';
    block?: boolean;
    /** Kleinere Schrift für Nebenaktionen, z. B. neben einer Gruppenüberschrift. */
    small?: boolean;
    children: Snippet;
  }

  let { variant = 'secondary', block = false, small = false, children, type = 'button', ...rest }: Props = $props();
</script>

<button class="button {variant}" class:block class:small {type} {...rest}>
  {@render children()}
</button>

<style>
  .button {
    min-height: var(--tap);
    min-width: var(--tap);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--gap-small);
    padding: 10px 18px;
    border-radius: var(--radius-small);
    border: 1px solid transparent;
    font-weight: 600;
    text-align: center;
  }

  .block {
    display: flex;
    width: 100%;
  }

  .small {
    font-size: var(--fs-small);
  }

  .primary {
    background: var(--c-accent);
    color: var(--c-on-accent);
  }

  .secondary {
    background: var(--c-surface);
    color: var(--c-accent);
    border-color: var(--c-line);
  }

  .danger {
    background: var(--c-surface);
    color: var(--c-danger);
    border-color: var(--c-line);
  }

  .plain {
    background: none;
    color: var(--c-accent);
    padding-left: 8px;
    padding-right: 8px;
  }

  .button:disabled {
    opacity: 0.45;
  }
</style>
