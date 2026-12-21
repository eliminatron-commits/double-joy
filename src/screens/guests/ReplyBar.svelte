<script lang="ts">
  interface Props {
    confirmed: number;
    open: number;
    declined: number;
  }

  let { confirmed, open, declined }: Props = $props();
</script>

<!-- Rein bildlich: Die Zahlen stehen als Text daneben. -->
<span class="bar" aria-hidden="true">
  {#if confirmed > 0}<span class="yes" style:flex-grow={confirmed}></span>{/if}
  {#if open > 0}<span class="open" style:flex-grow={open}></span>{/if}
  {#if declined > 0}<span class="no" style:flex-grow={declined}></span>{/if}
</span>

<style>
  .bar {
    display: flex;
    gap: 2px;
    height: 12px;
    margin: 4px 0;
    border-radius: 6px;
    overflow: hidden;
    background: var(--c-surface-2);
  }

  .bar > span {
    flex-basis: 0;
    min-width: 4px;
    transition: flex-grow 500ms var(--ease);
  }

  .yes {
    background: var(--c-ok);
  }

  .open {
    background: var(--c-gold);
  }

  .no {
    background: var(--c-text-muted);
  }
</style>
