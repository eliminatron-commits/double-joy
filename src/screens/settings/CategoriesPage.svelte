<script lang="ts">
  import { flip } from 'svelte/animate';
  import { categories, categoryName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import type { CategoryRecord } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import { moveCategory } from './category-order';
  import CategorySheet from './CategorySheet.svelte';

  // `true` = neue Kategorie, sonst die zu bearbeitende.
  let editing = $state<CategoryRecord | true | undefined>();
  let sorting = $state(false);

  const all = $derived(categories());

  async function move(id: string, step: -1 | 1): Promise<void> {
    await Promise.all(moveCategory(all, id, step).map((entry) => store.update('category', entry.id, { order: entry.order })));
  }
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

  {#if all.length === 0}
    <EmptyState title={t('settings.categories.empty')} text={t('settings.categories.emptyText')} />
  {:else}
    {#if all.length > 1}
      <div class="mode">
        <Button small onclick={() => (sorting = !sorting)}>
          {sorting ? t('common.done') : t('settings.categories.reorder')}
        </Button>
      </div>
    {/if}
    {#if sorting}
      <List>
        {#each all as category, index (category.id)}
          {@const name = categoryName(category)}
          <li class="row" animate:flip={{ duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260 }}>
            <CategoryMark {category} />
            <span class="name">{name}</span>
            <button
              type="button"
              class="move up"
              disabled={index === 0}
              onclick={() => void move(category.id, -1)}
              aria-label={t('settings.categories.moveUp', { name })}
            >
              <Icon name="down" size={20} />
            </button>
            <button
              type="button"
              class="move"
              disabled={index === all.length - 1}
              onclick={() => void move(category.id, 1)}
              aria-label={t('settings.categories.moveDown', { name })}
            >
              <Icon name="down" size={20} />
            </button>
          </li>
        {/each}
      </List>
    {:else}
      <List>
        {#each all as category (category.id)}
          <ListRow title={categoryName(category)} onclick={() => (editing = category)}>
            {#snippet leading()}<CategoryMark {category} />{/snippet}
          </ListRow>
        {/each}
      </List>
    {/if}
  {/if}
</Screen>

{#if editing}
  <CategorySheet category={editing === true ? undefined : editing} onclose={() => (editing = undefined)} />
{/if}

<style>
  .mode {
    display: flex;
    justify-content: flex-end;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 58px;
    padding: 7px calc(var(--bleed-right) - 10px) 7px var(--bleed-left);
    background: var(--c-surface);
  }

  .row + .row {
    border-top: 1px solid var(--c-line);
  }

  .name {
    flex: 1;
    min-width: 0;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .move {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--c-surface-2);
    color: var(--c-accent);
    transition: transform 160ms var(--ease);
  }

  .move:active:not(:disabled) {
    transform: scale(0.9);
  }

  .move:disabled {
    opacity: 0.35;
  }

  .up :global(svg) {
    transform: rotate(180deg);
  }
</style>
