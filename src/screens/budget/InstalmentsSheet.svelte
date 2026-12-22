<script lang="ts">
  // Die vereinbarten Raten eines Postens. Die letzte ist immer der Rest: So stimmt die Summe von selbst.
  import { untrack } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';
  import { head, paidPayments, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatAmountInput, formatMoney, formatNumber, formatOffset } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { effectiveDay, isRelativeDue } from '../../lib/model/dates';
  import { newId } from '../../lib/model/ids';
  import { coveredParts, instalmentAmounts } from '../../lib/model/instalments';
  import { parseAmount } from '../../lib/model/money';
  import { paymentsOf } from '../../lib/model/selectors';
  import { MAX_LENGTH, type BudgetItemRecord, type Due, type Instalment } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import Chip from '../../lib/ui/Chip.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { dismissToast, showToast } from '../../lib/ui/toast.svelte';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import { parsePercent } from './number-input';

  interface Props {
    /** Mit ausgerechnetem Planbetrag. */
    item: BudgetItemRecord;
    onclose: () => void;
  }

  let { item, onclose }: Props = $props();

  interface Row {
    id: string;
    unit: 'percent' | 'amount';
    text: string;
    due: Due | undefined;
  }

  const { plan, currency } = untrack(() => item);
  /** Der Posten, wie er gespeichert ist: Eine geerbte Frist gehört nicht hierher. */
  const stored = untrack(() => store.get('budgetItem', item.id));

  function rowOf({ id, amount, percent, due }: Instalment): Row {
    const unit = amount === undefined ? 'percent' : 'amount';
    const text = unit === 'amount' ? formatAmountInput(amount!, currency) : percent === undefined ? '' : formatNumber(percent, 2);
    return { id, unit, text, due };
  }

  /** `percents`: alle außer der letzten. */
  function shape(percents: readonly number[], dues: readonly (Due | undefined)[]): Row[] {
    return dues.map((due, index) => ({
      id: newId(),
      unit: 'percent',
      text: percents[index] === undefined ? '' : formatNumber(percents[index]),
      due,
    }));
  }

  const MONTH: Due = { offsetDays: -30 };
  const WEEK: Due = { offsetDays: -7 };
  const FEAST: Due = { offsetDays: 0 };
  const QUICK = {
    deposit: () => shape([30], [undefined, WEEK]),
    half: () => shape([50], [undefined, WEEK]),
    three: () => shape([30, 50], [undefined, MONTH, WEEK]),
  };
  const DUES = [
    { due: MONTH, key: 'monthBefore' },
    { due: WEEK, key: 'weekBefore' },
    { due: FEAST, key: 'onTheDay' },
  ] as const;

  let rows = $state<Row[]>(
    stored?.instalments?.length
      ? stored.instalments.map(rowOf)
      : shape([30], [undefined, stored?.dueDate ? { date: stored.dueDate } : WEEK]),
  );

  /** Je Zeile der Wert; null = unlesbar oder leer. Die letzte Rate braucht keinen. */
  const values = $derived(
    rows.map((row, index) => {
      if (index === rows.length - 1) return undefined;
      const value = row.unit === 'amount' ? parseAmount(row.text, currency) : (parsePercent(row.text) ?? null);
      return value === null || value <= 0 ? null : value;
    }),
  );
  const valid = $derived(!values.includes(null));
  const touched = new SvelteMap<string, boolean>();

  const instalments = $derived(
    rows.map(({ id, unit, due }, index): Instalment => ({
      id,
      ...(values[index] != null && { [unit]: values[index] }),
      ...(due && { due }),
    })),
  );
  const amounts = $derived(instalmentAmounts(plan, instalments));
  /** Zusammen höher als der Betrag; ergeben sie ihn genau, ist nur eine Zeile zu viel. */
  const tooMuch = $derived(
    instalments.reduce((sum, { amount = 0, percent = 0 }) => sum + amount + (plan * percent) / 100, 0) >= plan + 1,
  );

  function add(): void {
    // Vor dem Rest: Er bleibt die letzte Rate.
    rows.splice(rows.length - 1, 0, { id: newId(), unit: 'percent', text: '', due: undefined });
  }

  async function save(): Promise<void> {
    if (!valid) return;
    // Die Raten tragen ihre eigenen Tage; eine Frist für den ganzen Rest gäbe es daneben ein zweites Mal.
    const agreed = $state.snapshot(instalments);
    await store.update('budgetItem', item.id, { instalments: agreed, dueDate: undefined });
    await markPaid(agreed);
    onclose();
  }

  /** Was schon gezahlt ist, begleicht die ersten Raten: Mit einer anderen Gästezahl gehen sie nicht wieder auf. */
  async function markPaid(agreed: Instalment[]): Promise<void> {
    const same = ({ id, amount, percent }: Instalment): boolean =>
      stored?.instalments?.some((old) => old.id === id && old.amount === amount && old.percent === percent) ?? false;
    const kept = new Set(agreed.filter(same).map(({ id }) => id));
    const paid = paymentsOf(item.id, paidPayments()).map((payment) => ({
      ...payment,
      parts: payment.parts?.filter(({ id }) => kept.has(id)),
    }));
    const last = paid.sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    if (last) last.parts = [...(last.parts ?? []), ...coveredParts({ ...item, instalments: agreed }, paid, head(), currentRate())];
    for (const { id, parts } of paid) {
      const before = store.get('payment', id)?.parts;
      if (JSON.stringify(parts ?? []) !== JSON.stringify(before ?? [])) await store.update('payment', id, { parts });
    }
  }

  async function remove(): Promise<void> {
    // Der Rest behält den Tag, an dem zuletzt alles bezahlt sein sollte.
    const due = effectiveDay(rows.at(-1)?.due, weddingDate());
    const before = { instalments: stored?.instalments, dueDate: stored?.dueDate };
    await store.update('budgetItem', item.id, { instalments: undefined, dueDate: due });
    onclose();
    showToast(t('budget.instalments.removed'), t('common.undo'), () => {
      dismissToast();
      void store.update('budgetItem', item.id, before);
    });
  }

  const same = (a: Due | undefined, b: Due): boolean =>
    isRelativeDue(a) && isRelativeDue(b) && a.offsetDays === b.offsetDays;
</script>

<Sheet
  open
  title={t('budget.instalments.title')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!valid}
>
  <p class="plan">
    <span class="type-display">{formatMoney(plan, currency)}</span>
    {#if item.per || stored?.per}<span class="muted">{t('budget.item.sumHint')}</span>{/if}
  </p>
  <p class="muted">{t('budget.instalments.intro')}</p>
  <div class="chips" role="group" aria-label={t('budget.instalments.quick')}>
    {#each Object.entries(QUICK) as [key, make] (key)}
      <Chip onclick={() => (rows = make())}>{t(`budget.instalments.quickParts.${key as keyof typeof QUICK}`)}</Chip>
    {/each}
  </div>

  <ol>
    {#each rows as row, index (row.id)}
      {@const last = index === rows.length - 1}
      {@const relative = isRelativeDue(row.due) ? row.due : undefined}
      <li>
        <div class="head">
          <h3>{last ? t('budget.instalments.last') : t('budget.instalments.part', { index: index + 1 })}</h3>
          <span class="value">{formatMoney(amounts[index]!, currency)}</span>
          {#if !last}
            <button
              type="button"
              class="remove"
              aria-label={`${t('budget.instalments.removePart')}: ${index + 1}`}
              onclick={() => rows.splice(index, 1)}
            >
              <Icon name="close" size={20} />
            </button>
          {/if}
        </div>
        {#if !last}
          <Segmented
            label={t('budget.instalments.unit')}
            options={[
              { value: 'percent' as const, label: t('budget.instalments.percent') },
              { value: 'amount' as const, label: t('budget.instalments.amount') },
            ]}
            bind:value={row.unit}
            onchange={() => (row.text = '')}
          />
          <TextField
            label={row.unit === 'percent'
              ? t('budget.instalments.percentField')
              : t('budget.instalments.amountField', { currency })}
            bind:value={row.text}
            inputmode="decimal"
            autocomplete="off"
            maxlength={20}
            onblur={() => touched.set(row.id, true)}
            error={values[index] === null && (touched.get(row.id) || row.text.trim() !== '')
              ? t('budget.instalments.invalid')
              : undefined}
          />
        {/if}
        <DateField
          label={t('budget.instalments.due')}
          bind:value={
            () => (row.due && 'date' in row.due ? row.due.date : undefined),
            (date) => (row.due = date ? { date } : undefined)
          }
          fallback={effectiveDay(relative, weddingDate())}
          oncleared={() => (row.due = undefined)}
          hint={relative ? `${formatOffset(relative.offsetDays)}. ${t('budget.instalments.moves')}` : undefined}
        />
        <div class="chips" role="group" aria-label={t('budget.instalments.dueQuick')}>
          {#each DUES as { due, key } (key)}
            <Chip pressed={same(row.due, due)} onclick={() => (row.due = due)}>{t(`budget.instalments.${key}`)}</Chip>
          {/each}
        </div>
      </li>
    {/each}
  </ol>

  {#if valid && rows.length > 1 && plan > 0 && amounts.at(-1) === 0}
    <p class="warning" role="status">{t(tooMuch ? 'budget.instalments.tooMuch' : 'budget.instalments.allSplit')}</p>
  {/if}
  <Button block disabled={rows.length >= MAX_LENGTH.instalments} onclick={add}>{t('budget.instalments.addPart')}</Button>
  {#if stored?.instalments?.length}
    <Button variant="danger" block onclick={() => void remove()}>{t('budget.instalments.remove')}</Button>
  {/if}
</Sheet>

<style>
  .plan {
    display: flex;
    flex-direction: column;
    font-variant-numeric: tabular-nums;
  }

  .plan .type-display {
    font-family: var(--font-body);
    font-size: var(--fs-heading);
    font-weight: 600;
  }

  .muted {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
  }

  ol {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 14px 8px;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius);
  }

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: var(--tap);
  }

  h3 {
    flex: 1;
    font-size: var(--fs-body);
    font-weight: 600;
  }

  .value {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .remove {
    display: grid;
    place-items: center;
    min-width: var(--tap);
    min-height: var(--tap);
    margin-right: -10px;
    background: none;
    border: 0;
    color: var(--c-text-muted);
  }

  .warning {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-danger);
  }
</style>
