<script lang="ts">
  import { untrack } from 'svelte';
  import { eventTitle, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { addDays, diffDays } from '../../lib/model/dates';
  import { MAX_LENGTH, type Day, type Due, type Time } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';
  import DayStep from './DayStep.svelte';
  import { templateOf } from './labels';
  import TimeField from './TimeField.svelte';

  interface Props {
    /** Kennung des Programmpunkts; ohne Angabe entsteht ein neuer. */
    eventId?: string;
    /** Vorbelegter Tag eines neuen Punkts; Standard ist der Hochzeitstag. */
    on?: Due;
    /** Meldet den Tag, an dem der gespeicherte Punkt liegt. */
    onsaved?: (on: Due) => void;
    onclose: () => void;
  }

  let { eventId, on: presetOn = { offsetDays: 0 }, onsaved, onclose }: Props = $props();

  // Das Formular arbeitet auf einer Kopie, die beim Öffnen entsteht.
  const event = untrack(() => store.get('event', eventId));
  const initialOn: Due = untrack(() => event?.on ?? presetOn);
  const template = templateOf(event);
  // Die Erklärung gehört zum Vorlagen-Titel; mit eigenem Titel meint der Punkt vielleicht etwas anderes.
  const explained = event?.title.trim() === '' ? template : undefined;

  let title = $state(event ? eventTitle(event) : '');
  let mode = $state<'relative' | 'fixed'>('date' in initialOn ? 'fixed' : 'relative');
  let offset = $state('date' in initialOn ? 0 : initialOn.offsetDays);
  let date = $state<Day | undefined>('date' in initialOn ? initialOn.date : undefined);
  let start = $state<Time | undefined>(event?.start);
  let end = $state<Time | undefined>(event?.end);
  let place = $state(event?.place ?? '');
  let dress = $state(event?.dress ?? '');
  let note = $state(event?.note ?? '');

  let busy = $state(false);
  let savedTitle = $state('');
  let titleBox = $state<HTMLElement>();

  const on = $derived<Due | undefined>(mode === 'relative' ? { offsetDays: offset } : date ? { date } : undefined);
  const canSave = $derived(title.trim() !== '' && on !== undefined);
  const endsNextDay = $derived(start !== undefined && end !== undefined && end < start);

  /** Beim Wechsel der Angabe bleibt der Tag derselbe, soweit das Hochzeitsdatum bekannt ist. */
  function switchMode(next: 'relative' | 'fixed'): void {
    const wedding = weddingDate();
    if (!wedding) return;
    if (next === 'fixed') date = addDays(wedding, offset);
    else if (date) offset = diffDays(wedding, date);
  }

  function titleToSave(): string {
    const entered = title.trim();
    // Vorlagen-Titel bleiben leer, damit jedes Gerät sie in seiner Sprache zeigt.
    if (event?.tpl && entered === eventTitle({ ...event, title: '' }).trim()) return '';
    return entered;
  }

  function data(day: Due) {
    // Ein Ende ohne Beginn hat keine Bedeutung.
    return { title: titleToSave(), on: day, start, end: start && end, place: place.trim(), dress: dress.trim(), note };
  }

  async function save(): Promise<void> {
    if (!canSave || !on) return;
    if (event) await store.update('event', event.id, changedFields(event, data(on)));
    else await store.create('event', data(on));
    onsaved?.(on);
    onclose();
  }

  async function saveAndNext(): Promise<void> {
    if (!canSave || !on || busy) return;
    busy = true;
    // Vor dem Speichern: iOS öffnet die Tastatur nur innerhalb der Nutzergeste.
    titleBox?.querySelector('input')?.focus();
    savedTitle = '';
    try {
      const entry = await store.create('event', data(on));
      savedTitle = entry.title;
      onsaved?.(on);
      // Der nächste Punkt beginnt, wo dieser endet – nach Mitternacht also am Tag danach.
      if (entry.start && entry.end && entry.end < entry.start) {
        if (mode === 'relative') offset += 1;
        else if (date) date = addDays(date, 1);
      }
      title = '';
      start = entry.end;
      end = undefined;
      place = '';
      dress = '';
      note = '';
    } finally {
      busy = false;
    }
  }

  async function remove(): Promise<void> {
    if (!event) return;
    await removeWithUndo(store.get('event', event.id) ?? event);
    onclose();
  }
</script>

<Sheet
  open
  title={event ? t('program.editTitle') : t('program.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!canSave || busy}
>
  {#if !event}
    <p class="saved" role="status">{savedTitle ? t('program.form.saved', { title: savedTitle }) : ''}</p>
  {/if}
  {#if explained}
    <p class="custom">{t(`program.events.${explained.key}.hint`)}</p>
  {/if}

  <div bind:this={titleBox}>
    <TextField label={t('common.title')} bind:value={title} maxlength={MAX_LENGTH.title} enterkeyhint="done" autocomplete="off" />
  </div>

  <div class="day">
    <Segmented
      label={t('program.form.day')}
      showLabel
      options={[
        { value: 'relative', label: t('program.form.dayRelative') },
        { value: 'fixed', label: t('program.form.dayFixed') },
      ]}
      bind:value={mode}
      onchange={switchMode}
    />
    {#if mode === 'relative'}
      <DayStep bind:offset />
    {:else}
      <DateField label={t('common.date')} bind:value={date} />
    {/if}
  </div>

  <TimeField label={t('program.form.start')} bind:value={start} />
  {#if start}
    <TimeField
      label={t('program.form.end')}
      bind:value={end}
      hint={endsNextDay ? t('program.form.endsNextDay', { time: end! }) : undefined}
    />
  {/if}

  <TextField label={t('program.form.place')} bind:value={place} maxlength={MAX_LENGTH.short} autocomplete="off" />
  <TextField
    label={t('program.form.dress')}
    bind:value={dress}
    hint={template && t('program.dressSuggestion', { dress: t(`program.dress.${template.key}`) })}
    maxlength={MAX_LENGTH.short}
    autocomplete="off"
  />
  <TextArea label={t('common.note')} bind:value={note} />

  {#if event}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {:else}
    <Button block disabled={!canSave || busy} onclick={() => void saveAndNext()}>{t('program.form.saveAndNext')}</Button>
  {/if}
</Sheet>

<style>
  .saved {
    font-size: var(--fs-small);
    color: var(--c-ok);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  /* Bleibt für Hilfstechnik stehen, nimmt leer aber keinen Platz weg. */
  .saved:empty {
    margin-bottom: calc(-1 * var(--gap));
  }

  .custom {
    padding-left: 14px;
    border-left: 3px solid var(--c-gold);
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  .day {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
</style>
