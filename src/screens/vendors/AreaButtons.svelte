<script lang="ts">
  import { categoryName } from '../../lib/data.svelte';
  import type { CategoryRecord } from '../../lib/model/types';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';

  interface Props {
    label: string;
    categories: readonly CategoryRecord[];
    onselect: (category: CategoryRecord) => void;
  }

  let { label, categories, onselect }: Props = $props();
</script>

<!-- Bereiche, in denen noch niemand steht: Antippen öffnet das Formular mit dieser Kategorie. -->
<div class="areas" role="group" aria-label={label}>
  {#each categories as category (category.id)}
    <button type="button" onclick={() => onselect(category)}>
      <CategoryMark {category} size={30} />
      <span>{categoryName(category)}</span>
    </button>
  {/each}
</div>

<style>
  .areas {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: var(--tap);
    padding: 6px 16px 6px 7px;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: 999px;
    font-size: var(--fs-small);
    text-align: left;
    overflow-wrap: anywhere;
    transition: transform 160ms var(--ease);
  }

  button:active {
    transform: scale(0.96);
  }
</style>
