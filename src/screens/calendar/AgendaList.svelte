<script lang="ts">
  // Einträge mit Datum als Liste: links das Kalenderblatt, rechts Haken, Betrag oder Personenzahl.
  import { clock } from '../../lib/clock.svelte';
  import { eventTitle, itemTitle, taskTitle, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { dayParts, formatDistance, formatMoney } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import type { AgendaEntry } from '../../lib/model/agenda';
  import { isTaskOverdue } from '../../lib/model/selectors';
  import type { TaskRecord } from '../../lib/model/types';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { open, push } from '../../lib/ui/nav.svelte';
  import TaskCheck from '../../lib/ui/TaskCheck.svelte';
  import { showToast } from '../../lib/ui/toast.svelte';
  import EventSheet from '../program/EventSheet.svelte';
  import TaskSheet from '../tasks/TaskSheet.svelte';

  interface Props {
    entries: readonly AgendaEntry[];
    heading?: string;
    large?: boolean;
    /** Ohne Kalenderblatt, wenn alle Einträge am selben, schon genannten Tag liegen. */
    sameDay?: boolean;
  }

  let { entries, heading, large = false, sameDay = false }: Props = $props();

  let taskId = $state<string>();
  let appointmentId = $state<string>();

  function key(entry: AgendaEntry): string {
    switch (entry.kind) {
      case 'task':
        return entry.task.id;
      case 'event':
        return entry.event.id;
      case 'payment':
        return entry.item.id;
      default:
        return `${entry.kind}:${entry.day}`;
    }
  }

  function title(entry: AgendaEntry): string {
    switch (entry.kind) {
      case 'wedding':
        return t('calendar.kinds.wedding');
      case 'event':
        return eventTitle(entry.event);
      case 'task':
        return taskTitle(entry.task);
      case 'payment':
        return itemTitle(entry.item);
      default:
        return t(`calendar.kinds.${entry.kind}`);
    }
  }

  function subtitle(entry: AgendaEntry): string {
    const when = sameDay ? '' : formatDistance(clock.today, entry.day);
    const detail =
      entry.kind === 'event'
        ? [entry.event.start, entry.event.place].filter(Boolean).join(' · ')
        : entry.kind === 'payment'
          ? t('calendar.kinds.payment')
          : entry.kind === 'arrival' || entry.kind === 'departure'
            ? entry.guests.map((guest) => guest.name).join(', ')
            : '';
    return [when, detail].filter(Boolean).join(' · ');
  }

  function show(entry: AgendaEntry): void {
    switch (entry.kind) {
      case 'task':
        taskId = entry.task.id;
        break;
      case 'payment':
        open('budget', 'budgetItem', { id: entry.item.id });
        break;
      case 'arrival':
      case 'departure':
        push('travel');
        break;
      case 'event':
        // Ein Termin mit Dienstleistern gehört nicht zum Festprogramm und öffnet sich deshalb hier.
        if (entry.event.appointment) appointmentId = entry.event.id;
        else push('program', { day: entry.day });
        break;
      default:
        push('program');
    }
  }

  /** Was am Tag vorbei und noch offen ist; `openPayments` nennt nur Offenes. */
  function lateLabel(entry: AgendaEntry): string | undefined {
    if (entry.kind === 'task' && isTaskOverdue(entry.task, weddingDate(), clock.today)) return t('tasks.overdue');
    if (entry.kind === 'payment' && entry.day < clock.today) return t('budget.due.overdue');
    return undefined;
  }

  function toggle(task: TaskRecord): void {
    const done = !task.done;
    void store.update('task', task.id, { done });
    if (done) {
      showToast(t('tasks.lantern'), t('common.undo'), () => void store.update('task', task.id, { done: false }));
    }
  }
</script>

<List {heading} {large}>
  {#each entries as entry, index (key(entry))}
    {@const parts = dayParts(entry.day)}
    {@const late = lateLabel(entry)}
    {#snippet check()}
      {#if entry.kind === 'task'}
        <TaskCheck done={entry.task.done} label={taskTitle(entry.task)} onclick={() => toggle(entry.task)} />
      {/if}
    {/snippet}
    {#snippet leaf()}
      <span class="leaf" class:late={!!late} class:repeat={index > 0 && entries[index - 1]?.day === entry.day}>
        <span class="day type-display">{parts.day}</span>
        <span class="month">{parts.month}</span>
      </span>
    {/snippet}
    <ListRow
      title={title(entry)}
      subtitle={subtitle(entry)}
      flag={late}
      muted={entry.kind === 'task' && entry.task.done}
      chevron={entry.kind !== 'task'}
      onclick={() => show(entry)}
      leading={sameDay ? undefined : leaf}
      action={entry.kind === 'task' ? check : undefined}
    >
      {#snippet trailing()}
        {#if entry.kind === 'payment' && entry.rest !== undefined}
          <span class="amount">{formatMoney(entry.rest, entry.currency)}</span>
        {:else if entry.kind === 'arrival' || entry.kind === 'departure'}
          {tn('calendar.persons', entry.persons)}
        {/if}
      {/snippet}
    </ListRow>
  {/each}
</List>

{#if taskId}
  <TaskSheet {taskId} onclose={() => (taskId = undefined)} />
{/if}
{#if appointmentId}
  <EventSheet eventId={appointmentId} onclose={() => (appointmentId = undefined)} />
{/if}

<style>
  .leaf {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 40px;
    color: var(--c-text);
    line-height: 1;
  }

  .leaf.late {
    color: var(--c-danger);
  }

  /* Mehrere Einträge am selben Tag: Das Blatt steht nur einmal, der Tag bleibt für Hilfstechnik lesbar. */
  .leaf.repeat {
    opacity: 0;
  }

  .day {
    font-size: 1.75rem;
    line-height: 1;
  }

  .month {
    white-space: nowrap;
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .amount {
    font-weight: 600;
    color: var(--c-text);
    font-variant-numeric: tabular-nums;
  }
</style>
