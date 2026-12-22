<script lang="ts">
  // Der Rahmen des Paars: die Summe, an der sich der Plan messen lässt.
  import { updateWedding, wedding } from '../../lib/data.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import type { Currency, Money } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import { leadCurrency } from './view.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  const before = wedding()?.budget;
  let amount = $state<number | null>(before?.amount ?? null);
  let currency = $state<Currency>(before?.currency ?? leadCurrency());

  async function save(budget: Money | undefined): Promise<void> {
    if (budget?.amount !== before?.amount || budget?.currency !== before?.currency) await updateWedding({ budget });
    onclose();
  }
</script>

<Sheet
  open
  title={t('budget.starter.frame')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={() => void (amount && save({ amount, currency }))}
  primaryDisabled={!amount}
>
  <AmountField label={t('budget.starter.amount')} bind:amount bind:currency />
  <p>{t('budget.frame.hint')}</p>
  {#if before}
    <Button variant="danger" block onclick={() => void save(undefined)}>{t('budget.frame.remove')}</Button>
  {/if}
</Sheet>

<style>
  p {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }
</style>
