<script lang="ts">
  // Der gemeinsame Topf: was zurückgelegt ist und was jeden Monat dazukommt.
  import { clock } from '../../lib/clock.svelte';
  import { pot, updateWedding, wedding } from '../../lib/data.svelte';
  import { formatAmountInput, formatMoney } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { parseAmount } from '../../lib/model/money';
  import type { Currency } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { leadCurrency } from './view.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  const before = wedding()?.savings;
  // Gespeichert wird der Stand von heute: Im Feld steht deshalb, was heute im Topf ist, nicht der alte Eintrag.
  let saved = $state<number | null>(before ? Math.max(0, pot() ?? before.saved) : null);
  let currency = $state<Currency>(before?.currency ?? leadCurrency());
  let monthlyText = $state(before?.monthly ? formatAmountInput(before.monthly, before.currency) : '');

  const monthly = $derived(monthlyText.trim() === '' ? 0 : parseAmount(monthlyText, currency));
  const valid = $derived(saved !== null && monthly !== null && (saved > 0 || monthly > 0));

  async function save(): Promise<void> {
    if (!valid || saved === null || monthly === null) return;
    await updateWedding({ savings: { saved, monthly, currency, asOf: clock.today, at: Date.now() } });
    onclose();
  }

  async function remove(): Promise<void> {
    await updateWedding({ savings: undefined });
    onclose();
  }
</script>

<Sheet
  open
  title={t('budget.savings.title')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!valid}
>
  <AmountField label={t('budget.savings.saved')} bind:amount={saved} bind:currency />
  <TextField
    label={t('budget.savings.monthly', { currency })}
    bind:value={monthlyText}
    inputmode="decimal"
    autocomplete="off"
    maxlength={20}
    hint={monthly ? `= ${formatMoney(monthly, currency)}` : undefined}
    error={monthly === null ? t('common.invalidAmount') : undefined}
  />
  <p>{t('budget.savings.hint')}</p>
  {#if before}
    <Button variant="danger" block onclick={() => void remove()}>{t('budget.savings.remove')}</Button>
  {/if}
</Sheet>

<style>
  p {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }
</style>
