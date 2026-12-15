<script lang="ts">
  import { formatMoney } from '../i18n/format';
  import { t } from '../i18n/index.svelte';
  import type { Totals } from '../model/selectors';

  interface Props {
    /** Summen je Währung und – mit Kurs – die Gesamtsumme in beiden Währungen. */
    totals: Totals;
    /** Größere Schrift für Gesamtsummen. */
    strong?: boolean;
  }

  let { totals, strong = false }: Props = $props();
</script>

<!-- Mit Kurs: Gesamtsumme in EUR und in VND. Ohne Kurs: die Summen je Währung, wie eingegeben. -->
<span class="dual" class:strong>
  {#if totals.total}
    <span class="main">{formatMoney(totals.total.EUR, 'EUR')}</span>
    <span class="sub">{formatMoney(totals.total.VND, 'VND')}</span>
  {:else}
    <span class="main">{formatMoney(totals.native.EUR, 'EUR')} + {formatMoney(totals.native.VND, 'VND')}</span>
    <span class="sub">{t('common.rateMissing')}</span>
  {/if}
</span>

<style>
  .dual {
    display: inline-flex;
    flex-direction: column;
    align-items: flex-end;
    text-align: right;
    font-variant-numeric: tabular-nums;
    line-height: 1.25;
  }

  .main {
    color: var(--c-text);
    font-weight: 600;
  }

  .sub {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .strong .main {
    font-size: var(--fs-title);
  }

  .strong .sub {
    font-size: var(--fs-small);
  }
</style>
