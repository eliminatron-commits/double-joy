<script lang="ts">
  // Wie das Ist zum Soll steht: Balken und Rest (oder Überschreitung) – für die Summenkarte im
  // Budget und in der Übersicht.
  import { formatMoney, formatNumber } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { budgetProgress, type Totals } from '../../lib/model/selectors';
  import Meter from '../../lib/ui/Meter.svelte';

  interface Props {
    plan: Totals;
    actual: Totals;
  }

  let { plan, actual }: Props = $props();
  const progress = $derived(budgetProgress(plan, actual));
</script>

{#if progress}
  <span class="standing" class:over={progress.over} data-testid="budget-standing">
    <Meter value={progress.share} over={progress.over} />
    <!-- Was der Balken misst, steht darunter. -->
    {#if progress.percent !== undefined}
      <span class="share">{t('budget.share', { percent: formatNumber(progress.percent) })}</span>
    {/if}
    <!-- Derselbe Aufbau wie Soll und Ist darüber: Beschriftung links, Betrag rechts, die zweite
         Währung darunter. Die Aussage steht als Wort da, nicht nur als Farbe. -->
    <span class="line">
      <span class="label">{t(progress.over ? 'budget.over' : 'budget.rest')}</span>
      <span class="amounts">
        {#each progress.rest as part, index (part.currency)}
          <span class={index === 0 ? 'main' : 'sub'}>{formatMoney(part.amount, part.currency)}</span>
        {/each}
      </span>
    </span>
    <!-- Mit fixierten Kursen kann die andere Währung das Gegenteil sagen (etwa Ist über dem Soll
         in EUR, obwohl in VND noch ein Rest offen ist): Dann steht das ausdrücklich da. -->
    {#if progress.split}
      {@const split = progress.split}
      <span class="split">
        {t(split.over ? 'budget.splitOver' : 'budget.splitRest', {
          currency: split.currency,
          amount: formatMoney(split.amount, split.currency),
        })}
      </span>
    {/if}
  </span>
{/if}

<style>
  .standing {
    display: flex;
    flex-direction: column;
    gap: var(--gap-small);
  }

  .share {
    margin-top: -4px;
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .split {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--gap-small);
  }

  .label {
    font-weight: 600;
    color: var(--c-text-muted);
  }

  .amounts {
    display: inline-flex;
    flex-direction: column;
    align-items: flex-end;
    text-align: right;
    font-variant-numeric: tabular-nums;
    line-height: 1.25;
  }

  /* Wie die große Zahl bei Soll und Ist (DualMoney, strong). */
  .main {
    font-size: var(--fs-title);
    font-weight: 600;
    color: var(--c-text);
  }

  .sub {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .over .label,
  .over .main {
    color: var(--c-danger);
  }
</style>
