<script lang="ts">
  import { categories, categoryName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatMoney, formatRate } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { summarizeBudget, type BudgetLine } from '../../lib/model/selectors';
  import { ATTRIBUTION } from '../../lib/rates/sources';
  import { currentRate, effectiveRate } from '../../lib/rates/rates.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import DualMoney from '../../lib/ui/DualMoney.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import TemplateOffer from '../../lib/template/TemplateOffer.svelte';
  import ItemSheet from './ItemSheet.svelte';

  const summary = $derived(
    summarizeBudget(store.list('budgetItem'), store.list('payment'), categories(), currentRate()),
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

  /** Ist eines Postens in dessen Währung; ohne Gesamtsumme (kein Kurs) die Beträge je Währung wie eingegeben. */
  function actualText(line: BudgetLine): string {
    const currency = line.item.currency;
    const { total, native } = line.actual;
    if (total) return formatMoney(total[currency], currency);
    const other = currency === 'EUR' ? 'VND' : 'EUR';
    if (native[other] === 0) return formatMoney(native[currency], currency);
    return `${formatMoney(native.EUR, 'EUR')} + ${formatMoney(native.VND, 'VND')}`;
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
      <p class="rate">
        <span>{rateText}</span>
        {#if attribution}
          <a href={attribution.href} target="_blank" rel="noopener noreferrer">{attribution.label}</a>
        {/if}
      </p>
    </div>

    {#each summary.groups as group (group.category?.id ?? '')}
      <List heading={categoryName(group.category)}>
        {#snippet trailing()}
          <span class="group-totals">
            <span class="pair">
              <span>{t('budget.plan')}</span>
              <DualMoney totals={group.plan} />
            </span>
            <span class="pair">
              <span>{t('budget.actual')}</span>
              <DualMoney totals={group.actual} />
            </span>
          </span>
        {/snippet}
        {#each group.lines as line (line.item.id)}
          {@const currency = line.item.currency}
          <ListRow
            title={line.item.title}
            subtitle={t('budget.itemSubtitle', {
              actual: actualText(line),
              plan: formatMoney(line.item.plan, currency),
            })}
            onclick={() => push('budgetItem', { id: line.item.id })}
          >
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
    align-items: flex-start;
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
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--gap-small);
  }

  .pair {
    display: inline-flex;
    align-items: flex-start;
    gap: 4px;
  }
</style>
