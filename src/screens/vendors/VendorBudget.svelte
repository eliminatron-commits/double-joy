<script lang="ts">
  // Der Budgetposten eines gebuchten Dienstleisters mit seinen Zahlungen – oder der Knopf, ihn anzulegen.
  import { clock } from '../../lib/clock.svelte';
  import { categories, itemTitle, openPayments, paidPayments, plannedItems } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatMoney } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { budgetProgress, linkedBudgetItem, paymentsOf, sumPayments, summarizeBudget } from '../../lib/model/selectors';
  import type { PaymentRecord } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import DualMoney from '../../lib/ui/DualMoney.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Meter from '../../lib/ui/Meter.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import { obligationNote, planAndPaid, restText } from '../budget/amounts';
  import PaymentSheet from '../budget/PaymentSheet.svelte';
  import { requestBudgetItem } from './booking.svelte';

  interface Props {
    vendorId: string;
  }

  let { vendorId }: Props = $props();

  // Dieselbe Rechnung wie auf der Seite des Postens, damit die Zahlen übereinstimmen.
  const line = $derived.by(() => {
    const item = linkedBudgetItem(vendorId, plannedItems());
    if (!item) return undefined;
    return summarizeBudget([item], paidPayments(), categories(), currentRate()).groups[0]?.lines[0];
  });
  const progress = $derived(line && budgetProgress(line.plan, line.actual));
  const texts = $derived(line && planAndPaid(line.plan, line.actual, 'EUR'));
  /** „Ohne Betrag“ angelegt: Dann gibt es weder Rest noch Überschreitung zu melden. */
  const planned = $derived(line !== undefined && line.item.plan > 0);

  const due = $derived(openPayments().find(({ item }) => item.id === line?.item.id));
  /** Auch schon eingetragene mit künftigem Datum; die Summe darunter nennt nur Geleistetes. */
  const payments = $derived(line ? paymentsOf(line.item.id, store.list('payment')) : []);
  /** undefined = Blatt zu; ohne `payment` entsteht eine neue Zahlung. */
  let paymentSheet = $state<{ payment?: PaymentRecord }>();
</script>

{#snippet meter()}
  {#if progress}<Meter value={progress.share} over={progress.over} />{/if}
{/snippet}

<section aria-label={t('vendors.budget.heading')}>
  <h2 class="type-display">{t('vendors.budget.heading')}</h2>
  {#if line && texts}
    <List>
      <ListRow
        title={itemTitle(line.item)}
        subtitle={planned
          ? t('vendors.budget.paidOf', { paid: texts.paid.main, plan: texts.plan.main })
          : t('vendors.budget.noPlan')}
        onclick={() => push('budgetItem', { id: line.item.id })}
        below={planned && progress ? meter : undefined}
      >
        {#snippet trailing()}
          {#if planned && progress}
            {@const rest = restText(progress, 'EUR')}
            <span>{t(progress.over ? 'vendors.budget.over' : 'vendors.budget.rest')}</span>
            <span class="rest" class:over={progress.over}>{rest.main}</span>
            {#if rest.sub}<span class="small">{rest.sub}</span>{/if}
          {/if}
        {/snippet}
      </ListRow>
    </List>
    {#if due}
      <p>{[obligationNote(due), t('budget.due.on', { date: formatDay(due.dueDate) })].filter(Boolean).join(': ')}</p>
    {/if}
    {#if payments.length > 0}
      <List heading={t('vendors.budget.payments')}>
        {#each payments as payment (payment.id)}
          <ListRow
            title={formatMoney(payment.amount, payment.currency)}
            subtitle={`${formatDay(payment.date)} · ${t(payment.date > clock.today ? 'budget.payment.futureTag' : `budget.kind.${payment.kind}`)}`}
            onclick={() => (paymentSheet = { payment })}
          />
        {/each}
      </List>
      <div class="sum">
        <span>{t('vendors.budget.sum')}</span>
        <DualMoney totals={sumPayments(line.payments, currentRate())} strong />
      </div>
    {:else}
      <p>{t('vendors.budget.noPayments')}</p>
    {/if}
    <Button variant="primary" block onclick={() => (paymentSheet = {})}>{t('budget.addPayment')}</Button>
  {:else}
    <p>{t('vendors.budget.createHint')}</p>
    <Button variant="primary" block onclick={() => requestBudgetItem(vendorId)}>{t('vendors.budget.create')}</Button>
  {/if}
</section>

{#if paymentSheet && line}
  <PaymentSheet item={line.item} payment={paymentSheet.payment} onclose={() => (paymentSheet = undefined)} />
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 12px;
  }

  p {
    color: var(--c-text-muted);
  }

  .rest {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
    font-variant-numeric: tabular-nums;
  }

  .rest.over {
    color: var(--c-danger);
  }

  .small {
    font-size: var(--fs-caption);
    font-variant-numeric: tabular-nums;
  }

  .sum {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
</style>
