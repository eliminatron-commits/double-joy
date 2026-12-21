<script lang="ts">
  // Ein Schritt einer echten Reihenfolge, mit Nummer oder – wenn erledigt – mit Haken.
  import type { Snippet } from 'svelte';
  import Icon from '../../../lib/ui/Icon.svelte';

  interface Props {
    n: number;
    title: string;
    done?: boolean;
    children?: Snippet;
  }

  let { n, title, done = false, children }: Props = $props();
</script>

<li class="step" class:done>
  <span class="n type-display" aria-hidden="true">
    {#if done}<Icon name="check" size={22} />{:else}{n}{/if}
  </span>
  <div class="text">
    <p class="title">{title}</p>
    {@render children?.()}
  </div>
</li>

<style>
  .step {
    display: flex;
    gap: 14px;
    list-style: none;
  }

  /* Auf Lack setzt der Rahmen --step-color auf Gold. */
  .n {
    flex: none;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 1.5px solid var(--c-gold);
    border-radius: 50%;
    font-size: 1.5rem;
    line-height: 1;
    color: var(--step-color, var(--c-accent));
  }

  .done .n {
    border-color: var(--c-ok);
    background: var(--c-ok);
    color: var(--c-on-accent);
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding-top: 6px;
  }

  .title {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
</style>
