// Der Zeitstrahl der offenen Aufgaben: Überfälliges, was jetzt dran ist, dann je Kalendermonat, dazwischen der Hochzeitstag,
// zuletzt alles ohne Frist. Ohne Hochzeitsdatum stehen relative Fristen nach ihrem Abstand beisammen.

import { formatOffset } from '../../lib/i18n/format';
import { isTaskNow, isTaskOverdue, sortTasks, taskDay } from '../../lib/model/selectors';
import type { PlannedTask } from '../../lib/model/task-standing';
import type { Day } from '../../lib/model/types';

export type TimelineGroup = { key: string } & (
  /** `now`: Vorschläge der Vorlage, deren Tag vorbei ist. */
  | { kind: 'overdue' | 'now' | 'none'; tasks: PlannedTask[] }
  /** `distance`: Kalendermonate bis zum Monat der Hochzeit (negativ = davor); undefined ohne Hochzeitsdatum. */
  | { kind: 'month'; month: string; distance: number | undefined; tasks: PlannedTask[] }
  | { kind: 'offset'; offsetDays: number; tasks: PlannedTask[] }
  | { kind: 'wedding'; day: Day }
);

function monthIndex(day: Day): number {
  return Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
}

/** Gruppen in zeitlicher Folge; leere entfallen, der Hochzeitstag steht immer, sobald er feststeht. */
export function timeline(tasks: readonly PlannedTask[], weddingDate: Day | undefined, today: Day): TimelineGroup[] {
  const groups: TimelineGroup[] = [];
  let weddingPending = weddingDate !== undefined;

  function placeWedding(): void {
    if (weddingPending) groups.push({ kind: 'wedding', key: 'wedding', day: weddingDate! });
    weddingPending = false;
  }

  /** Hängt die Aufgabe an die letzte Gruppe, wenn sie dorthin gehört; sonst beginnt eine neue. */
  function add(task: PlannedTask, group: Exclude<TimelineGroup, { kind: 'wedding' }>): void {
    const last = groups.at(-1);
    if (last?.key === group.key && last.kind !== 'wedding') last.tasks.push(task);
    else groups.push(group);
  }

  const { open } = sortTasks(tasks, weddingDate);
  // Beides liegt zeitlich durcheinander; zuerst steht, wofür das Paar selbst einen Tag gesetzt hat.
  const late = open.filter((task) => isTaskOverdue(task, weddingDate, today));
  const now = open.filter((task) => isTaskNow(task, weddingDate, today));
  if (late.length > 0) groups.push({ kind: 'overdue', key: 'overdue', tasks: late });
  if (now.length > 0) groups.push({ kind: 'now', key: 'now', tasks: now });

  for (const task of open) {
    if (late.includes(task) || now.includes(task)) continue;
    const day = taskDay(task, weddingDate);
    if (day) {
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
