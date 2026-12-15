<script lang="ts">
  import { untrack } from 'svelte';
  import { store } from '../../lib/db/store.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { mapUrlFromInput } from '../../lib/model/selectors';
  import { t } from '../../lib/i18n/index.svelte';
  import { MAX_LENGTH, type VendorRecord, type VendorStatus } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryField from '../../lib/ui/CategoryField.svelte';
  import { confirmDelete } from '../../lib/ui/confirm';
  import SelectField from '../../lib/ui/SelectField.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';

  interface Props {
    /** Kennung des Dienstleisters; ohne Angabe entsteht ein neuer. */
    vendorId?: string;
    onclose: () => void;
  }

  let { vendorId, onclose }: Props = $props();

  // Das Formular arbeitet auf einer Kopie, die beim Öffnen entsteht.
  const vendor: VendorRecord | undefined = untrack(() => store.get('vendor', vendorId));

  let name = $state(vendor?.name ?? '');
  let categoryId = $state<string | undefined>(vendor?.categoryId);
  let status = $state<VendorStatus>(vendor?.status ?? 'idea');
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
    (['idea', 'requested', 'offer', 'booked', 'cancelled'] as const).map((value) => ({
      value,
      label: t(`vendors.status.${value}`),
    })),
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
    if (vendor) await store.update('vendor', vendor.id, changedFields(vendor, data));
    else await store.create('vendor', data);
    onclose();
  }

  async function remove(): Promise<void> {
    if (!vendor || !confirmDelete()) return;
    await store.remove(vendor.id);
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
  <SelectField label={t('vendors.statusLabel')} options={statusOptions} bind:value={status} />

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
          {rating !== undefined && n <= rating ? '★' : '☆'}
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
    min-width: var(--tap);
    min-height: var(--tap);
    padding: 0;
    background: none;
    border: 0;
    font-size: 1.75rem;
    line-height: 1;
    color: var(--c-accent);
  }
</style>
