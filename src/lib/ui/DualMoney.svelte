<script lang="ts">
  import { formatMoney } from '../i18n/format';
  import { t } from '../i18n/index.svelte';
  import type { Totals } from '../model/selectors';
  import type { Currency } from '../model/types';

  interface Props {
    /** Summen je Währung und – mit Kurs – die Gesamtsumme in beiden Währungen. */
    totals: Totals;
    /** Größere Schrift für Gesamtsummen. */
    strong?: boolean;
    /** Beide Beträge in einer Zeile (für Zwischensummen). */
    inline?: boolean;
    /** Die Währung der großen Zahl: bei einem Posten die, in der er eingegeben ist. */
    primary?: Currency;
  }

  let { totals, strong = false, inline = false, primary = 'EUR' }: Props = $props();
  const secondary = $derived<Currency>(primary === 'EUR' ? 'VND' : 'EUR');
</script>

<!-- Mit Kurs: Gesamtsumme in EUR und in VND. Ohne Kurs: die Summen je Währung, wie eingegeben. -->
<span class="dual" class:strong class:inline>
  {#if totals.total}
    <span class="main">{formatMoney(totals.total[primary], primary)}</span>
    <span class="sub">{formatMoney(totals.total[secondary], secondary)}</span>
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

  .inline {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 6px;
    text-align: left;
  }

  .inline .sub {
    font-size: inherit;
  }

  .inline .sub::before {
    content: '· ';
  }

  .strong .main {
    font-size: var(--fs-title);
  }

  .strong .sub {
    font-size: var(--fs-small);
  }
</style>
