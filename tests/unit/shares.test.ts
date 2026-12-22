import { describe, expect, it } from 'vitest';
import { headcount } from '../../src/lib/model/headcount';
import { budgetIdForStart, templateCategoryId } from '../../src/lib/model/ids';
import { isShare, plannedBudget, shareOf } from '../../src/lib/model/shares';
import type { BudgetItemRecord, PaymentRecord } from '../../src/lib/model/types';

const CATERING = templateCategoryId('catering');
const VENUE = templateCategoryId('venue');

const item = (id: string, plan: number, extra: Partial<BudgetItemRecord> = {}): BudgetItemRecord => ({
  id, type: 'budgetItem', updatedAt: 1, deleted: false, title: id, plan, currency: 'EUR', note: '', categoryId: CATERING, ...extra,
});
const share = (categoryId: string, plan: number): BudgetItemRecord =>
  item(budgetIdForStart(categoryId), plan, { title: '', categoryId });
const planned = (items: readonly BudgetItemRecord[]) => plannedBudget(items, [], headcount([]), undefined);
const total = (items: readonly BudgetItemRecord[]) => planned(items).reduce((sum, { plan }) => sum + plan, 0);

describe('Anteil einer Kategorie', () => {
  it('ist ein Posten mit Kategorie, aber ohne Titel und Dienstleister', () => {
    expect(isShare(share(CATERING, 1))).toBe(true);
    expect(isShare(item('x', 1, { title: '  ' }))).toBe(true);
    expect(isShare(item('x', 1))).toBe(false);
    expect(isShare(item('x', 1, { title: '', vendorId: 'v' }))).toBe(false);
    expect(isShare(item('x', 1, { title: '', categoryId: undefined }))).toBe(false);
  });

  it('hält die Summe, bis die einzelnen Posten ihn übersteigen; danach wächst sie um das Mehr', () => {
    const parts = [share(CATERING, 700)];
    for (let spent = 100; spent <= 1000; spent += 100) {
      parts.push(item(`Posten ${spent}`, 100));
      expect(total(parts)).toBe(Math.max(700, spent));
    }
  });

  it('ergibt auf beiden Geräten dasselbe, gleich in welcher Reihenfolge die Datensätze ankamen', () => {
    const records = [{ ...share(CATERING, 700), includes: VENUE }, item('zweiter', 300, { title: '' }), item('Torte', 250), item('Saal', 100, { categoryId: VENUE })];
    const key = (items: readonly BudgetItemRecord[]) =>
      planned(items).map(({ id, plan }) => `${id}:${plan}`).sort().join();
    expect(key([...records].reverse())).toBe(key(records));
    expect(total(records)).toBe(1000);
  });

  it('nimmt einen umgezogenen Anteil nicht noch einmal auf', () => {
    const moved = { ...share(VENUE, 200), title: 'Saal und Location', categoryId: CATERING };
    expect(shareOf(moved, [moved, share(CATERING, 700)])).toBeUndefined();
    expect(total([moved, share(CATERING, 700)])).toBe(900);
  });

  it('gilt auch nach dem Löschen der Kategorie weiter: Die Summe springt nicht', () => {
    // Die Rechnung liest nur die Kennung der Kategorie, nicht ihren Datensatz.
    const own = share('eigene-kategorie', 500);
    expect(total([own, item('Feuerwerk', 200, { categoryId: 'eigene-kategorie' })])).toBe(500);
  });
});

describe('Ganz bezahlter Anteil', () => {
  const own = share(CATERING, 7000);
  const cake = item('Torte', 3000);
  const flowers = item('Blumen', 1000);
  const pay = (amount: number, extra: Partial<PaymentRecord> = {}): PaymentRecord => ({
    id: `p${amount}`, type: 'payment', updatedAt: 1, deleted: false, budgetItemId: own.id, amount, currency: 'EUR', date: '2027-01-01', kind: 'deposit', ...extra,
  });
  const plan = (items: readonly BudgetItemRecord[], payments: readonly PaymentRecord[], rate?: number) =>
    plannedBudget(items, payments, headcount([]), rate).map((entry) => entry.plan);

  it('steht mit seinem Rest fest: Weitere Posten kommen obendrauf', () => {
    expect(plan([own, cake, flowers], [pay(1000), pay(3000, { settles: 4000 })])).toEqual([4000, 3000, 1000]);
  });

  it('ist wieder offen, sobald die Zahlungen ihn nicht mehr decken', () => {
    expect(plan([own, cake, flowers], [pay(3000, { settles: 4000 })])).toEqual([3000, 3000, 1000]);
  });

  it('steht auch bei einem anderen Tageskurs fest, solange die Zahlung einen fixierten Kurs hat', () => {
    const paid = [pay(100_000_000, { currency: 'VND', fixedRate: 25_000, settles: 4000_00 })];
    const items = [{ ...own, plan: 7000_00 }, { ...cake, plan: 75_000_000, currency: 'VND' as const }];
    for (const rate of [25_000, 30_000, undefined]) expect(plan(items, paid, rate)[0]).toBe(4000_00);
  });

  it('gilt nur am Anteil: An einem Posten mit Titel bestimmt sein eigener Planbetrag', () => {
    expect(plan([cake], [pay(2000, { budgetItemId: cake.id, settles: 2000 })])).toEqual([3000]);
  });
});
