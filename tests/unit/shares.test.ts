import { describe, expect, it } from 'vitest';
import { effectivePlan, headcount, headFor } from '../../src/lib/model/headcount';
import { budgetIdForStart, templateCategoryId } from '../../src/lib/model/ids';
import { openPayments } from '../../src/lib/model/instalments';
import { closesShare, finalDay, isShare, plannedBudget, shareOf } from '../../src/lib/model/shares';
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
    expect(plan([own, cake, flowers], [pay(1000), pay(3000, { settles: { plan: 4000 } })])).toEqual([4000, 3000, 1000]);
  });

  it('ist wieder offen, sobald die Zahlungen ihn nicht mehr decken', () => {
    expect(plan([own, cake, flowers], [pay(3000, { settles: { plan: 4000 } })])).toEqual([3000, 3000, 1000]);
  });

  it.each([{ fixedRate: 25_000 }, {}])('steht bei jedem Tageskurs fest, mit und ohne fixierten Kurs (%o)', (fixed) => {
    const paid = [pay(100_000_000, { currency: 'VND', ...fixed, settles: { plan: 4000_00, rate: 25_000 } })];
    const items = [{ ...own, plan: 7000_00 }, { ...cake, plan: 75_000_000, currency: 'VND' as const }];
    for (const rate of [24_900, 25_000, 30_000, undefined]) expect(plan(items, paid, rate)[0]).toBe(4000_00);
  });

  it('gilt nur am Anteil: An einem Posten mit Titel bestimmt sein eigener Planbetrag', () => {
    expect(plan([cake], [pay(2000, { budgetItemId: cake.id, settles: { plan: 2000 } })])).toEqual([3000]);
  });

  it('steht erst ab dem Tag der Zahlung fest, nicht schon, wenn sie für später eingetragen ist', () => {
    const payments = [pay(4000, { settles: { plan: 4000 } })];
    const on = (today: string) =>
      plannedBudget([own, cake, flowers], payments, headcount([]), undefined, { today }).map((entry) => entry.plan);
    expect(on('2026-12-31')).toEqual([3000, 3000, 1000]);
    expect(on('2027-01-01')).toEqual([4000, 3000, 1000]);
  });

  it('schließt mit der Zahlung ab, die den Rest deckt oder übersteigt, nicht mit einer weiteren danach', () => {
    const open = { ...own, plan: 4000 };
    expect(closesShare(open, pay(3999), [], undefined)).toBe(false);
    expect(closesShare(open, pay(4000), [], undefined)).toBe(true);
    expect(closesShare(open, pay(3500), [pay(1000)], undefined)).toBe(true);
    expect(closesShare(open, pay(500), [pay(4000)], undefined)).toBe(false);
    expect(closesShare({ ...open, title: 'Bankett' }, pay(4000), [], undefined)).toBe(false);
  });
});

describe('Frist des Anteils', () => {
  const own = { ...share(CATERING, 7000), dueDate: '2027-06-01' };
  const due = (items: readonly BudgetItemRecord[], payments: readonly PaymentRecord[] = []) =>
    openPayments(plannedBudget(items, payments, headcount([]), undefined), payments, headcount([]), undefined);
  const sum = (items: readonly BudgetItemRecord[], payments: readonly PaymentRecord[] = []) =>
    due(items, payments).reduce((all, { rest }) => all + rest!, 0);
  const deposit = (budgetItemId: string, amount: number): PaymentRecord => ({
    id: `d${amount}`, type: 'payment', updatedAt: 1, deleted: false, budgetItemId, amount, currency: 'EUR', date: '2027-01-01', kind: 'deposit',
  });

  it('gilt für jeden Posten darin: Fällig bleibt dasselbe, wie auch immer das Paar ihn aufteilt', () => {
    for (const split of [[], [1000], [1000, 2000], [7000], [3000, 4000]]) {
      expect(sum([own, ...split.map((plan, index) => item(`Posten ${index}`, plan))])).toBe(7000);
    }
  });

  it('bleibt bestehen, wenn die Anzahlung am Anteil hängt oder zum neuen Posten umzieht', () => {
    const band = item('Band', 6500);
    expect(due([own, band], [deposit(own.id, 1000)])).toMatchObject([{ item: { id: 'Band' }, rest: 6500 }]);
    expect(due([own, band], [deposit('Band', 6500)])).toMatchObject([{ item: { id: own.id }, rest: 500 }]);
  });

  it('überstimmt keine eigene Frist', () => {
    expect(due([own, item('Band', 7000, { dueDate: '2027-02-01' })])).toMatchObject([{ dueDate: '2027-02-01' }]);
  });

  it('wird an einem ganz bezahlten Anteil nicht wieder fällig, gilt für die übrigen Posten aber weiter', () => {
    const paid = { ...deposit(own.id, 4000), settles: { plan: 4000 } };
    expect(due([own, item('Band', 3000)], [paid])).toMatchObject([{ item: { id: 'Band' }, dueDate: '2027-06-01' }]);
  });
});

describe('Mitwachsender Anteil', () => {
  const own = { ...share(CATERING, 7000), forGuests: 100 };
  const cake = item('Torte', 3000);
  const at = (persons: number, items: readonly BudgetItemRecord[] = [own, cake]) =>
    plannedBudget(items, [], headFor(persons, headcount([])), undefined).map((entry) => [entry.id, entry.plan]);

  it('wächst im Verhältnis der Gästezahl; davon geht ab, was einzeln eingetragen ist', () => {
    expect(at(100)).toEqual([[own.id, 4000], ['Torte', 3000]]);
    expect(at(150)).toEqual([[own.id, 7500], ['Torte', 3000]]);
    expect(at(50)).toEqual([[own.id, 500], ['Torte', 3000]]);
  });

  it('fehlt, wenn er mit weniger Gästen ganz verplant ist', () => {
    expect(at(20)).toEqual([['Torte', 3000]]);
  });

  it('wird beim erneuten Auflösen nicht noch einmal hochgerechnet', () => {
    const head = headFor(150, headcount([]));
    const [resolved] = plannedBudget([own], [], head, undefined);
    expect(effectivePlan(resolved!, head)).toBe(10_500);
  });
});

describe('Zuschläge am Anteil', () => {
  // 100 € je Person, 100 Gäste, 5 % Service und darauf 10 % Steuer: 10.000 × 1,05 × 1,10 = 11.550 €.
  const own = { ...share(CATERING, 100_00), per: 'person' as const, service: 5, tax: 10, dueDate: '2027-06-01' };
  const head = headcount([], { total: 100 });
  const resolved = (items: readonly BudgetItemRecord[]) => plannedBudget(items, [], head, undefined);

  it('zieht vom Endpreis ab, was einzeln darin steht, auch mit dessen Zuschlag', () => {
    const [left, cake] = resolved([own, item('Torte', 1_000_00, { tax: 8 })]);
    // Torte: 1.000 € + 8 % = 1.080 €; vom Anteil bleiben 11.550 − 1.080 = 10.470 €.
    expect(cake!.plan).toBe(1_080_00);
    expect(left!.plan).toBe(10_470_00);
  });

  it('rechnet die Zuschläge beim Fälligen nicht ein zweites Mal hinein', () => {
    const items = resolved([own, item('Torte', 1_000_00)]);
    const due = openPayments(items, [], head, undefined);
    expect(due.map(({ item: entry, rest }) => [entry.id, rest])).toEqual([
      [own.id, 10_550_00],
      ['Torte', 1_000_00],
    ]);
  });
});

describe('Frist aus Raten', () => {
  const WEDDING = '2027-06-12';
  const instalments = [
    { id: 'a', percent: 30, due: { date: '2027-01-15' } },
    { id: 'b', due: { offsetDays: -7 } },
  ];
  const own = { ...share(CATERING, 7000), instalments };

  it('ist der Tag der letzten Rate; eine eigene Frist geht vor, ein Abstand braucht das Datum', () => {
    expect(finalDay(own, WEDDING)).toBe('2027-06-05');
    expect(finalDay({ ...own, dueDate: '2027-04-01' }, WEDDING)).toBe('2027-04-01');
    expect(finalDay(own, undefined)).toBeUndefined();
    expect(finalDay(undefined, WEDDING)).toBeUndefined();
  });

  it('erbt ein Posten im Anteil; der Anteil selbst bleibt bei seinen Raten', () => {
    const [left, band] = plannedBudget([own, item('Band', 3000)], [], headcount([]), undefined, {
      weddingDate: WEDDING,
    });
    expect(band!.dueDate).toBe('2027-06-05');
    expect(left!.dueDate).toBeUndefined();
    const due = openPayments([left!, band!], [], headcount([]), undefined, { weddingDate: WEDDING });
    // Vom Anteil bleiben 4.000: 30 % = 1.200, Rest 2.800.
    expect(due.map(({ key, dueDate, rest }) => [key, dueDate, rest])).toEqual([
      [`${own.id}:a`, '2027-01-15', 1200],
      ['Band', '2027-06-05', 3000],
      [`${own.id}:b`, '2027-06-05', 2800],
    ]);
  });
});
