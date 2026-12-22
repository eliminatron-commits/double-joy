<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { head } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { formatMoney, formatNumber } from '../../lib/i18n/format';
  import { i18n, inLocale, INTL_LOCALE, LOCALES, t, tn } from '../../lib/i18n/index.svelte';
  import { categoryOf, knownOfferLabels } from '../../lib/model/selectors';
  import { MAX_LENGTH, type Currency, type OfferRecord } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';
  import { offersInCategory, offerSuggestions, type SuggestionKey } from './vendor-logic';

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
  const suggestions = $derived.by(() => {
    const categories = store.list('category');
    const categoryId = store.get('vendor', vendorId)?.categoryId;
    const related = offersInCategory(categoryId, store.list('offer'), store.list('vendor'), categories);
    return offerSuggestions(
      categoryOf(categoryId, categories),
      knownOfferLabels(related, INTL_LOCALE[i18n.locale]),
      rows.map((row) => row.label),
      wordings,
    );
  });
  /** Ein Wert ohne Bezeichnung ließe sich nicht vergleichen; statt ihn zu verwerfen, wird er angemahnt. */
  const unlabeled = (row: Row): boolean => row.label.trim() === '' && row.value.trim() !== '';
  const canSave = $derived(title.trim() !== '' && price !== null && !rows.some(unlabeled));
  // Säle und Caterer nennen den Preis je Tisch; hier gilt die Gesamtsumme, also rechnet eine Zeile vor.
  const tables = $derived.by(() => {
    const tpl = categoryOf(store.get('vendor', vendorId)?.categoryId, store.list('category'))?.tpl;
    return tpl === 'venue' || tpl === 'catering' ? head().tables : 0;
  });

  let section: HTMLElement;

  /** Ein Vorschlag in allen Sprachen, die eigene zuerst. */
  function wordings(key: SuggestionKey): string[] {
    return [t(`vendors.suggest.${key}`), ...LOCALES.map((locale) => inLocale(locale, () => t(`vendors.suggest.${key}`)))];
  }

  function addRow(label = ''): void {
    if (rows.length >= MAX_LENGTH.offerValues) return;
    rows.push({ key: nextKey++, label, value: '' });
  }

  /** Die Bezeichnung steht schon da: Weiter geht es im Feld für den Wert. */
  async function addSuggested(label: string): Promise<void> {
    addRow(label);
    await tick();
    [...section.querySelectorAll('input')].at(-1)?.focus();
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
    // Der Stand von jetzt, nicht der beim Öffnen: „Rückgängig“ soll nichts vom anderen Telefon verlieren.
    const current = store.get('offer', offerId);
    if (current) await removeWithUndo<'offer'>(current);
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
  {#if price && tables > 1}
    <p class="per-table">
      {tn('vendors.offer.perTableCheck', tables, { n: formatNumber(tables), total: formatMoney(price * tables, currency) })}
    </p>
  {/if}

  <section class="values" bind:this={section} aria-label={t('vendors.offer.values')}>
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
    {#if suggestions.length > 0 && rows.length < MAX_LENGTH.offerValues}
      <div class="suggestions" role="group" aria-label={t('vendors.offer.suggestions')}>
        {#each suggestions as label (label)}
          <button type="button" class="chip" onclick={() => void addSuggested(label)}>
            <Icon name="plus" size={16} />
            <span>{label}</span>
          </button>
        {/each}
      </div>
    {/if}
    <Button variant="secondary" disabled={rows.length >= MAX_LENGTH.offerValues} onclick={() => addRow()}>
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

  .per-table {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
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

  .suggestions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: var(--tap);
    min-width: var(--tap);
    padding: 6px 16px 6px 12px;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: 999px;
    font-size: var(--fs-small);
    text-align: left;
    overflow-wrap: anywhere;
    transition: transform 160ms var(--ease);
  }

  .chip:active {
    transform: scale(0.96);
  }

  .chip :global(svg) {
    flex: none;
    color: var(--c-accent);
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
