<script lang="ts">
  import { untrack } from 'svelte';
  import { store } from '../../lib/db/store.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { knownOfferLabels } from '../../lib/model/selectors';
  import { MAX_LENGTH, type Currency, type OfferRecord } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import { confirmDelete } from '../../lib/ui/confirm';
  import Icon from '../../lib/ui/Icon.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';

  interface Props {
    vendorId: string;
    /** Kennung des Angebots; ohne Angabe entsteht ein neues. */
    offerId?: string;
    onclose: () => void;
  }

  let { vendorId, offerId, onclose }: Props = $props();

  // Das Formular arbeitet auf einer Kopie, die beim Öffnen entsteht.
  const offer: OfferRecord | undefined = untrack(() => store.get('offer', offerId));

  let nextKey = 0;
  interface Row {
    key: number;
    label: string;
    value: string;
  }

  let title = $state(offer?.title ?? '');
  let price = $state<number | null>(offer?.price ?? null);
  let currency = $state<Currency>(offer?.currency ?? 'EUR');
  let rows = $state<Row[]>((offer?.values ?? []).map((entry) => ({ key: nextKey++, ...entry })));
  let note = $state(offer?.note ?? '');

  const listId = $props.id();
  const labels = $derived(knownOfferLabels(store.list('offer'), INTL_LOCALE[i18n.locale]));
  /** Ein Wert ohne Bezeichnung ließe sich nicht vergleichen; statt ihn zu verwerfen, wird er angemahnt. */
  const unlabeled = (row: Row): boolean => row.label.trim() === '' && row.value.trim() !== '';
  const canSave = $derived(title.trim() !== '' && price !== null && !rows.some(unlabeled));

  function addRow(): void {
    if (rows.length >= MAX_LENGTH.offerValues) return;
    rows.push({ key: nextKey++, label: '', value: '' });
  }

  function removeRow(key: number): void {
    rows = rows.filter((row) => row.key !== key);
  }

  async function save(): Promise<void> {
    if (!canSave || price === null) return;
    const data = {
      vendorId,
      title: title.trim(),
      price,
      currency,
      // Ganz leere Zeilen entfallen.
      values: rows
        .map((row) => ({ label: row.label.trim(), value: row.value.trim() }))
        .filter((entry) => entry.label !== ''),
      note,
    };
    if (offer) await store.update('offer', offer.id, changedFields(offer, data));
    else await store.create('offer', data);
    onclose();
  }

  async function remove(): Promise<void> {
    if (!offer || !confirmDelete()) return;
    await store.remove(offer.id);
    onclose();
  }
</script>

<Sheet
  open
  title={offer ? t('vendors.offer.editTitle') : t('vendors.offer.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!canSave}
>
  <TextField label={t('common.title')} bind:value={title} maxlength={MAX_LENGTH.title} enterkeyhint="next" />
  <AmountField label={t('vendors.offer.price')} bind:amount={price} bind:currency />

  <section class="values" aria-label={t('vendors.offer.values')}>
    <h3>{t('vendors.offer.values')}</h3>
    <datalist id={listId}>
      {#each labels as label (label)}
        <option value={label}></option>
      {/each}
    </datalist>
    {#each rows as row (row.key)}
      <div class="row">
        <div class="inputs">
          <TextField
            label={t('vendors.offer.valueLabel')}
            list={listId}
            bind:value={row.label}
            maxlength={MAX_LENGTH.name}
            error={unlabeled(row) ? t('common.required') : undefined}
          />
          <TextField label={t('vendors.offer.valueValue')} bind:value={row.value} maxlength={MAX_LENGTH.short} />
        </div>
        <button
          type="button"
          class="remove"
          aria-label={t('vendors.offer.removeValue')}
          onclick={() => removeRow(row.key)}
        >
          <Icon name="close" />
        </button>
      </div>
    {/each}
    <Button variant="secondary" disabled={rows.length >= MAX_LENGTH.offerValues} onclick={addRow}>
      {t('vendors.offer.addValue')}
    </Button>
  </section>

  <TextArea label={t('common.note')} bind:value={note} />

  {#if offer}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>

<style>
  .values {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--gap-small);
  }

  h3 {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text-muted);
  }

  .row {
    display: flex;
    align-items: flex-start;
    gap: var(--gap-small);
    padding: var(--gap-small);
    background: var(--c-surface-2);
    border-radius: var(--radius-small);
  }

  .inputs {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--gap-small);
  }

  .remove {
    min-width: var(--tap);
    min-height: var(--tap);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: 0;
    color: var(--c-danger);
  }
</style>
