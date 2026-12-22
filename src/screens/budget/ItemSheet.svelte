<script lang="ts">
  import { untrack } from 'svelte';
  import { categoryName, head, itemTitle } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatMoney } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import {
    DEFAULT_TABLE_SEATS,
    MAX_LENGTH,
    type BudgetItemRecord,
    type Currency,
    type Day,
    type PlanBasis,
  } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryField from '../../lib/ui/CategoryField.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { dismissToast, showToast } from '../../lib/ui/toast.svelte';
  import { basisCount } from './amounts';
  import { removeBudgetItem, takeFromOpenPart } from './open-part';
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
  let plan = $state<number | null>(item?.plan ?? null);
  let currency = $state<Currency>(item?.currency ?? leadCurrency());
  let basis = $state<PlanBasis | 'total'>(item?.per ?? 'total');
  let dueDate = $state<Day | undefined>(item?.dueDate);
  let categoryId = $state<string | undefined>(item ? item.categoryId : untrack(() => category));
  let note = $state(item?.note ?? '');
  let saving = false;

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

  async function save(): Promise<void> {
    if (saving || !valid || plan === null) return;
    saving = true;
    try {
      const data = {
        title: titleToSave(),
        plan,
        per: basis === 'total' ? undefined : basis,
        currency,
        categoryId,
        dueDate,
        note,
      };
      const saved = item
        ? await store.update('budgetItem', item.id, changedFields(item, data))
        : await store.create('budgetItem', data);
      // Ein neuer Posten geht vom noch nicht verplanten Teil seiner Kategorie ab, ebenso ein bisher ohne Preis
      // angelegter. Eine spätere Preisänderung ist kein neuer Posten.
      const price = basis === 'total' ? plan : plan * basisCount(basis, head());
      const adjusted = saved && !item?.plan ? await takeFromOpenPart(saved, price, currency) : undefined;
      if (saved && !item) oncreated?.(saved);
      onclose();
      if (!adjusted) return;
      showToast(t('budget.item.adjusted', { category: categoryName(adjusted.category) }), t('common.undo'), () => {
        dismissToast();
        void adjusted.undo();
      });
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
  <DateField label={t('budget.item.dueDate')} bind:value={dueDate} hint={t('budget.item.dueHint')} />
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
