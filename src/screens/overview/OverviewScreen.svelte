<script lang="ts">
  import { clock } from '../../lib/clock.svelte';
  import { categories, taskTitle, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatDue } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t, tn } from '../../lib/i18n/index.svelte';
  import { diffDays } from '../../lib/model/dates';
  import {
    countGuests,
    countTasks,
    isTaskOverdue,
    nextTasks,
    summarizeBudget,
  } from '../../lib/model/selectors';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import SyncStatus from '../../lib/sync/SyncStatus.svelte';
  import Standing from '../budget/Standing.svelte';
  import TemplateOffer from '../../lib/template/TemplateOffer.svelte';
  import Badge from '../../lib/ui/Badge.svelte';
  import DualMoney from '../../lib/ui/DualMoney.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { push, selectTab } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';

  const date = $derived(weddingDate());
  const allTasks = $derived(store.list('task'));
  const taskCounts = $derived(countTasks(allTasks, date, clock.today));
  const upcoming = $derived(nextTasks(allTasks, date, 5));
  // Dieselbe Rechnung wie auf dem Budget-Bildschirm, damit die Zahlen übereinstimmen.
  const budget = $derived(
    summarizeBudget(store.list('budgetItem'), store.list('payment'), categories(), currentRate(), INTL_LOCALE[i18n.locale]),
  );
  const guestCounts = $derived(countGuests(store.list('guest')));

  const countdown = $derived.by(() => {
    if (!date) return undefined;
    const days = diffDays(clock.today, date);
    if (days > 0) return tn('overview.countdown.until', days);
    if (days === 0) return t('overview.countdown.today');
    return tn('overview.countdown.since', -days);
  });
</script>

<Screen title={t('common.tabs.overview')}>
  {#snippet actions()}
    <button class="icon-button" type="button" onclick={() => push('settings')} aria-label={t('settings.open')}>
      <Icon name="settings" />
    </button>
  {/snippet}

  {#if date}
    <section class="card countdown">
      <p class="big">{countdown}</p>
      <p class="muted">{formatDay(date, 'long')}</p>
    </section>
  {:else}
    <List>
      <ListRow title={t('overview.setDate')} onclick={() => push('settings')} />
    </List>
  {/if}

  <!-- Auf einem zweiten Gerät kommen die Daten des Partners per Abgleich, `onboarded` aber ist gerätelokal. -->
  {#if !store.meta.onboarded && allTasks.length === 0 && store.list('budgetItem').length === 0}
    <TemplateOffer dismissable />
  {/if}

  <section class="card">
    <h2 class="heading">
      <button type="button" class="head" onclick={() => selectTab('tasks')}>
        <span>{t('common.tabs.tasks')}</span>
        <span class="chevron"><Icon name="chevron" size={18} /></span>
      </button>
    </h2>
    <p class="counts">
      <span>{t('overview.tasks.open', { n: taskCounts.open })}</span>
      {#if taskCounts.overdue > 0}
        <Badge label={t('overview.tasks.overdue', { n: taskCounts.overdue })} tone="danger" />
      {/if}
    </p>
    {#if upcoming.length > 0}
      <List plain>
        {#each upcoming as task (task.id)}
          <ListRow
            title={taskTitle(task)}
            subtitle={formatDue(task.due, date)}
            flag={isTaskOverdue(task, date, clock.today) ? t('tasks.overdue') : undefined}
            onclick={() => selectTab('tasks')}
          />
        {/each}
      </List>
    {:else}
      <p class="muted">{t('overview.tasks.none')}</p>
    {/if}
  </section>

  <button type="button" class="card tap" onclick={() => selectTab('budget')}>
    <span class="heading head">
      <span>{t('common.tabs.budget')}</span>
      <span class="chevron"><Icon name="chevron" size={18} /></span>
    </span>
    <span class="total">
      <span class="label">{t('budget.plan')}</span>
      <DualMoney totals={budget.plan} strong />
    </span>
    <span class="total">
      <span class="label">{t('budget.actual')}</span>
      <DualMoney totals={budget.actual} strong />
    </span>
    <Standing plan={budget.plan} actual={budget.actual} />
  </button>

  <button type="button" class="card tap" onclick={() => selectTab('guests')}>
    <span class="heading head">
      <span>{t('common.tabs.guests')}</span>
      <span class="chevron"><Icon name="chevron" size={18} /></span>
    </span>
    <span class="stats">
      <span class="stat">
        <span class="number">{guestCounts.confirmed}</span>
        <span class="label">{t('guests.status.yes')}</span>
      </span>
      <span class="stat">
        <span class="number">{guestCounts.open}</span>
        <span class="label">{t('guests.status.open')}</span>
      </span>
      <span class="stat">
        <span class="number">{guestCounts.declined}</span>
        <span class="label">{t('guests.status.no')}</span>
      </span>
    </span>
    <span class="muted">{tn('overview.guests.entries', guestCounts.guests)}</span>
  </button>

  <SyncStatus />
</Screen>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--gap-small);
    padding: var(--gap);
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius);
    color: inherit;
    text-align: left;
    font: inherit;
  }

  .tap {
    width: 100%;
  }

  .countdown {
    align-items: center;
    text-align: center;
    border-color: var(--c-gold);
  }

  .big {
    font-size: 1.75rem;
    font-weight: 700;
    color: var(--c-accent);
  }

  .muted {
    color: var(--c-text-muted);
    font-size: var(--fs-small);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--gap-small);
    width: 100%;
    min-height: var(--tap);
    padding: 0;
    background: none;
    border: 0;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  /* Nach `.head`, damit dessen `font: inherit` die Stärke nicht zurücksetzt. */
  .heading {
    font-size: var(--fs-body);
    font-weight: 600;
  }

  .chevron {
    display: flex;
  }

  /* Gold ist eine Linienfarbe, keine Textfarbe: Sie hängt am Strich des Icons. */
  .chevron :global(svg) {
    stroke: var(--c-gold);
  }

  .counts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--gap-small);
    color: var(--c-text-muted);
    font-size: var(--fs-small);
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

  .stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--gap-small);
  }

  .stat {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .number {
    font-size: var(--fs-title);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
</style>
