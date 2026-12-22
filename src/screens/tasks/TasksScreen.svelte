<script lang="ts">
  import lantern from '../../assets/lack/laterne.webp';
  import { SvelteSet } from 'svelte/reactivity';
  import { clock } from '../../lib/clock.svelte';
  import { categories, categoryName, plannedTasks, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatMonth, formatNumber, formatOffset } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { countTasks, sortTasks, taskDay } from '../../lib/model/selectors';
  import type { PlannedTask } from '../../lib/model/task-standing';
  import TemplateOffer from '../../lib/template/TemplateOffer.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import EmptyStage from '../../lib/ui/EmptyStage.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import { showToast } from '../../lib/ui/toast.svelte';
  import Chip from '../../lib/ui/Chip.svelte';
  import LanternChain from './LanternChain.svelte';
  import PlanRefresh from './PlanRefresh.svelte';
  import TaskRow from './TaskRow.svelte';
  import TaskSheet from './TaskSheet.svelte';
  import { timeline, type TimelineGroup } from './timeline';
  import { toggleTask } from './toggle';
  import WeddingBand from './WeddingBand.svelte';

  /** So lange bleibt eine abgehakte Aufgabe stehen, damit man ihre Laterne angehen sieht. */
  const HOLD_MS = 600;

  /** undefined = Formular zu; { id: undefined } = neue Aufgabe. */
  let sheet = $state<{ id: string | undefined } | undefined>();
  /** Gewählte Kategorie; undefined = alle. */
  let filter = $state<string>();
  let showDone = $state(false);
  /** Schon als erledigt gespeichert, steht aber noch im Zeitstrahl. */
  const held = new SvelteSet<string>();

  const all = $derived(plannedTasks());
  /** Leer, und auch die Vorlage steht nicht mehr zur Wahl: Das Bild füllt die Seite. */
  const bare = $derived(all.length === 0 && Boolean(store.meta.onboarded));
  const counts = $derived(countTasks(all, weddingDate(), clock.today));

  // Die gewählte Kategorie bleibt stehen, auch wenn ihre letzte offene Aufgabe gerade abgehakt wurde.
  const chips = $derived(
    categories()
      .map((category) => ({
        category,
        open: all.filter((task) => !task.done && task.categoryId === category.id).length,
      }))
      .filter(({ category, open }) => open > 0 || category.id === filter),
  );
  const active = $derived(chips.some(({ category }) => category.id === filter) ? filter : undefined);
  const visible = $derived(active ? all.filter((task) => task.categoryId === active) : all);

  const groups = $derived(
    timeline(
      visible.map((task) => (held.has(task.id) ? { ...task, done: false } : task)),
      weddingDate(),
      clock.today,
    ),
  );
  const nothingOpen = $derived(groups.every((group) => group.kind === 'wedding'));
  const doneTasks = $derived(sortTasks(visible, weddingDate()).done.filter((task) => !held.has(task.id)));

  function heading(group: Exclude<TimelineGroup, { kind: 'wedding' }>): string {
    switch (group.kind) {
      case 'overdue':
        return t('tasks.overdueHeading');
      case 'now':
        return t('tasks.nowHeading');
      case 'month':
        return formatMonth(group.month);
      case 'offset':
        return formatOffset(group.offsetDays);
      default:
        return t('common.noDue');
    }
  }

  /** Abstand des Monats zur Hochzeit, z. B. „14 Monate vorher“. */
  function monthDistance(months: number): string {
    if (months === 0) return t('tasks.weddingMonth');
    return tn(months < 0 ? 'tasks.monthsBefore' : 'tasks.monthsAfter', Math.abs(months));
  }

  /** Steht die Aufgabe am selben Tag wie die davor? */
  function repeats(tasks: readonly PlannedTask[], index: number): boolean {
    const day = taskDay(tasks[index]!, weddingDate());
    return index > 0 && day !== undefined && day === taskDay(tasks[index - 1]!, weddingDate());
  }

  function toggle(shown: PlannedTask, row: HTMLElement): void {
    // Eine gehaltene steht hier noch als offen, ist aber schon erledigt: Es gilt der Stand von jetzt.
    const task = all.find(({ id }) => id === shown.id) ?? shown;
    if (task.done) {
      held.delete(task.id);
      toggleTask(task);
      return;
    }
    if (typeof row.animate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      held.add(task.id);
      setTimeout(() => void release(task.id, row), HOLD_MS);
    }
    const undo = toggleTask(task);
    showToast(t('tasks.lantern'), t('common.undo'), () => {
      held.delete(task.id);
      undo();
    });
  }

  /** Die Zeile schließt sich, erst dann wandert die Aufgabe zu den erledigten. */
  async function release(id: string, row: HTMLElement): Promise<void> {
    if (!held.has(id)) return;
    const height = `${row.offsetHeight}px`;
    await row.animate(
      [
        { height, minHeight: 0, overflow: 'hidden' },
        { height: 0, minHeight: 0, overflow: 'hidden', opacity: 0 },
      ],
      { duration: 240, easing: 'ease-in-out' },
    ).finished;
    held.delete(id);
  }
</script>

{#snippet hero()}
  <LanternChain done={counts.done} total={all.length} />
  <div class="standing">
    <p class="open">
      <span class="number type-display">{formatNumber(counts.open)}</span>
      {t('tasks.open')}
    </p>
    <p class="progress">
      {t('tasks.progress', { done: formatNumber(counts.done), all: formatNumber(all.length) })}
    </p>
  </div>
  {#if counts.overdue > 0}<p>{tn('tasks.overdueCount', counts.overdue)}</p>{/if}
{/snippet}

{#snippet emptyHero()}
  <LanternChain done={0} total={0} />
  <EmptyStage title={t('tasks.emptyTitle')} text={t('tasks.emptyText')} hills={bare}>
    {#snippet art()}<img class="lantern" src={lantern} alt="" width="120" height="150" />{/snippet}
    <Button variant="primary" onclick={() => (sheet = { id: undefined })}>{t('common.add')}</Button>
  </EmptyStage>
{/snippet}

<Screen title={t('common.tabs.tasks')} hero={all.length > 0 ? hero : emptyHero} full={bare}>
  {#snippet actions()}
    <button class="icon-button" type="button" aria-label={t('tasks.add')} onclick={() => (sheet = { id: undefined })}>
      <Icon name="plus" />
    </button>
  {/snippet}

  {#if all.length === 0}
    <TemplateOffer />
  {:else}
    {#if chips.length > 0}
      <div class="filter" role="group" aria-label={t('tasks.filter')}>
        <Chip pressed={!active} onclick={() => (filter = undefined)}>{t('common.all')}</Chip>
        {#each chips as { category, open } (category.id)}
          <Chip pressed={active === category.id} onclick={() => (filter = category.id)}>
            <CategoryMark {category} size={28} />
            <span>{categoryName(category)}</span>
            <span class="count">{formatNumber(open)}</span>
          </Chip>
        {/each}
      </div>
    {/if}

    <PlanRefresh />
    {#if nothingOpen}<p>{t('tasks.allDone')}</p>{/if}

    <div class="timeline">
      {#each groups as group, index (group.key)}
        {#if group.kind === 'wedding'}
          <div class="wedding" class:first={index === 0}><WeddingBand day={group.day} /></div>
        {:else}
          {@const thread = group.kind !== 'none'}
          <div class="head" class:first={index === 0} class:thread>
            <h2 class="type-display">{heading(group)}</h2>
            {#if group.kind === 'month' && group.distance !== undefined}
              <p class="distance">{monthDistance(group.distance)}</p>
            {/if}
          </div>
          <List>
            {#each group.tasks as task, position (task.id)}
              <TaskRow
                {task}
                {thread}
                done={held.has(task.id)}
                late={group.kind === 'overdue'}
                weekday={group.kind === 'month'}
                repeat={repeats(group.tasks, position)}
                onopen={() => (sheet = { id: task.id })}
                ontoggle={(row) => toggle(task, row)}
              />
            {/each}
          </List>
        {/if}
      {/each}
    </div>

    {#if doneTasks.length > 0}
      <div class="finished">
        <Button block aria-expanded={showDone} onclick={() => (showDone = !showDone)}>
          {showDone ? t('tasks.hideDone') : tn('tasks.showDone', doneTasks.length)}
        </Button>
        {#if showDone}
          <List>
            {#each doneTasks as task (task.id)}
              <TaskRow
                {task}
                done
                onopen={() => (sheet = { id: task.id })}
                ontoggle={(row) => toggle(task, row)}
              />
            {/each}
          </List>
        {/if}
      </div>
    {/if}
  {/if}
</Screen>

{#if sheet}
  {#key sheet.id}
    <TaskSheet taskId={sheet.id} onclose={() => (sheet = undefined)} />
  {/key}
{/if}

<style>
  .standing {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    column-gap: 20px;
  }

  .number {
    margin-right: 6px;
    font-size: 4.5rem;
    line-height: 1;
    color: var(--c-gilt);
  }

  .progress {
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  /* Läuft bis an beide Bildschirmkanten; der erste Chip steht trotzdem auf der Textkante. */
  .filter {
    display: flex;
    gap: 8px;
    margin-inline: calc(-1 * var(--bleed-left)) calc(-1 * var(--bleed-right));
    padding: 4px var(--bleed-right) 4px var(--bleed-left);
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }

  .filter::-webkit-scrollbar {
    display: none;
  }

  .count {
    font-variant-numeric: tabular-nums;
    opacity: 0.8;
  }

  /* Die Monate hängen an einer goldenen Linie; sie läuft durch die Spalte der Kalenderblätter. */
  .head {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 10px;
    padding: 30px 0 12px;
  }

  .head.first {
    padding-top: 4px;
  }

  .head.thread {
    padding-left: 52px;
  }

  .head.thread::before,
  .wedding:not(.first)::before {
    content: '';
    position: absolute;
    top: 0;
    left: 19.25px;
    width: 1.5px;
    height: 100%;
    background: var(--c-gold);
  }

  /* Der Zeitstrahl beginnt am ersten Knoten. */
  .head.first.thread::before {
    top: 18px;
    height: calc(100% - 18px);
  }

  .head.thread::after {
    content: '';
    position: absolute;
    top: 40px;
    left: 14px;
    width: 12px;
    height: 12px;
    border: 2px solid var(--c-gold);
    border-radius: 50%;
    background: var(--c-bg);
  }

  .head.first.thread::after {
    top: 14px;
  }

  /* „tháng 1 năm 2027“ und „ca. 6 Monate …“ stehen hier als Überschrift. */
  h2::first-letter {
    text-transform: uppercase;
  }

  .distance {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .wedding {
    position: relative;
  }

  .wedding:not(.first) {
    padding-top: 28px;
  }

  .wedding:not(.first)::before {
    height: 28px;
  }

  .finished {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    margin-top: 12px;
  }
</style>
