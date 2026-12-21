import { afterEach, describe, expect, it } from 'vitest';
import {
  formatAmountInput,
  formatDay,
  formatDue,
  formatDistance,
  formatMoney,
  formatOffset,
  formatRate,
} from '../../src/lib/i18n/format';
import { addDays } from '../../src/lib/model/dates';
import { applyLocale, detectLocale, dictionaries, t, tn } from '../../src/lib/i18n/index.svelte';

/** Intl setzt geschützte Leerzeichen; für den Vergleich werden sie normalisiert. */
const plain = (text: string) => text.replace(/[   ]/g, ' ');

function leaves(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') return [prefix];
  if (node === null || typeof node !== 'object') throw new Error(`Kein Text unter ${prefix}`);
  return Object.entries(node).flatMap(([key, value]) => leaves(value, prefix ? `${prefix}.${key}` : key));
}

function textAt(node: unknown, key: string): string {
  return key.split('.').reduce<unknown>((current, part) => (current as Record<string, unknown>)[part], node) as string;
}

afterEach(() => applyLocale('de'));

describe('Sprachdateien', () => {
  const deKeys = leaves(dictionaries.de).sort();
  const viKeys = leaves(dictionaries.vi).sort();

  it('haben in beiden Sprachen dieselben Schlüssel', () => {
    expect(viKeys).toEqual(deKeys);
  });

  it('enthalten keine leeren Texte', () => {
    for (const key of deKeys) {
      expect(textAt(dictionaries.de, key).trim(), `de:${key}`).not.toBe('');
      expect(textAt(dictionaries.vi, key).trim(), `vi:${key}`).not.toBe('');
    }
  });

  it('verwenden in beiden Sprachen dieselben Platzhalter', () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of deKeys) {
      expect(placeholders(textAt(dictionaries.vi, key)), key).toEqual(placeholders(textAt(dictionaries.de, key)));
    }
  });

  it('sind in vietnamesischer Schreibweise nach NFC normalisiert', () => {
    for (const key of viKeys) {
      const text = textAt(dictionaries.vi, key);
      expect(text, key).toBe(text.normalize('NFC'));
    }
  });
});

describe('Texte und Umschaltung', () => {
  it('liefert den Text der aktuellen Sprache', () => {
    expect(t('common.save')).toBe('Speichern');
    applyLocale('vi');
    expect(t('common.save')).toBe('Lưu');
  });

  it('ersetzt Platzhalter und wählt Einzahl oder Mehrzahl', () => {
    expect(tn('common.offset.daysBefore', 1)).toBe('1 Tag vor der Hochzeit');
    expect(tn('common.offset.daysBefore', 3)).toBe('3 Tage vor der Hochzeit');
    applyLocale('vi');
    expect(tn('common.offset.daysBefore', 1)).toBe('1 ngày trước đám cưới');
  });

  it('erkennt die Sprache des Geräts', () => {
    expect(detectLocale(['vi-VN', 'en'])).toBe('vi');
    expect(detectLocale(['en-US', 'de-DE'])).toBe('de');
    expect(detectLocale(['fr-FR'])).toBe('de');
  });
});

describe('Formate folgen der Sprache', () => {
  it('formatiert Währungen', () => {
    expect(plain(formatMoney(123_456, 'EUR'))).toBe('1.234,56 €');
    expect(plain(formatMoney(27_969_697, 'VND'))).toBe('27.969.697 ₫');
    expect(plain(formatMoney(0, 'EUR'))).toBe('0,00 €');
    applyLocale('vi');
    expect(plain(formatMoney(123_456, 'EUR'))).toBe('1.234,56 €');
    expect(plain(formatMoney(27_969_697, 'VND'))).toBe('27.969.697 ₫');
  });

  it('formatiert Beträge für Eingabefelder ohne Währungszeichen', () => {
    expect(formatAmountInput(123_456, 'EUR')).toBe('1.234,56');
    expect(formatAmountInput(30_000_000, 'VND')).toBe('30.000.000');
  });

  it('formatiert den Kurs', () => {
    expect(plain(formatRate(27_969.7))).toBe('1 € = 27.970 ₫');
  });

  it('formatiert Tage je Sprache', () => {
    expect(formatDay('2028-02-05')).toBe('05.02.2028');
    expect(formatDay('2028-02-05', 'long')).toBe('5. Februar 2028');
    applyLocale('vi');
    expect(formatDay('2028-02-05')).toBe('5 thg 2, 2028');
    expect(formatDay('2028-02-05', 'long')).toBe('5 tháng 2, 2028');
  });

  it('nennt den Abstand zu heute in Wochen und Monaten, ohne den falschen Monat zu behaupten', () => {
    const at = (days: number) => formatDistance('2026-12-21', addDays('2026-12-21', days));
    applyLocale('de');
    expect([13, 14, 59, 60, 90, 120].map(at)).toEqual(['in 13 Tagen', 'in 2 Wochen', 'in 8 Wochen', 'in 2 Monaten', 'in 3 Monaten', 'in 4 Monaten']);
    expect(at(-60)).toBe('vor 2 Monaten');
    applyLocale('vi');
    expect(at(60)).toBe('sau 2 tháng nữa');
  });

  it('beschreibt relative Fristen in Worten', () => {
    expect(formatOffset(0)).toBe('am Hochzeitstag');
    expect(formatOffset(-3)).toBe('3 Tage vor der Hochzeit');
    expect(formatOffset(-21)).toBe('ca. 3 Wochen vor der Hochzeit');
    expect(formatOffset(-180)).toBe('ca. 6 Monate vor der Hochzeit');
    expect(formatOffset(-30)).toBe('ca. 4 Wochen vor der Hochzeit');
    expect(formatOffset(14)).toBe('ca. 2 Wochen nach der Hochzeit');
    applyLocale('vi');
    expect(formatOffset(-180)).toBe('khoảng 6 tháng trước đám cưới');
  });

  it('zeigt Fristen als Datum oder als Abstand', () => {
    expect(formatDue({ offsetDays: -180 }, undefined)).toBe('ca. 6 Monate vor der Hochzeit');
    expect(formatDue({ offsetDays: -180 }, '2028-02-05')).toBe('09.08.2027');
    expect(formatDue({ date: '2027-11-15' }, undefined)).toBe('15.11.2027');
    expect(formatDue(undefined, '2028-02-05')).toBe('Ohne Frist');
  });
});
