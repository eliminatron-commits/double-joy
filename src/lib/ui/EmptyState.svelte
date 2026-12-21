<script lang="ts">
  import type { Snippet } from 'svelte';
  import lantern from '../../assets/lack/laterne.webp';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    title: string;
    text?: string;
    /** Symbol des Moduls im Lackmedaillon. */
    icon?: IconName;
    /** Bedienelement unter dem Text, z. B. „Hinzufügen“. */
    children?: Snippet;
  }

  let { title, text, icon, children }: Props = $props();
</script>

<div class="empty">
  <!-- Schmuckelement: ein Medaillon aus Lack, darin das Symbol oder eine schwimmende Laterne. -->
  <span class="medal" aria-hidden="true">
    {#if icon}<Icon name={icon} size={38} />{:else}<img src={lantern} alt="" width="104" height="130" />{/if}
  </span>
  <h2 class="type-display">{title}</h2>
  {#if text}<p>{text}</p>{/if}
  {#if children}<div class="action">{@render children()}</div>{/if}
</div>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 10px;
    padding: 40px 12px 24px;
  }

  .medal {
    display: grid;
    place-items: center;
    width: 104px;
    height: 104px;
    margin-bottom: 8px;
    overflow: hidden;
    border-radius: 50%;
    background: var(--c-lack) url('../../assets/lack/lack.webp') 96% 9% / 380px auto;
    box-shadow:
      inset 0 0 0 5px var(--c-lack),
      inset 0 0 0 6.5px var(--c-gold),
      var(--shadow);
    color: var(--c-gilt);
  }

  .medal img {
    margin-top: 6px;
  }

  p {
    color: var(--c-text-muted);
    max-width: 32ch;
    text-wrap: pretty;
  }

  .action {
    margin-top: 10px;
  }
</style>
