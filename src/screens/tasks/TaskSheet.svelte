<script lang="ts">
  import { untrack } from 'svelte';
  import { clock } from '../../lib/clock.svelte';
  import { plannedTasks, taskTitle, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { formatOffset } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { addDays, effectiveDay, isRelativeDue } from '../../lib/model/dates';
  import { toggled } from '../../lib/model/task-standing';
  import { MAX_LENGTH, type Day, type Due, type TaskRecord } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryField from '../../lib/ui/CategoryField.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { openTab, push } from '../../lib/ui/nav.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import Chip from '../../lib/ui/Chip.svelte';
  import { destinationOf, type Destination } from './destination';
  import { sameDayNextMonth } from './due';
  import { standingText } from './standing-text';

  interface Props {
    /** Kennung der Aufgabe; ohne Angabe entsteht eine neue. */
    taskId?: string;
    /** Vorbelegte Frist einer neuen Aufgabe, z. B. der im Kalender gewählte Tag. */
    day?: Day;
    onclose: () => void;
  }

  let { taskId, day, onclose }: Props = $props();

  // Das Formular arbeitet auf einer Kopie, die beim Öffnen entsteht.
  const task: TaskRecord | undefined = untrack(() => store.get('task', taskId));
  const originalDue: Due | undefined = task?.due;
  /** Mit ausgerechnetem Tag und dem Stand, den die Daten zeigen. */
  const planned = untrack(() => plannedTasks().find(({ id }) => id === taskId));
  const suggested = planned?.soft && planned.due && 'date' in planned.due ? planned.due.date : undefined;

  let title = $state(task ? taskTitle(task) : '');
  // Eine relative Frist wird nicht zum Wert des Datumsfelds: Es zeigt nur den daraus berechneten Tag.
  let date = $state<Day | undefined>(
    originalDue && 'date' in originalDue ? originalDue.date : untrack(() => (task ? undefined : day)),
  );
  let dueRemoved = $state(false);
  let categoryId = $state<string | undefined>(task?.categoryId);
  let note = $state(task?.note ?? '');
  let done = $state(planned?.done ?? false);
  /** Zuletzt mit „Speichern und weitere“ angelegt. */
  let savedTitle = $state('');
  let saving = $state(false);
  let titleBox = $state<HTMLElement>();
  let sheet = $state<Sheet>();

  const canSave = $derived(title.trim() !== '');
  const relativeHint = $derived(
    !dueRemoved && date === undefined && isRelativeDue(originalDue) ? originalDue : undefined,
  );

  /** Wo in der App diese Aufgabe erledigt wird; bei einer neuen führt noch nichts weg. */
  const destination = $derived(
    task ? destinationOf(task.tpl, store.get('category', categoryId)?.tpl) : undefined,
  );

  const quickDays = $derived([
    { label: t('tasks.dueToday'), day: clock.today },
    { label: t('tasks.dueWeek'), day: addDays(clock.today, 7) },
    { label: t('tasks.dueMonth'), day: sameDayNextMonth(clock.today) },
  ]);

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

  /** Vorschlag der Vorlage, dessen Tag an die verbleibende Zeit angepasst ist. */
  const fitted = $derived(
    relativeHint !== undefined && suggested !== undefined && suggested !== effectiveDay(relativeHint, weddingDate()),
  );

  function data() {
    // Gespeichert wird der Haken nur, wenn ihn jemand bewegt hat: Sonst hielte das Formular fest, was sich ableitet.
    const check = planned && done !== planned.done ? toggled(planned) : { done: task?.done ?? done, own: task?.own };
    return { title: titleToSave(), due: dueToSave(), categoryId, note, ...check };
  }

  async function save(): Promise<void> {
    if (!canSave) return;
    if (task) await store.update('task', task.id, changedFields(task, data()));
    else await store.create('task', data());
    onclose();
  }

  /** Getipptes zuerst sichern, dann erst wechseln: Mit dem Seitenwechsel verschwindet das Formular. */
  async function goTo(target: Destination): Promise<void> {
    if (!canSave) return;
    sheet?.commit();
    await save();
    if ('page' in target) push(target.page);
    else openTab(target.tab);
  }

  async function saveAndNext(): Promise<void> {
    if (!canSave || saving) return;
    saving = true;
    sheet?.commit();
    // Leeren, damit auch eine zweite Aufgabe mit gleichem Titel angesagt wird.
    savedTitle = '';
    // Noch innerhalb des Tippens: Danach öffnet iOS die Tastatur nicht mehr.
    titleBox?.querySelector('input')?.focus();
    try {
      const created = await store.create('task', data());
      savedTitle = created.title;
      title = '';
      date = day;
      categoryId = undefined;
      note = '';
    } finally {
      saving = false;
    }
  }

  async function remove(): Promise<void> {
    // Der aktuelle Stand, nicht die Kopie vom Öffnen: „Rückgängig“ holt auch Änderungen des anderen Geräts zurück.
    const current = store.get('task', taskId);
    if (current) await removeWithUndo(current);
    onclose();
  }
</script>

<Sheet
  bind:this={sheet}
  open
  title={task ? t('tasks.editTitle') : t('tasks.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!canSave || saving}
>
  {#if !task}
    <p class="saved" role="status">{savedTitle ? t('tasks.saved', { title: savedTitle }) : ''}</p>
  {/if}
  <div bind:this={titleBox}>
    <TextField label={t('common.title')} bind:value={title} maxlength={MAX_LENGTH.title} enterkeyhint="done" />
  </div>

  {#if planned?.standing}
    <p class="standing">
      {standingText(planned.standing)}
      {#if !planned.done && !planned.standing.done}
        <span>{t(planned.standing.waits ? 'tasks.waitsForList' : 'tasks.byItself')}</span>
      {/if}
    </p>
  {/if}

  {#if destination}
    <List>
      <ListRow
        title={t('tasks.goTo', { place: t(destination.label) })}
        onclick={canSave ? () => void goTo(destination) : undefined}
        chevron={canSave}
      >
        {#snippet leading()}<span class="place"><Icon name={destination.icon} size={22} /></span>{/snippet}
      </ListRow>
    </List>
  {/if}

  <div class="due">
    <DateField
      label={t('tasks.due')}
      bind:value={date}
      fallback={relativeHint && (suggested ?? effectiveDay(relativeHint, weddingDate()))}
      oncleared={removeDue}
      hint={fitted
        ? t('tasks.fitted')
        : relativeHint && t('tasks.fromTemplate', { offset: formatOffset(relativeHint.offsetDays) })}
    />
    <div class="quick" role="group" aria-label={t('tasks.dueQuick')}>
      {#each quickDays as { label, day: quick } (quick)}
        <Chip pressed={date === quick} onclick={() => (date = quick)}>{label}</Chip>
      {/each}
      <Chip pressed={!date && !relativeHint} onclick={removeDue}>{t('common.noDue')}</Chip>
    </div>
  </div>

  <CategoryField bind:value={categoryId} />
  <TextArea label={t('common.note')} bind:value={note} />

  {#if task}
    <Toggle label={t('tasks.done')} bind:checked={done} />
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {:else}
    <Button block disabled={!canSave || saving} onclick={() => void saveAndNext()}>{t('tasks.saveNext')}</Button>
  {/if}
</Sheet>

<style>
  .due {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  /* Senkrecht ohne Abstand: Die 44 px Tippfläche der Chips bringt über und unter der Pille schon Luft mit. */
  .quick {
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
  }

  .saved:empty {
    /* Bleibt für die Ansage im Dokument, nimmt aber keinen Platz ein. */
    margin-bottom: calc(-1 * var(--gap));
  }

  .saved {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-ok);
    overflow-wrap: anywhere;
  }

  .standing {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .standing span {
    font-size: var(--fs-small);
    font-weight: 400;
    color: var(--c-text-muted);
  }

  .place {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--c-accent-soft);
    color: var(--c-accent);
  }
</style>
