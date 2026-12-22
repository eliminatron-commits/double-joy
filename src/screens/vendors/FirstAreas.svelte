<script lang="ts">
  // Bevor jemand eingetragen ist: die Bereiche, in denen man bucht, mit der Aufgabe, die dort als Nächstes ansteht.
  import { categoryName, taskTitle, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDue } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { nextTasks } from '../../lib/model/selectors';
  import type { CategoryRecord } from '../../lib/model/types';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';

  interface Props {
    categories: readonly CategoryRecord[];
    onselect: (category: CategoryRecord) => void;
  }

  let { categories, onselect }: Props = $props();

  function next(category: CategoryRecord): string | undefined {
    const [task] = nextTasks(
      store.list('task').filter((entry) => entry.categoryId === category.id),
      weddingDate(),
      1,
    );
    return task && [taskTitle(task), task.due && formatDue(task.due, weddingDate())].filter(Boolean).join(' · ');
  }
</script>

<div role="group" aria-label={t('vendors.open')}>
  <List>
    {#each categories as category (category.id)}
      <ListRow title={categoryName(category)} subtitle={next(category)} chevron={false} onclick={() => onselect(category)}>
        {#snippet leading()}<CategoryMark {category} size={44} />{/snippet}
        {#snippet trailing()}<span class="plus"><Icon name="plus" size={22} /></span>{/snippet}
      </ListRow>
    {/each}
  </List>
</div>

<style>
  .plus {
    display: flex;
    color: var(--c-accent);
  }
</style>
