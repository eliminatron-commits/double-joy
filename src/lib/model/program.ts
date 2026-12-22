// Ablauf der Festtage: Reihenfolge, Gruppen je Tag und „läuft gerade / kommt als Nächstes“.

import { compareDue, diffDays, effectiveDay } from './dates';
import type { Day, EventRecord, Time, WeddingRecord } from './types';

type Wedding = Pick<WeddingRecord, 'date'> | undefined;

/** Längste angenommene Dauer eines Punkts ohne Ende. */
const OPEN_END_MINUTES = 120;
const MINUTES_PER_DAY = 1440;

export function eventDay(event: EventRecord, wedding: Wedding): Day | undefined {
  return effectiveDay(event.on, wedding?.date);
}

/**
 * Nach Tag, dann Beginn; ohne Uhrzeit steht am Anfang des Tages. Ohne Tag (Abstand ohne
 * Hochzeitsdatum) zuletzt, untereinander nach Abstand.
 */
export function sortEvents(events: readonly EventRecord[], wedding: Wedding): EventRecord[] {
  return [...events].sort(
    (a, b) =>
      compareDue(a.on, b.on, wedding?.date) ||
      (a.start ?? '').localeCompare(b.start ?? '') ||
      a.id.localeCompare(b.id),
  );
}

export interface EventDayGroup {
  /** undefined = ohne Tag. */
  day: Day | undefined;
  events: EventRecord[];
}

export function groupByDay(events: readonly EventRecord[], wedding: Wedding): EventDayGroup[] {
  const groups: EventDayGroup[] = [];
  for (const event of sortEvents(events, wedding)) {
    const day = eventDay(event, wedding);
    const last = groups.at(-1);
    if (last && last.day === day) last.events.push(event);
    else groups.push({ day, events: [event] });
  }
  return groups;
}

export interface LiveState {
  current?: EventRecord;
  next?: EventRecord;
  minutesToNext?: number;
  /** Anteil des laufenden Punkts, der vorbei ist (0 bis unter 1). */
  progress?: number;
}

function minutesOf(time: Time): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

/** Nur Punkte mit Tag und Beginn nehmen teil. Überlappen sich Punkte, läuft der zuletzt begonnene. */
export function liveState(
  events: readonly EventRecord[],
  wedding: Wedding,
  nowDay: Day,
  nowTime: Time,
): LiveState {
  // Alle Zeiten als Minuten ab heute 00:00; so zählt auch ein Punkt von gestern Abend.
  const now = minutesOf(nowTime);
  const timed = sortEvents(events, wedding).flatMap((event) => {
    const day = eventDay(event, wedding);
    // Ein Termin gehört nicht zum Fest und soll dort nie als „läuft gerade“ erscheinen.
    if (!day || !event.start || event.appointment) return [];
    return [{ event, start: diffDays(nowDay, day) * MINUTES_PER_DAY + minutesOf(event.start) }];
  });

  let current: { event: EventRecord; start: number; end: number } | undefined;
  for (const { event, start } of timed) {
    if (start > now) continue;
    let end: number;
    if (event.end) {
      const length = minutesOf(event.end) - minutesOf(event.start!);
      end = start + (length < 0 ? length + MINUTES_PER_DAY : length);
    } else {
      const following = timed.find((other) => other.start > start);
      end = Math.min(following?.start ?? Infinity, start + OPEN_END_MINUTES);
    }
    if (now >= end) continue;
    if (!current || start > current.start || end < current.end) current = { event, start, end };
  }

  const next = timed.find((entry) => entry.start > now);
  return {
    ...(current && {
      current: current.event,
      progress: (now - current.start) / (current.end - current.start),
    }),
    ...(next && { next: next.event, minutesToNext: next.start - now }),
  };
}
