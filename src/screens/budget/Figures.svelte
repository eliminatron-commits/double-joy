<script lang="ts">
  // Plan, Bezahlt und Rest nebeneinander auf Lack – für das ganze Budget und für einen Posten.
  import { formatMoney } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { budgetProgress, type Totals } from '../../lib/model/selectors';
  import type { Currency } from '../../lib/model/types';
  import { planAndPaid, restText, type AmountText } from './amounts';

  interface Props {
    plan: Totals;
    actual: Totals;
    lead: Currency;
    /** Ein Anteil: Mehr bezahlt als noch offen heißt nur, dass das Geld zu anderen Posten der Kategorie gehört. */
    share?: boolean;
  }

  let { plan, actual, lead, share = false }: Props = $props();

  const texts = $derived(planAndPaid(plan, actual, lead));
  const compared = $derived(budgetProgress(plan, actual));
  const progress = $derived(share && compared?.over ? null : compared);
</script>

{#snippet figure(label: string, text: AmountText, testid?: string)}
  <div class="figure" data-testid={testid}>
    <span class="label">{label}</span>
    <span class="main">{text.main}</span>
    {#if text.sub}<span class="sub">{text.sub}</span>{/if}
  </div>
{/snippet}

<div class="figures" class:dong={lead === 'VND'}>
  {@render figure(t('budget.plan'), texts.plan)}
  {@render figure(t('budget.actual'), texts.paid)}
  {#if progress}
    <!-- Die Aussage steht als Wort da, nicht nur als Farbe. -->
    {@render figure(t(progress.over ? 'budget.over' : 'budget.rest'), restText(progress, lead), 'budget-standing')}
  {/if}
</div>
<!-- Mit fixierten Kursen kann die andere Währung das Gegenteil sagen (etwa Bezahltes über dem Plan
     in EUR, obwohl in VND noch ein Rest offen ist): Dann steht das ausdrücklich da. -->
{#if progress?.split}
  {@const split = progress.split}
  <p class="split">
    {t(split.over ? 'budget.splitOver' : 'budget.splitRest', {
      currency: split.currency,
      amount: formatMoney(split.amount, split.currency),
    })}
  </p>
{/if}

<style>
  .figures {
    display: flex;
    /* Milliardenbeträge in Đồng brauchen mehr Platz: Dann rutscht die dritte Zahl in die nächste Zeile. */
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 12px 10px;
  }

  .figure {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
    font-size: var(--fs-small);
    line-height: 1.35;
    font-variant-numeric: tabular-nums;
  }

  .label,
  .sub {
    color: var(--c-on-lack-muted);
  }

  .main {
    font-size: var(--fs-body);
    font-weight: 600;
  }

  /* Đồng-Beträge haben neun Stellen: So passen drei davon nebeneinander auf 390 Punkte. */
  .dong .main {
    font-size: var(--fs-small);
  }

  .split {
    margin-top: 10px;
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }
</style>
