import { describe, expect, it } from 'vitest';
import { headcount } from '../../src/lib/model/headcount';
import { itemRest } from '../../src/lib/model/instalments';
import { budgetProgress, totalsFromNative, type Totals } from '../../src/lib/model/selectors';
import type { BudgetItemRecord, GuestRecord, PaymentRecord } from '../../src/lib/model/types';
import { derivation, perPersonText, planAndPaid, quickAmounts, restText } from '../../src/screens/budget/amounts';

const RATE = 25_000;
const TODAY = '2027-01-01';
const base = { updatedAt: 1, deleted: false } as const;
const flat = (value: unknown) => JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' ')) as unknown;
const totals = (EUR: number, VND: number, rate: number | undefined = RATE): Totals => totalsFromNative({ EUR, VND }, rate);
const noRate = (EUR: number, VND: number): Totals => totalsFromNative({ EUR, VND }, undefined);

const item = (extra: Partial<BudgetItemRecord> = {}): BudgetItemRecord => ({
  ...base, id: 'i', type: 'budgetItem', title: 'Posten', plan: 10_000, currency: 'EUR', note: '', ...extra,
});
const payment = (amount: number, extra: Partial<PaymentRecord> = {}): PaymentRecord => ({
  ...base, id: `p${amount}`, type: 'payment', budgetItemId: 'i', amount, currency: 'EUR', date: TODAY, kind: 'deposit', ...extra,
});
const guest: GuestRecord = {
  ...base, id: 'g', type: 'guest', name: 'Gast Eins', side: 'both', household: '', status: 'yes', companions: 11,
  note: '', fromGermany: false,
};
const head = headcount([guest]);

describe('Plan und Bezahltes', () => {
  it('stehen mit Kurs in beiden Währungen, die gewählte groß', () => {
    expect(flat(planAndPaid(totals(10_000, 0), totals(0, 500_000), 'EUR'))).toEqual({
      plan: { main: '100,00 €', sub: '2.500.000 ₫' },
      paid: { main: '20,00 €', sub: '500.000 ₫' },
    });
    expect(flat(planAndPaid(totals(10_000, 0), totals(0, 500_000), 'VND'))).toMatchObject({
      plan: { main: '2.500.000 ₫', sub: '100,00 €' },
    });
  });

  it('stehen ohne Kurs wie eingegeben; leere Währungen fehlen', () => {
    expect(flat(planAndPaid(noRate(10_000, 2_000_000), noRate(0, 500_000), 'EUR'))).toEqual({
      plan: { main: '100,00 € + 2.000.000 ₫' },
      paid: { main: '500.000 ₫' },
    });
    // Nichts bezahlt: null in der Währung des Plans, nicht in der gewählten.
    expect(flat(planAndPaid(noRate(0, 2_000_000), noRate(0, 0), 'EUR'))).toMatchObject({ paid: { main: '0 ₫' } });
  });

  it('nennt dank fixiertem Kurs auch ohne geltenden Kurs beides in der Währung des Plans', () => {
    const paid: Totals = { native: { EUR: 0, VND: 5_000_000 }, total: { EUR: 20_000, VND: 5_000_000 } };
    expect(flat(planAndPaid(noRate(80_000, 0), paid, 'VND'))).toEqual({
      plan: { main: '800,00 €' },
      paid: { main: '200,00 €' },
    });
  });
});

describe('Rest und Kosten je Person', () => {
  it('stellt die gewählte Währung nach vorn, wenn beide dasselbe sagen', () => {
    const progress = budgetProgress(totals(10_000, 0), totals(4_000, 0))!;
    expect(flat(restText(progress, 'EUR'))).toEqual({ main: '60,00 €', sub: '1.500.000 ₫' });
    expect(flat(restText(progress, 'VND'))).toEqual({ main: '1.500.000 ₫', sub: '60,00 €' });
  });

  it('bleibt bei der entscheidenden Währung, wenn die andere das Gegenteil sagt', () => {
    const actual: Totals = { native: { EUR: 0, VND: 2_400_000 }, total: { EUR: 12_000, VND: 2_400_000 } };
    const progress = budgetProgress(totals(0, 2_500_000), actual)!;
    expect(flat(restText(progress, 'EUR'))).toEqual({ main: '100.000 ₫' });
  });

  it('teilt durch die Personen, wo es eine gemeinsame Währung gibt', () => {
    expect(flat(perPersonText(totals(10_000, 0), 4, 'EUR'))).toBe('25,00 €');
    expect(flat(perPersonText(totals(10_000, 0), 4, 'VND'))).toBe('625.000 ₫');
    expect(flat(perPersonText(noRate(0, 1_000_000), 4, 'EUR'))).toBe('250.000 ₫');
    expect(perPersonText(noRate(10_000, 1_000_000), 4, 'EUR')).toBeUndefined();
    expect(perPersonText(totals(10_000, 0), 0, 'EUR')).toBeUndefined();
  });
});

describe('Posten je Person oder Tisch', () => {
  it('nennt die Herleitung', () => {
    expect(flat(derivation(item({ plan: 1_800, per: 'person' }), head))).toBe('12 × 18,00 €');
    expect(flat(derivation(item({ plan: 50_000, per: 'table' }), head))).toBe('2 × 500,00 €');
    expect(derivation(item(), head)).toBeUndefined();
  });

  it('kennt den offenen Rest auch ohne Fälligkeit', () => {
    expect(itemRest(item({ plan: 1_000, per: 'person' }), [payment(2_000)], head, RATE).rest).toBe(10_000);
    expect(itemRest(item(), [payment(10_000)], head, RATE).rest).toBe(0);
    expect(itemRest(item(), [payment(12_000)], head, RATE).rest).toBe(0);
    expect(itemRest(item(), [payment(500_000, { currency: 'VND' })], head, undefined).rest).toBeUndefined();
  });
});

describe('Schnellwahl', () => {
  it('bietet Rest, Hälfte und 30 % in ganzen kleinsten Einheiten', () => {
    expect(quickAmounts(1_001, 1_001)).toEqual([
      { kind: 'rest', amount: 1_001 },
      { kind: 'half', amount: 501 },
      { kind: 'thirty', amount: 300 },
    ]);
  });

  it('lässt weg, was den Rest erreicht oder übersteigt', () => {
    expect(quickAmounts(1_000, 500).map((choice) => choice.kind)).toEqual(['rest', 'thirty']);
    expect(quickAmounts(1_000, 100).map((choice) => choice.kind)).toEqual(['rest']);
    expect(quickAmounts(1_000, 0)).toEqual([]);
  });

  it('nennt ohne bekannten Rest nur Anteile und ohne Plan nichts', () => {
    expect(quickAmounts(1_000, undefined).map((choice) => choice.kind)).toEqual(['half', 'thirty']);
    expect(quickAmounts(0, 0)).toEqual([]);
  });
});
