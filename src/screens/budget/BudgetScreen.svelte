<script lang="ts">
  import { categories, categoryName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatMoney, formatRate } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { budgetProgress, summarizeBudget, type BudgetLine, type BudgetProgress } from '../../lib/model/selectors';
  import { CURRENCIES } from '../../lib/model/types';
  import { ATTRIBUTION } from '../../lib/rates/sources';
  import { currentRate, effectiveRate } from '../../lib/rates/rates.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import DualMoney from '../../lib/ui/DualMoney.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Meter from '../../lib/ui/Meter.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import TemplateOffer from '../../lib/template/TemplateOffer.svelte';
  import ItemSheet from './ItemSheet.svelte';
  import Standing from './Standing.svelte';

  const summary = $derived(
    summarizeBudget(store.list('budgetItem'), store.list('payment'), categories(), currentRate(), INTL_LOCALE[i18n.locale]),
  );
  const effective = $derived(effectiveRate());
  const attribution = $derived(effective?.source ? ATTRIBUTION[effective.source] : undefined);

  const rateText = $derived.by(() => {
    if (!effective) return t('budget.rate.missing');
    const rate = formatRate(effective.rate);
    if (effective.kind === 'manual' || !effective.sourceDate) return t('budget.rate.manual', { rate });
    const date = formatDay(effective.sourceDate);
    return t(effective.kind === 'daily' ? 'budget.rate.daily' : 'budget.rate.stale', { rate, date });
  });

  let creating = $state(false);

  /**
   * Ist eines Postens in der Hauptwährung der Liste (wie die große Zahl rechts daneben); ohne
   * Kurs in der Währung des Postens oder – wenn auch das nicht geht – je Währung wie eingegeben.
   */
  function actualText(line: BudgetLine, progress: BudgetProgress | null): string {
    const { total, native } = line.actual;
    // In EUR nur, wenn auch das Soll daneben in EUR dasteht – sonst ließen sich die zwei Zahlen
    // der Zeile nicht vergleichen (eine Zahlung mit fixiertem Kurs hat auch ohne Kurs eine Summe).
    if (total && line.plan.total) {
      const eur = formatMoney(total.EUR, 'EUR');
      // Der Balken misst einen VND-Posten in VND. Sagt EUR wegen fixierter Kurse etwas anderes,
      // steht das Ist in VND dabei – vergleichbar mit dem Soll in VND darunter rechts.
      const lead = progress?.rest[0]?.currency;
      if (progress?.split && lead && lead !== 'EUR') return `${eur} · ${formatMoney(native[lead], lead)}`;
      return eur;
    }
    // Ohne geltenden Kurs steht das Soll in der Währung des Postens da; dank fixierter Kurse lässt
    // sich das Ist manchmal trotzdem in genau dieser Währung nennen.
    if (total) return formatMoney(total[line.item.currency], line.item.currency);
    const paid = CURRENCIES.filter((currency) => native[currency] !== 0);
    if (paid.length === 0) return formatMoney(0, line.item.currency);
    return paid.map((currency) => formatMoney(native[currency], currency)).join(' + ');
  }
</script>

<Screen title={t('common.tabs.budget')}>
  {#snippet actions()}
    <button type="button" class="icon-button" onclick={() => (creating = true)} aria-label={t('budget.addItem')}>
      <Icon name="plus" />
    </button>
  {/snippet}

  {#if summary.groups.length === 0}
    <EmptyState title={t('budget.emptyTitle')} text={t('budget.emptyText')}>
      <Button variant="primary" onclick={() => (creating = true)}>{t('common.add')}</Button>
    </EmptyState>
    <TemplateOffer />
  {:else}
    <div class="card" role="group" aria-label={t('budget.summary')}>
      <div class="total">
        <span class="label">{t('budget.plan')}</span>
        <DualMoney totals={summary.plan} strong />
      </div>
      <div class="total">
        <span class="label">{t('budget.actual')}</span>
        <DualMoney totals={summary.actual} strong />
      </div>
      <Standing plan={summary.plan} actual={summary.actual} />
      <p class="rate">
        <span>{rateText}</span>
        {#if attribution}
          <a href={attribution.href} target="_blank" rel="noopener noreferrer">{attribution.label}</a>
        {/if}
      </p>
    </div>

    {#each summary.groups as group (group.category?.id ?? '')}
      {#snippet groupTotals()}
        <span class="group-totals">
          <span>{t('budget.plan')}</span>
          <DualMoney totals={group.plan} inline />
          <span>{t('budget.actual')}</span>
          <DualMoney totals={group.actual} inline />
        </span>
      {/snippet}
      <!-- Die Summen der Kategorie nur, wenn sie mehr sagen als der eine Posten darunter. -->
      <List heading={categoryName(group.category)} stacked trailing={group.lines.length > 1 ? groupTotals : undefined}>
        {#each group.lines as line (line.item.id)}
          {@const progress = budgetProgress(line.plan, line.actual)}
          <!-- In jeder Zeile dieselbe Hauptwährung wie in den Summen: So bleibt die Spalte vergleichbar. -->
          <ListRow
            title={line.item.title}
            subtitle={t('budget.itemActual', { actual: actualText(line, progress) })}
            onclick={() => push('budgetItem', { id: line.item.id })}
          >
            {#snippet below()}
              {#if progress}<Meter value={progress.share} over={progress.over} />{/if}
            {/snippet}
            {#snippet trailing()}
              <DualMoney totals={line.plan} />
            {/snippet}
          </ListRow>
        {/each}
      </List>
    {/each}
  {/if}
</Screen>

{#if creating}
  <ItemSheet onclose={() => (creating = false)} />
{/if}

<style>
  .icon-button {
    color: inherit;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--gap-small);
    padding: var(--gap);
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius);
  }

  .total {
    display: flex;
    flex-wrap: wrap;
    /* Die Beschriftung steht auf der Grundlinie der großen Zahl, nicht an deren Oberkante. */
    align-items: baseline;
    justify-content: space-between;
    gap: var(--gap-small);
  }

  .label {
    font-weight: 600;
    color: var(--c-text-muted);
  }

  .rate {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--gap-small);
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }

  .rate a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
    color: var(--c-accent);
  }

  .group-totals {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: 10px;
    row-gap: 1px;
    align-items: baseline;
  }
</style>
