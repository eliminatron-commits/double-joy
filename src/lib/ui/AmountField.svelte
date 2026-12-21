<script lang="ts">
  import { formatAmountInput, formatMoney } from '../i18n/format';
  import { t } from '../i18n/index.svelte';
  import { convert, parseAmount } from '../model/money';
  import { CURRENCIES, type Currency } from '../model/types';
  import { currentRate } from '../rates/rates.svelte';
  import Field from './Field.svelte';
  import Segmented from './Segmented.svelte';

  interface Props {
    label: string;
    /** Betrag in kleinster Einheit; null, solange nichts Gültiges eingegeben ist. */
    amount: number | null;
    currency: Currency;
    hint?: string;
    /** Leere Eingabe ist erlaubt (Betrag bleibt null). */
    optional?: boolean;
    /** Kurs für die Umrechnung unter dem Feld; ohne Angabe der geltende. */
    rate?: number;
  }

  let { label, amount = $bindable(), currency = $bindable(), hint, optional = false, rate = currentRate() }: Props = $props();
  const id = $props.id();

  let text = $state(amount === null ? '' : formatAmountInput(amount, currency));
  let touched = $state(false);

  const invalid = $derived(touched && text.trim() !== '' && parseAmount(text, currency) === null);
  const missing = $derived(touched && !optional && text.trim() === '');
  const error = $derived(invalid || missing ? t('common.invalidAmount') : undefined);
  // Zeigt, wie die Eingabe gelesen wird – Tastaturen setzen je nach Region Punkt oder Komma.
  const understood = $derived.by(() => {
    if (amount === null) return hint;
    const read = formatMoney(amount, currency);
    if (rate === undefined || amount === 0) return `= ${read}`;
    const other = currency === 'EUR' ? 'VND' : 'EUR';
    return t('common.amountConverted', { amount: read, other: formatMoney(convert(amount, currency, other, rate), other) });
  });

  function oninput(): void {
    amount = text.trim() === '' ? null : parseAmount(text, currency);
  }

  function onblur(): void {
    touched = true;
    if (amount !== null) text = formatAmountInput(amount, currency);
  }

  function oncurrency(next: Currency): void {
    // Die eingegebene Zahl bleibt, sie wird in der neuen Währung gelesen.
    // Der Text bleibt, wie er ist: Ein versehentlicher Wechsel zu VND und zurück verliert so keine Cent.
    amount = text.trim() === '' ? null : parseAmount(text, next);
  }

  const currencyOptions = CURRENCIES.map((value) => ({ value, label: value }));
</script>

<Field {label} for={id} hint={understood} {error}>
  <div class="row">
    <input
      class="control"
      {id}
      type="text"
      inputmode="decimal"
      autocomplete="off"
      bind:value={text}
      {oninput}
      {onblur}
      aria-invalid={error ? 'true' : undefined}
    />
    <div class="currency">
      <Segmented label={t('common.currency')} options={currencyOptions} bind:value={currency} onchange={oncurrency} />
    </div>
  </div>
</Field>

<style>
  .row {
    display: flex;
    gap: 8px;
    align-items: stretch;
  }

  input {
    flex: 1;
    min-width: 0;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .currency {
    width: 132px;
    flex-shrink: 0;
  }
</style>
