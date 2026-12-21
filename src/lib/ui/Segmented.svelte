<script lang="ts" generics="T extends string">
  interface Option {
    value: T;
    label: string;
  }

  interface Props {
    /** Name der Gruppe für Hilfstechnik. */
    label: string;
    options: readonly Option[];
    value: T;
    /** Zeigt die Beschriftung über der Auswahl. */
    showLabel?: boolean;
    onchange?: (value: T) => void;
  }

  let { label, options, value = $bindable(), showLabel = false, onchange }: Props = $props();

  function choose(next: T): void {
    if (next === value) return;
    value = next;
    onchange?.(next);
  }
</script>

<div class="wrap">
  {#if showLabel}<span class="caption">{label}</span>{/if}
  <div class="segmented" role="radiogroup" aria-label={label}>
    {#each options as option (option.value)}
      <button
        type="button"
        role="radio"
        aria-checked={option.value === value}
        class:selected={option.value === value}
        onclick={() => choose(option.value)}
      >
        {option.label}
      </button>
    {/each}
  </div>
</div>

<style>
  .wrap {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .caption {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text-muted);
  }

  .segmented {
    display: flex;
    background: var(--c-surface-2);
    border-radius: 999px;
    padding: 3px;
    gap: 2px;
  }

  button {
    /* Breite nach Inhalt, der Rest wird gleich verteilt: So bricht kein Wort mitten im Wort um,
       solange die Zeile reicht (z. B. „Gemeinsam“ neben drei kurzen Beschriftungen). */
    flex: 1 1 auto;
    min-height: var(--tap);
    min-width: 0;
    padding: 6px 10px;
    background: none;
    border: 0;
    border-radius: 999px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    transition: background 200ms var(--ease);
    overflow-wrap: anywhere;
  }

  /* Die Auswahl hebt sich als helle Fläche ab; das kräftige Rot bleibt dem Kopfband vorbehalten. */
  button.selected {
    background: var(--c-surface);
    color: var(--c-accent);
    font-weight: 600;
    box-shadow: var(--shadow-small);
  }
</style>
