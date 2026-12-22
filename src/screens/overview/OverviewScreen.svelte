<script lang="ts">
  import { clock } from '../../lib/clock.svelte';
  import {
    budgetSummary,
    categories,
    coupleNames,
    estimate as currentEstimate,
    head,
    plannedTasks,
    wedding,
  } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatNumber, formatRoughMoney } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { diffDays } from '../../lib/model/dates';
  import { startCategoryId } from '../../lib/model/ids';
  import { countGuests, countTasks, frameStanding, sumGifts } from '../../lib/model/selectors';
  import { sync } from '../../lib/sync/engine.svelte';
  import SyncStatus from '../../lib/sync/SyncStatus.svelte';
  import TemplateOffer from '../../lib/template/TemplateOffer.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { openTab, push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import { perPersonText, planAndPaid } from '../budget/amounts';
  import { starterSlices, traySlices } from '../budget/slices';
  import { starterCategories } from '../budget/starter';
  import Tray from '../budget/Tray.svelte';
  import { leadCurrency } from '../budget/view.svelte';
  import ReplyBar from '../guests/ReplyBar.svelte';
  import Medal from '../settings/Medal.svelte';
  import JoinSheet from '../settings/pairing/JoinSheet.svelte';
  import WeddingSheet from '../settings/WeddingSheet.svelte';
  import Countdown from './Countdown.svelte';
  import DailyPhrase from './DailyPhrase.svelte';
  import FestDay from './FestDay.svelte';
  import FocusSection from './FocusSection.svelte';
  import Painting from './Painting.svelte';
  import QuickAdd from './QuickAdd.svelte';
  import Tools from './Tools.svelte';

  let editing = $state(false);
  let adding = $state(false);
  let joining = $state(false);

  /** So viele Tage nach der Feier bietet die Startseite das Zählen der Umschläge an. */
  const COUNTING_DAYS = 14;

  const date = $derived(wedding()?.date);
  const days = $derived(date ? diffDays(clock.today, date) : undefined);
  const names = $derived(coupleNames());
  const allTasks = $derived(plannedTasks());
  /** Der Budget-Start entscheidet nichts über Vorlage und Koppeln: Seine Posten zählen hier nicht. */
  const ownItems = $derived(store.list('budgetItem').some((item) => startCategoryId(item.id) === undefined));
  const counts = $derived(countTasks(allTasks, date, clock.today));
  const done = $derived(allTasks.length - counts.open);
  const counting = $derived(days !== undefined && days <= 0 && days >= -COUNTING_DAYS);
  const envelopes = $derived(sumGifts(store.list('gift'), store.list('guest')).count);

  // Dieselbe Rechnung wie auf dem Budget-Bildschirm, damit die Zahlen übereinstimmen.
  const budget = $derived(budgetSummary());
  /** Ohne Posten zeigt das Tablett schon den Vorschlag, zu dem der Tipp führt. */
  const slices = $derived(
    budget.groups.length > 0
      ? traySlices(budget)
      : starterSlices(starterCategories(categories(), (id) => store.peek(id)?.deleted === true)),
  );
  const guests = $derived(countGuests(store.list('guest')));
  const amounts = $derived(planAndPaid(budget.plan, budget.actual, leadCurrency()));
  const each = $derived(perPersonText(budget.plan, head().expected, leadCurrency()));
  /** Wie weit der Plan vom Rahmen entfernt ist; ohne Rahmen stehen dort die Kosten je Person. */
  const frame = $derived.by(() => {
    const goal = wedding()?.budget;
    const standing = goal && frameStanding(budget.plan, goal);
    if (!standing) return undefined;
    const amount = formatRoughMoney(standing.amount, goal.currency);
    if (standing.kind === 'within') return t('overview.frameWithin');
    return t(standing.kind === 'over' ? 'overview.frameOver' : 'overview.frameUnder', { amount });
  });
  const estimate = $derived(currentEstimate());
  /** „64 von etwa 150 eingetragen“, solange die Liste noch wächst. */
  const listed = $derived(
    estimate && !estimate.closed && guests.persons < estimate.total
      ? t('overview.guestsListed', { n: formatNumber(guests.persons), of: formatNumber(estimate.total) })
      : undefined,
  );
</script>

<Screen title={names ?? t('common.appName')}>
  {#snippet picture()}
    <Painting {days} {done}>
      <div class="top">
        <p class="names type-display">{names ?? t('common.appName')}</p>
        <button class="icon-button" type="button" onclick={() => push('search')} aria-label={t('search.title')}>
          <Icon name="search" />
        </button>
        <button class="icon-button" type="button" onclick={() => push('settings')} aria-label={t('settings.open')}>
          <Icon name="settings" />
        </button>
      </div>
      {#if days !== undefined && date}
        <Countdown {days} {date} />
        <p class="when date">{formatDay(date, 'full')}{#if wedding()?.place}<br />{wedding()?.place}{/if}</p>
      {:else}
        <p class="ask type-display">{t('overview.noDate')}</p>
        <p class="when">{t('overview.noDateText')}</p>
        <div class="set">
          <Button variant="secondary" onclick={() => (editing = true)}>{t('overview.setDate')}</Button>
        </div>
      {/if}
      {#snippet caption()}
        {done > 0 ? tn('overview.lanterns', done) : t('overview.lanternsNone')}
      {/snippet}
    </Painting>
  {/snippet}

  <!-- Auf einem zweiten Gerät kommen die Daten des Partners per Abgleich, `onboarded` aber ist gerätelokal. -->
  {#if !store.meta.onboarded && allTasks.length === 0 && !ownItems}
    <!-- Vor der Vorlage: Wer hier zuerst selbst etwas einträgt, überschreibt beim Koppeln das andere iPhone. -->
    {#if sync.available && !sync.paired}
      <div class="join">
        <p>{t('overview.otherPhone')}</p>
        <Button variant="secondary" small onclick={() => (joining = true)}>{t('overview.scan')}</Button>
      </div>
    {/if}
    <TemplateOffer dismissable />
  {/if}

  <FestDay />

  {#if counting}
    <List>
      <ListRow title={t('overview.countGifts')} subtitle={tn('overview.facts.gifts', envelopes)} onclick={() => push('gifts')}>
        {#snippet leading()}<Medal icon="envelope" />{/snippet}
      </ListRow>
    </List>
  {/if}

  <FocusSection onadd={() => (adding = true)} />

  <div class="section">
    <h2 class="type-display">{t('overview.standing')}</h2>
    <div class="band">
      <button type="button" class="glance" onclick={() => openTab('budget')}>
        <span class="picture"><Tray {slices} /></span>
        <span class="facts">
          <span class="label">{t('common.tabs.budget')}</span>
          {#if budget.groups.length > 0}
            <span class="value">{amounts.paid.main}</span>
            <span class="muted">{t('overview.budgetPaid', { plan: amounts.plan.main })}</span>
            {#if frame}
              <span class="muted">{frame}</span>
            {:else if each !== undefined}
              <span class="muted">{t('overview.perPerson', { amount: each })}</span>
            {/if}
          {:else}
            <span class="muted">{t('overview.budgetNone')}</span>
          {/if}
        </span>
        <span class="chevron"><Icon name="chevron" size={18} /></span>
      </button>
      <button type="button" class="glance" onclick={() => openTab('guests')}>
        <span class="facts">
          <span class="label">{t('common.tabs.guests')}</span>
          {#if guests.guests > 0}
            <ReplyBar confirmed={guests.confirmed} open={guests.open} declined={guests.declined} />
            <span class="muted replies">
              <span class="yes">{t('overview.guestsYes', { n: formatNumber(guests.confirmed) })}</span>
              <span class="open">{t('overview.guestsOpen', { n: formatNumber(guests.open) })}</span>
              <span class="no">{t('overview.guestsNo', { n: formatNumber(guests.declined) })}</span>
            </span>
          {:else if !listed}
            <span class="muted">{t('overview.guestsNone')}</span>
          {/if}
          {#if listed}<span class="muted">{listed}</span>{/if}
        </span>
        <span class="chevron"><Icon name="chevron" size={18} /></span>
      </button>
    </div>
  </div>

  <DailyPhrase />
  <Tools />
  <SyncStatus />
  {#if sync.status === 'unpaired'}
    <!-- Die Statuszeile ist eine Ansage (role="status"), der Weg zum Koppeln deshalb ein eigener Knopf. -->
    <div class="links">
      <Button variant="plain" small onclick={() => push('settings')}>{t('overview.pair')}</Button>
    </div>
  {/if}
</Screen>

{#if editing}
  <WeddingSheet onclose={() => (editing = false)} />
{/if}
{#if adding}
  <QuickAdd onclose={() => (adding = false)} />
{/if}
<!-- Außerhalb des Angebots: Mit dem Koppeln verschwindet es, das Formular meldet danach noch den Erfolg. -->
{#if joining}
  <JoinSheet onclose={() => (joining = false)} />
{/if}

<style>
  .top {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-top: 18px;
  }

  .names {
    flex: 1;
    min-width: 0;
    font-size: var(--fs-display);
    overflow-wrap: anywhere;
  }

  .ask {
    max-width: 60%;
    margin-top: 10px;
    font-size: var(--fs-display);
    color: var(--c-gilt);
  }

  .when {
    max-width: 62%;
    margin-top: 6px;
    font-size: var(--fs-small);
    line-height: 1.35;
  }

  /* Das ausgeschriebene Datum soll in einer Zeile stehen; der Mond liegt darüber. */
  .when.date {
    max-width: 72%;
  }

  .set {
    margin-top: 14px;
  }

  .join {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--gap-small);
  }

  .join p {
    flex: 1 1 200px;
    font-weight: 600;
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 14px;
  }

  .links {
    display: flex;
    gap: 14px;
    margin-left: -8px;
  }

  /* Weiße Bahn über die ganze Breite, wie jede Liste. */
  .band {
    margin: 0 calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  .glance {
    position: relative;
    display: flex;
    align-items: center;
    gap: 16px;
    width: 100%;
    min-height: var(--tap);
    padding: 16px var(--bleed-right) 16px var(--bleed-left);
    background: none;
    border: 0;
    text-align: left;
    color: inherit;
  }

  .glance:active {
    background: var(--c-surface-2);
  }

  .glance + .glance::before {
    content: '';
    position: absolute;
    top: 0;
    left: var(--bleed-left);
    right: 0;
    border-top: 1px solid var(--c-line);
  }

  .picture {
    flex: none;
    width: 108px;
  }

  .facts {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .label {
    font-weight: 600;
  }

  .value {
    font-size: 1.5rem;
    font-weight: 600;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
    color: var(--c-accent);
  }

  .muted {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: balance;
  }

  .replies {
    display: flex;
    flex-wrap: wrap;
    column-gap: 16px;
  }

  .replies > span::before {
    content: '';
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 6px;
    border-radius: 50%;
    background: var(--c-line);
  }

  .replies .yes::before {
    background: var(--c-ok);
  }

  .replies .open::before {
    background: var(--c-gold);
  }

  .replies .no::before {
    background: var(--c-text-muted);
  }

  /* Derselbe Ausgleich wie in ListRow: Alle Pfeile stehen in einer Spalte. */
  .chevron {
    display: flex;
    margin-right: -4px;
  }

  .chevron :global(svg) {
    stroke: var(--c-gold);
  }
</style>
