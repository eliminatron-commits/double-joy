// Zahlen-, Währungs- und Datumsformate folgen der Sprache der Oberfläche.

import { dayToLocalDate, effectiveDay } from '../model/dates';
import { MINOR_UNITS } from '../model/money';
import type { Currency, Day, Due } from '../model/types';
import { i18n, INTL_LOCALE, t, tn } from './index.svelte';

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();

function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${i18n.locale}|${JSON.stringify(options)}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(INTL_LOCALE[i18n.locale], options);
    numberFormats.set(key, format);
  }
  return format;
}

function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${i18n.locale}|${JSON.stringify(options)}`;
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(INTL_LOCALE[i18n.locale], options);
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
