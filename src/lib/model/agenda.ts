// Alles mit Datum an einer Stelle: für Kalender und Startseite.

import { addDays, diffDays } from './dates';
import type { Headcount } from './headcount';
import { openPayments, type OpenPayment } from './instalments';
import { eventDay, sortEvents } from './program';
import { partySize, sortGuests, sortTasks, taskDay } from './selectors';
import type { PlannedTask } from './task-standing';
import type {
  BudgetItemRecord,
  Day,
  EventRecord,
  GuestRecord,
  PaymentRecord,
  WeddingRecord,
} from './types';

export interface AgendaInput {
  tasks: readonly PlannedTask[];
  events: readonly EventRecord[];
  items: readonly BudgetItemRecord[];
  payments: readonly PaymentRecord[];
  guests: readonly GuestRecord[];
  wedding: WeddingRecord | undefined;
  rate: number | undefined;
  head: Headcount;
  /** Zahlungen nach diesem Tag sind erst geplant; ohne Angabe gelten alle als geleistet. */
  today?: Day;
  includeDone?: boolean;
  /** Für die Namensfolge bei An- und Abreisen. */
  locale?: string;
}

export type AgendaEntry =
  | { kind: 'wedding'; day: Day; wedding: WeddingRecord }
  | { kind: 'event'; day: Day; event: EventRecord }
  | { kind: 'task'; day: Day; task: PlannedTask }
  | ({ kind: 'payment'; day: Day } & OpenPayment)
  | { kind: 'arrival' | 'departure'; day: Day; guests: GuestRecord[]; persons: number };

export type AgendaKind = AgendaEntry['kind'];

const KIND_ORDER: readonly AgendaKind[] = ['wedding', 'event', 'task', 'payment', 'arrival', 'departure'];

function travel(input: AgendaInput, kind: 'arrival' | 'departure'): AgendaEntry[] {
  const byDay = new Map<Day, GuestRecord[]>();
  for (const guest of sortGuests(input.guests, input.locale)) {
    const day = guest[kind];
    if (!day || guest.status === 'no') continue;
    const list = byDay.get(day);
    if (list) list.push(guest);
    else byDay.set(day, [guest]);
  }
  return [...byDay].map(([day, guests]) => ({
    kind,
    day,
    guests,
    persons: guests.reduce((sum, guest) => sum + partySize(guest), 0),
  }));
}

/** Einträge von `from` bis `to` (beide eingeschlossen), nach Tag und darin nach Art. */
export function agenda(input: AgendaInput, from: Day, to: Day): AgendaEntry[] {
  const { wedding } = input;
  const entries: AgendaEntry[] = [];

  if (wedding?.date) entries.push({ kind: 'wedding', day: wedding.date, wedding });

  for (const event of sortEvents(input.events, wedding)) {
    const day = eventDay(event, wedding);
    if (day) entries.push({ kind: 'event', day, event });
  }

  const tasks = sortTasks(input.tasks, wedding?.date);
  for (const task of input.includeDone ? [...tasks.open, ...tasks.done] : tasks.open) {
    const day = taskDay(task, wedding?.date);
    if (day) entries.push({ kind: 'task', day, task });
  }

  const when = { weddingDate: wedding?.date, today: input.today };
  for (const payment of openPayments(input.items, input.payments, input.head, input.rate, when)) {
    entries.push({ ...payment, kind: 'payment', day: payment.dueDate });
  }

  entries.push(...travel(input, 'arrival'), ...travel(input, 'departure'));

  // Stabil sortiert: Innerhalb einer Art bleibt die Reihenfolge von oben.
  return entries
    .filter((entry) => entry.day >= from && entry.day <= to)
    .sort((a, b) => a.day.localeCompare(b.day) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
}

function past(input: AgendaInput, now: Day): AgendaEntry[] {
  return agenda({ ...input, includeDone: false }, '0000-01-01', addDays(now, -1));
}

/** Was vor heute fällig war und noch offen ist: Zahlungen und selbst gesetzte Fristen, älteste zuerst. */
export function overdue(input: AgendaInput, now: Day): AgendaEntry[] {
  return past(input, now).filter((entry) => entry.kind === 'payment' || (entry.kind === 'task' && !entry.task.soft));
}

/** Vorschläge der Vorlage, deren Tag vorbei ist: nicht überfällig, aber jetzt dran. */
export function dueNow(input: AgendaInput, now: Day): AgendaEntry[] {
  return past(input, now).filter((entry) => entry.kind === 'task' && entry.task.soft);
}

/** Ein Montag, von dem aus sich der Wochentag zählen lässt. */
const MONDAY = '2001-01-01';

/** Wochen von Montag bis Sonntag, die den Monat `JJJJ-MM` abdecken, mit Tagen der Nachbarmonate. */
export function monthGrid(month: string): Day[][] {
  const first = `${month}-01`;
  // 31 Tage nach dem Ersten liegt man immer im Folgemonat.
  const nextFirst = `${addDays(first, 31).slice(0, 7)}-01`;
  let day = addDays(first, -(((diffDays(MONDAY, first) % 7) + 7) % 7));
  const weeks: Day[][] = [];
  while (day < nextFirst) {
    const week = Array.from({ length: 7 }, (_, index) => addDays(day, index));
    weeks.push(week);
    day = addDays(day, 7);
  }
  return weeks;
}

/**
 * Einträge je Tag für das Kalenderblatt `JJJJ-MM`, einschließlich der sichtbaren Tage der
 * Nachbarmonate. Tage ohne Einträge fehlen.
 */
export function monthMap(input: AgendaInput, month: string): Map<Day, AgendaEntry[]> {
  const days = monthGrid(month).flat();
  const map = new Map<Day, AgendaEntry[]>();
  for (const entry of agenda(input, days[0]!, days.at(-1)!)) {
    const list = map.get(entry.day);
    if (list) list.push(entry);
    else map.set(entry.day, [entry]);
  }
  return map;
}
