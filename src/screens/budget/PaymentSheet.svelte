<script lang="ts">
  import { untrack } from 'svelte';
  import { clock } from '../../lib/clock.svelte';
  import { head } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatMoney, formatNumber } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { itemRest, partsPaidBy, type Obligation } from '../../lib/model/instalments';
  import { closesShare } from '../../lib/model/shares';
  import { parseRate } from '../../lib/model/money';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import { RATE_RANGE } from '../../lib/rates/sources';
  import {
    MAX_LENGTH,
    type BudgetItemRecord,
    type Currency,
    type Day,
    type PaymentKind,
    type PaymentRecord,
  } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';
  import { quickAmounts, type QuickAmount } from './amounts';

  interface Props {
    /** Mit ausgerechnetem Planbetrag. */
    item: BudgetItemRecord;
    /** Ohne Zahlung legt das Blatt eine neue an. */
    payment?: PaymentRecord;
    /** Was mit einer neuen Zahlung beglichen wird: belegt Betrag und Art vor. */
    due?: Obligation;
    onclose: () => void;
  }

  let { item, payment, due, onclose }: Props = $props();

  // Beim Bearbeiten zählt die Zahlung selbst nicht: „Rest“ heißt, was sie decken müsste.
  const others = $derived(store.list('payment').filter((entry) => entry.id !== payment?.id));
  const rest = $derived(itemRest(item, others, head(), currentRate()).rest);
  const quick = $derived(quickAmounts(item.plan, rest));

  let amount = $state<number | null>(untrack(() => payment?.amount ?? due?.rest ?? null));
  // svelte-ignore state_referenced_locally
  let currency = $state<Currency>(payment?.currency ?? item.currency);
  // svelte-ignore state_referenced_locally
  let date = $state<Day | undefined>(payment?.date ?? clock.today);
  // svelte-ignore state_referenced_locally
  let kind = $state<PaymentKind>(payment?.kind ?? (due && (!due.part || due.part.index === due.part.count - 1) ? 'rest' : 'deposit'));
  // svelte-ignore state_referenced_locally
  let rateText = $state(payment?.fixedRate === undefined ? '' : formatNumber(payment.fixedRate, 2));
  let saving = false;

  /** Das Betragsfeld liest seinen Wert nur beim Aufbau; die Schnellwahl baut es deshalb neu auf. */
  let filled = $state(0);

  function pick(choice: QuickAmount): void {
    amount = choice.amount;
    currency = item.currency;
    kind = choice.kind === 'rest' ? 'rest' : 'deposit';
    filled += 1;
  }

  function quickLabel(choice: QuickAmount): string {
    return choice.kind === 'rest'
      ? t('budget.quick.rest', { amount: formatMoney(choice.amount, item.currency) })
      : t(`budget.quick.${choice.kind}`);
  }

  const parsedRate = $derived(rateText.trim() === '' ? undefined : parseRate(rateText));
  // Ein Kurs außerhalb des plausiblen Bereichs ist fast sicher ein Tippfehler (z. B. „27“ statt „27.000“).
  const fixedRate = $derived(
    parsedRate != null && parsedRate >= RATE_RANGE.min && parsedRate <= RATE_RANGE.max ? parsedRate : undefined,
  );
  const rateInvalid = $derived(rateText.trim() !== '' && fixedRate === undefined);
  const valid = $derived(amount !== null && amount > 0 && date !== undefined && !rateInvalid);

  /** Diese Zahlung, wie eingetippt. */
  function entered(amount: number): PaymentRecord {
    const record = { id: '', type: 'payment', updatedAt: 0, deleted: false } as const;
    const { parts } = payment ?? {};
    return { ...record, budgetItemId: item.id, amount, currency, date: clock.today, kind, fixedRate, parts };
  }

  // Ohne Fälligkeit stünde der Rest nach einer Anzahlung in keiner Terminansicht: Deshalb fragt das
  // Blatt danach, solange nach diesem Betrag noch etwas offen bleibt.
  let restDue = $state<Day>();
  const askDue = $derived.by(() => {
    if (payment || item.dueDate || item.instalments?.length || amount === null || amount <= 0) return false;
    return itemRest(item, [...others, entered(amount)], head(), currentRate()).rest !== 0;
  });

  const kindOptions = $derived(
    (['deposit', 'rest'] as const).map((value) => ({ value, label: t(`budget.kind.${value}`) })),
  );

  async function save(): Promise<void> {
    if (saving || !valid || amount === null || date === undefined) return;
    saving = true;
    try {
      // Nur ein neu eingetippter Betrag schließt einen Anteil ab, nicht das bloße Speichern einer alten Zahlung.
      const typed = payment?.amount !== amount || payment.currency !== currency || payment.fixedRate !== fixedRate;
      const today = currentRate();
      const closes = typed && closesShare(item, entered(amount), others, today);
      const settles = closes ? { plan: item.plan, ...(today && { rate: today }) } : payment?.settles;
      // Ein nachgetragener Kurs ändert nicht, wofür gezahlt wurde.
      const same = payment?.amount === amount && payment.currency === currency;
      const paid = same && payment.parts ? payment.parts : partsPaidBy(item, entered(amount), others, head(), today, due);
      const parts = paid.length > 0 ? paid : undefined;
      const data = { budgetItemId: item.id, amount, currency, date, kind, fixedRate, settles, parts };
      if (payment) await store.update('payment', payment.id, changedFields(payment, data));
      else {
        // Vor dem Anlegen gelesen: Danach zählt die Zahlung schon selbst, und die Frage wäre eine andere.
        const day = askDue ? restDue : undefined;
        await store.create('payment', data);
        if (day) await store.update('budgetItem', item.id, { dueDate: day });
      }
      onclose();
    } finally {
      saving = false;
    }
  }

  async function remove(): Promise<void> {
    if (!payment) return;
    // Der aktuelle Stand, nicht die Kopie vom Öffnen: „Rückgängig“ holt auch Änderungen des anderen Geräts zurück.
    await removeWithUndo<'payment'>(store.get('payment', payment.id) ?? payment);
    onclose();
  }
</script>

<Sheet
  open
  title={payment ? t('budget.payment.editTitle') : t('budget.payment.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!valid}
>
  {#key filled}
    <AmountField label={t('common.amount')} bind:amount bind:currency rate={fixedRate ?? currentRate()} />
  {/key}
  {#if quick.length > 0}
    {@const label = t('budget.quick.label', { plan: formatMoney(item.plan, item.currency) })}
    <div class="quick">
      <span class="caption">{label}</span>
      <div class="chips" role="group" aria-label={label}>
        {#each quick as choice (choice.kind)}
          <Button small onclick={() => pick(choice)}>{quickLabel(choice)}</Button>
        {/each}
      </div>
    </div>
  {/if}
  <DateField
    label={t('common.date')}
    bind:value={date}
    hint={date !== undefined && date > clock.today ? t('budget.payment.future') : undefined}
  />
  {#if askDue}
    <DateField label={t('budget.payment.restDue')} bind:value={restDue} hint={t('budget.item.dueHint')} />
  {/if}
  <Segmented label={t('budget.payment.kind')} showLabel options={kindOptions} bind:value={kind} />
  <TextField
    label={t('budget.payment.fixedRate')}
    bind:value={rateText}
    inputmode="decimal"
    autocomplete="off"
    maxlength={MAX_LENGTH.short}
    hint={t('budget.payment.rateHint')}
    error={rateInvalid ? t('budget.payment.rateInvalid') : undefined}
  />
  {#if payment}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>

<style>
  .quick {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: -6px;
  }

  .caption {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
