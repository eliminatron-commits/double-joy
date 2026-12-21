<script lang="ts">
  // Die Antworten als Sitzreihe: ein Punkt je Person. Rein bildlich, die Zahlen stehen als Text darunter.
  import { dotSize, replyDots } from './guest-logic';

  interface Props {
    confirmed: number;
    open: number;
    declined: number;
  }

  let { confirmed, open, declined }: Props = $props();

  const dots = $derived(replyDots({ confirmed, open, declined }));
</script>

<div class="seats" style:--dot="{dotSize(dots.length)}px" aria-hidden="true">
  {#each dots as status, index (index)}
    <span class="dot {status}"></span>
  {/each}
</div>

<style>
  .seats {
    display: flex;
    flex-wrap: wrap;
    gap: calc(var(--dot) / 2 + 1px);
  }

  .dot {
    width: var(--dot);
    height: var(--dot);
    border-radius: 50%;
    transition:
      background 360ms var(--ease),
      box-shadow 360ms var(--ease),
      opacity 360ms var(--ease);
  }

  .yes {
    background: var(--c-gilt);
    box-shadow: inset 0 0 0 1px var(--c-gilt);
  }

  .open {
    box-shadow: inset 0 0 0 1.5px var(--c-gilt);
  }

  .no {
    background: var(--c-on-lack-muted);
    opacity: 0.32;
  }
</style>
