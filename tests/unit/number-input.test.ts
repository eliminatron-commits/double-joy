import { afterEach, describe, expect, it } from 'vitest';
import { formatRoughMoney } from '../../src/lib/i18n/format';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { parseCount, parsePercent } from '../../src/screens/budget/number-input';

describe('Ganze Zahl aus einem Textfeld', () => {
  it('unterscheidet leer von unlesbar', () => {
    for (const text of ['', '   ']) expect(parseCount(text), `„${text}“`).toBeUndefined();
  });

  it('liest Zahlen; Tausenderpunkte und Leerzeichen zählen nicht', () => {
    expect(parseCount('0')).toBe(0);
    expect(parseCount(' 120 ')).toBe(120);
    expect(parseCount('1.200')).toBe(1200);
    expect(parseCount('1 200')).toBe(1200);
    expect(parseCount('1\u00a0200')).toBe(1200);
    expect(parseCount('999999')).toBe(999_999);
  });

  it('lehnt anderes ab, auch mehr als sechs Stellen', () => {
    for (const text of ['abc', '12a', '-5', '+5', '1e3', '1000000']) expect(parseCount(text), text).toBeNull();
  });

  it('macht aus einer Kommazahl keine zehnmal so große ganze Zahl', () => {
    // Das Komma ist in beiden Sprachen der Dezimaltrenner: „12,5“ ist keine ganze Zahl.
    expect(parseCount('12,5')).toBeNull();
  });
});

describe('Prozent aus einem Textfeld', () => {
  it('unterscheidet leer von unlesbar', () => {
    for (const text of ['', '  ', ' % ']) expect(parsePercent(text), `„${text}“`).toBeUndefined();
  });

  it('liest 0 bis 100 mit Komma oder Punkt und höchstens zwei Nachkommastellen', () => {
    expect(parsePercent('0')).toBe(0);
    expect(parsePercent('10')).toBe(10);
    expect(parsePercent('10 %')).toBe(10);
    expect(parsePercent('8,5')).toBe(8.5);
    expect(parsePercent('8.5')).toBe(8.5);
    expect(parsePercent('33,33')).toBe(33.33);
    expect(parsePercent('100')).toBe(100);
  });

  it('lehnt anderes ab', () => {
    for (const text of ['100,01', '101', '1000', '-5', '8,125', '1.000,5', 'zehn', ',']) {
      expect(parsePercent(text), text).toBeNull();
    }
  });
});

describe('Ausgerechnete Größenordnung', () => {
  /** Intl setzt geschützte Leerzeichen; für den Vergleich werden sie normalisiert. */
  const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');

  afterEach(() => applyLocale('de'));

  it.each(['de', 'vi'] as const)('rundet auf ganze Euro und auf Tausend Đồng (%s)', (locale) => {
    applyLocale(locale);
    expect(plain(formatRoughMoney(5_110_70, 'EUR'))).toBe('5.111 €');
    expect(plain(formatRoughMoney(5_110_49, 'EUR'))).toBe('5.110 €');
    expect(plain(formatRoughMoney(20_000_00, 'EUR'))).toBe('20.000 €');
    expect(plain(formatRoughMoney(12_345_678, 'VND'))).toBe('12.346.000 ₫');
    expect(plain(formatRoughMoney(12_345_499, 'VND'))).toBe('12.345.000 ₫');
  });

  it('macht aus einem kleinen Betrag keine Null', () => {
    applyLocale('de');
    expect(plain(formatRoughMoney(40, 'EUR'))).toBe('0,40 €');
    expect(plain(formatRoughMoney(400, 'VND'))).toBe('400 ₫');
    expect(plain(formatRoughMoney(0, 'EUR'))).toBe('0 €');
  });
});
