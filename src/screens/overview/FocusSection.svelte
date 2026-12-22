<script lang="ts">
  // Das Lagebild: Liegen wir im Plan, was ist diese Woche dran, was klemmt? Alles Weitere steht in den Modulen.
  import { clock } from '../../lib/clock.svelte';
  import { budgetSummary, categoryName, eventTitle, focusInput, itemTitle, taskTitle } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatDistance, formatMoney, formatMonth, formatNumber, formatRoughMoney } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { focus, type Focus, type FocusEntry, type Stuck } from '../../lib/model/focus';
  import { categoryOf } from '../../lib/model/selectors';
  import type { PlannedTask } from '../../lib/model/task-standing';
  import Button from '../../lib/ui/Button.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { open, openTab, push } from '../../lib/ui/nav.svelte';
  import TaskCheck from '../../lib/ui/TaskCheck.svelte';
  import { showToast } from '../../lib/ui/toast.svelte';
  import { obligationNote } from '../budget/amounts';
  import DayLeaf from '../budget/DayLeaf.svelte';
  import FrameSheet from '../budget/FrameSheet.svelte';
  import { canSettle, dueName, settle } from '../budget/settle';
  import AgendaList from '../calendar/AgendaList.svelte';
  import EstimateSheet from '../guests/EstimateSheet.svelte';
  import EventSheet from '../program/EventSheet.svelte';
  import Medal from '../settings/Medal.svelte';
  import { destinationOf, type Destination } from '../tasks/destination';
  import PlanRefresh from '../tasks/PlanRefresh.svelte';
  import { standingText } from '../tasks/standing-text';
  import TaskSheet from '../tasks/TaskSheet.svelte';
  import { toggleTask } from '../tasks/toggle';
  import { comparable } from '../vendors/vendor-logic';

  interface Props {
    /** Öffnet „Schnell hinzufügen“. */
    onadd: () => void;
  }

  let { onadd }: Props = $props();

  /** So viele Engpässe stehen zugleich da; der nächste rückt nach, sobald einer gelöst ist. */
  const STUCK_SHOWN = 3;

  /** Dass nichts drängt, lässt sich nur mit einem Plan sagen: nicht ohne Datum, nicht am Festtag und nicht danach. */
  const QUIET: readonly Focus['mood'][] = ['onTrack', 'money', 'catchUp', 'late'];

  let sheet = $state<{ kind: 'estimate' | 'frame' } | { kind: 'task' | 'event'; id: string }>();

  const picture = $derived(focus(focusInput()));

  const mood = $derived.by(() => {
    if (picture.mood === 'late') return tn('overview.focus.mood.late', picture.late, { n: formatNumber(picture.late) });
    return t(`overview.focus.mood.${picture.mood}`);
  });
  const week = $derived.by(() => {
    const { weekTotal } = picture;
    if (weekTotal === 0) return QUIET.includes(picture.mood) ? t('overview.focus.quiet') : undefined;
    const key = weekTotal > picture.week.length ? 'overview.focus.first' : 'overview.focus.week';
    return tn(key, weekTotal, { n: formatNumber(weekTotal) });
  });

  /** Geht das Standesamt vor, stehen die Engpässe gleich unter diesem Satz. */
  const urgent = $derived(picture.mood === 'office');

  function keyOf(entry: FocusEntry): string {
    if (entry.kind === 'task') return entry.task.id;
    if (entry.kind === 'event') return entry.event.id;
    return entry.kind === 'payment' ? entry.key : entry.kind;
  }

  function placeOf(task: PlannedTask): Destination | undefined {
    return destinationOf(task.tpl, categoryOf(task.categoryId, store.list('category'))?.tpl);
  }

  /** Wohin die Aufgabe führt: dorthin, wo man sie tut. */
  function go(task: PlannedTask): void {
    const place = placeOf(task);
    if (!place) sheet = { kind: 'task', id: task.id };
    else if ('page' in place) push(place.page);
    else openTab(place.tab);
  }

  function taskText(task: PlannedTask, day: string): string {
    const when = task.soft && day < clock.today ? t('tasks.now') : formatDistance(clock.today, day);
    return [when, task.standing && standingText(task.standing)].filter(Boolean).join(' · ');
  }

  function toggle(task: PlannedTask): void {
    const undo = toggleTask(task);
    if (!task.done) showToast(t('tasks.lantern'), t('common.undo'), undo);
  }

  /** Ohne Posten beginnt das Budget selbst mit der Frage nach der Summe und teilt sie auf. */
  const starts = $derived(budgetSummary().groups.length === 0);

  function askBudget(): void {
    if (starts) openTab('budget');
    else sheet = { kind: 'frame' };
  }

  function stuckText(stuck: Stuck): { title: string; hint: string; onclick: () => void } {
    switch (stuck.kind) {
      case 'deadline':
        return {
          title: t(`overview.focus.deadline.${stuck.problem}`, { date: formatDay(stuck.until) }),
          hint: t('overview.focus.deadlineHint'),
          onclick: () => push('papers'),
        };
      case 'overFrame':
        return {
          title: t('overview.focus.overFrame', { amount: formatRoughMoney(stuck.amount, stuck.currency) }),
          hint: t('overview.focus.overFrameHint'),
          onclick: () => openTab('budget'),
        };
      case 'short':
        return {
          title: t('overview.focus.short', {
            month: formatMonth(stuck.month),
            amount: formatRoughMoney(stuck.amount, stuck.currency),
          }),
          hint: t('overview.focus.shortHint'),
          onclick: () => open('budget', 'forecast'),
        };
      case 'decide': {
        const { category, count } = stuck;
        const vendors = store.list('vendor').filter((vendor) => vendor.categoryId === category.id);
        return {
          title: t('overview.focus.decide', { category: categoryName(category) }),
          hint: tn('vendors.standing.offers', count),
          onclick: () =>
            comparable(vendors, store.list('offer'))
              ? open('vendors', 'vendorCompare', { categoryId: category.id })
              : openTab('vendors'),
        };
      }
      case 'noAmount':
        return {
          title: t('overview.focus.noAmount', { name: stuck.vendor.name }),
          hint: t('overview.focus.noAmountHint'),
          onclick: () => open('vendors', 'vendor', { id: stuck.vendor.id }),
        };
      case 'noDue':
        return {
          title: t('overview.focus.noDue', { title: itemTitle(stuck.item) }),
          hint: t('overview.focus.noDueHint'),
          onclick: () => open('budget', 'budgetItem', { id: stuck.item.id }),
        };
    }
  }
</script>

{#snippet stuckList()}
  {#if picture.stuck.length > 0}
    <List heading={t('overview.focus.stuck')}>
      {#each picture.stuck.slice(0, STUCK_SHOWN) as entry, index (index)}
        {@const { title, hint, onclick } = stuckText(entry)}
        <ListRow {title} subtitle={hint} {onclick}>
          {#snippet leading()}<Medal icon="warn" />{/snippet}
        </ListRow>
      {/each}
    </List>
  {/if}
{/snippet}

<div class="focus">
  <div class="mood">
    <div class="heading">
      <h2 class="type-display">{mood}</h2>
      <Button variant="secondary" small onclick={onadd} aria-label={t('overview.quickAdd')}>
        <Icon name="plus" size={18} />{t('common.add')}
      </Button>
    </div>
    {#if week && !urgent}<p>{week}</p>{/if}
  </div>

  {#if urgent}
    {@render stuckList()}
    {#if week}<p>{week}</p>{/if}
  {/if}

  {#if picture.week.length > 0}
    <List>
      {#each picture.week as entry (keyOf(entry))}
        {#if entry.kind === 'askGuests'}
          <ListRow
            title={t('overview.focus.askGuests')}
            subtitle={t('overview.focus.askGuestsHint')}
            onclick={() => (sheet = { kind: 'estimate' })}
          >
            {#snippet leading()}<Medal icon="guests" />{/snippet}
          </ListRow>
        {:else if entry.kind === 'askBudget'}
          <ListRow title={t('overview.focus.askBudget')} subtitle={t(starts ? 'overview.focus.askBudgetHint' : 'overview.focus.askFrameHint')} onclick={askBudget}>
            {#snippet leading()}<Medal icon="budget" />{/snippet}
          </ListRow>
        {:else if entry.kind === 'payment'}
          {@const late = entry.day < clock.today}
          <ListRow
            title={itemTitle(entry.item)}
            flag={late ? t('budget.due.overdue') : undefined}
            subtitle={[
              entry.rest === undefined ? t('common.rateMissing') : formatMoney(entry.rest, entry.currency),
              obligationNote(entry),
              formatDistance(clock.today, entry.day),
            ]
              .filter(Boolean)
              .join(' · ')}
            chevron={false}
            onclick={() => open('budget', 'budgetItem', { id: entry.item.id })}
          >
            {#snippet leading()}<DayLeaf day={entry.day} {late} />{/snippet}
            {#snippet action()}
              {#if canSettle(entry)}
                <span class="act">
                  <Button small onclick={() => void settle(entry)} aria-label={t('budget.due.payItem', { title: dueName(entry) })}>
                    {t('budget.due.pay')}
                  </Button>
                </span>
              {/if}
            {/snippet}
          </ListRow>
        {:else if entry.kind === 'event'}
          <ListRow
            title={eventTitle(entry.event)}
            subtitle={[formatDistance(clock.today, entry.day), entry.event.start, entry.event.place].filter(Boolean).join(' · ')}
            onclick={() => (sheet = { kind: 'event', id: entry.event.id })}
          >
            {#snippet leading()}<DayLeaf day={entry.day} />{/snippet}
          </ListRow>
        {:else}
          {@const { task, day } = entry}
          {@const late = !task.soft && day < clock.today}
          <ListRow
            title={taskTitle(task)}
            flag={late ? t('tasks.overdue') : undefined}
            subtitle={taskText(task, day)}
            chevron={placeOf(task) !== undefined}
            onclick={() => go(task)}
          >
            {#snippet leading()}
              <!-- Ein vergangener Tag im Kalenderblatt sähe aus wie ein Versäumnis. -->
              {#if task.soft}<Medal icon={placeOf(task)?.icon ?? 'tasks'} />{:else}<DayLeaf {day} {late} />{/if}
            {/snippet}
            {#snippet action()}
              <TaskCheck done={task.done} label={taskTitle(task)} onclick={() => toggle(task)} />
            {/snippet}
          </ListRow>
        {/if}
      {/each}
    </List>
  {/if}

  <PlanRefresh />

  {#if !urgent}{@render stuckList()}{/if}

  {#if picture.next.length > 0}
    <AgendaList entries={picture.next} heading={t('overview.focus.later')} />
  {/if}

  <div class="links">
    <Button variant="plain" small onclick={() => openTab('tasks')}>{t('overview.allTasks')}</Button>
    <Button variant="plain" small onclick={() => push('calendar')}>{t('overview.toCalendar')}</Button>
  </div>
</div>

{#if sheet?.kind === 'estimate'}
  <EstimateSheet onclose={() => (sheet = undefined)} />
{:else if sheet?.kind === 'frame'}
  <FrameSheet onclose={() => (sheet = undefined)} />
{:else if sheet?.kind === 'task'}
  <TaskSheet taskId={sheet.id} onclose={() => (sheet = undefined)} />
{:else if sheet?.kind === 'event'}
  <EventSheet eventId={sheet.id} onclose={() => (sheet = undefined)} />
{/if}

<style>
  .focus {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .heading {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .heading > :global(button) {
    flex: none;
  }

  .mood {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .mood h2 {
    text-wrap: balance;
  }

  .mood p {
    color: var(--c-text-muted);
    text-wrap: balance;
  }

  .act {
    display: flex;
    align-items: center;
    padding-left: 8px;
  }

  .links {
    display: flex;
    gap: 14px;
    margin: -4px 0 0 -8px;
  }
</style>
