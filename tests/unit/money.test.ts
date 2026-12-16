import { describe, expect, it } from 'vitest';
import {
  convert,
  parseAmount,
  parseRate,
  sumByCurrency,
  toMajor,
  toMinor,
  totalInBoth,
} from '../../src/lib/model/money';

describe('Umrechnung mit festem Kurs', () => {
  const rate = 27_000; // VND je 1 EUR

  it('rechnet Cent in Đồng um', () => {
    expect(convert(123_456, 'EUR', 'VND', rate)).toBe(33_333_120);
    expect(convert(1, 'EUR', 'VND', rate)).toBe(270);
  });

  it('rechnet Đồng in Cent um und rundet kaufmännisch', () => {
    expect(convert(27_000_000, 'VND', 'EUR', rate)).toBe(100_000);
    expect(convert(10_000, 'VND', 'EUR', rate)).toBe(37); // 0,37037 €
    expect(convert(135, 'VND', 'EUR', rate)).toBe(1); // 0,005 € → 1 Cent
    expect(convert(134, 'VND', 'EUR', rate)).toBe(0);
  });

  it('lässt gleiche Währung unverändert', () => {
    expect(convert(4711, 'EUR', 'EUR', rate)).toBe(4711);
    expect(convert(4711, 'VND', 'VND', rate)).toBe(4711);
  });

  it('rundet mit krummem Kurs auf ganze Đồng', () => {
    expect(convert(100, 'EUR', 'VND', 27_969.696906)).toBe(27_970);
    expect(convert(999, 'EUR', 'VND', 27_969.696906)).toBe(279_417);
  });

  it('lehnt ungültige Kurse ab', () => {
    expect(() => convert(100, 'EUR', 'VND', 0)).toThrow(RangeError);
    expect(() => convert(100, 'VND', 'EUR', Number.NaN)).toThrow(RangeError);
    expect(() => convert(100, 'VND', 'EUR', -1)).toThrow(RangeError);
  });
});

describe('Summen', () => {
  it('summiert je Währung wie eingegeben', () => {
    const sums = sumByCurrency([
      { amount: 150_000, currency: 'EUR' },
      { amount: 54_000_000, currency: 'VND' },
      { amount: 50_000, currency: 'EUR' },
    ]);
    expect(sums).toEqual({ EUR: 200_000, VND: 54_000_000 });
  });

  it('bildet die Gesamtsumme in beiden Währungen', () => {
    // 2.000 € + 54.000.000 ₫ bei 27.000 → 4.000 € bzw. 108.000.000 ₫
    expect(totalInBoth({ EUR: 200_000, VND: 54_000_000 }, 27_000)).toEqual({
      EUR: 400_000,
      VND: 108_000_000,
    });
  });
});

describe('Betragseingabe', () => {
  it.each([
    ['1234,56', 'EUR', 123_456],
    ['1.234,56', 'EUR', 123_456],
    ['1.234', 'EUR', 123_400],
    ['12.50', 'EUR', 1250],
    ['12,5', 'EUR', 1250],
    ['1,234.56', 'EUR', 123_456],
    ['1 234,56 €', 'EUR', 123_456],
    ['0,05', 'EUR', 5],
    ['30.000.000', 'VND', 30_000_000],
    ['30000000', 'VND', 30_000_000],
    ['30.000.000 ₫', 'VND', 30_000_000],
    ['1,000', 'VND', 1000],
    ['1.500', 'VND', 1500],
  ] as const)('liest %s (%s)', (input, currency, expected) => {
    expect(parseAmount(input, currency)).toBe(expected);
  });

  it.each(['', '   ', 'abc', '12a', '-5', '1e3', ',', '.'])('lehnt %j ab', (input) => {
    expect(parseAmount(input, 'EUR')).toBeNull();
  });

  it('lehnt Beträge ab, die keine sichere ganze Zahl ergeben', () => {
    expect(parseAmount('99.999.999.999.999.999', 'VND')).toBeNull();
    expect(parseAmount('99.999.999.999.999,99', 'EUR')).toBeNull();
    // Die Grenze selbst gilt noch.
    expect(parseAmount(String(Number.MAX_SAFE_INTEGER), 'VND')).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('liest einen Kurs', () => {
    expect(parseRate('27.000')).toBe(27_000);
    expect(parseRate('27969,7')).toBe(27_969.7);
    expect(parseRate('0')).toBeNull();
    expect(parseRate('x')).toBeNull();
  });
});

describe('kleinste Einheit', () => {
  it('wandelt hin und zurück', () => {
    expect(toMinor(12.34, 'EUR')).toBe(1234);
    expect(toMinor(0.1 + 0.2, 'EUR')).toBe(30);
    expect(toMinor(27_000.4, 'VND')).toBe(27_000);
    expect(toMajor(1234, 'EUR')).toBe(12.34);
    expect(toMajor(1234, 'VND')).toBe(1234);
  });
});
