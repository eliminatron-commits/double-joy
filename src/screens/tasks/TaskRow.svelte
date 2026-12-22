<script lang="ts">
  import { categoryName, taskTitle, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { dayParts } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { taskDay } from '../../lib/model/selectors';
  import type { PlannedTask } from '../../lib/model/task-standing';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import TaskCheck from '../../lib/ui/TaskCheck.svelte';
  import { standingText } from './standing-text';

  interface Props {
    task: PlannedTask;
    /** Laterne an; eine eben abgehakte Aufgabe steht so noch kurz im Zeitstrahl. */
    done: boolean;
    late?: boolean;
    /** Unter einer Monatsüberschrift nennt das Blatt den Wochentag statt noch einmal den Monat. */
    weekday?: boolean;
    /** Derselbe Tag wie in der Zeile darüber. */
    repeat?: boolean;
    /** Die Linie des Zeitstrahls läuft durch die Zeile. */
    thread?: boolean;
    onopen: () => void;
    ontoggle: (row: HTMLElement) => void;
  }

  let { task, done, late = false, weekday = false, repeat = false, thread = false, onopen, ontoggle }: Props = $props();

  let anchor = $state<HTMLElement>();

  const category = $derived(store.get('category', task.categoryId));
  /** Der Grund, warum die Aufgabe erledigt ist oder was noch fehlt; er gehört zur Aufgabe, nicht zur Kategorie. */
  const subtitle = $derived(
    [task.standing && standingText(task.standing), category && categoryName(category)].filter(Boolean).join(' · '),
  );
  const day = $derived(taskDay(task, weddingDate()));
  const parts = $derived(day ? dayParts(day) : undefined);
</script>

<ListRow
  title={taskTitle(task)}
  subtitle={subtitle || undefined}
  flag={late ? t('tasks.overdue') : undefined}
  muted={task.done}
  chevron={false}
  onclick={onopen}
>
  {#snippet leading()}
    {#if thread}<span class="thread" class:through={repeat}></span>{/if}
    <span class="anchor" bind:this={anchor}>
      {#if parts}
        <span class="leaf" class:late class:done={task.done} class:repeat>
          <span class="day type-display">{parts.day}</span>
          <span class="unit">{weekday ? parts.weekday : parts.month}</span>
        </span>
      {:else}
        <CategoryMark {category} />
      {/if}
    </span>
  {/snippet}
  {#snippet action()}
    <TaskCheck {done} label={taskTitle(task)} onclick={() => ontoggle(anchor!.closest('li')!)} />
  {/snippet}
</ListRow>

<style>
  .anchor {
    display: flex;
  }

  .leaf {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 40px;
    /* Rot bleibt dem Überfälligen: Wären alle Zahlen rot, fiele die eine nicht auf. */
    color: var(--c-text);
    line-height: 1;
  }

  .leaf.late {
    color: var(--c-danger);
  }

  .leaf.done {
    color: var(--c-text-muted);
  }

  /* Mehrere Aufgaben am selben Tag: Das Blatt steht nur einmal, der Tag bleibt für Hilfstechnik lesbar. */
  .leaf.repeat {
    opacity: 0;
  }

  .day {
    font-size: 1.75rem;
    line-height: 1;
  }

  .unit {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
    white-space: nowrap;
  }

  /* Bezugsrahmen ist die Zeile (ListRow): Die Linie läuft über ihre ganze Höhe und spart das Blatt aus. */
  .thread {
    position: absolute;
    top: -1px;
    bottom: -1px;
    left: calc(var(--bleed-left) + 19.25px);
    width: 1.5px;
    background: linear-gradient(
      var(--c-gold) calc(50% - 25px),
      transparent 0 calc(50% + 25px),
      var(--c-gold) 0
    );
  }

  .thread.through {
    background: var(--c-gold);
  }

  .thread.through::after {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--c-gold);
    transform: translate(-50%, -50%);
  }
</style>
