// Kalenderdatei nach RFC 5545 für Programmpunkte, offene Aufgaben und offene Zahlungen. Die Titel
// kommen von außen; so bleibt die Aufbereitung ohne Speicher und Sprachzustand prüfbar.

import { addDays, effectiveDay, today } from '../model/dates';
import type { OpenPayment } from '../model/instalments';
import type { Day, EventRecord, TaskRecord, Time, WeddingRecord } from '../model/types';

export interface IcsTexts {
  eventTitle: (event: EventRecord) => string;
  taskTitle: (task: TaskRecord) => string;
  paymentTitle: (payment: OpenPayment) => string;
  /** Titel des Hochzeitstags; ohne ihn kommt der Tag nicht als eigener Eintrag mit. */
  weddingTitle?: string;
}

export interface IcsInput {
  events: readonly EventRecord[];
  tasks: readonly TaskRecord[];
  /** Offene Beträge mit Tag; jede Rate ist ein eigener Eintrag. */
  payments: readonly OpenPayment[];
  wedding: Pick<WeddingRecord, 'date'> | undefined;
  texts: IcsTexts;
  now: Date;
}

/**
 * Uhrzeiten des Festprogramms gelten am Ort des Fests, nicht dort, wo das iPhone gerade ist. Termine
 * liegen Monate davor, oft in Deutschland: Sie bekommen keine Zone und gelten dort, wo man dann ist.
 */
const ZONE = 'Asia/Ho_Chi_Minh';

// Vietnam kennt keine Sommerzeit: ein einziger, gleichbleibender Abschnitt genügt.
const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${ZONE}`,
  'BEGIN:STANDARD',
  'DTSTART:19700101T000000',
  'TZOFFSETFROM:+0700',
  'TZOFFSETTO:+0700',
  'TZNAME:+07',
  'END:STANDARD',
  'END:VTIMEZONE',
];

// Abstände zum Beginn. Ganztägige Einträge beginnen um 0 Uhr, die Erinnerung soll aber um 9 Uhr kommen.
const ALARM = {
  event: '-PT1H',
  /** 9 Uhr am Vortag. */
  task: '-PT15H',
  /** 9 Uhr drei Tage vorher. */
  payment: '-P2DT15H',
} as const;

const MAX_OCTETS = 75;

function escapeText(text: string): string {
  return (
    text
      .replace(/\r\n|[\r\n\v\f\u2028\u2029]/g, '\n')
      // RFC 5545 erlaubt in Texten außer Tab keine Steuerzeichen; sie kommen mit eingefügtem Text herein.
      .replace(/[\x00-\x08\x0e-\x1f\x7f]/g, '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n')
  );
}

/** Faltet nach Oktetten, aber nur zwischen ganzen Zeichen: Sonst zerfiele vietnamesischer Text. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let out = '';
  let octets = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (octets + size > MAX_OCTETS) {
      out += '\r\n ';
      // Das Leerzeichen der Folgezeile zählt mit.
      octets = 1;
    }
    out += char;
    octets += size;
  }
  return out;
}

const dateValue = (day: Day): string => day.replaceAll('-', '');
const localValue = (day: Day, time: Time): string => `${dateValue(day)}T${time.replace(':', '')}00`;
const utcValue = (date: Date): string => `${date.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;

function allDay(day: Day): string[] {
  // DTEND ist bei ganzen Tagen der erste Tag danach.
  return [`DTSTART;VALUE=DATE:${dateValue(day)}`, `DTEND;VALUE=DATE:${dateValue(addDays(day, 1))}`];
}

function timed(day: Day, start: Time, end: Time | undefined, zone: string | undefined): string[] {
  const param = zone ? `;TZID=${zone}` : '';
  const lines = [`DTSTART${param}:${localValue(day, start)}`];
  // Ein Ende gleich dem Beginn ist nach RFC 5545 unzulässig; ein früheres liegt nach Mitternacht.
  if (end !== undefined && end !== start) {
    lines.push(`DTEND${param}:${localValue(end < start ? addDays(day, 1) : day, end)}`);
  }
  return lines;
}

interface Entry {
  id: string;
  title: string;
  when: string[];
  description: string;
  place?: string;
  alarm?: string;
}

function vevent(entry: Entry, stamp: string): string[] {
  const summary = escapeText(entry.title);
  const lines = ['BEGIN:VEVENT', `UID:${entry.id}@double-joy`, `DTSTAMP:${stamp}`, ...entry.when, `SUMMARY:${summary}`];
  if (entry.place) lines.push(`LOCATION:${escapeText(entry.place)}`);
  if (entry.description) lines.push(`DESCRIPTION:${escapeText(entry.description)}`);
  if (entry.alarm) {
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${summary}`, `TRIGGER:${entry.alarm}`, 'END:VALARM');
  }
  lines.push('END:VEVENT');
  return lines;
}

export function createIcs({ events, tasks, payments, wedding, texts, now }: IcsInput): string {
  const entries: Entry[] = [];
  let needsZone = false;

  if (wedding?.date && texts.weddingTitle) {
    entries.push({ id: 'wedding', title: texts.weddingTitle, when: allDay(wedding.date), description: '' });
  }

  for (const event of events) {
    const day = effectiveDay(event.on, wedding?.date);
    if (!day) continue;
    const { start } = event;
    const zone = event.appointment ? undefined : ZONE;
    if (start && zone) needsZone = true;
    entries.push({
      id: event.id,
      title: texts.eventTitle(event),
      when: start ? timed(day, start, event.end, zone) : allDay(day),
      place: event.place.trim(),
      description: [event.dress.trim(), event.note.trim()].filter(Boolean).join('\n'),
      // „Eine Stunde vorher“ hieße bei ganzen Tagen 23 Uhr am Vorabend.
      alarm: start ? ALARM.event : undefined,
    });
  }

  for (const task of tasks) {
    const day = effectiveDay(task.due, wedding?.date);
    if (task.done || !day) continue;
    entries.push({
      id: task.id,
      title: texts.taskTitle(task),
      when: allDay(day),
      description: task.note.trim(),
      alarm: ALARM.task,
    });
  }

  for (const payment of payments) {
    entries.push({
      id: payment.key,
      title: texts.paymentTitle(payment),
      when: allDay(payment.dueDate),
      description: payment.item.note.trim(),
      alarm: ALARM.payment,
    });
  }

  const stamp = utcValue(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//double-joy//kalender//DE',
    'CALSCALE:GREGORIAN',
    ...(needsZone ? VTIMEZONE : []),
    ...entries.flatMap((entry) => vevent(entry, stamp)),
    'END:VCALENDAR',
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join('');
}

export function icsFile(input: IcsInput): File {
  return new File([createIcs(input)], `double-joy-${today(input.now)}.ics`, { type: 'text/calendar' });
}
