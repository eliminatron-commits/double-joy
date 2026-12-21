// Zahlen-, Währungs- und Datumsformate folgen der Sprache der Oberfläche.

import { dayToLocalDate, diffDays, effectiveDay } from '../model/dates';
import { MINOR_UNITS } from '../model/money';
import type { Currency, Day, Due } from '../model/types';
import { currentLocale, INTL_LOCALE, t, tn } from './index.svelte';

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();

function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${currentLocale()}|${JSON.stringify(options)}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(INTL_LOCALE[currentLocale()], options);
    numberFormats.set(key, format);
  }
  return format;
}

function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${currentLocale()}|${JSON.stringify(options)}`;
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(INTL_LOCALE[currentLocale()], options);
    dateFormats.set(key, format);
  }
  return format;
}

/** Betrag in kleinster Einheit als Währungsangabe, z. B. „1.234,56 €“ oder „27.969.697 ₫“. */
export function formatMoney(minor: number, currency: Currency): string {
  const digits = currency === 'VND' ? 0 : 2;
  return numberFormat({
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(minor / MINOR_UNITS[currency]);
}

/** Betrag ohne Währungszeichen für Eingabefelder, z. B. „1.234,56“. */
export function formatAmountInput(minor: number, currency: Currency): string {
  const digits = currency === 'VND' ? 0 : 2;
  return numberFormat({
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: true,
  }).format(minor / MINOR_UNITS[currency]);
}

export function formatNumber(value: number, maximumFractionDigits = 0): string {
  return numberFormat({ maximumFractionDigits }).format(value);
}

/** Kurs als „1 € = 27.970 ₫“. */
export function formatRate(rate: number): string {
  return `${formatMoney(100, 'EUR').replace(/[,.]00/, '')} = ${formatMoney(Math.round(rate), 'VND')}`;
}

export function formatDay(day: Day, style: 'short' | 'medium' | 'long' | 'full' = 'medium'): string {
  return dateFormat({ dateStyle: style }).format(dayToLocalDate(day));
}

/** Tag und Monat getrennt, für das Kalenderblatt vor einer Zeile: „4“ und „März“. */
export function dayParts(day: Day): { day: string; month: string; weekday: string } {
  const date = dayToLocalDate(day);
  return {
    day: String(date.getDate()),
    // „Tháng 12“ ist für ein Kalenderblatt zu breit; „Thg 12“ ist die übliche Kurzform.
    month: currentLocale() === 'vi' ? `Thg ${date.getMonth() + 1}` : dateFormat({ month: 'short' }).format(date).replace('.', ''),
    weekday: dateFormat({ weekday: 'short' }).format(date).replace('.', ''),
  };
}

/** „Samstag, 4. März“ – ohne Jahr, für Überschriften innerhalb eines Zeitraums. */
export function formatDayHeading(day: Day): string {
  return dateFormat({ weekday: 'long', day: 'numeric', month: 'long' }).format(dayToLocalDate(day));
}

/** Monat `JJJJ-MM` als „März 2028“. */
export function formatMonth(month: string): string {
  return dateFormat({ month: 'long', year: 'numeric' }).format(dayToLocalDate(`${month}-01`));
}

/** Abstand zu heute in Worten: „heute“, „morgen“, „in 12 Tagen“, „vor 3 Wochen“. */
export function formatDistance(from: Day, to: Day): string {
  const days = diffDays(from, to);
  const format = new Intl.RelativeTimeFormat(INTL_LOCALE[currentLocale()], { numeric: 'auto' });
  const size = Math.abs(days);
  if (size < 14) return format.format(days, 'day');
  if (size < 60) return format.format(Math.trunc(days / 7), 'week');
  return format.format(Math.round(days / 30.44), 'month');
}

export function formatDateTime(ms: number): string {
  return dateFormat({ dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms));
}

/** Relativer Abstand zum Hochzeitsdatum in Worten, z. B. „ca. 6 Monate vorher“. */
export function formatOffset(offsetDays: number): string {
  if (offsetDays === 0) return t('common.offset.onTheDay');
  const days = Math.abs(offsetDays);
  const before = offsetDays < 0;
  if (days < 14) return tn(before ? 'common.offset.daysBefore' : 'common.offset.daysAfter', days);
  if (days < 60) {
    return tn(before ? 'common.offset.weeksBefore' : 'common.offset.weeksAfter', Math.round(days / 7));
  }
  return tn(before ? 'common.offset.monthsBefore' : 'common.offset.monthsAfter', Math.round(days / 30));
}

/** Frist für die Anzeige: Datum, wenn es eines gibt, sonst der relative Abstand. */
export function formatDue(due: Due | undefined, weddingDate: Day | undefined): string {
  if (!due) return t('common.noDue');
  const day = effectiveDay(due, weddingDate);
  if (day) return formatDay(day);
  return 'offsetDays' in due ? formatOffset(due.offsetDays) : t('common.noDue');
}
