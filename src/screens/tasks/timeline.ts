// Der Zeitstrahl der offenen Aufgaben: Überfälliges, dann je Kalendermonat, dazwischen der Hochzeitstag,
// zuletzt alles ohne Frist. Ohne Hochzeitsdatum stehen relative Fristen nach ihrem Abstand beisammen.

import { formatOffset } from '../../lib/i18n/format';
import { isTaskOverdue, sortTasks, taskDay } from '../../lib/model/selectors';
import type { Day, TaskRecord } from '../../lib/model/types';

export type TimelineGroup = { key: string } & (
  | { kind: 'overdue' | 'none'; tasks: TaskRecord[] }
  /** `distance`: Kalendermonate bis zum Monat der Hochzeit (negativ = davor); undefined ohne Hochzeitsdatum. */
  | { kind: 'month'; month: string; distance: number | undefined; tasks: TaskRecord[] }
  | { kind: 'offset'; offsetDays: number; tasks: TaskRecord[] }
  | { kind: 'wedding'; day: Day }
);

function monthIndex(day: Day): number {
  return Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
}

/** Gruppen in zeitlicher Folge; leere entfallen, der Hochzeitstag steht immer, sobald er feststeht. */
export function timeline(tasks: readonly TaskRecord[], weddingDate: Day | undefined, today: Day): TimelineGroup[] {
  const groups: TimelineGroup[] = [];
  let weddingPending = weddingDate !== undefined;

  function placeWedding(): void {
    if (weddingPending) groups.push({ kind: 'wedding', key: 'wedding', day: weddingDate! });
    weddingPending = false;
  }

  /** Hängt die Aufgabe an die letzte Gruppe, wenn sie dorthin gehört; sonst beginnt eine neue. */
  function add(task: TaskRecord, group: Exclude<TimelineGroup, { kind: 'wedding' }>): void {
    const last = groups.at(-1);
    if (last?.key === group.key && last.kind !== 'wedding') last.tasks.push(task);
    else groups.push(group);
  }

  for (const task of sortTasks(tasks, weddingDate).open) {
    const day = taskDay(task, weddingDate);
    if (isTaskOverdue(task, weddingDate, today)) {
      add(task, { kind: 'overdue', key: 'overdue', tasks: [task] });
    } else if (day) {
      const after = weddingDate !== undefined && day >= weddingDate;
      if (after) placeWedding();
      const month = day.slice(0, 7);
      add(task, {
        kind: 'month',
        // Der Hochzeitstag teilt seinen Monat: Beide Teile brauchen einen eigenen Schlüssel.
        key: after ? `${month}:after` : month,
        month,
        distance: weddingDate ? monthIndex(day) - monthIndex(weddingDate) : undefined,
        tasks: [task],
      });
    } else if (task.due && 'offsetDays' in task.due) {
      const { offsetDays } = task.due;
      // Abstände, die gleich heißen („ca. 18 Monate“), gehören unter eine Überschrift.
      add(task, { kind: 'offset', key: formatOffset(offsetDays), offsetDays, tasks: [task] });
    } else {
      placeWedding();
      add(task, { kind: 'none', key: 'none', tasks: [task] });
    }
  }
  placeWedding();
  return groups;
}
