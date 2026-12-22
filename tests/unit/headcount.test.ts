import { describe, expect, it } from 'vitest';
import {
  costPerPerson,
  effectivePlan,
  headcount,
  openPayments,
} from '../../src/lib/model/headcount';
import { budgetProgress, sumPayments, summarizeBudget, totalsFromNative } from '../../src/lib/model/selectors';
import { plannedBudget } from '../../src/lib/model/shares';
import type { BudgetItemRecord, GuestRecord, PaymentRecord } from '../../src/lib/model/types';

const base = { updatedAt: 1, deleted: false } as const;
const RATE = 27_000;

const guest = (id: string, extra: Partial<GuestRecord> = {}): GuestRecord => ({
  ...base, id, type: 'guest', name: id, side: 'both', household: '', status: 'open', companions: 0, note: '',
  fromGermany: false, ...extra,
});
const item = (id: string, plan: number, extra: Partial<BudgetItemRecord> = {}): BudgetItemRecord => ({
  ...base, id, type: 'budgetItem', title: id, plan, currency: 'EUR', note: '', dueDate: '2027-05-01', ...extra,
});
const payment = (id: string, budgetItemId: string, amount: number, extra: Partial<PaymentRecord> = {}): PaymentRecord => ({
  ...base, id, type: 'payment', budgetItemId, amount, currency: 'EUR', date: '2027-04-01', kind: 'deposit', ...extra,
});

const head = headcount([
  guest('a', { status: 'yes', companions: 8 }),
  guest('b', { companions: 1 }),
  guest('c', { status: 'no', companions: 5 }),
]);

describe('Personenzahl', () => {
  it('zählt Zusagen und Offene mit Begleitung, Absagen nicht', () => {
    expect(head).toEqual({ confirmed: 9, open: 2, expected: 11, tables: 2 });
  });

  it('braucht ohne Gäste keinen Tisch und bei genau zehn Personen einen', () => {
    expect(headcount([])).toEqual({ confirmed: 0, open: 0, expected: 0, tables: 0 });
    expect(headcount([guest('a', { companions: 9 })]).tables).toBe(1);
  });
});

describe('Planbeträge je Person und Tisch', () => {
  const items = [item('p', 100, { per: 'person' }), item('t', 1000, { per: 'table' }), item('f', 500)];

  it('vervielfacht nach Bezugsgröße', () => {
    expect(items.map((entry) => effectivePlan(entry, head))).toEqual([1100, 2000, 500]);
  });

  it('liefert Kopien, die summarizeBudget richtig summiert, und lässt die Originale stehen', () => {
    const resolved = plannedBudget(items, [], head, undefined);
    expect(summarizeBudget(resolved, [], [], RATE).plan.native.EUR).toBe(3600);
    expect(items[0]).toMatchObject({ plan: 100, per: 'person' });
  });

  it('vervielfacht beim zweiten Auflösen nicht noch einmal', () => {
    const resolved = plannedBudget(items, [], head, undefined);
    expect(resolved.map((entry) => effectivePlan(entry, head))).toEqual([1100, 2000, 500]);
  });

  it('teilt die Kosten je Person gerundet, ohne Personen gar nicht', () => {
    expect(costPerPerson(1000, 3)).toBe(333);
    expect(costPerPerson(1000, 0)).toBeUndefined();
  });
});

describe('Offene Zahlungen', () => {
  it('nennt den Rest und sortiert nach Fälligkeit', () => {
    const open = openPayments(
      [item('spät', 1000, { dueDate: '2027-07-01' }), item('früh', 100, { per: 'person', dueDate: '2027-02-28' })],
      [payment('z1', 'spät', 400), payment('z2', 'früh', 100)],
      head,
      undefined,
    );
    expect(open.map((entry) => [entry.item.id, entry.dueDate, entry.rest, entry.currency])).toEqual([
      ['früh', '2027-02-28', 1000, 'EUR'],
      ['spät', '2027-07-01', 600, 'EUR'],
    ]);
  });

  it('lässt Bezahltes, Überzahltes und Posten ohne Fälligkeit weg', () => {
    const open = openPayments(
      [item('voll', 100), item('über', 100), item('ohne', 100, { dueDate: undefined })],
      [payment('z1', 'voll', 100), payment('z2', 'über', 300)],
      head,
      RATE,
    );
    expect(open).toEqual([]);
  });

  it('rechnet Zahlungen der anderen Währung zum fixierten, sonst zum geltenden Kurs an', () => {
    const items = [item('a', 10_000), item('b', 10_000)];
    const payments = [
      payment('z1', 'a', 1_350_000, { currency: 'VND' }),
      payment('z2', 'b', 1_000_000, { currency: 'VND', fixedRate: 25_000 }),
    ];
    expect(openPayments(items, payments, head, RATE).map((entry) => entry.rest)).toEqual([5000, 6000]);
  });

  it('lässt den Rest offen, wenn ohne Kurs nicht umgerechnet werden kann', () => {
    const open = openPayments([item('a', 100)], [payment('z1', 'a', 5000, { currency: 'VND' })], head, undefined);
    expect(open).toHaveLength(1);
    expect(open[0]!.rest).toBeUndefined();
  });

  it('gilt ohne Kurs als bezahlt, wenn die Postenwährung allein schon reicht', () => {
    const payments = [payment('z1', 'a', 100), payment('z2', 'a', 5000, { currency: 'VND' })];
    expect(openPayments([item('a', 100)], payments, head, undefined)).toEqual([]);
  });

  it('zeigt einen in EUR beglichenen VND-Posten nicht wegen weniger Đồng Rundung als offen', () => {
    const items = [item('a', 10_000_000, { currency: 'VND' })];
    expect(openPayments(items, [payment('z1', 'a', 37_037)], head, RATE)).toEqual([]);
  });

  // Das Fest schuldet man in der Währung des Vertrags; wie der Kurs heute steht, ändert daran nichts.
  it('nennt den Rest eines VND-Postens in Đồng, wie ihn die fixierten Kurse der Anzahlungen ergeben', () => {
    const items = [item('a', 27_000_000, { currency: 'VND' })];
    const rest = (fixedRate: number, amount: number) =>
      openPayments(items, [payment('z1', 'a', amount, { fixedRate })], head, RATE).map((entry) => entry.rest);
    expect(rest(26_000, 50_000)).toEqual([14_000_000]);
    // Zum geltenden Kurs wären es genau 27.000.000 ₫, angekommen sind 26.000.000 ₫.
    expect(rest(26_000, 100_000)).toEqual([1_000_000]);
    // 900 € haben 27.900.000 ₫ ergeben: bezahlt, auch wenn sie heute weniger wert wären.
    expect(rest(31_000, 90_000)).toEqual([]);
  });

  it('ist nach dem genannten Rest bezahlt, gleich wie weit fixierter und geltender Kurs auseinanderliegen', () => {
    let checked = 0;
    for (const currency of ['VND', 'EUR'] as const) {
      const other = currency === 'VND' ? 'EUR' : 'VND';
      const items = [item('a', currency === 'VND' ? 90_000_000 : 300_000, { currency })];
      for (const deposit of currency === 'VND' ? [100_000, 33_333] : [30_500_000, 7_777_777]) {
        for (const fixedRate of [undefined, 26_000, 28_999.7, 30_400, 31_500]) {
          for (const current of [25_800, 30_159.74, 30_500, 32_100]) {
            const paid = [payment('z1', 'a', deposit, { currency: other, ...(fixedRate && { fixedRate }) })];
            const { rest } = openPayments(items, paid, head, current)[0]!;
            const all = [...paid, payment('z2', 'a', rest!, { currency })];
            expect(openPayments(items, all, head, current)).toEqual([]);
            const plan = totalsFromNative({ EUR: 0, VND: 0, [currency]: items[0]!.plan }, current);
            const progress = budgetProgress(plan, sumPayments(all, current))!;
            expect(progress).toMatchObject({ over: false, percent: 100 });
            expect(progress.rest.every((part) => part.amount === 0)).toBe(true);
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBe(80);
  });

  // Mit fixiertem Kurs ist der Rest in der anderen Währung nicht der umgerechnete Rest.
  it('nennt den Rest in der anderen Währung aus derselben Rechnung wie das Budget', () => {
    const items = [item('a', 95_000_000, { currency: 'VND' })];
    const payments = [payment('z1', 'a', 150_000, { fixedRate: 27_000 })];
    // 95.000.000 ₫ sind bei 30.500 3.114,75 €; bezahlt sind 1.500 €, in Đồng zum fixierten Kurs 40.500.000 ₫.
    expect(openPayments(items, payments, head, 30_500)).toMatchObject([{ rest: 54_500_000, counter: 161_475 }]);
  });

  it('rechnet ohne geltenden Kurs eigene Zahlungen und fixierte Fremdwährung zusammen', () => {
    const paid = (vnd: number) => [
      payment('z1', 'a', 5000),
      payment('z2', 'a', vnd, { currency: 'VND', fixedRate: 25_000 }),
    ];
    expect(openPayments([item('a', 10_000)], paid(1_250_000), head, undefined)).toEqual([]);
    expect(openPayments([item('a', 10_000)], paid(1_000_000), head, undefined).map((entry) => entry.rest)).toEqual([1000]);
  });
});
