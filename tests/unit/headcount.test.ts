import { describe, expect, it } from 'vitest';
import { costPerPerson, effectivePlan, headcount, headFor } from '../../src/lib/model/headcount';
import { openPayments } from '../../src/lib/model/instalments';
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
    expect(head).toEqual({ confirmed: 9, open: 2, missing: 0, expected: 11, tables: 2 });
  });

  it('braucht ohne Gäste keinen Tisch und bei genau zehn Personen einen', () => {
    expect(headcount([])).toEqual({ confirmed: 0, open: 0, missing: 0, expected: 0, tables: 0 });
    expect(headcount([guest('a', { companions: 9 })]).tables).toBe(1);
  });
});

describe('Geschätzte Gästezahl', () => {
  // In der Liste: 9 Zusagen, 2 Offene und 6 Absagen, zusammen 17 Personen.
  const list = [
    guest('a', { status: 'yes', companions: 8 }),
    guest('b', { companions: 1 }),
    guest('c', { status: 'no', companions: 5 }),
  ];

  it('gilt ohne Gästeliste ganz', () => {
    expect(headcount([], { total: 120 })).toEqual({ confirmed: 0, open: 0, missing: 120, expected: 120, tables: 12 });
  });

  it('ergänzt nur, wer zur Schätzung noch in der Liste fehlt; Abgesagte stehen schon darin', () => {
    expect(headcount(list, { total: 100 })).toEqual({ confirmed: 9, open: 2, missing: 83, expected: 94, tables: 10 });
  });

  it('sinkt mit einer Absage sofort', () => {
    const open = [list[0]!, list[1]!];
    const declined = [list[0]!, guest('b', { status: 'no', companions: 1 })];
    expect(headcount(open, { total: 100 }).expected).toBe(100);
    expect(headcount(declined, { total: 100 }).expected).toBe(98);
  });

  it.each([17, 10])('zählt nur die Liste, sobald so viele darin stehen wie geschätzt oder mehr (%i)', (total) => {
    expect(headcount(list, { total })).toMatchObject({ missing: 0, expected: 11, tables: 2 });
  });

  it('zählt nur die Liste, wenn sie als vollständig gilt', () => {
    expect(headcount(list, { total: 100, closed: true })).toMatchObject({ missing: 0, expected: 11, tables: 2 });
  });

  it('rechnet für „Was wäre, wenn“ mit einer anderen Zahl und deren Tischen, die Liste bleibt', () => {
    const head = headcount(list, { total: 100 });
    expect(headFor(71, head)).toEqual({ ...head, expected: 71, tables: 8 });
    expect(head.expected).toBe(94);
  });
});

describe('Mitwachsender Anteil', () => {
  const growing = item('essen', 10_000, { forGuests: 100 });
  const at = (persons: number) => headFor(persons, headcount([]));

  it('verändert sich mit der Gästezahl im gleichen Verhältnis', () => {
    expect([150, 100, 50].map((persons) => effectivePlan(growing, at(persons)))).toEqual([15_000, 10_000, 5_000]);
    // 1.000 Cent für 3 Personen sind für 2 gerundet 667.
    expect(effectivePlan(item('x', 1_000, { forGuests: 3 }), at(2))).toBe(667);
  });

  it('bleibt ohne jede Gästezahl beim gespeicherten Betrag', () => {
    expect(effectivePlan(growing, at(0))).toBe(10_000);
  });

  it('bekommt Service und Steuer auf den mitgewachsenen Betrag', () => {
    // 20.000 × 1,05 × 1,10
    expect(effectivePlan({ ...growing, service: 5, tax: 10 }, at(200))).toBe(23_100);
  });

  it('wächst bei einem Preis je Person nicht noch einmal im Verhältnis', () => {
    expect(effectivePlan(item('x', 100, { per: 'person', forGuests: 100 }), at(150))).toBe(15_000);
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

describe('Künftige Zahlungen', () => {
  const items = [item('a', 1000)];
  const paid = payment('z1', 'a', 400);
  const later = payment('z2', 'a', 250, { date: '2027-06-10' });
  const open = (payments: readonly PaymentRecord[], today?: string) =>
    openPayments(items, payments, head, undefined, { today }).map((entry) => [entry.key, entry.dueDate, entry.rest]);

  it('stehen bis zu ihrem Tag als geplant da und gehen vom übrigen Rest ab', () => {
    expect(open([paid, later], '2027-04-15')).toEqual([
      ['a', '2027-05-01', 350],
      ['z2', '2027-06-10', 250],
    ]);
    expect(openPayments(items, [paid, later], head, undefined, { today: '2027-04-15' })[1]!.payment).toEqual(later);
  });

  it('zählen ab ihrem Tag als bezahlt, ohne Angabe von heute sofort', () => {
    expect(open([paid, later], '2027-06-09')).toHaveLength(2);
    expect(open([paid, later], '2027-06-10')).toEqual([['a', '2027-05-01', 350]]);
    expect(open([paid, later])).toEqual([['a', '2027-05-01', 350]]);
  });

  it('lassen neben sich keinen Rest, wenn sie alles decken', () => {
    expect(open([paid, payment('z3', 'a', 600, { date: '2027-06-10' })], '2027-04-15')).toEqual([['z3', '2027-06-10', 600]]);
  });
});
