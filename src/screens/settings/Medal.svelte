<script lang="ts">
  // Rundes Symbol am Anfang einer Einstellungszeile. Drei Zeichen gibt es nur hier.
  import Icon, { type IconName } from '../../lib/ui/Icon.svelte';

  const own = {
    globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM3.5 12h17M12 3.5c-4.4 4.9-4.4 12.1 0 17M12 3.5c4.4 4.9 4.4 12.1 0 17',
    iphone: 'M8.5 3h7A2.5 2.5 0 0 1 18 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 18.5v-13A2.5 2.5 0 0 1 8.5 3ZM10.8 5.8h2.4M12 9.5v5.5M9.3 12.3h5.4',
    rate: 'M4 9h15.5M16 5.5 19.5 9 16 12.5M20 15.5H4.5M8 12 4.5 15.5 8 19',
  } as const;

  interface Props {
    icon: IconName | keyof typeof own;
  }

  let { icon }: Props = $props();
</script>

<span class="medal" aria-hidden="true">
  {#if icon in own}
    <svg width="22" height="22" viewBox="0 0 24 24" focusable="false"><path d={own[icon as keyof typeof own]} /></svg>
  {:else}
    <Icon name={icon as IconName} size={22} />
  {/if}
</span>

<style>
  .medal {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--c-accent-soft);
    color: var(--c-accent);
  }

  svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
