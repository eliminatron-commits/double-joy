<script lang="ts">
  import { untrack } from 'svelte';
  import { store } from '../../lib/db/store.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { knownHouseholds } from '../../lib/model/selectors';
  import { MAX_LENGTH, type Day, type GuestStatus, type Side } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import { confirmDelete } from '../../lib/ui/confirm';
  import DateField from '../../lib/ui/DateField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import Stepper from '../../lib/ui/Stepper.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import { sideOptions, statusOptions } from './labels';

  interface Props {
    /** Kennung des Gasts; ohne Angabe läuft das schnelle Formular für neue Gäste. */
    guestId?: string;
    onclose: () => void;
  }

  let { guestId, onclose }: Props = $props();

  // Das Formular arbeitet auf einer Kopie, die beim Öffnen entsteht.
  const guest = untrack(() => store.get('guest', guestId));
  const listId = $props.id();

  let name = $state(guest?.name ?? '');
  let side = $state<Side>(guest?.side ?? 'both');
  let household = $state(guest?.household ?? '');
  let status = $state<GuestStatus>(guest?.status ?? 'open');
  let companions = $state(guest?.companions ?? 0);
  let fromGermany = $state(guest?.fromGermany ?? false);
  let arrival = $state<Day | undefined>(guest?.arrival);
  let departure = $state<Day | undefined>(guest?.departure);
  let lodging = $state(guest?.lodging ?? '');
  let note = $state(guest?.note ?? '');
  let savedName = $state('');
  let saveFailed = $state(false);
  let nameBox = $state<HTMLElement>();

  const canSave = $derived(name.trim() !== '');
  const households = $derived(knownHouseholds(store.list('guest'), INTL_LOCALE[i18n.locale]));
  const sides = $derived(sideOptions());
  const statuses = $derived(statusOptions());

  function data() {
    // Reisedaten gelten nur, solange „Anreise aus Deutschland“ an ist.
    return {
      name: name.trim(),
      side,
      household: household.trim(),
      status,
      companions,
      note,
      fromGermany,
      arrival: fromGermany ? arrival : undefined,
      departure: fromGermany ? departure : undefined,
      lodging: fromGermany && lodging.trim() !== '' ? lodging.trim() : undefined,
    };
  }

  async function saveAndClose(): Promise<void> {
    if (!canSave || !guest) return;
    await store.update('guest', guest.id, changedFields(guest, data()));
    onclose();
  }

  async function saveAndNext(): Promise<void> {
    if (!canSave) return;
    const entry = data();
    const typed = { name, companions, note, fromGermany, arrival, departure, lodging };
    // Zuerst leeren: Ein zweites Tippen während des Speicherns legt keinen Doppelgänger an.
    // Die Statuszeile wird dabei geleert, damit auch ein zweiter Gast mit gleichem Namen angesagt wird.
    savedName = '';
    saveFailed = false;
    name = '';
    companions = 0;
    note = '';
    fromGermany = false;
    arrival = undefined;
    departure = undefined;
    lodging = '';
    nameBox?.querySelector('input')?.focus();
    try {
      await store.create('guest', entry);
      savedName = entry.name;
    } catch {
      // Die Eingabe nicht verlieren, wenn das Speichern scheitert.
      ({ name, companions, note, fromGermany, arrival, departure, lodging } = typed);
      saveFailed = true;
    }
  }

  /** „Fertig“ im Schnellformular: Ein schon getippter Gast wird noch gespeichert, nicht verworfen. */
  async function finish(): Promise<void> {
    if (!guest && canSave) await store.create('guest', data());
    onclose();
  }

  function onprimary(): Promise<void> | void {
    if (guest) return saveAndClose();
    // Das Schnellformular leert sich sofort und nimmt gleich den nächsten Gast an; der Knopf
    // bleibt deshalb nicht gesperrt, bis der vorige gespeichert ist.
    void saveAndNext();
  }

  function onnamekey(event: KeyboardEvent): void {
    // Während der Eingabe mit Tonzeichen (Telex) bestätigt Enter nur die Zeichen. WebKit meldet
    // dieses Enter erst nach compositionend, aber noch mit keyCode 229.
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || guest) return;
    event.preventDefault();
    void saveAndNext();
  }

  async function remove(): Promise<void> {
    if (!guest || !confirmDelete()) return;
    await store.remove(guest.id);
    onclose();
  }
</script>

<Sheet
  open
  title={guest ? t('guests.editTitle') : t('guests.newTitle')}
  onclose={() => void finish()}
  primaryLabel={t('common.save')}
  {onprimary}
  primaryDisabled={!canSave}
  closeLabel={guest ? undefined : t('common.done')}
>
  {#if !guest}
    <p class="saved" role="status">{savedName ? t('guests.saved', { name: savedName }) : ''}</p>
    {#if saveFailed}
      <p class="failed" role="alert">{t('guests.saveFailed')}</p>
    {/if}
  {/if}

  <div bind:this={nameBox}>
    <TextField
      label={t('common.name')}
      bind:value={name}
      maxlength={MAX_LENGTH.name}
      enterkeyhint="next"
      autocomplete="off"
      onkeydown={onnamekey}
    />
  </div>
  <Segmented label={t('guests.side')} showLabel options={sides} bind:value={side} />
  <TextField label={t('guests.household')} bind:value={household} maxlength={MAX_LENGTH.name} list={listId} autocomplete="off" />
  <datalist id={listId}>
    {#each households as option (option)}
      <option value={option}></option>
    {/each}
  </datalist>
  <Segmented label={t('guests.statusField')} showLabel options={statuses} bind:value={status} />
  <Stepper label={t('guests.companionsField')} bind:value={companions} min={0} max={20} />
  <Toggle label={t('guests.fromGermany')} bind:checked={fromGermany} />
  {#if fromGermany}
    <DateField label={t('guests.arrival')} bind:value={arrival} />
    <DateField label={t('guests.departure')} bind:value={departure} />
    <TextField label={t('guests.lodging')} bind:value={lodging} maxlength={MAX_LENGTH.short} />
  {/if}
  <TextArea label={t('common.note')} bind:value={note} />

  {#if guest}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>

<style>
  .saved {
    min-height: 1.5em;
    font-size: var(--fs-small);
    color: var(--c-ok);
    font-weight: 600;
  }

  .failed {
    font-size: var(--fs-small);
    color: var(--c-danger);
    font-weight: 600;
  }
</style>
