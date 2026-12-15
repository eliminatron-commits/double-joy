<script lang="ts">
  import type { Currency } from '../../../src/lib/model/types';
  import AmountField from '../../../src/lib/ui/AmountField.svelte';

  let amount = $state<number | null>(null);
  let currency = $state<Currency>('EUR');
</script>

<AmountField label="Betrag" bind:amount bind:currency />
<output data-testid="amount">{String(amount)}</output>
<output data-testid="currency">{currency}</output>
