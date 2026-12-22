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

/** Runder Betrag ohne „,00“: „20.000 €“; angebrochene Euro behalten ihre Cent. */
export function formatWholeMoney(amount: number, currency: Currency): string {
  const text = formatMoney(amount, currency);
  // Nur die Stellen am Ende: „1.000,00 €“ enthält „.00“ auch als Tausender.
  return currency === 'EUR' ? text.replace(/,00(?=\D*$)/, '') : text;
}

/** Ausgerechnete Größenordnung („es fehlen 5.111 €“): auf ganze Euro oder Tausend Đồng, Cent täuschten Genauigkeit vor. */
export function formatRoughMoney(amount: number, currency: Currency): string {
  const unit = currency === 'EUR' ? 100 : 1000;
  return formatWholeMoney(Math.round(amount / unit) * unit || amount, currency);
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

type DayStyle = 'short' | 'medium' | 'long' | 'full';

/** Die Form, die Intl selbst vorgibt. Die Einladungskarten bleiben bei ihr. */
export function formatDayIntl(day: Day, style: DayStyle = 'medium'): string {
  return dateFormat({ dateStyle: style }).format(dayToLocalDate(day));
}

/**
 * Vietnamesisch setzt sich selbst zusammen: Intl folgt dem englischen Muster („4 tháng 3, 2028“,
 * „4 thg 3, 2028“), so schreibt niemand.
 */
export function formatDay(day: Day, style: DayStyle = 'medium'): string {
  if (currentLocale() !== 'vi' || style === 'short') return formatDayIntl(day, style);
  const date = dayToLocalDate(day);
  const [d, m, y] = [date.getDate(), date.getMonth() + 1, date.getFullYear()];
  if (style === 'medium') return `${d}/${m}/${y}`;
  const long = `${d} tháng ${m} năm ${y}`;
  // „long“ ohne „ngày“: Sätze wie „Tạo ngày {date}“ bringen das Wort selbst mit.
  return style === 'long' ? long : `${dateFormat({ weekday: 'long' }).format(date)}, ngày ${long}`;
}

/** „Thứ 2“ … „Thứ 7“, „CN“. Das kurze „Th 5“ mancher Geräte läse sich als „Tháng 5“. */
function viWeekday(date: Date): string {
  return date.getDay() === 0 ? 'CN' : `Thứ ${date.getDay() + 1}`;
}

/** Tag und Monat getrennt, für das Kalenderblatt vor einer Zeile: „4“ und „März“. */
export function dayParts(day: Day): { day: string; month: string; weekday: string } {
  const date = dayToLocalDate(day);
  return {
    day: String(date.getDate()),
    // „Tháng 12“ ist für ein Kalenderblatt zu breit; „Thg 12“ ist die übliche Kurzform.
    month: currentLocale() === 'vi' ? `Thg ${date.getMonth() + 1}` : dateFormat({ month: 'short' }).format(date).replace('.', ''),
    weekday: currentLocale() === 'vi' ? viWeekday(date) : dateFormat({ weekday: 'short' }).format(date).replace('.', ''),
  };
}

/** „Samstag, 4. März“ – ohne Jahr, für Überschriften innerhalb eines Zeitraums. */
export function formatDayHeading(day: Day): string {
  const date = dayToLocalDate(day);
  const text = dateFormat({ weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  return currentLocale() === 'vi' ? text.replace(', ', ', ngày ') : text;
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
  const text =
    size < 14
      ? format.format(days, 'day')
      : size < 60
        ? format.format(Math.trunc(days / 7), 'week')
        : format.format(Math.round(days / 30.44), 'month');
  if (currentLocale() !== 'vi') return text;
  // Intl verdoppelt („sau 3 ngày nữa“) und schreibt „Hôm qua“ auch mitten in der Zeile groß.
  return (text.charAt(0).toLocaleLowerCase('vi') + text.slice(1)).replace(/^sau (.+ nữa)$/, '$1');
}

export function formatDateTime(ms: number): string {
  const date = new Date(ms);
  // Vietnamesisch stellt Intl die Uhrzeit voran und kürzt den Monat ab.
  if (currentLocale() !== 'vi') return dateFormat({ dateStyle: 'medium', timeStyle: 'short' }).format(date);
  const day = `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
  return `${day}, ${dateFormat({ timeStyle: 'short' }).format(date)}`;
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
