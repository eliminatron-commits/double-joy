<script lang="ts">
  // „Was wäre, wenn“: die Gästezahl verschieben und sofort sehen, was sie kostet. Gespeichert wird erst mit
  // „Übernehmen“.
  import { budgetItems, head, planFor, setEstimate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber, formatRoughMoney } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { tablesFor } from '../../lib/model/headcount';
  import { countGuests, type Totals } from '../../lib/model/selectors';
  import { CURRENCIES, DEFAULT_TABLE_SEATS, type Currency } from '../../lib/model/types';
  import Icon from '../../lib/ui/Icon.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import { dismissToast, showToast } from '../../lib/ui/toast.svelte';
  import { planAndPaid } from './amounts';
  import { leadCurrency } from './view.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  const STEP = 10;
  const lead = leadCurrency();
  const { expected, confirmed, open } = head();
  const plan = planFor(expected);
  // Wer schon in der Liste steht und nicht abgesagt hat, lässt sich nicht wegschätzen.
  const least = Math.max(1, confirmed + open);
  const most = Math.max(200, Math.ceil((expected * 2) / 50) * 50);

  let persons = $state(expected);
  const tables = $derived(tablesFor(persons));
  const free = $derived(tables * DEFAULT_TABLE_SEATS - persons);
  const next = $derived(planFor(persons));

  /** Ohne Kurs lässt sich nur vergleichen, was in einer einzigen Währung geplant ist. */
  const currency = $derived.by((): Currency | undefined => {
    if (next.total && plan.total) return lead;
    const used = CURRENCIES.filter((entry) => next.native[entry] !== 0 || plan.native[entry] !== 0);
    return used.length === 1 ? used[0] : undefined;
  });
  const valueOf = (totals: Totals, unit: Currency): number => (totals.total && plan.total ? totals.total : totals.native)[unit];
  const change = $derived(currency && valueOf(next, currency) - valueOf(plan, currency));
  /** Was zehn Gäste ausmachen, über einen ganzen Schwung gemittelt: Tische kosten in Sprüngen. */
  const perTen = $derived(
    currency && Math.round((valueOf(planFor(expected + 100), currency) - valueOf(plan, currency)) / STEP),
  );

  /** Hängt überhaupt ein Betrag an der Gästezahl? Unter einer Mindestzahl bleibt er trotzdem stehen. */
  const tied = $derived(budgetItems().some(({ per, forGuests }) => per || forGuests));

  async function adopt(): Promise<void> {
    // Absagen stehen noch in der Liste und zählen in der Schätzung mit.
    const { persons: listed } = countGuests(store.list('guest'));
    const undo = await setEstimate({ total: persons + listed - confirmed - open });
    onclose();
    showToast(tn('budget.starter.guests', persons, { n: formatNumber(persons) }), t('common.undo'), () => {
      dismissToast();
      void undo();
    });
  }

  function move(by: number): void {
    // Auf glatte Zehner: So rechnet man im Kopf und bei Tischen.
    const to = by > 0 ? Math.floor(persons / STEP) * STEP + STEP : Math.ceil(persons / STEP) * STEP - STEP;
    persons = Math.max(least, Math.min(most, to));
  }
</script>

<Sheet
  open
  title={t('budget.whatIf.title')}
  {onclose}
  primaryLabel={t('budget.whatIf.adopt')}
  onprimary={adopt}
  primaryDisabled={persons === expected}
>
  <div class="count">
    <button type="button" onclick={() => move(-1)} disabled={persons <= least} aria-label={t('budget.whatIf.fewer')}>
      <Icon name="minus" size={24} />
    </button>
    <p>
      <span class="number type-display">{tn('budget.whatIf.persons', persons, { n: formatNumber(persons) })}</span>
      <span>{tn('budget.tables', tables, { n: formatNumber(tables) })}</span>
    </p>
    <button type="button" onclick={() => move(1)} disabled={persons >= most} aria-label={t('budget.whatIf.more')}>
      <Icon name="plus" size={24} />
    </button>
  </div>
  <input
    type="range"
    min={least}
    max={most}
    bind:value={persons}
    style:--share="{((persons - least) / (most - least)) * 100}%"
    aria-label={t('budget.whatIf.guests')}
  />

  <div class="result" role="status">
    <span class="caption">{t('budget.whatIf.total')}</span>
    <span class="total">{planAndPaid(next, next, lead).plan.main}</span>
    {#if persons === expected}
      <span>{t('budget.whatIf.now', { n: formatNumber(expected) })}</span>
    {:else if change !== undefined && currency}
      <strong class:more={change > 0} class:less={change < 0}>
        {change === 0
          ? t('budget.whatIf.same')
          : t(change < 0 ? 'budget.whatIf.saves' : 'budget.whatIf.costs', { amount: formatRoughMoney(Math.abs(change), currency) })}
      </strong>
    {/if}
  </div>

  {#if !tied}
    <p class="hint">{t('budget.whatIf.nothing')}</p>
  {:else}
    <p class="hint">
      {#if perTen && currency}{t('budget.whatIf.perTen', { amount: formatRoughMoney(perTen, currency) })}{/if}
      {free === 0 ? t('budget.whatIf.full') : tn('budget.whatIf.seats', free)}
    </p>
  {/if}
  {#if confirmed + open > 0 && persons === least}
    <p class="hint">{t('budget.whatIf.atLeast', { n: formatNumber(least) })}</p>
  {/if}
</Sheet>

<style>
  .count {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .count p {
    display: flex;
    flex-direction: column;
    align-items: center;
    color: var(--c-text-muted);
    text-align: center;
  }

  .number {
    font-size: var(--fs-display);
    line-height: 1.15;
    color: var(--c-accent);
    font-variant-numeric: tabular-nums;
  }

  .count button {
    display: grid;
    place-items: center;
    flex: none;
    width: 52px;
    height: 52px;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: 50%;
    color: var(--c-accent);
    transition: transform 160ms var(--ease);
  }

  .count button:active:not(:disabled) {
    transform: scale(0.92);
  }

  .count button:disabled {
    opacity: 0.4;
  }

  input {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: var(--tap);
    margin: 0;
    background: none;
    /* Der Regler rührt sich beim Rollen des Formulars nicht. */
    touch-action: pan-y;
  }

  input::-webkit-slider-runnable-track {
    height: 8px;
    border-radius: 999px;
    background: linear-gradient(to right, var(--c-accent) var(--share), var(--c-line) var(--share));
  }

  input::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 30px;
    height: 30px;
    margin-top: -11px;
    background: var(--c-surface);
    border: 2px solid var(--c-accent);
    border-radius: 50%;
    box-shadow: var(--shadow-small);
  }

  .result {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 14px 16px;
    background: var(--c-gold-soft);
    border-left: 3px solid var(--c-gold);
    border-radius: var(--radius-small);
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .total {
    font-size: var(--fs-heading);
    font-weight: 600;
    line-height: 1.25;
    color: var(--c-text);
    overflow-wrap: anywhere;
  }

  strong {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
  }

  .less {
    color: var(--c-ok);
  }

  .more {
    color: var(--c-danger);
  }

  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }
</style>
