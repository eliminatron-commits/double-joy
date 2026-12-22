<script lang="ts">
  import { tick } from 'svelte';
  import { clock } from '../../lib/clock.svelte';
  import {
    budgetSummary,
    categories,
    categoryName,
    estimate,
    forecast,
    head,
    itemTitle,
    openPayments,
    wedding,
  } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatDistance, formatMoney, formatNumber, formatRate, formatRoughMoney, formatWholeMoney } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import type { Obligation } from '../../lib/model/instalments';
  import { budgetProgress, categoryOf, frameStanding, inBoth } from '../../lib/model/selectors';
  import { CURRENCIES } from '../../lib/model/types';
  import { currentRate, effectiveRate } from '../../lib/rates/rates.svelte';
  import { ATTRIBUTION } from '../../lib/rates/sources';
  import Button from '../../lib/ui/Button.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import EstimateSheet from '../guests/EstimateSheet.svelte';
  import Medal from '../settings/Medal.svelte';
  import WeddingSheet from '../settings/WeddingSheet.svelte';
  import { obligationNote, perPersonText, planAndPaid } from './amounts';
  import CategorySection from './CategorySection.svelte';
  import DayLeaf from './DayLeaf.svelte';
  import Figures from './Figures.svelte';
  import { forecastGap, verdictOf } from './forecast-text';
  import FrameSheet from './FrameSheet.svelte';
  import ItemSheet from './ItemSheet.svelte';
  import PaymentSheet from './PaymentSheet.svelte';
  import SavingsSheet from './SavingsSheet.svelte';
  import { canSettle, dueName, settle } from './settle';
  import { starterSlices, traySlices } from './slices';
  import { starterCategories } from './starter';
  import Starter from './Starter.svelte';
  import Tray from './Tray.svelte';
  import { budgetView, leadCurrency } from './view.svelte';
  import WhatIfSheet from './WhatIfSheet.svelte';

  /** So viele fällige Zahlungen stehen gleich da; mehr füllten mit Raten den ganzen Bildschirm. */
  const DUE_SHOWN = 4;

  const summary = $derived(budgetSummary());
  const lead = $derived(leadCurrency());
  /** Ohne Posten beginnt das Budget mit einer Summe und ihrer Aufteilung. */
  const starting = $derived(summary.groups.length === 0);
  const progress = $derived(budgetProgress(summary.plan, summary.actual));
  // Ohne Beträge bliebe das Tablett leer.
  const slices = $derived(traySlices(summary).filter((slice) => slice.plan > 0 || slice.paid > 0));
  const each = $derived(perPersonText(summary.plan, head().expected, lead));
  const due = $derived(openPayments());
  let allDue = $state(false);
  const dueShown = $derived(allDue || due.length <= DUE_SHOWN + 1 ? due : due.slice(0, DUE_SHOWN));
  const pot = $derived(forecast());
  const verdict = $derived(pot && verdictOf(pot));
  const gap = $derived(forecastGap());
  const unused = $derived(
    categories().filter((category) => !summary.groups.some((group) => group.category?.id === category.id)),
  );

  /** Liegt der Plan im Rahmen des Paars? Ohne Rahmen die Einladung, einen zu nennen. */
  const frameText = $derived.by(() => {
    const frame = wedding()?.budget;
    if (!frame) return t('budget.frame.set');
    const shown = formatWholeMoney(frame.amount, frame.currency);
    const standing = frameStanding(summary.plan, frame);
    if (!standing) return t('budget.frame.plain', { frame: shown });
    return t(`budget.frame.${standing.kind}`, { amount: formatRoughMoney(standing.amount, frame.currency), frame: shown });
  });

  const other = $derived(CURRENCIES.find((currency) => currency !== lead)!);
  const convertible = $derived(!starting && !!summary.plan.total && !!summary.actual.total);

  const effective = $derived(effectiveRate());
  const attribution = $derived(effective?.source ? ATTRIBUTION[effective.source] : undefined);
  const rateText = $derived.by(() => {
    if (!effective) return undefined;
    const rate = formatRate(effective.rate);
    if (effective.kind === 'manual' || !effective.sourceDate) return t('budget.rate.manual', { rate });
    const date = formatDay(effective.sourceDate);
    return t(effective.kind === 'daily' ? 'budget.rate.daily' : 'budget.rate.stale', { rate, date });
  });

  const offered = $derived(starterCategories(categories(), (id) => store.peek(id)?.deleted === true));
  const chosen = $derived(offered.filter((category) => !budgetView.starter.off.includes(category.id)));

  /** Formular für einen neuen Posten, wahlweise mit vorgewählter Kategorie. */
  let creating = $state<{ category?: string }>();
  let settling = $state<Obligation>();
  let framing = $state(false);
  let saving = $state(false);
  let dating = $state(false);
  let guessing = $state<'estimate' | 'whatIf'>();
  let showUnused = $state(false);

  /** „Reicht das Geld?“: zur Antwort oder dorthin, wo sich eintragen lässt, was dafür noch fehlt. */
  function answer(): void {
    if (!gap) push('forecast');
    else if (gap.kind === 'savings') saving = true;
    else if (gap.kind === 'date') dating = true;
    else if (gap.kind === 'guests') guessing = 'estimate';
    else push('settings');
  }

  /** Im Tablett gewählte Kategorie; '' steht für „ohne Kategorie“. */
  let selected = $state<string>();
  const picked = $derived(summary.groups.find((group) => (group.category?.id ?? '') === selected));
  const sections = $state<Record<string, CategorySection>>({});

  async function select(key: string | undefined): Promise<void> {
    selected = key;
    if (key === undefined) return;
    if (!budgetView.open.includes(key)) budgetView.open.push(key);
    await tick();
    sections[key]?.reveal();
  }

  function toggle(key: string): void {
    if (budgetView.open.includes(key)) {
      budgetView.open = budgetView.open.filter((entry) => entry !== key);
      if (selected === key) selected = undefined;
    } else {
      budgetView.open.push(key);
      selected = key;
    }
  }
</script>

{#snippet dish()}
  {@const shown = picked ? budgetProgress(picked.plan, picked.actual) : progress}
  <div class="stage">
    <Tray {slices} selected={picked && selected} onselect={(key) => void select(key)}>
      {#if shown?.percent !== undefined}
        <span class="percent type-display">{t('budget.percent', { percent: formatNumber(shown.percent) })}</span>
      {/if}
      <span class="what">{picked ? categoryName(picked.category) : t('budget.paidWord')}</span>
    </Tray>
  </div>
  <p class="caption">
    {#if picked}
      {@const texts = planAndPaid(picked.plan, picked.actual, lead)}
      {t('budget.paidOf', { paid: texts.paid.main, plan: texts.plan.main })}
    {:else}
      {t('budget.trayHint')}
    {/if}
  </p>
{/snippet}

{#snippet hero()}
  {#if slices.length > 0}{@render dish()}{/if}
  <div role="group" aria-label={t('budget.summary')}>
    <Figures plan={summary.plan} actual={summary.actual} {lead} />
    {#if each}
      <p class="aside">{tn('budget.perPerson', head().expected, { amount: each })}</p>
    {/if}
    {#if !effective}<p class="aside">{t('budget.rate.missing')}</p>{/if}
  </div>
  <button type="button" class="frame" onclick={() => (framing = true)}>
    <span>{frameText}</span>
    <Icon name="edit" size={18} />
  </button>
{/snippet}

{#snippet starterHero()}
  <h2 class="question type-display">{t('budget.starter.title')}</h2>
  {#if offered.length > 0}
    <div class="stage">
      <Tray slices={starterSlices(chosen)} signs>
        {#if budgetView.starter.amount}
          {@const total = formatWholeMoney(budgetView.starter.amount, budgetView.starter.currency)}
          <span class="total" style:--chars={total.length}>{total}</span>
        {:else}
          <span class="question type-display">{t('budget.starter.frame')}</span>
        {/if}
      </Tray>
    </div>
  {/if}
{/snippet}

<Screen title={t('common.tabs.budget')} hero={starting ? starterHero : hero}>
  {#snippet actions()}
    {#if convertible}
      <button
        type="button"
        class="switch"
        onclick={() => (budgetView.currency = other)}
      >
        <span class="visually-hidden">{t('budget.switchCurrency', { lead, other })}</span>
        {#each CURRENCIES as currency (currency)}
          <span class="choice" class:on={currency === lead} aria-hidden="true">{currency}</span>
        {/each}
      </button>
    {/if}
    <button type="button" class="icon-button" onclick={() => (creating = {})} aria-label={t('budget.addItem')}>
      <Icon name="plus" />
    </button>
  {/snippet}

  {#if starting}
    <Starter {offered} {chosen} onsingle={() => (creating = {})} />
  {:else}
    {#if due.length > 0}
      <div class="due">
        <List heading={t('budget.due.heading')} large>
          {#each dueShown as entry (entry.key)}
            {@const { item, dueDate, rest, currency, counter } = entry}
            {@const late = dueDate < clock.today}
            {@const approx = rest === undefined || currency === lead ? undefined : (counter ?? inBoth(rest, currency, currentRate())?.[lead])}
            <ListRow
              title={itemTitle(item)}
              flag={late ? t('budget.due.overdue') : undefined}
              subtitle={[obligationNote(entry), formatDistance(clock.today, dueDate)].filter(Boolean).join(' · ')}
              chevron={false}
              onclick={() => push('budgetItem', { id: item.id })}
            >
              {#snippet leading()}<DayLeaf day={dueDate} {late} />{/snippet}
              {#snippet action()}
                <span class="settle">
                  <span class="amount">{rest === undefined ? t('common.rateMissing') : formatMoney(rest, currency)}</span>
                  <!-- Fett steht, was zu überweisen ist; vergleichbar wird es erst in der Währung des Schalters. -->
                  {#if approx !== undefined}
                    <span class="approx">{t('budget.about', { amount: formatMoney(approx, lead) })}</span>
                  {/if}
                  {#if canSettle(entry)}
                    <Button
                      variant="plain"
                      small
                      onclick={() => void settle(entry)}
                      aria-label={t('budget.due.payItem', { title: dueName(entry) })}
                    >
                      {t('budget.due.pay')}
                    </Button>
                  {:else}
                    <Button
                      variant="plain"
                      small
                      onclick={() => (settling = entry)}
                      aria-label={t('budget.due.settleItem', { title: dueName(entry) })}
                    >
                      {t('budget.due.settle')}
                    </Button>
                  {/if}
                </span>
              {/snippet}
            </ListRow>
          {/each}
        </List>
        {#if dueShown.length < due.length}
          <Button small onclick={() => (allDue = true)}>{tn('budget.due.all', due.length)}</Button>
        {/if}
      </div>
    {/if}

    <List heading={t('budget.forecast.title')} large>
      <ListRow
        title={verdict?.title ?? gap?.title ?? ''}
        subtitle={verdict?.text ?? gap?.text}
        onclick={answer}
      >
        {#snippet leading()}
          <Medal icon={verdict?.short ? 'warn' : pot ? 'check' : 'budget'} />
        {/snippet}
      </ListRow>
      <ListRow
        title={t('budget.whatIf.open')}
        subtitle={t(estimate() ? 'budget.whatIf.openHint' : 'budget.whatIf.none')}
        onclick={() => (guessing = estimate() ? 'whatIf' : 'estimate')}
      >
        {#snippet leading()}<Medal icon="guests" />{/snippet}
      </ListRow>
    </List>

    <div class="categories">
      <h2 class="type-display">{t('budget.categories')}</h2>
      <div class="lane">
        {#each summary.groups as group (group.category?.id ?? '')}
          {@const key = group.category?.id ?? ''}
          <CategorySection
            bind:this={sections[key]}
            {group}
            {lead}
            open={budgetView.open.includes(key)}
            selected={selected === key}
            ontoggle={() => toggle(key)}
          />
        {/each}
      </div>
      {#if unused.length > 0}
        <div class="unused">
          <button type="button" class="more" aria-expanded={showUnused} onclick={() => (showUnused = !showUnused)}>
            <span class="names">
              <span class="strong">{t('budget.withoutItems')}</span>
              {#if !showUnused}<span>{unused.map(categoryName).join(', ')}</span>{/if}
            </span>
            <span class="fold" class:open={showUnused}><Icon name="down" size={18} /></span>
          </button>
          {#if showUnused}
            <div class="chips">
              {#each unused as category (category.id)}
                {@const name = categoryName(category)}
                <Button
                  small
                  onclick={() => (creating = { category: category.id })}
                  aria-label={t('budget.addItemIn', { category: name })}
                >
                  <Icon name="plus" size={16} />{name}
                </Button>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    </div>

    {#if rateText}
      <p class="rate">
        <span>{rateText}</span>
        {#if attribution}
          <a href={attribution.href} target="_blank" rel="noopener noreferrer">{attribution.label}</a>
        {/if}
      </p>
    {/if}
  {/if}
</Screen>

{#if creating}
  <ItemSheet
    category={creating.category}
    oncreated={(item) => void select(categoryOf(item.categoryId, categories())?.id ?? '')}
    onclose={() => (creating = undefined)}
  />
{/if}
{#if framing}<FrameSheet onclose={() => (framing = false)} />{/if}
{#if settling}
  <PaymentSheet item={settling.item} due={settling} onclose={() => (settling = undefined)} />
{/if}
{#if saving}<SavingsSheet onclose={() => (saving = false)} />{/if}
{#if dating}<WeddingSheet onclose={() => (dating = false)} />{/if}
{#if guessing === 'estimate'}
  <EstimateSheet onclose={() => (guessing = undefined)} />
{:else if guessing === 'whatIf'}
  <WhatIfSheet onclose={() => (guessing = undefined)} />
{/if}

<style>
  .switch {
    display: flex;
    align-items: center;
    height: var(--tap);
    padding: 0 4px;
    /* Deckend: Über dem Blattgold des Tabletts bliebe ein durchscheinender Knopf ohne Kante. */
    background: var(--c-lack-knob);
    border: 1px solid var(--c-lack-line);
    border-radius: 999px;
    color: var(--c-on-lack);
    font-size: var(--fs-small);
  }

  .choice {
    padding: 5px 8px;
    border-radius: 999px;
    transition: background 200ms var(--ease);
  }

  .switch .on {
    background: var(--c-on-lack);
    color: var(--c-accent-strong);
    font-weight: 600;
  }

  .stage {
    width: min(100%, 300px);
    margin: 0 auto;
    border-radius: 50%;
    box-shadow: 0 16px 36px -12px var(--c-lack-deep);
  }

  .question {
    color: var(--c-gilt);
    text-align: center;
  }

  /* Der Schatten endet vor der Goldkante des Kopfs. */
  .question + .stage {
    margin-top: 18px;
    margin-bottom: 8px;
    box-shadow: 0 10px 22px -12px var(--c-lack-deep);
  }

  /* Der Kreis fasst gut 130 Punkte: Je länger der Betrag, desto kleiner steht er, immer in einer Zeile. */
  .total {
    font-size: min(var(--fs-title), calc(230px / var(--chars)));
    font-weight: 600;
    line-height: 1.2;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .percent {
    font-size: var(--fs-hero);
    line-height: 1;
    color: var(--c-gilt);
  }

  /* Den ganzen Namen einer langen eigenen Kategorie nennt die Liste. */
  .what {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    max-width: 100%;
    margin-top: 4px;
    font-size: var(--fs-small);
    line-height: 1.2;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  /* Platz für zwei Zeilen: Die Zahlen darunter springen beim Wählen eines Fachs nicht. */
  .caption {
    display: grid;
    place-items: center;
    min-height: 2.8em;
    margin: 14px 0 16px;
    font-size: var(--fs-small);
    text-align: center;
    text-wrap: balance;
    font-variant-numeric: tabular-nums;
  }

  .aside {
    margin-top: 14px;
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  .aside + .aside {
    margin-top: 4px;
  }

  .frame {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: var(--tap);
    margin-top: 14px;
    padding: 6px 0 0;
    background: none;
    border: 0;
    border-top: 1px solid var(--c-lack-line);
    color: var(--c-on-lack);
    font-size: var(--fs-small);
    text-align: left;
    text-wrap: balance;
    font-variant-numeric: tabular-nums;
  }

  .frame :global(svg) {
    flex: none;
  }

  .due {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .due > :global(.group) {
    align-self: stretch;
  }

  .settle {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    padding-top: 4px;
  }

  .amount {
    padding-right: 8px;
    font-size: var(--fs-small);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .approx {
    padding-right: 8px;
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .categories {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .categories:not(:first-child) {
    margin-top: 12px;
  }

  .lane {
    margin: 0 calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  .more {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: var(--tap);
    padding: 8px 0;
    background: none;
    border: 0;
    text-align: left;
  }

  .names {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }

  .strong {
    font-size: var(--fs-small);
    font-weight: 600;
  }

  .fold {
    display: flex;
    margin-right: -4px;
    transition: transform 260ms var(--ease);
  }

  .fold.open {
    transform: rotate(180deg);
  }

  .fold :global(svg) {
    stroke: var(--c-gold);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 4px 0 8px;
  }

  .rate {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--gap-small);
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }

  .rate a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
    color: var(--c-accent);
  }
</style>
