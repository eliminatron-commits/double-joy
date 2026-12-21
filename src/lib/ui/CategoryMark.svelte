<script lang="ts">
  import type { CategoryRecord } from '../model/types';
  import Icon from './Icon.svelte';
  import { categoryColor, categoryIcon } from './category-style';

  interface Props {
    category: CategoryRecord | undefined;
    size?: number;
  }

  let { category, size = 40 }: Props = $props();
</script>

<!-- Symbol der Kategorie in ihrer Farbe; der Name steht immer als Text daneben. -->
<span class="mark" style:--k={categoryColor(category)} style:--size="{size}px" aria-hidden="true">
  <Icon name={categoryIcon(category)} size={Math.round(size * 0.56)} />
</span>

<style>
  .mark {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    background: color-mix(in srgb, var(--k) 13%, var(--c-surface));
    color: var(--k);
  }
</style>
