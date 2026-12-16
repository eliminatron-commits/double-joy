// Geld: Speicherung in kleinster Einheit, Umrechnung nur für die Anzeige. Kurs = VND je 1 EUR.

import type { Currency } from './types';

/** Kleinste Einheiten je Währungseinheit. */
export const MINOR_UNITS: Record<Currency, number> = { EUR: 100, VND: 1 };

export function toMinor(major: number, currency: Currency): number {
  return Math.round(major * MINOR_UNITS[currency]);
}

export function toMajor(minor: number, currency: Currency): number {
  return minor / MINOR_UNITS[currency];
}

export function isValidRate(rate: unknown): rate is number {
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0;
}

/**
 * Rechnet einen Betrag in kleinster Einheit in die Zielwährung um (ebenfalls kleinste Einheit).
 * Gerundet wird kaufmännisch auf die kleinste Einheit der Zielwährung.
 */
export function convert(amountMinor: number, from: Currency, to: Currency, rate: number): number {
  if (from === to) return amountMinor;
  if (!isValidRate(rate)) throw new RangeError('Kurs muss eine positive Zahl sein');
  if (from === 'EUR') {
    // Cent → Đồng
    return Math.round((amountMinor * rate) / MINOR_UNITS.EUR);
  }
  // Đồng → Cent
  return Math.round((amountMinor * MINOR_UNITS.EUR) / rate);
}

/** Betrag in beiden Währungen. */
export interface DualAmount {
  EUR: number;
  VND: number;
}

export const ZERO_DUAL: DualAmount = { EUR: 0, VND: 0 };

/** Summe je Währung, wie eingegeben (ohne Umrechnung). */
export function sumByCurrency(items: Iterable<{ amount: number; currency: Currency }>): DualAmount {
  const out: DualAmount = { EUR: 0, VND: 0 };
  for (const item of items) out[item.currency] += item.amount;
  return out;
}

/**
 * Macht aus Summen je Währung eine Gesamtsumme in beiden Währungen:
 * je Währung summiert, dann zum Kurs umgerechnet.
 */
export function totalInBoth(native: DualAmount, rate: number): DualAmount {
  return {
    EUR: native.EUR + convert(native.VND, 'VND', 'EUR', rate),
    VND: native.VND + convert(native.EUR, 'EUR', 'VND', rate),
  };
}

/**
 * Liest eine Betragseingabe in kleinster Einheit. Akzeptiert deutsche und vietnamesische
 * Schreibweise (Punkt als Tausendertrenner, Komma als Dezimaltrenner) sowie den Punkt als
 * Dezimaltrenner, wenn ihm ein bis zwei Ziffern folgen. Gibt null zurück, wenn die Eingabe
 * keine Zahl ist, negativ wäre oder keine sichere ganze Zahl ergibt.
 */
export function parseAmount(input: string, currency: Currency): number | null {
  const text = input.replace(/[\s   ₫€đĐ]/g, '');
  if (text === '' || /[^0-9.,]/.test(text)) return null;

  const decimalAt = findDecimalSeparator(text);
  const intPart = (decimalAt >= 0 ? text.slice(0, decimalAt) : text).replace(/[.,]/g, '');
  const fracPart = decimalAt >= 0 ? text.slice(decimalAt + 1) : '';
  if (intPart === '' && fracPart === '') return null;

  const major = Number(`${intPart || '0'}.${fracPart || '0'}`);
  if (!Number.isFinite(major)) return null;
  // Jenseits der sicheren ganzen Zahlen würde der Betrag ungenau gespeichert und vom Partner abgelehnt.
  const minor = toMinor(major, currency);
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Position des Dezimaltrenners oder -1, wenn alle Trennzeichen Tausendertrenner sind. */
function findDecimalSeparator(text: string): number {
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  if (lastComma < 0 && lastDot < 0) return -1;

  // Beide Zeichen vorhanden: das letzte trennt die Dezimalstellen.
  if (lastComma >= 0 && lastDot >= 0) return Math.max(lastComma, lastDot);

  const sep = lastComma >= 0 ? ',' : '.';
  const last = Math.max(lastComma, lastDot);
  const occursOnce = text.indexOf(sep) === last;
  if (!occursOnce) return -1; // 30.000.000
  const digitsAfter = text.length - last - 1;
  if (sep === ',') {
    // 12,5 · 12,50 sind Dezimalstellen; 1,000 lesen wir als Tausend.
    return digitsAfter === 3 ? -1 : last;
  }
  // 12.5 · 12.50 sind Dezimalstellen; 1.234 ist Tausend.
  return digitsAfter >= 1 && digitsAfter <= 2 ? last : -1;
}

/** Liest einen Kurs (VND je 1 EUR) aus einer Eingabe; null bei ungültiger Eingabe. */
export function parseRate(input: string): number | null {
  const minor = parseAmount(input, 'EUR');
  if (minor === null) return null;
  const rate = minor / MINOR_UNITS.EUR;
  return isValidRate(rate) ? rate : null;
}
