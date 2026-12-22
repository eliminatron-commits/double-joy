<script lang="ts">
  import { untrack } from 'svelte';
  import { clock } from '../../lib/clock.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { knownHouseholds, phoneLink, seatedTable, zaloLink } from '../../lib/model/selectors';
  import { MAX_LENGTH, type Day, type GuestStatus, type Side } from '../../lib/model/types';
  import Avatar from '../../lib/ui/Avatar.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import Stepper from '../../lib/ui/Stepper.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';
  import Chip from '../../lib/ui/Chip.svelte';
  import { dietText, hasDiet, startAllergy, toggleDiet } from './guest-logic';
  import { sideOptions, sideTone, statusOptions } from './labels';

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
  let phone = $state(guest?.phone ?? '');
  // Vorschläge stehen in der Sprache dieses Geräts, damit ihre Chips als gewählt gelten.
  const shownDiet = untrack(() => dietText(guest?.diet ?? ''));
  let diet = $state(shownDiet);
  /** Für wie viele des Eintrags die Angabe gilt; ohne Begleitung ist es immer einer. */
  let dietCount = $state(guest?.dietCount ?? 1);
  let invited = $state<Day | undefined>(guest?.invited);
  let note = $state(guest?.note ?? '');
  let savedName = $state('');
  let saveFailed = $state(false);
  let nameBox = $state<HTMLElement>();
  let dietBox = $state<HTMLElement>();

  const canSave = $derived(name.trim() !== '');
  const households = $derived(knownHouseholds(store.list('guest'), INTL_LOCALE[i18n.locale]));
  const sides = $derived(sideOptions());
  const statuses = $derived(statusOptions());
  const dietChoices = $derived([t('guests.dietChoices.vegetarian'), t('guests.dietChoices.vegan')]);
  const call = $derived(phoneLink(phone));
  const chat = $derived(zaloLink(phone));
  const table = $derived(guest && seatedTable(guest, store.list('seat'), store.list('table')));

  function data() {
    // Reisedaten gelten nur, solange „Anreise aus Deutschland“ an ist.
    return {
      name: name.trim(),
      side,
      household: household.trim(),
      status,
      companions,
      phone: phone.trim() || undefined,
      // Unverändert bleibt der gespeicherte Wortlaut: Sonst schriebe jedes Speichern die Sprache um.
      diet: guest && diet === shownDiet ? guest.diet : diet.trim() || undefined,
      dietCount: diet.trim() !== '' && dietCount > 1 && companions > 0 ? Math.min(dietCount, companions + 1) : undefined,
      invited,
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

  /** Getipptes zuerst sichern: Die Einladung soll den Namen tragen, der hier gerade steht. */
  async function createCard(): Promise<void> {
    if (!guest) return;
    await saveAndClose();
    push('cards', { guest: guest.id });
  }

  function chooseAllergy(): void {
    diet = startAllergy(diet, t('guests.dietChoices.allergyText'));
    dietBox?.querySelector('input')?.focus();
  }

  async function saveAndNext(): Promise<void> {
    if (!canSave) return;
    const entry = data();
    const typed = { name, companions, phone, diet, dietCount, invited, note, fromGermany, arrival, departure, lodging };
    // Zuerst leeren: Ein zweites Tippen während des Speicherns legt keinen Doppelgänger an.
    // Die Statuszeile wird dabei geleert, damit auch ein zweiter Gast mit gleichem Namen angesagt wird.
    savedName = '';
    saveFailed = false;
    name = '';
    companions = 0;
    phone = '';
    diet = '';
    dietCount = 1;
    invited = undefined;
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
      ({ name, companions, phone, diet, dietCount, invited, note, fromGermany, arrival, departure, lodging } = typed);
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
    const current = store.get('guest', guestId);
    if (current) await removeWithUndo(current);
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
  {#if guest}
    <div class="person">
      <Avatar {name} size={64} tone={sideTone(side)} dim={status === 'no'} />
      <div class="who">
        <p class="type-display">{name}</p>
        {#if table}<p class="table">{t('guests.atTable', { name: table.name })}</p>{/if}
      </div>
    </div>
    <div class="contact">
      {#if call}
        <a href={call} target="_blank" rel="noopener noreferrer"><Icon name="phone" size={20} />{t('guests.call')}</a>
      {/if}
      {#if chat}
        <a href={chat} target="_blank" rel="noopener noreferrer">{t('guests.zalo')}</a>
      {/if}
      <Button small disabled={!canSave} onclick={() => void createCard()}>
        <Icon name="cards" size={20} />{t('guests.createCard')}
      </Button>
    </div>
  {:else}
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
  <TextField label={t('guests.phone')} bind:value={phone} type="tel" autocomplete="off" maxlength={MAX_LENGTH.short} />
  <div class="diet" bind:this={dietBox}>
    <TextField label={t('guests.diet')} bind:value={diet} autocomplete="off" maxlength={MAX_LENGTH.short} />
    <div class="choices" role="group" aria-label={t('guests.dietChoices.label')}>
      {#each dietChoices as choice (choice)}
        <Chip pressed={hasDiet(diet, choice)} onclick={() => (diet = toggleDiet(diet, choice, dietChoices))}>{choice}</Chip>
      {/each}
      <Chip onclick={chooseAllergy}>{t('guests.dietChoices.allergy')}</Chip>
    </div>
    {#if diet.trim() !== '' && companions > 0}
      <Stepper
        label={t('guests.dietCount')}
        bind:value={() => Math.min(dietCount, companions + 1), (count) => (dietCount = count)}
        min={1}
        max={companions + 1}
      />
    {/if}
  </div>
  <div>
    <Toggle
      label={t('guests.invited')}
      bind:checked={() => invited !== undefined, (on) => (invited = on ? clock.today : undefined)}
    />
    {#if invited}<p class="hint">{t('guests.invitedOn', { day: formatDay(invited, 'long') })}</p>{/if}
  </div>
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
  .person {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .who {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .table,
  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .contact,
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  /* Aussehen wie `Button small`, aber ein Link: Telefon und Zalo öffnen außerhalb der App. */
  .contact a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: var(--tap);
    padding: 10px 16px;
    border: 1px solid var(--c-line);
    border-radius: 999px;
    background: var(--c-surface);
    color: var(--c-accent);
    font-size: var(--fs-small);
    font-weight: 600;
    text-decoration: none;
    transition: transform 160ms var(--ease);
  }

  .contact a:active {
    transform: scale(0.96);
  }

  .diet {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .saved:empty {
    /* Bleibt für die Ansage im Dokument, nimmt aber keinen Platz ein. */
    margin-bottom: calc(-1 * var(--gap));
  }

  .saved {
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
