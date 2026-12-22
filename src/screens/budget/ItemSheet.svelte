<script lang="ts">
  import { untrack } from 'svelte';
  import { head, itemTitle, plannedItems } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatMoney } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { isShare, plannedFrom, shareFor, shareOf } from '../../lib/model/shares';
  import {
    DEFAULT_TABLE_SEATS,
    MAX_LENGTH,
    type BudgetItemRecord,
    type Currency,
    type Day,
    type PlanBasis,
  } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryField from '../../lib/ui/CategoryField.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { showToast } from '../../lib/ui/toast.svelte';
  import { basisCount } from './amounts';
  import { reducedCategory, removeBudgetItem, reopenShare } from './open-part';
  import { leadCurrency } from './view.svelte';

  interface Props {
    /** Ohne Posten legt das Blatt einen neuen an. */
    item?: BudgetItemRecord;
    /** Vorgewählte Kategorie eines neuen Postens. */
    category?: string;
    oncreated?: (item: BudgetItemRecord) => void;
    onclose: () => void;
  }

  let { item: liveItem, category, oncreated, onclose }: Props = $props();

  // Der Stand beim Öffnen: Die Prop folgt dem Speicher. Verglichen würde sonst gegen eine Änderung
  // des anderen Geräts, und der alte Formularwert überschriebe sie.
  const item = untrack(() => liveItem);

  const shownTitle = item ? itemTitle(item) : '';
  let title = $state(shownTitle);
  /**
   * Vom Anteil einer Kategorie steht im Feld, was noch nicht verplant ist, wie überall in der App. Gespeichert
   * wird der ganze Anteil. „Je Person“ und „je Tisch“ gelten immer für die ganze Kategorie.
   */
  const share = item && isShare(item);
  const shown = share && !item.per ? plannedItems().find((entry) => entry.id === item.id)?.plan : item?.plan;
  let plan = $state<number | null>(shown ?? null);
  let currency = $state<Currency>(item?.currency ?? leadCurrency());
  let basis = $state<PlanBasis | 'total'>(item?.per ?? 'total');
  let dueDate = $state<Day | undefined>(item?.dueDate);
  let categoryId = $state<string | undefined>(item ? item.categoryId : untrack(() => category));
  let note = $state(item?.note ?? '');
  let saving = false;

  /** Ohne eigenes Datum gilt die Frist des Anteils, in dem der Posten steckt. */
  const dueFrom = $derived.by(() => {
    const items = store.list('budgetItem');
    const from = item ? shareOf({ ...item, categoryId }, items) : shareFor(categoryId, items);
    return from?.dueDate ? from : undefined;
  });

  const valid = $derived(title.trim() !== '' && plan !== null);

  const basisOptions = $derived([
    { value: 'total' as const, label: t('budget.item.perTotal') },
    { value: 'person' as const, label: t('budget.item.perPerson') },
    { value: 'table' as const, label: t('budget.item.perTable') },
  ]);

  /** „52 Personen × 18,00 € = 936,00 €“, solange getippt wird. */
  const sum = $derived.by(() => {
    if (basis === 'total' || plan === null) return undefined;
    const count = basisCount(basis, head());
    return t('budget.item.sum', {
      count: tn(basis === 'person' ? 'budget.persons' : 'budget.tables', count),
      amount: formatMoney(plan, currency),
      total: formatMoney(plan * count, currency),
    });
  });

  function titleToSave(): string {
    const entered = title.trim();
    // Der Name der Kategorie bleibt ungespeichert, damit jedes Gerät ihn in seiner Sprache zeigt.
    // Zieht der Posten um, wird der Name im Feld sein eigener: Sonst hieße er danach wie die neue Kategorie.
    if (item?.title.trim() === '' && entered === shownTitle.trim() && categoryId === item.categoryId) return '';
    return entered;
  }

  function planToSave(entered: number, untitled: boolean): number {
    if (!item || !share || !untitled || basis !== 'total') return entered;
    if (entered === shown && currency === item.currency && !item.per) return item.plan;
    // Kein Rest mehr heißt: kein Anteil. Mitgespeichertes käme mit dem nächsten Tageskurs als Kleinbetrag zurück.
    if (entered === 0) return 0;
    return entered + plannedFrom(item, store.list('budgetItem'), head(), currentRate(), currency);
  }

  async function save(): Promise<void> {
    if (saving || !valid || plan === null) return;
    saving = true;
    try {
      const name = titleToSave();
      const data = {
        title: name,
        plan: planToSave(plan, name === ''),
        per: basis === 'total' ? undefined : basis,
        currency,
        categoryId,
        dueDate,
        note,
      };
      const before = liveItem && reducedCategory(liveItem);
      const saved = item
        ? await store.update('budgetItem', item.id, changedFields(item, data))
        : await store.create('budgetItem', data);
      // Verglichen mit dem Feld, nicht mit dem Datensatz: Der neue ganze Anteil kann zufällig der alte sein.
      if (share && (plan !== shown || currency !== item.currency || basis !== (item.per ?? 'total'))) {
        await reopenShare(item.id);
      }
      if (saved && !item) oncreated?.(saved);
      onclose();
      // Der Rest der Kategorie wird kleiner: Das steht an einer anderen Stelle der Liste.
      const reduced = saved && reducedCategory(saved);
      if (reduced && reduced !== before) showToast(t('budget.item.adjusted', { category: reduced }));
    } finally {
      saving = false;
    }
  }

  async function remove(): Promise<void> {
    if (!liveItem) return;
    // Zahlungen bleiben bestehen, zählen aber ohne Posten nirgends – und wieder, sobald er zurückkommt.
    await removeBudgetItem(liveItem);
    onclose();
  }
</script>

<Sheet
  open
  title={item ? t('budget.item.editTitle') : t('budget.item.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!valid}
>
  <TextField label={t('common.title')} bind:value={title} maxlength={MAX_LENGTH.title} />
  <Segmented label={t('budget.item.per')} showLabel options={basisOptions} bind:value={basis} />
  <AmountField label={t('budget.item.plan')} bind:amount={plan} bind:currency />
  {#if basis !== 'total'}
    <div class="basis">
      {#if head().expected === 0}
        <p>{t('budget.item.noGuests')}</p>
      {:else}
        {#if sum}<p class="sum">{sum}</p>{/if}
        <p>{basis === 'table' ? t('budget.item.tableHint', { seats: DEFAULT_TABLE_SEATS }) : t('budget.item.sumHint')}</p>
      {/if}
    </div>
  {/if}
  <CategoryField bind:value={categoryId} />
  <DateField
    label={t('budget.item.dueDate')}
    bind:value={dueDate}
    fallback={dueFrom?.dueDate}
    hint={dueFrom && !dueDate ? t('budget.item.dueShared', { title: itemTitle(dueFrom) }) : t('budget.item.dueHint')}
  />
  <TextArea label={t('common.note')} bind:value={note} />
  {#if item}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>

<style>
  .basis {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    background: var(--c-gold-soft);
    border-left: 3px solid var(--c-gold);
    border-radius: var(--radius-small);
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .sum {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
    font-variant-numeric: tabular-nums;
  }
</style>
