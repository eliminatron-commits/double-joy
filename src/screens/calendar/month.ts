// Rechnung hinter dem Monatsblatt: Monatswechsel und was in einer Zelle steht.

import { checkDay, type BirthDays } from '../../lib/lunar/day-check';
import type { LunarDate } from '../../lib/lunar/lunar';
import { monthGrid, type AgendaEntry, type AgendaKind } from '../../lib/model/agenda';
import type { Day } from '../../lib/model/types';

/** Farbgruppen der Punkte; An- und Abreise teilen sich eine. Der Hochzeitstag trägt ein eigenes Zeichen. */
export const MARKS = ['event', 'task', 'payment', 'travel'] as const;
export type Mark = (typeof MARKS)[number];

const MARK_OF: Record<AgendaKind, Mark | undefined> = {
  wedding: undefined,
  event: 'event',
  task: 'task',
  payment: 'payment',
  arrival: 'travel',
  departure: 'travel',
};

const MAX_MARKS = 3;

export interface MonthCell {
  day: Day;
  /** Falsch für die sichtbaren Tage der Nachbarmonate. */
  inMonth: boolean;
  lunar: LunarDate;
  /** Mùng 1 (Neumond) oder Rằm (Monatsmitte, Vollmond). */
  moonDay: boolean;
  good: boolean;
  /** Je Art ein Punkt, höchstens drei. */
  marks: Mark[];
  entries: number;
}

export function monthOf(day: Day): string {
  return day.slice(0, 7);
}

/** Der Monat `delta` Monate nach `month` (beide `JJJJ-MM`). */
export function shiftMonth(month: string, delta: number): string {
  const [year, index] = month.split('-').map(Number) as [number, number];
  const months = year * 12 + index - 1 + delta;
  return `${String(Math.floor(months / 12)).padStart(4, '0')}-${String((months % 12) + 1).padStart(2, '0')}`;
}

/** Welcher Tag nach dem Blättern gewählt ist: heute, wenn er im Monat liegt, sonst der Erste. */
export function dayInMonth(month: string, today: Day): Day {
  return monthOf(today) === month ? today : `${month}-01`;
}

export function monthCells(
  month: string,
  entries: ReadonlyMap<Day, readonly AgendaEntry[]>,
  births: BirthDays,
): MonthCell[] {
  return monthGrid(month)
    .flat()
    .map((day) => {
      const { lunar, rating } = checkDay(day, births);
      const own = entries.get(day) ?? [];
      const kinds = new Set(own.map((entry) => MARK_OF[entry.kind]));
      return {
        day,
        inMonth: monthOf(day) === month,
        lunar,
        moonDay: lunar.day === 1 || lunar.day === 15,
        good: rating === 'good',
        marks: MARKS.filter((mark) => kinds.has(mark)).slice(0, MAX_MARKS),
        entries: own.length,
      };
    });
}

/** Ab wann gute Tage gesucht werden: im gezeigten Monat, aber nie in der Vergangenheit. */
export function searchStart(month: string, today: Day): Day {
  const first = `${month}-01`;
  return first > today ? first : today;
}
