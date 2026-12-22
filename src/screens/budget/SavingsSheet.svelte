<script lang="ts">
  // Der gemeinsame Topf: was zurückgelegt ist und was jeden Monat dazukommt.
  import { pot, potStand, savings, setSavings } from '../../lib/data.svelte';
  import { formatAmountInput, formatMoney } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { parseAmount } from '../../lib/model/money';
  import type { Currency } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';
  import { leadCurrency } from './view.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  const before = savings();
  // Was das andere iPhone bezahlt, während das Blatt offen ist, steckt in dem Betrag im Feld noch drin.
  const stand = potStand();
  // Gespeichert wird der Stand von heute: Im Feld steht deshalb, was heute im Topf ist, nicht der alte Eintrag.
  let saved = $state<number | null>(before ? Math.max(0, pot() ?? before.saved) : null);
  let currency = $state<Currency>(before?.currency ?? leadCurrency());
  let monthlyText = $state(before?.monthly ? formatAmountInput(before.monthly, before.currency) : '');

  const monthly = $derived(monthlyText.trim() === '' ? 0 : parseAmount(monthlyText, currency));
  const valid = $derived(saved !== null && monthly !== null && (saved > 0 || monthly > 0));

  async function save(): Promise<void> {
    if (!valid || saved === null || monthly === null) return;
    await setSavings({ saved, monthly, currency, ...stand });
    onclose();
  }

  async function remove(): Promise<void> {
    // Der aktuelle Stand, nicht die Kopie vom Öffnen: „Rückgängig“ holt auch Änderungen des anderen Geräts zurück.
    await removeWithUndo<'savings'>(savings() ?? before!);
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
  <AmountField label={t('budget.savings.saved')} hint={t('budget.savings.savedHint')} bind:amount={saved} bind:currency />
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
