<script lang="ts">
  import { t } from '../i18n/index.svelte';

  interface Props {
    done: boolean;
    onclick: () => void;
    /** Wofür der Haken steht, für Hilfstechnik. */
    label?: string;
  }

  let { done, onclick, label }: Props = $props();

  const action = $derived(done ? t('tasks.markOpen') : t('tasks.markDone'));
</script>

<!-- Statt eines Hakens eine Seidenlaterne: offen nur ihr Umriss, erledigt angezündet. -->
<button type="button" class="check" class:done aria-label={label ? `${label}: ${action}` : action} {onclick}>
  <svg width="26" height="34" viewBox="0 0 26 34" aria-hidden="true" focusable="false">
    <path class="body" d="M9 5h8c4 2.5 6.5 6 6.5 10s-2.5 7.5-6.5 10H9c-4-2.5-6.5-6-6.5-10S5 7.5 9 5Z" />
    <path class="ribs" d="M9.5 5c-2.700 6-2.700 14 0 20M16.5 5c2.700 6 2.700 14 0 20" />
    <path class="cap" d="M9 5h8M9 25h8M13 25v7M13 5V2" />
    <path class="tick" d="m8.5 15.5 3.200 3.200 6-7" />
  </svg>
</button>

<style>
  .check {
    flex: none;
    width: var(--tap);
    min-height: var(--tap);
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    background: none;
  }

  svg {
    overflow: visible;
    fill: none;
    stroke: var(--c-text-muted);
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: transform 420ms var(--ease-spring);
  }

  .check:active svg {
    transform: scale(0.86);
  }

  .ribs {
    opacity: 0.35;
  }

  .tick {
    stroke: var(--c-on-accent);
    stroke-width: 2.4;
    stroke-dasharray: 15;
    stroke-dashoffset: 15;
    transition: stroke-dashoffset 260ms 80ms var(--ease);
  }

  .done svg {
    stroke: var(--c-lantern);
    filter: drop-shadow(0 0 5px var(--c-lantern-glow));
  }

  .done .body {
    fill: var(--c-lantern);
  }

  .done .ribs {
    stroke: var(--c-lantern-core);
    opacity: 0.9;
  }

  .done .tick {
    stroke-dashoffset: 0;
  }
</style>
