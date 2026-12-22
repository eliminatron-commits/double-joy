<script lang="ts">
  // Wie der genannte Preis gilt und was dazukommt, mit dem Endpreis für die eigene Gästezahl. Dieselben Felder für
  // Angebote und Budgetposten.
  import { untrack } from 'svelte';
  import { head } from '../../lib/data.svelte';
  import { formatAmountInput, formatMoney, formatNumber } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { parseAmount } from '../../lib/model/money';
  import { endPrice, needsHeadcount, priceCount } from '../../lib/model/pricing';
  import { DEFAULT_TABLE_SEATS, type Currency, type PlanBasis, type Pricing } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import EstimateSheet from '../guests/EstimateSheet.svelte';
  import { parseCount, parsePercent } from './number-input';

  interface Props {
    /** „Der Preis gilt“ bzw. „Der Betrag gilt“. */
    label: string;
    price: number | null;
    currency: Currency;
    pricing: Pricing;
    /** Falsch, solange in einem der Felder etwas Unlesbares steht. */
    valid?: boolean;
    /** Der Betrag wächst schon im Verhältnis der Gästezahl (Anteil aus dem Budget-Start). */
    hint?: string;
  }

  let { label, price, currency, pricing = $bindable(), valid = $bindable(true), hint }: Props = $props();

  // Die Felder lesen ihren Wert nur beim Aufbau, danach gilt, was getippt wird.
  const start = untrack(() => pricing);
  let basis = $state<PlanBasis | 'total'>(start.per ?? 'total');
  let min = $state(start.min ? formatNumber(start.min) : '');
  let extra = $state(untrack(() => (start.extra ? formatAmountInput(start.extra, currency) : '')));
  let service = $state(start.service ? formatNumber(start.service, 2) : '');
  let tax = $state(start.tax ? formatNumber(start.tax, 2) : '');
  let open = $state(Boolean(start.min || start.extra || start.service || start.tax));
  let estimating = $state(false);

  const parsed = $derived({
    min: basis === 'total' ? undefined : parseCount(min),
    extra: extra.trim() === '' ? undefined : parseAmount(extra, currency),
    service: parsePercent(service),
    tax: parsePercent(tax),
  });

  $effect(() => {
    const next: Pricing = {
      ...(basis !== 'total' && { per: basis }),
      ...(parsed.min && { min: parsed.min }),
      ...(parsed.extra && { extra: parsed.extra }),
      ...(parsed.service && { service: parsed.service }),
      ...(parsed.tax && { tax: parsed.tax }),
    };
    untrack(() => {
      pricing = next;
      valid = !Object.values(parsed).includes(null);
    });
  });

  const options = $derived((['total', 'person', 'table'] as const).map((value) => ({ value, label: t(`budget.basis.${value}`) })));
  const waiting = $derived(needsHeadcount(pricing, head()));
  const count = $derived(priceCount(pricing, head()));

  /** Was zum Preis dazukommt, einzeln vorgerechnet: Nur so lässt sich ein Angebot auf dem Papier nachprüfen. */
  const lines = $derived.by(() => {
    if (price === null || waiting) return [];
    const { per, min: least, extra: once, service: fee, tax: vat } = pricing;
    const upTo = (parts: Pricing): number => endPrice(price, { per, min: least, ...parts }, head());
    const rows: { label: string; amount: number }[] = [];
    if (once) rows.push({ label: t('budget.pricing.lineExtra'), amount: once });
    if (fee) {
      const amount = upTo({ extra: once, service: fee }) - upTo({ extra: once });
      rows.push({ label: t('budget.pricing.lineService', { percent: formatNumber(fee, 2) }), amount });
    }
    if (vat) {
      const amount = upTo({ extra: once, service: fee, tax: vat }) - upTo({ extra: once, service: fee });
      rows.push({ label: t('budget.pricing.lineTax', { percent: formatNumber(vat, 2) }), amount });
    }
    return rows;
  });
</script>

<div class="pricing">
  <Segmented {label} showLabel {options} bind:value={basis} />

  {#if open}
    {#if basis !== 'total'}
      <TextField
        label={t(basis === 'table' ? 'budget.pricing.minTable' : 'budget.pricing.minPerson')}
        bind:value={min}
        inputmode="numeric"
        autocomplete="off"
        maxlength={6}
        error={parsed.min === null ? t('budget.pricing.countInvalid') : undefined}
      />
    {/if}
    <TextField
      label={t('budget.pricing.extra', { currency })}
      bind:value={extra}
      inputmode="decimal"
      autocomplete="off"
      maxlength={20}
      hint={parsed.extra ? `= ${formatMoney(parsed.extra, currency)}` : t('budget.pricing.extraHint')}
      error={parsed.extra === null ? t('common.invalidAmount') : undefined}
    />
    <div class="pair">
      <TextField
        label={t('budget.pricing.service')}
        bind:value={service}
        inputmode="decimal"
        autocomplete="off"
        maxlength={6}
        error={parsed.service === null ? t('budget.pricing.percentInvalid') : undefined}
      />
      <TextField
        label={t('budget.pricing.tax')}
        bind:value={tax}
        inputmode="decimal"
        autocomplete="off"
        maxlength={6}
        error={parsed.tax === null ? t('budget.pricing.percentInvalid') : undefined}
      />
    </div>
    <p class="hint">{t('budget.pricing.includedHint')}</p>
  {:else}
    <button type="button" class="more" onclick={() => (open = true)}>
      <Icon name="plus" size={18} />{t('budget.pricing.more')}
    </button>
  {/if}

  {#if waiting}
    <div class="result">
      <p>{t('budget.pricing.needsGuests')}</p>
      <Button small onclick={() => (estimating = true)}>{t('budget.pricing.estimate')}</Button>
    </div>
  {:else if price !== null && (basis !== 'total' || lines.length > 0)}
    <div class="result">
      {#if basis !== 'total'}
        <p class="sum">
          {t('budget.item.sum', {
            count: tn(basis === 'person' ? 'budget.persons' : 'budget.tables', count, { n: formatNumber(count) }),
            amount: formatMoney(price, currency),
            total: formatMoney(price * count, currency),
          })}
        </p>
      {/if}
      {#if lines.length > 0}
        <dl>
          {#each lines as line (line.label)}
            <div><dt>{line.label}</dt><dd>+ {formatMoney(line.amount, currency)}</dd></div>
          {/each}
          <div class="total"><dt>{t('budget.pricing.total')}</dt><dd>{formatMoney(endPrice(price, pricing, head()), currency)}</dd></div>
        </dl>
      {/if}
      {#if basis !== 'total'}
        {#if pricing.min && pricing.min >= count && pricing.min > (basis === 'person' ? head().expected : head().tables)}
          {#if head().expected > 0}
            <p>{t('budget.pricing.minUsed')}</p>
          {:else}
            <p>{t('budget.pricing.minWithoutGuests')}</p>
            <Button small onclick={() => (estimating = true)}>{t('budget.pricing.estimate')}</Button>
          {/if}
        {:else}
          <p>{basis === 'table' ? t('budget.item.tableHint', { seats: DEFAULT_TABLE_SEATS }) : t('budget.item.sumHint')}</p>
        {/if}
      {/if}
    </div>
  {:else if hint}
    <p class="hint">{hint}</p>
  {/if}
</div>

{#if estimating}
  <EstimateSheet onclose={() => (estimating = false)} />
{/if}

<style>
  .pricing {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    align-items: start;
  }

  .more {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: 6px;
    min-height: var(--tap);
    margin: -4px 0;
    padding: 0;
    background: none;
    border: 0;
    color: var(--c-accent);
    font-size: var(--fs-small);
    font-weight: 600;
    text-align: left;
  }

  .hint {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  .result {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 12px 14px;
    background: var(--c-gold-soft);
    border-left: 3px solid var(--c-gold);
    border-radius: var(--radius-small);
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .sum {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
  }

  dl {
    align-self: stretch;
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
  }

  dl div {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 12px;
  }

  dd {
    margin: 0;
    color: var(--c-text);
  }

  .total {
    padding-top: 6px;
    border-top: 1px solid var(--c-gold);
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
  }
</style>
