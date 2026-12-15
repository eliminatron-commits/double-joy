<script lang="ts">
  import { assigneeLabel, assigneeOptions, categoryName, taskTitle, weddingDate } from '../../lib/data.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDue } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { filterTasks, isTaskOverdue, sortTasks, type AssigneeFilter } from '../../lib/model/selectors';
  import type { TaskRecord } from '../../lib/model/types';
  import Badge from '../../lib/ui/Badge.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import TemplateOffer from '../../lib/template/TemplateOffer.svelte';
  import TaskSheet from './TaskSheet.svelte';

  let filter = $state<AssigneeFilter>('all');
  /** undefined = Formular zu; { id: undefined } = neue Aufgabe. */
  let sheet = $state<{ id: string | undefined } | undefined>();

  const all = $derived(store.list('task'));
  const sorted = $derived(sortTasks(filterTasks(all, filter), weddingDate()));
  const filterOptions = $derived([
    { value: 'all' as AssigneeFilter, label: t('common.all') },
    ...assigneeOptions(),
  ]);

  function subtitle(task: TaskRecord): string {
    const category = store.get('category', task.categoryId);
    return [
      task.due ? formatDue(task.due, weddingDate()) : '',
      category ? categoryName(category) : '',
      assigneeLabel(task.assignee),
    ]
      .filter((part) => part !== '')
      .join(' · ');
  }

  function toggle(task: TaskRecord): void {
    void store.update('task', task.id, { done: !task.done });
  }
</script>

{#snippet overdueBadge()}
  <Badge label={t('tasks.overdue')} tone="danger" />
{/snippet}

{#snippet row(task: TaskRecord)}
  <ListRow
    title={taskTitle(task)}
    subtitle={subtitle(task)}
    muted={task.done}
    trailing={isTaskOverdue(task, weddingDate(), clock.today) ? overdueBadge : undefined}
    onclick={() => (sheet = { id: task.id })}
  >
    {#snippet leading()}
      <button
        type="button"
        class="check"
        class:checked={task.done}
        aria-label={task.done ? t('tasks.markOpen') : t('tasks.markDone')}
        onclick={() => toggle(task)}
      >
        <span class="ring">{#if task.done}<Icon name="check" size={18} />{/if}</span>
      </button>
    {/snippet}
  </ListRow>
{/snippet}

<Screen title={t('common.tabs.tasks')}>
  {#snippet actions()}
    <button class="icon-button" type="button" aria-label={t('tasks.add')} onclick={() => (sheet = { id: undefined })}>
      <Icon name="plus" />
    </button>
  {/snippet}

  {#if all.length === 0}
    <EmptyState title={t('tasks.emptyTitle')} text={t('tasks.emptyText')}>
      <Button variant="primary" onclick={() => (sheet = { id: undefined })}>{t('common.add')}</Button>
    </EmptyState>
    <TemplateOffer />
  {:else}
    <Segmented label={t('tasks.filter')} options={filterOptions} bind:value={filter} />

    {#if sorted.open.length > 0}
      <List>
        {#each sorted.open as task (task.id)}
          {@render row(task)}
        {/each}
      </List>
    {/if}

    {#if sorted.done.length > 0}
      <List heading={t('tasks.doneHeading', { n: sorted.done.length })}>
        {#each sorted.done as task (task.id)}
          {@render row(task)}
        {/each}
      </List>
    {/if}
  {/if}
</Screen>

{#if sheet}
  {#key sheet.id}
    <TaskSheet taskId={sheet.id} onclose={() => (sheet = undefined)} />
  {/key}
{/if}

<style>
  .check {
    width: var(--tap);
    min-height: var(--tap);
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: 0;
    padding: 0;
  }

  .ring {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 2px solid var(--c-text-muted);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--c-on-accent);
  }

  .checked .ring {
    background: var(--c-accent);
    border-color: var(--c-accent);
  }
</style>
