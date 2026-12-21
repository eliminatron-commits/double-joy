<script lang="ts">
  // Runde Auswahl-Schaltfläche: Filter über Listen, Vorschläge in Formularen.
  import type { Snippet } from 'svelte';

  interface Props {
    /** Ohne Angabe eine einfache Aktion ohne Auswahlzustand. */
    pressed?: boolean;
    onclick: () => void;
    children: Snippet;
  }

  let { pressed, onclick, children }: Props = $props();
</script>

<button type="button" class="chip" aria-pressed={pressed} {onclick}>
  <span class="face">{@render children()}</span>
</button>

<style>
  /* Die Tippfläche ist höher als die sichtbare Pille. */
  .chip {
    flex: none;
    display: flex;
    align-items: center;
    min-width: var(--tap);
    min-height: var(--tap);
    padding: 0;
    background: none;
    border: 0;
  }

  .face {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: var(--tap);
    min-height: 36px;
    padding: 0 14px;
    border-radius: 999px;
    background: var(--c-surface);
    box-shadow: inset 0 0 0 1px var(--c-line);
    color: var(--c-text-muted);
    font-size: var(--fs-small);
    font-weight: 600;
    white-space: nowrap;
    transition:
      background 200ms var(--ease),
      box-shadow 200ms var(--ease),
      transform 160ms var(--ease);
  }

  /* Mit einem Kategorie-Zeichen am Anfang. */
  .face:has(> :global(.mark)) {
    padding-left: 5px;
  }

  .chip:active .face {
    transform: scale(0.95);
  }

  .chip[aria-pressed='true'] .face {
    background: var(--c-accent-soft);
    box-shadow: inset 0 0 0 2px var(--c-accent);
    color: var(--c-accent-strong);
  }
</style>
