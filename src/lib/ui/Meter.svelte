<script lang="ts">
  interface Props {
    /** Anteil von 0 bis 1. */
    value: number;
    /** Über dem Ziel: Der Balken wechselt die Farbe. Die Aussage steht immer auch als Text daneben. */
    over?: boolean;
  }

  let { value, over = false }: Props = $props();
  // Voll erst am Ziel, leer nur ohne jeden Anteil: Der Balken widerspricht dem Text daneben nicht.
  const percent = $derived(value >= 1 ? 100 : value <= 0 ? 0 : Math.min(99, Math.max(1, Math.round(value * 100))));
</script>

<!-- Rein bildlich: Rest oder Überschreitung stehen als Text beim Balken. -->
<span class="meter" class:over aria-hidden="true">
  <span class="fill" style:inline-size="{percent}%"></span>
</span>

<style>
  .meter {
    display: block;
    block-size: 6px;
    border-radius: 3px;
    /* Auf Lack gibt der Aufrufer eine dunkle Bahn vor. */
    background: var(--track, var(--c-surface-2));
    overflow: hidden;
  }

  .fill {
    display: block;
    block-size: 100%;
    border-radius: 3px;
    transition: inline-size 600ms var(--ease);
    background: linear-gradient(90deg, var(--c-gold), var(--c-gilt) 60%, var(--c-gold));
  }

  .over .fill {
    background: var(--c-danger);
  }
</style>
