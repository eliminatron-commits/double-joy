<script lang="ts">
  import { untrack } from 'svelte';
  import { clock } from '../../lib/clock.svelte';
  import { forecast, itemTitle, savings, weddingDate } from '../../lib/data.svelte';
  import { formatDay, formatMoney, formatMonth, formatRoughMoney } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import type { Obligation } from '../../lib/model/instalments';
  import Button from '../../lib/ui/Button.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop, push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import { obligationNote } from './amounts';
  import { verdictOf } from './forecast-text';
  import PotChart from './PotChart.svelte';
  import SavingsSheet from './SavingsSheet.svelte';

  const shown = $derived(forecast());
  const verdict = $derived(shown && verdictOf(shown));
  /** Nach dem Monat der Hochzeit steht Geld ohne Termin im laufenden. */
  const married = $derived(shown !== undefined && shown.months[0]!.month > weddingDate()!.slice(0, 7));
  const paying = $derived(shown?.months.filter(({ due }) => due > 0) ?? []);
  let editing = $state(false);

  // Ohne Rücklage, Datum oder Kurs gibt es nichts zu zeigen; das Budget sagt, was fehlt.
  $effect(() => {
    if (!shown && !editing) untrack(pop);
  });

  const money = (amount: number): string => formatRoughMoney(amount, shown!.currency);

  function dueText({ dueDate }: Obligation): string {
    if (!dueDate) return t('budget.due.noDate');
    return dueDate < clock.today ? t('budget.due.overdue') : formatDay(dueDate);
  }
</script>

{#if shown && verdict}
  <Screen title={t('budget.forecast.page')} onback={pop}>
    {#snippet hero()}
      <p class="verdict">{verdict.title}</p>
      {#if verdict.text}<p class="more">{verdict.text}</p>{/if}
      <PotChart forecast={shown} wedding={weddingDate()!.slice(0, 7)} />
      <p class="hint">{t('budget.forecast.chartHint')}</p>
    {/snippet}

    <List heading={t('budget.forecast.pot')} large>
      <ListRow title={t(shown.now < 0 ? 'budget.forecast.nowMinus' : 'budget.forecast.now')}>
        {#snippet trailing()}<span class="amount">{money(Math.abs(shown.now))}</span>{/snippet}
      </ListRow>
      <ListRow title={t('budget.forecast.monthly')}>
        {#snippet trailing()}<span class="amount">{money(savings()!.monthly)}</span>{/snippet}
      </ListRow>
    </List>
    <Button block onclick={() => (editing = true)}>{t('budget.forecast.edit')}</Button>

    {#if paying.length > 0}
      <h2 class="type-display">{t('budget.forecast.payments')}</h2>
      {#if shown.undated.count > 0}
        <p class="undated">{tn(married ? 'budget.forecast.undatedNow' : 'budget.forecast.undated', shown.undated.count, { amount: money(shown.undated.amount) })}</p>
      {/if}
      <div class="months">
        {#each paying as month (month.month)}
          <List heading={formatMonth(month.month)}>
            {#snippet trailing()}
              <span class="left" class:short={month.balance < 0}>
                {t('budget.forecast.atEnd', {
                  left:
                    month.balance < 0
                      ? t('budget.forecast.monthShort', { amount: money(-month.balance) })
                      : t('budget.forecast.monthLeft', { amount: money(month.balance) }),
                })}
              </span>
            {/snippet}
            {#each month.entries as entry (entry.key)}
              <ListRow
                title={itemTitle(entry.item)}
                subtitle={[obligationNote(entry), dueText(entry)].filter(Boolean).join(' · ')}
                onclick={() => push('budgetItem', { id: entry.item.id })}
              >
                {#snippet trailing()}<span class="amount">{formatMoney(entry.rest!, entry.currency)}</span>{/snippet}
              </ListRow>
            {/each}
          </List>
        {/each}
      </div>
    {/if}
  </Screen>
{/if}

{#if editing}<SavingsSheet onclose={() => (editing = false)} />{/if}

<style>
  .verdict {
    /* Kein Schmuck: Der Schrift fehlen die Währungszeichen. */
    font-size: var(--fs-heading);
    font-weight: 600;
    line-height: 1.25;
    color: var(--c-gilt);
    text-wrap: balance;
  }

  .more {
    margin-top: 6px;
    margin-bottom: 20px;
    text-wrap: pretty;
  }

  .hint {
    margin-top: 6px;
    font-size: var(--fs-caption);
    color: var(--c-on-lack-muted);
  }

  .amount {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .left {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .left.short {
    font-weight: 600;
    color: var(--c-danger);
  }

  .months {
    display: contents;
  }

  /* Vietnamesisch beginnen Monatsnamen („tháng 3“) klein. */
  .months :global(h2::first-letter) {
    text-transform: uppercase;
  }

  .undated {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }
</style>
