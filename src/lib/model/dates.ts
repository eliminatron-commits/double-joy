// Kalendertage als Zeichenketten JJJJ-MM-TT, ohne Uhrzeit und Zeitzone.

import type { Day, Due, Time } from './types';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

export function isDay(value: unknown): value is Day {
  if (typeof value !== 'string' || !DAY_RE.test(value)) return false;
  return dayFromUtc(utcFromDay(value)) === value;
}

/** Uhrzeit HH:MM von 00:00 bis 23:59. */
export function isTime(value: unknown): value is Time {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Der Kalendertag des Geräts. */
export function today(now: Date = new Date()): Day {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function utcFromDay(day: Day): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

function dayFromUtc(ms: number): Day {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(day: Day, days: number): Day {
  return dayFromUtc(utcFromDay(day) + days * MS_PER_DAY);
}

/** Derselbe Tag `months` Monate später; fehlt er dort (31.), der letzte des Monats, wie bei einer Frist (§ 188 BGB). */
export function addMonths(day: Day, months: number): Day {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return dayFromUtc(Date.UTC(y, m - 1 + months, Math.min(d, last)));
}

/** Ganze Tage von `from` bis `to` (positiv, wenn `to` später liegt). */
export function diffDays(from: Day, to: Day): number {
  return Math.round((utcFromDay(to) - utcFromDay(from)) / MS_PER_DAY);
}

/** Ein Date-Objekt um 12 Uhr Ortszeit, geeignet für Intl-Formatierung ohne Zeitzonen-Sprung. */
export function dayToLocalDate(day: Day): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
}

export function isRelativeDue(due: Due | undefined): due is { offsetDays: number } {
  return due !== undefined && 'offsetDays' in due;
}

/**
 * Der tatsächliche Tag einer Frist. Relative Fristen brauchen das Hochzeitsdatum;
 * ohne Datum (oder ohne Frist) gibt es keinen Tag.
 */
export function effectiveDay(due: Due | undefined, weddingDate: Day | undefined): Day | undefined {
  if (!due) return undefined;
  if ('date' in due) return due.date;
  return weddingDate ? addDays(weddingDate, due.offsetDays) : undefined;
}

/** Überfällig ist nur, was einen tatsächlichen Tag vor heute hat. */
export function isOverdue(due: Due | undefined, weddingDate: Day | undefined, now: Day): boolean {
  const day = effectiveDay(due, weddingDate);
  return day !== undefined && day < now;
}

/**
 * Sortierschlüssel für Fristen: zuerst alles mit tatsächlichem Tag (aufsteigend), danach relative
 * Fristen ohne Hochzeitsdatum in der Reihenfolge ihres Abstands, zuletzt Einträge ohne Frist.
 */
export function compareDue(
  a: Due | undefined,
  b: Due | undefined,
  weddingDate: Day | undefined,
): number {
  const dayA = effectiveDay(a, weddingDate);
  const dayB = effectiveDay(b, weddingDate);
  if (dayA && dayB) return dayA < dayB ? -1 : dayA > dayB ? 1 : 0;
  if (dayA) return -1;
  if (dayB) return 1;
  const relA = isRelativeDue(a);
  const relB = isRelativeDue(b);
  if (relA && relB) return a.offsetDays - b.offsetDays;
  if (relA) return -1;
  if (relB) return 1;
  return 0;
}
