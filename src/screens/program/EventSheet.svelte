<script lang="ts">
  import { untrack } from 'svelte';
  import { eventTitle, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { checkDay } from '../../lib/lunar/day-check';
  import { changedFields } from '../../lib/model/changes';
  import { addDays, diffDays, effectiveDay } from '../../lib/model/dates';
  import { paperEventId } from '../../lib/model/ids';
  import { samePlace } from '../../lib/model/places';
  import { MAX_LENGTH, type Day, type Due, type Time } from '../../lib/model/types';
  import type { PaperEventKey } from '../../lib/template/papers';
  import Button from '../../lib/ui/Button.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';
  import DayStep from './DayStep.svelte';
  import { templateOf } from './labels';
  import PlaceLinks from './PlaceLinks.svelte';
  import TimeField from './TimeField.svelte';

  interface Props {
    /** Kennung des Programmpunkts; ohne Angabe entsteht ein neuer. */
    eventId?: string;
    /** Vorbelegter Tag eines neuen Punkts; Standard ist der Hochzeitstag. */
    on?: Due;
    /** Legt einen Termin an; bei einem bestehenden Punkt zählt, was gespeichert ist. */
    appointment?: boolean;
    /** Termin beim Standesamt: Er bekommt dessen Kennung und Titel und entsteht nur einmal. */
    tpl?: PaperEventKey;
    /** Vorbelegter Ort eines neuen Punkts. */
    place?: string;
    /** Dienstleister, von dessen Seite aus neue Termine entstehen. */
    vendorId?: string;
    /** Meldet den Tag, an dem der gespeicherte Punkt liegt. */
    onsaved?: (on: Due) => void;
    onclose: () => void;
  }

  let {
    eventId,
    on: presetOn = { offsetDays: 0 },
    appointment: presetAppointment = false,
    tpl: presetTpl,
    place: presetPlace = '',
    vendorId,
    onsaved,
    onclose,
  }: Props = $props();
  const placesId = $props.id();

  // Das Formular arbeitet auf einer Kopie, die beim Öffnen entsteht.
  const event = untrack(() => store.get('event', eventId));
  const initialOn: Due = untrack(() => event?.on ?? presetOn);
  const appointment = untrack(() => (event ? event.appointment === true : presetAppointment));
  const template = templateOf(event);
  // Die Erklärung gehört zum Vorlagen-Titel; mit eigenem Titel meint der Punkt vielleicht etwas anderes.
  const explained = event?.title.trim() === '' ? template : undefined;

  const tpl = untrack(() => event?.tpl ?? presetTpl);
  /** Der Titel aus der Sprachdatei, solange niemand einen eigenen eingibt. */
  const named = untrack(() => eventTitle({ title: '', tpl, appointment }));

  let title = $state(untrack(() => (event ? eventTitle(event) : named)));
  // Ein Termin hängt nicht am Hochzeitstag: Er hat immer ein festes Datum.
  let mode = $state<'relative' | 'fixed'>(appointment || 'date' in initialOn ? 'fixed' : 'relative');
  let offset = $state('date' in initialOn ? 0 : initialOn.offsetDays);
  // Ein iPhone mit älterem Stand kann einem Termin einen Abstand geben; dann zählt der Tag, auf den er fällt.
  let date = $state<Day | undefined>(
    'date' in initialOn ? initialOn.date : event && appointment ? untrack(() => effectiveDay(initialOn, weddingDate())) : undefined,
  );
  let start = $state<Time | undefined>(event?.start);
  let end = $state<Time | undefined>(event?.end);
  let place = $state(untrack(() => event?.place ?? presetPlace));
  let dress = $state(event?.dress ?? '');
  let note = $state(event?.note ?? '');

  let busy = $state(false);
  let savedTitle = $state('');
  let titleBox = $state<HTMLElement>();

  const on = $derived<Due | undefined>(mode === 'relative' ? { offsetDays: offset } : date ? { date } : undefined);
  const canSave = $derived(title.trim() !== '' && on !== undefined);
  const endsNextDay = $derived(start !== undefined && end !== undefined && end < start);

  /** Zeremonien, die man gern in eine günstige Stunde legt (siehe Kalender). */
  const CEREMONIES = ['vuQuy', 'ancestors', 'bridalJourney', 'thanhHon'];

  const hoursHint = $derived.by(() => {
    const day = on && effectiveDay(on, weddingDate());
    if (!day || !template || !CEREMONIES.includes(template.key)) return undefined;
    // Die Stunde Tý beginnt schon um 23 Uhr und gehört zum Folgetag.
    const good = checkDay(day).hours.filter((hour) => hour.good && hour.chi !== 0);
    const span = (hour: (typeof good)[number]) => `${hour.start.slice(0, 2)}–${hour.end.slice(0, 2)}`;
    const current = good.find((hour) => start !== undefined && hour.start <= start && start < hour.end);
    if (current) return t('program.form.inGoodHour', { hours: span(current) });
    // Eingeordnet wird jede Zeit, vorgeschlagen werden nur Stunden am Tag.
    const daytime = good.filter((hour) => hour.start >= '05:00' && hour.start < '19:00');
    return t('program.form.goodHours', { hours: daytime.map(span).join(', ') });
  });

  /** Vorschläge fürs Ortsfeld: Dienstleister und alles, was schon einmal eingetragen wurde. */
  const places = $derived(
    [
      ...store.list('vendor').filter((vendor) => vendor.status !== 'cancelled').map((vendor) => vendor.name),
      ...store.list('event').map((entry) => entry.place),
    ]
      .filter((name, index, all) => all.findIndex((other) => samePlace(other, name)) === index)
      .map((name) => name.trim()),
  );

  const heading = $derived.by(() => {
    if (appointment) return event ? t('program.appointment.editTitle') : t('program.appointment.newTitle');
    return event ? t('program.editTitle') : t('program.newTitle');
  });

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
    if (tpl && entered === named.trim()) return '';
    return entered;
  }

  function data(day: Due) {
    // Ein Ende ohne Beginn hat keine Bedeutung.
    return {
      title: titleToSave(),
      on: day,
      start,
      end: start && end,
      place: place.trim(),
      dress: dress.trim(),
      note,
      ...(appointment && { appointment }),
    };
  }

  /** Die Zuordnung zum Dienstleister entsteht nur beim Anlegen; Ändern lässt sie, wie sie ist. */
  function create(day: Due) {
    return store.create('event', { ...data(day), ...(tpl && { tpl }), ...(vendorId && { vendorId }) }, presetTpl && paperEventId(presetTpl));
  }

  async function save(): Promise<void> {
    if (!canSave || !on) return;
    if (event) await store.update('event', event.id, changedFields(event, data(on)));
    else await create(on);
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
      const entry = await create(on);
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
      place = presetPlace;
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
  title={heading}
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
    {#if !appointment}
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
    {/if}
    {#if mode === 'relative'}
      <DayStep bind:offset />
    {:else}
      <DateField label={t('common.date')} bind:value={date} />
    {/if}
  </div>

  <TimeField label={t('program.form.start')} bind:value={start} hint={hoursHint} />
  {#if start}
    <TimeField
      label={t('program.form.end')}
      bind:value={end}
      hint={endsNextDay ? t('program.form.endsNextDay', { time: end! }) : undefined}
    />
  {/if}

  <TextField label={t('program.form.place')} bind:value={place} maxlength={MAX_LENGTH.short} list={placesId} autocomplete="off" />
  <datalist id={placesId}>
    {#each places as option (option)}
      <option value={option}></option>
    {/each}
  </datalist>
  <PlaceLinks {place} />
  {#if !appointment}
    <TextField
      label={t('program.form.dress')}
      bind:value={dress}
      hint={template && t('program.dressSuggestion', { dress: t(`program.dress.${template.key}`) })}
      maxlength={MAX_LENGTH.short}
      autocomplete="off"
    />
  {/if}
  <TextArea label={t('common.note')} bind:value={note} />

  {#if event}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {:else if !presetTpl}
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
