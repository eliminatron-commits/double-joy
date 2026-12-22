<script lang="ts">
  import { untrack } from 'svelte';
  import { store } from '../../lib/db/store.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { samePlace } from '../../lib/model/places';
  import { linkedBudgetItem, mapUrlFromInput, statusOf } from '../../lib/model/selectors';
  import { t } from '../../lib/i18n/index.svelte';
  import { MAX_LENGTH, type VendorRecord, type VendorStatus } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryField from '../../lib/ui/CategoryField.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import SelectField from '../../lib/ui/SelectField.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { removeWithUndo, showToast } from '../../lib/ui/toast.svelte';
  import { keepingDue, reducedCategory } from '../budget/open-part';
  import { announceBooked, announceUnbooked } from './booking.svelte';

  interface Props {
    /** Kennung des Dienstleisters; ohne Angabe entsteht ein neuer. */
    vendorId?: string;
    /** Vorgewählte Kategorie eines neuen Dienstleisters. */
    categoryId?: string;
    onclose: () => void;
  }

  let { vendorId, categoryId: preset, onclose }: Props = $props();

  // Das Formular arbeitet auf einer Kopie, die beim Öffnen entsteht.
  const vendor: VendorRecord | undefined = untrack(() => store.get('vendor', vendorId));

  let name = $state(vendor?.name ?? '');
  let categoryId = $state<string | undefined>(vendor ? vendor.categoryId : untrack(() => preset));
  // Das Feld zeigt denselben Stand wie die Seite.
  const offered = untrack(() => store.list('offer').some((offer) => offer.vendorId === vendorId));
  const shownStatus: VendorStatus = untrack(() => (vendor ? statusOf(vendor, store.list('offer')) : 'idea'));
  let status = $state<VendorStatus>(shownStatus);
  let rating = $state<number | undefined>(vendor?.rating);
  let phone = $state(vendor?.phone ?? '');
  let zalo = $state(vendor?.zalo ?? '');
  let email = $state(vendor?.email ?? '');
  let address = $state(vendor?.address ?? '');
  let mapUrl = $state(vendor?.mapUrl ?? '');
  let notes = $state(vendor?.notes ?? '');

  // type=url prüft unter iOS nichts; ohne Schema wird https:// ergänzt, eine Adresse ist kein Link.
  const map = $derived(mapUrlFromInput(mapUrl));
  const canSave = $derived(name.trim() !== '' && map !== null);
  const statusOptions = $derived(
    (['idea', 'requested', 'offer', 'booked', 'cancelled'] as const)
      // Mit Angeboten sprängen „Idee“ und „Angefragt“ sofort zurück auf „Angebot“.
      .filter((value) => !offered || (value !== 'idea' && value !== 'requested'))
      .map((value) => ({ value, label: t(`vendors.status.${value}`) })),
  );

  async function save(): Promise<void> {
    if (!canSave || map === null) return;
    const data = {
      name: name.trim(),
      categoryId,
      status,
      rating,
      phone: phone.trim(),
      zalo: zalo.trim(),
      email: email.trim(),
      address: address.trim(),
      mapUrl: map,
      notes,
    };
    // Verglichen mit dem angezeigten Stand: Die bloß abgeleitete Stufe wird nicht gespeichert.
    const changes = vendor && changedFields({ ...vendor, status: shownStatus }, data);
    const previousName = store.get('vendor', vendorId)?.name;
    const saved = vendor
      ? await store.update('vendor', vendor.id, changes!)
      : await store.create('vendor', data);
    if (saved && changes?.name !== undefined && previousName !== undefined) {
      await movePlaces(saved.id, previousName, changes.name);
    }
    if (saved && changes && 'categoryId' in changes) await moveBudgetItem(saved.id, vendor?.categoryId, categoryId);
    onclose();
    if (saved && status === 'booked' && vendor?.status !== 'booked') announceBooked(saved.id);
    if (saved && status !== 'booked' && vendor?.status === 'booked') announceUnbooked(saved.id);
  }

  /**
   * Der Ort an Terminen und Programmpunkten ist freier Text; beim Umbenennen zieht er mit, sonst fehlen dort
   * Anruf und Karte. Nicht bei anderer Schreibweise desselben Namens (unnötige Schreibvorgänge verdrängen beim
   * Abgleich Änderungen des anderen Telefons) und nicht, wenn ein anderer Dienstleister weiter so heißt.
   */
  async function movePlaces(id: string, from: string, to: string): Promise<void> {
    if (samePlace(from, to)) return;
    if (store.list('vendor').some((other) => other.id !== id && samePlace(other.name, from))) return;
    for (const event of store.list('event').filter((entry) => samePlace(entry.place, from))) {
      await store.update('event', event.id, { place: to });
    }
  }

  /** Der Budgetposten zieht mit in die neue Kategorie, es sei denn, das Paar hat ihn selbst anders eingeordnet. */
  async function moveBudgetItem(id: string, from: string | undefined, to: string | undefined): Promise<void> {
    const item = linkedBudgetItem(id, store.list('budgetItem'));
    if (!item || (item.categoryId !== undefined && item.categoryId !== from)) return;
    const moved = await keepingDue(() => store.update('budgetItem', item.id, { categoryId: to }));
    const reduced = moved && reducedCategory(moved);
    if (reduced) showToast(t('budget.item.adjusted', { category: reduced }));
  }

  async function remove(): Promise<void> {
    // Der Stand von jetzt, nicht der beim Öffnen: „Rückgängig“ soll nichts vom anderen Telefon verlieren.
    const current = store.get('vendor', vendorId);
    // Angebote bleiben bestehen, zählen ohne Dienstleister nirgends – und wieder, sobald er zurückkommt.
    if (current) await removeWithUndo<'vendor'>(current);
    onclose();
  }
</script>

<Sheet
  open
  title={vendor ? t('vendors.editTitle') : t('vendors.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!canSave}
>
  <TextField label={t('common.name')} bind:value={name} maxlength={MAX_LENGTH.name} enterkeyhint="next" />
  <CategoryField bind:value={categoryId} />
  <SelectField
    label={t('vendors.statusLabel')}
    options={statusOptions}
    hint={offered ? t('vendors.path.offered') : undefined}
    bind:value={status}
  />

  <div class="rating" role="radiogroup" aria-label={t('vendors.rating.label')}>
    <span class="caption">{t('vendors.rating.label')}</span>
    <div class="stars">
      {#each [1, 2, 3, 4, 5] as n (n)}
        <button
          type="button"
          role="radio"
          aria-checked={rating === n}
          aria-label={t('vendors.rating.set', { n })}
          onclick={() => (rating = n)}
        >
          <Icon name="star" size={30} filled={rating !== undefined && n <= rating} />
        </button>
      {/each}
      {#if rating !== undefined}
        <Button variant="plain" onclick={() => (rating = undefined)}>{t('vendors.rating.clear')}</Button>
      {/if}
    </div>
  </div>

  <TextField label={t('vendors.phone')} type="tel" bind:value={phone} maxlength={MAX_LENGTH.short} />
  <TextField
    label={t('vendors.zalo')}
    type="tel"
    hint={t('vendors.zaloHint')}
    bind:value={zalo}
    maxlength={MAX_LENGTH.short}
  />
  <TextField label={t('vendors.email')} type="email" bind:value={email} maxlength={MAX_LENGTH.short} />
  <TextArea label={t('vendors.address')} rows={2} maxlength={MAX_LENGTH.short} bind:value={address} />
  <TextField
    label={t('vendors.mapUrl')}
    type="url"
    hint={t('vendors.mapUrlHint')}
    error={map === null ? t('vendors.mapUrlInvalid') : undefined}
    bind:value={mapUrl}
    maxlength={MAX_LENGTH.note}
  />
  <TextArea label={t('vendors.notes')} bind:value={notes} />

  {#if vendor}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>

<style>
  .rating {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .caption {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text-muted);
  }

  .stars {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
  }

  .stars button[role='radio'] {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    padding: 0;
    background: none;
    border: 0;
    color: var(--c-accent);
    transition: transform 160ms var(--ease-spring);
  }

  .stars button[role='radio']:active {
    transform: scale(1.18);
  }
</style>
