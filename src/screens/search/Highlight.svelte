<script lang="ts">
  import { splitMatch } from './view';

  interface Props {
    text: string;
    query: string;
  }

  let { text, query }: Props = $props();

  const parts = $derived(splitMatch(text, query));
</script>

{parts.before}{#if parts.match}<mark>{parts.match}</mark>{/if}{parts.after}

<style>
  mark {
    border-radius: 4px;
    background: var(--c-gold-soft);
    /* Der Grund steht über, ohne den Text zu verschieben. */
    box-shadow: 0 0 0 2px var(--c-gold-soft);
    color: inherit;
  }
</style>
