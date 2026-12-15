<script lang="ts">
  import { untrack } from 'svelte';
  import { assigneeOptions, taskTitle } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatOffset } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { isRelativeDue } from '../../lib/model/dates';
  import { MAX_LENGTH, type Assignee, type Day, type Due, type TaskRecord } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryField from '../../lib/ui/CategoryField.svelte';
  import { confirmDelete } from '../../lib/ui/confirm';
  import DateField from '../../lib/ui/DateField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';

  interface Props {
    /** Kennung der Aufgabe; ohne Angabe entsteht eine neue. */
    taskId?: string;
    onclose: () => void;
  }

  let { taskId, onclose }: Props = $props();

  // Das Formular arbeitet auf einer Kopie, die beim Öffnen entsteht.
  const task: TaskRecord | undefined = untrack(() => store.get('task', taskId));
  const originalDue: Due | undefined = task?.due;

  let title = $state(task ? taskTitle(task) : '');
  // Eine relative Frist erscheint nur als Hinweis; das Datumsfeld bleibt leer.
  let date = $state<Day | undefined>(originalDue && 'date' in originalDue ? originalDue.date : undefined);
  let dueRemoved = $state(false);
  let assignee = $state<Assignee>(task?.assignee ?? 'both');
  let categoryId = $state<string | undefined>(task?.categoryId);
  let note = $state(task?.note ?? '');
  let done = $state(task?.done ?? false);

  const options = $derived(assigneeOptions());
  const canSave = $derived(title.trim() !== '');
  const relativeHint = $derived(
    !dueRemoved && date === undefined && isRelativeDue(originalDue) ? originalDue : undefined,
  );

  // Das Textfeld kennt kein maxlength; die Grenze gilt hier.
  $effect(() => {
    if (note.length > MAX_LENGTH.note) note = note.slice(0, MAX_LENGTH.note);
  });

  function removeDue(): void {
    date = undefined;
    dueRemoved = true;
  }

  function dueToSave(): Due | undefined {
    if (date) return { date };
    if (!dueRemoved && isRelativeDue(originalDue)) return originalDue;
    return undefined;
  }

  function titleToSave(): string {
    const entered = title.trim();
    // Vorlagen-Titel bleiben leer, damit jedes Gerät sie in seiner Sprache zeigt.
    if (task?.tpl && entered === taskTitle({ ...task, title: '' }).trim()) return '';
    return entered;
  }

  async function save(): Promise<void> {
    if (!canSave) return;
    const data = {
      title: titleToSave(),
      due: dueToSave(),
      assignee,
      categoryId,
      note,
      done,
    };
    if (task) await store.update('task', task.id, data);
    else await store.create('task', data);
    onclose();
  }

  async function remove(): Promise<void> {
    if (!task || !confirmDelete()) return;
    await store.remove(task.id);
    onclose();
  }
</script>

<Sheet
  open
  title={task ? t('tasks.editTitle') : t('tasks.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={() => void save()}
  primaryDisabled={!canSave}
>
  <TextField label={t('common.title')} bind:value={title} maxlength={MAX_LENGTH.title} enterkeyhint="done" />

  <div class="due">
    {#if relativeHint}
      <p class="hint">{t('tasks.fromTemplate', { offset: formatOffset(relativeHint.offsetDays) })}</p>
    {/if}
    <DateField label={t('tasks.due')} bind:value={date} />
    {#if task?.due && !dueRemoved}
      <div class="plain">
        <Button variant="plain" onclick={removeDue}>{t('tasks.removeDue')}</Button>
      </div>
    {/if}
  </div>

  <Segmented label={t('tasks.assignee')} showLabel {options} bind:value={assignee} />
  <CategoryField bind:value={categoryId} />
  <TextArea label={t('common.note')} bind:value={note} />

  {#if task}
    <Toggle label={t('tasks.done')} bind:checked={done} />
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>

<style>
  .due {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .hint {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .plain {
    align-self: flex-start;
  }
</style>
