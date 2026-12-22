// Aufbau eines Festtags: Tage, freie Strecken, Länge je Dauer und die Stelle der Jetzt-Linie.

import { diffDays, effectiveDay } from '../../lib/model/dates';
import { eventDay, sortEvents, type LiveState } from '../../lib/model/program';
import type { Day, Due, EventRecord, Time, WeddingRecord } from '../../lib/model/types';

const MINUTES_PER_DAY = 1440;
/** Erst längere Pausen stehen als eigene Strecke im Ablauf. */
const GAP_FROM = 90;

export interface ProgramDay {
  /** Kalendertag oder, ohne Hochzeitsdatum, der Abstand. */
  key: string;
  day?: Day;
  /** Abstand zur Hochzeit in Tagen; fehlt bei festem Datum ohne Hochzeitsdatum. */
  offset?: number;
  events: EventRecord[];
}

export function dayKey(on: Due, weddingDate: Day | undefined): string {
  return effectiveDay(on, weddingDate) ?? ('offsetDays' in on ? `offset:${on.offsetDays}` : on.date);
}

/**
 * Die Festtage: wie `groupByDay`, trennt aber auch ohne Hochzeitsdatum die Tage nach ihrem Abstand.
 * Termine fehlen, sonst stünde etwa eine Saalbesichtigung Monate vorher als Festtag da.
 */
export function programDays(events: readonly EventRecord[], wedding: Pick<WeddingRecord, 'date'> | undefined): ProgramDay[] {
  const days: ProgramDay[] = [];
  for (const event of sortEvents(events.filter((entry) => !entry.appointment), wedding)) {
    const key = dayKey(event.on, wedding?.date);
    const last = days.at(-1);
    if (last?.key === key) {
      last.events.push(event);
      continue;
    }
    const day = eventDay(event, wedding);
    const offset = day && wedding?.date ? diffDays(wedding.date, day) : 'offsetDays' in event.on ? event.on.offsetDays : undefined;
    days.push({ key, day, offset, events: [event] });
  }
  return days;
}

export function minutesOf(time: Time): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

/** Dauer in Minuten; ein Ende vor dem Beginn liegt am nächsten Tag. Ohne Beginn oder Ende unbekannt. */
export function durationOf({ start, end }: Pick<EventRecord, 'start' | 'end'>): number | undefined {
  if (!start || !end) return undefined;
  const length = minutesOf(end) - minutesOf(start);
  return length < 0 ? length + MINUTES_PER_DAY : length;
}

/** Zusätzliche Länge des Fadens in Pixeln: Vier Stunden sind deutlich länger als zwanzig Minuten. */
export function tailFor(minutes: number | undefined): number {
  return Math.round(14 + Math.min(minutes ?? 0, 240) * 0.4);
}

export function gapHeight(minutes: number): number {
  return Math.round(48 + Math.min(minutes, 360) * 0.15);
}

export interface Now {
  /** Minuten seit 0 Uhr des gezeigten Tages; nach Mitternacht über 1440. */
  minute: number;
  /** Laufender Punkt und sein vergangener Anteil, aus `liveState`. */
  currentId?: string;
  progress?: number;
}

export type TimelineRow =
  | { kind: 'event'; event: EventRecord; tail: number; state?: 'past' | 'now'; nowAt?: number }
  | { kind: 'gap'; minutes: number; height: number; nowAt?: number }
  /** Jetzt-Linie zwischen zwei Punkten, vor dem ersten oder nach dem letzten. */
  | { kind: 'now' };

/** Die Zeilen eines Tages; `events` sind nach Beginn sortiert. */
export function timeline(events: readonly EventRecord[], now?: Now): TimelineRow[] {
  const rows: TimelineRow[] = [];
  let until: number | undefined;
  let lineOpen = now !== undefined && now.currentId === undefined && events.some((event) => event.start);

  for (const event of events) {
    const duration = durationOf(event);
    const tail = tailFor(duration);
    if (!event.start) {
      rows.push({ kind: 'event', event, tail });
      continue;
    }
    const start = minutesOf(event.start);
    const lineHere = lineOpen && now!.minute < start;
    const free = until === undefined ? 0 : start - until;
    if (free > GAP_FROM) {
      rows.push({
        kind: 'gap',
        minutes: free,
        height: gapHeight(free),
        ...(lineHere && { nowAt: (now!.minute - until!) / free }),
      });
    } else if (lineHere) {
      rows.push({ kind: 'now' });
    }
    if (lineHere) lineOpen = false;

    // Ohne Ende ist offen, wie lange der Punkt dauert: Danach wird keine freie Zeit behauptet.
    until = duration === undefined ? undefined : Math.max(until ?? 0, start + duration);

    if (now?.currentId === event.id) rows.push({ kind: 'event', event, tail, state: 'now', nowAt: now.progress });
    else if (now && start + (duration ?? 0) <= now.minute) rows.push({ kind: 'event', event, tail, state: 'past' });
    else rows.push({ kind: 'event', event, tail });
  }
  if (lineOpen) rows.push({ kind: 'now' });
  return rows;
}

/** Der Tag, an dem gerade etwas läuft oder heute noch etwas kommt; außerhalb der Festtage keiner. */
export function liveDayKey(live: LiveState, weddingDate: Day | undefined, today: Day): string | undefined {
  if (live.current) return dayKey(live.current.on, weddingDate);
  return live.next && effectiveDay(live.next.on, weddingDate) === today ? today : undefined;
}

/** Die Zeilen eines Tages; an einem Festtag mit Jetzt-Linie. */
export function dayRows(shown: ProgramDay, live: LiveState, now: { day: Day; time: Time }): TimelineRow[] {
  const running = shown.events.some((event) => event.id === live.current?.id);
  // Die Jetzt-Linie steht nur am Festtag selbst – oder wenn der Abend über Mitternacht hinaus geht.
  if (!shown.day || (shown.day !== now.day && !running)) return timeline(shown.events);
  return timeline(shown.events, {
    minute: diffDays(shown.day, now.day) * MINUTES_PER_DAY + minutesOf(now.time),
    ...(running && { currentId: live.current!.id, progress: live.progress }),
  });
}

/**
 * Der Ausschnitt für die Startseite: ab dem laufenden oder nächsten Punkt höchstens `max` Punkte.
 * Punkte ohne Uhrzeit stehen am Anfang des Tages und sind nie „vorbei“; mit ihnen beginnt er nicht.
 */
export function upcomingRows(rows: readonly TimelineRow[], max: number): TimelineRow[] {
  const from = rows.findIndex((row) => row.kind === 'event' && row.event.start && row.state !== 'past');
  if (from < 0) return [];
  const out: TimelineRow[] = [];
  let events = 0;
  for (const row of rows.slice(from)) {
    if (events === max) break;
    if (row.kind === 'event') events += 1;
    out.push(row);
  }
  return out;
}
