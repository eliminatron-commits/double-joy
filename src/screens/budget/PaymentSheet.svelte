<script lang="ts">
  import { assigneeOptions, myProfile } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { clock } from '../../lib/clock.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { parseRate } from '../../lib/model/money';
  import { RATE_RANGE } from '../../lib/rates/sources';
  import {
    MAX_LENGTH,
    type Assignee,
    type BudgetItemRecord,
    type Currency,
    type Day,
    type PaymentKind,
    type PaymentRecord,
  } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import { confirmDelete } from '../../lib/ui/confirm';
  import DateField from '../../lib/ui/DateField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextField from '../../lib/ui/TextField.svelte';

  interface Props {
    item: BudgetItemRecord;
    /** Ohne Zahlung legt das Blatt eine neue an. */
    payment?: PaymentRecord;
    onclose: () => void;
  }

  let { item, payment, onclose }: Props = $props();

  // svelte-ignore state_referenced_locally
  let amount = $state<number | null>(payment?.amount ?? null);
  // svelte-ignore state_referenced_locally
  let currency = $state<Currency>(payment?.currency ?? item.currency);
  // svelte-ignore state_referenced_locally
  let date = $state<Day | undefined>(payment?.date ?? clock.today);
  // svelte-ignore state_referenced_locally
  let kind = $state<PaymentKind>(payment?.kind ?? 'deposit');
  // svelte-ignore state_referenced_locally
  let paidBy = $state<Assignee>(payment?.paidBy ?? myProfile());
  // svelte-ignore state_referenced_locally
  let rateText = $state(payment?.fixedRate === undefined ? '' : formatNumber(payment.fixedRate, 2));
  let saving = false;

  const parsedRate = $derived(rateText.trim() === '' ? undefined : parseRate(rateText));
  // Ein Kurs außerhalb des plausiblen Bereichs ist fast sicher ein Tippfehler (z. B. „27“ statt „27.000“).
  const fixedRate = $derived(
    parsedRate != null && parsedRate >= RATE_RANGE.min && parsedRate <= RATE_RANGE.max ? parsedRate : undefined,
  );
  const rateInvalid = $derived(rateText.trim() !== '' && fixedRate === undefined);
  const valid = $derived(amount !== null && amount > 0 && date !== undefined && !rateInvalid);

  const kindOptions = $derived(
    (['deposit', 'rest'] as const).map((value) => ({ value, label: t(`budget.kind.${value}`) })),
  );

  async function save(): Promise<void> {
    if (saving || !valid || amount === null || date === undefined) return;
    saving = true;
    try {
      const data = { budgetItemId: item.id, amount, currency, date, kind, paidBy, fixedRate };
      if (payment) await store.update('payment', payment.id, changedFields(payment, data));
      else await store.create('payment', data);
      onclose();
    } finally {
      saving = false;
    }
  }

  async function remove(): Promise<void> {
    if (!payment || !confirmDelete()) return;
    await store.remove(payment.id);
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
  <AmountField label={t('common.amount')} bind:amount bind:currency />
  <DateField label={t('common.date')} bind:value={date} />
  <Segmented label={t('budget.payment.kind')} showLabel options={kindOptions} bind:value={kind} />
  <Segmented label={t('budget.payment.paidBy')} showLabel options={assigneeOptions()} bind:value={paidBy} />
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
