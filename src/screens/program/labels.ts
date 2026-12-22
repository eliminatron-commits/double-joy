import { formatDay, formatDayHeading } from '../../lib/i18n/format';
import { t, tn } from '../../lib/i18n/index.svelte';
import type { EventRecord } from '../../lib/model/types';
import { PROGRAM_TEMPLATE, type ProgramTemplateEntry } from '../../lib/template/program';
import type { ProgramDay } from './timeline';

/** „Hochzeitstag“, „2 Tage vorher“ oder „1 Tag nachher“. */
export function offsetLabel(offset: number): string {
  if (offset === 0) return t('program.weddingDay');
  return tn(offset < 0 ? 'program.daysBefore' : 'program.daysAfter', Math.abs(offset));
}

/** Datum des Tages; ohne Hochzeitsdatum der Abstand in Worten. */
export function dayTitle({ day, offset }: ProgramDay, withYear = false): string {
  if (!day) return offsetLabel(offset!);
  return withYear ? formatDay(day, 'full') : formatDayHeading(day);
}

export function durationText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return t('program.live.minutes', { n: m });
  return m === 0 ? t('program.live.hours', { n: h }) : t('program.live.hoursMinutes', { h, m });
}

/** Der Vorlagen-Eintrag hinter einem Programmpunkt: Symbol, Brauch, Vorschlag zur Kleidung. */
export function templateOf(event: EventRecord | undefined): ProgramTemplateEntry | undefined {
  // Auch Termine beim Standesamt tragen einen Schlüssel; zum Festprogramm gehören sie nicht.
  return event?.tpl && !event.appointment ? PROGRAM_TEMPLATE.find((entry) => entry.key === event.tpl) : undefined;
}
