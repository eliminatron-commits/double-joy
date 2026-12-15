<script lang="ts">
  import { assigneeLabel, categories } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatMoney, formatRate } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { paymentsOf, summarizeBudget } from '../../lib/model/selectors';
  import type { PaymentRecord } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import DualMoney from '../../lib/ui/DualMoney.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import ItemSheet from './ItemSheet.svelte';
  import PaymentSheet from './PaymentSheet.svelte';

  interface Props {
    params: { id: string };
  }

  let { params }: Props = $props();

  const item = $derived(store.get('budgetItem', params.id));
  const vendor = $derived(item?.vendorId ? store.get('vendor', item.vendorId) : undefined);
  const payments = $derived(paymentsOf(params.id, store.list('payment')));
  const line = $derived(
    item
      ? summarizeBudget([item], store.list('payment'), categories(), currentRate()).groups[0]?.lines[0]
      : undefined,
  );

  let editing = $state(false);
  // `payment` fehlt beim Anlegen.
  let paymentSheet = $state<{ payment?: PaymentRecord }>();

  // Wurde der Posten gelöscht (auch auf dem anderen Gerät), gibt es hier nichts mehr zu zeigen.
  $effect(() => {
    if (!item) pop();
  });

  function paymentSubtitle(payment: PaymentRecord): string {
    const params = {
      date: formatDay(payment.date),
      kind: t(`budget.kind.${payment.kind}`),
      paidBy: t('budget.payment.paidByLine', { name: assigneeLabel(payment.paidBy) }),
    };
    if (payment.fixedRate === undefined) return t('budget.payment.subtitle', params);
    return t('budget.payment.subtitleFixed', {
      ...params,
      fixedRate: t('budget.payment.fixedRateLine', { rate: formatRate(payment.fixedRate) }),
    });
  }
</script>

{#if item && line}
  <Screen title={item.title} onback={pop}>
    {#snippet actions()}
      <button type="button" class="edit" onclick={() => (editing = true)}>{t('common.edit')}</button>
    {/snippet}

    <div class="card" role="group" aria-label={t('budget.summary')}>
      <div class="total">
        <span class="label">{t('budget.plan')}</span>
        <DualMoney totals={line.plan} strong />
      </div>
      <div class="total">
        <span class="label">{t('budget.actual')}</span>
        <DualMoney totals={line.actual} strong />
      </div>
      {#if vendor}
        <p class="meta">{t('budget.item.vendor', { name: vendor.name })}</p>
      {/if}
      {#if item.note}
        <p class="meta note">{item.note}</p>
      {/if}
    </div>

    {#if payments.length > 0}
      <List heading={t('budget.payments')}>
        {#each payments as payment (payment.id)}
          <ListRow
            title={formatMoney(payment.amount, payment.currency)}
            subtitle={paymentSubtitle(payment)}
            onclick={() => (paymentSheet = { payment })}
          />
        {/each}
      </List>
    {:else}
      <p class="empty">{t('budget.noPayments')}</p>
    {/if}

    <Button variant="primary" block onclick={() => (paymentSheet = {})}>{t('budget.addPayment')}</Button>
  </Screen>

  {#if editing}
    <ItemSheet {item} onclose={() => (editing = false)} />
  {/if}
  {#if paymentSheet}
    <PaymentSheet {item} payment={paymentSheet.payment} onclose={() => (paymentSheet = undefined)} />
  {/if}
{/if}

<style>
  .edit {
    min-width: var(--tap);
    min-height: var(--tap);
    padding: 8px 10px;
    background: none;
    border: 0;
    color: inherit;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--gap-small);
    padding: var(--gap);
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius);
  }

  .total {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--gap-small);
  }

  .label {
    font-weight: 600;
    color: var(--c-text-muted);
  }

  .meta {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }

  .note {
    white-space: pre-wrap;
  }

  .empty {
    color: var(--c-text-muted);
    text-align: center;
  }
</style>
