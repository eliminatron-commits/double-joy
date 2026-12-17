<script lang="ts">
  // Wie das Ist zum Soll steht: Balken und Rest (oder Überschreitung) – für die Summenkarte im
  // Budget und in der Übersicht.
  import { formatMoney } from '../../lib/i18n/format';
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
    <span class="line">
      <!-- Die Aussage steht als Wort da, nicht nur als Farbe. -->
      <span class="label">{t(progress.over ? 'budget.over' : 'budget.rest')}</span>
      <span class="amounts">
        {#each progress.rest as part, index (part.currency)}
          <span class={index === 0 ? 'main' : 'sub'}>{formatMoney(part.amount, part.currency)}</span>
        {/each}
      </span>
    </span>
  </span>
{/if}

<style>
  .standing {
    display: flex;
    flex-direction: column;
    gap: 6px;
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
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: flex-end;
    column-gap: 8px;
    font-variant-numeric: tabular-nums;
  }

  .main {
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
