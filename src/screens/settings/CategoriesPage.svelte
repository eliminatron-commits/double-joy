<script lang="ts">
  import { categories, categoryName } from '../../lib/data.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import type { CategoryRecord } from '../../lib/model/types';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import CategorySheet from './CategorySheet.svelte';

  // `true` = neue Kategorie, sonst die zu bearbeitende.
  let editing = $state<CategoryRecord | true | undefined>();
</script>

<Screen title={t('settings.categories.heading')} onback={pop}>
  {#snippet actions()}
    <button
      type="button"
      class="icon-button"
      onclick={() => (editing = true)}
      aria-label={t('settings.categories.add')}
    >
      <Icon name="plus" />
    </button>
  {/snippet}

  {#if categories().length === 0}
    <p class="note">{t('settings.categories.empty')}</p>
  {:else}
    <List>
      {#each categories() as category (category.id)}
        <ListRow title={categoryName(category)} onclick={() => (editing = category)} />
      {/each}
    </List>
  {/if}
</Screen>

{#if editing}
  <CategorySheet category={editing === true ? undefined : editing} onclose={() => (editing = undefined)} />
{/if}

<style>
  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    padding: 0 6px;
  }
</style>
