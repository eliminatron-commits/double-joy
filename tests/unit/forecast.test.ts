import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { forecast as appForecast, pot, potStand, setSavings } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { forecast, potToday, type Forecast, type ForecastInput } from '../../src/lib/model/forecast';
import { headcount } from '../../src/lib/model/headcount';
import { obligations, type Obligation } from '../../src/lib/model/instalments';
import type { BudgetItemRecord, Currency, DataOf, PaymentRecord } from '../../src/lib/model/types';

const base = { updatedAt: 1, deleted: false } as const;
const TODAY = '2026-11-15';
const WEDDING = '2027-03-20';
const RATE = 27_000;

type Savings = DataOf<'savings'>;

const savings = (saved: number, monthly: number, extra: Partial<Savings> = {}): Savings => ({
  saved, monthly, currency: 'EUR', asOf: TODAY, counted: [], ...extra,
});
const item = (id: string, plan: number, extra: Partial<BudgetItemRecord> = {}): BudgetItemRecord => ({
  ...base, id, type: 'budgetItem', title: id, plan, currency: 'EUR', note: '', ...extra,
});
const owe = (key: string, rest: number | undefined, dueDate?: string, extra: Partial<Obligation> = {}): Obligation => ({
  key, item: item(key, rest ?? 0), rest, dueDate, currency: 'EUR', ...extra,
});
const pay = (amount: number, date: string, extra: Partial<PaymentRecord> = {}): PaymentRecord => ({
  ...base, id: `z-${date}-${amount}`, type: 'payment', budgetItemId: 'p', amount, currency: 'EUR', date, kind: 'deposit',
  ...extra,
});

const input = (extra: Partial<ForecastInput> = {}): ForecastInput => ({
  savings: savings(1_000_00, 500_00), obligations: [], payments: [], weddingDate: WEDDING, rate: undefined, today: TODAY,
  ...extra,
});
const run = (extra: Partial<ForecastInput> = {}): Forecast => forecast(input(extra))!;
const balances = (result: Forecast): number[] => result.months.map(({ balance }) => balance);

/** Kleiner fester Zufallsgenerator (mulberry32), damit jeder Lauf dieselben Zahlen prüft. */
function random(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4_294_967_296) * below);
  };
}

describe('Monatsreihe', () => {
  const dues = [owe('dez', 800_00, '2026-12-01'), owe('feb', 2_000_00, '2027-02-10'), owe('offen', 600_00)];

  it('läuft über den Jahreswechsel ohne Lücken vom laufenden Monat bis zum Fest', () => {
    const result = run({ obligations: dues });
    expect(result.months.map(({ month, income, due, balance }) => [month, income, due, balance])).toEqual([
      ['2026-11', 0, 0, 1_000_00],
      ['2026-12', 500_00, 800_00, 700_00],
      ['2027-01', 500_00, 0, 1_200_00],
      ['2027-02', 500_00, 2_000_00, -300_00],
      ['2027-03', 500_00, 600_00, -400_00],
    ]);
    expect(result.months.map(({ entries }) => entries.map(({ key }) => key)))
      .toEqual([[], ['dez'], [], ['feb'], ['offen']]);
    expect(result).toMatchObject({ currency: 'EUR', now: 1_000_00 });
  });

  it('zählt Beträge ohne Tag zum Monat der Hochzeit und nennt sie', () => {
    const result = run({ obligations: [...dues, owe('auch', 50_00)] });
    expect(result.months.at(-1)).toMatchObject({ month: '2027-03', due: 650_00 });
    expect(result.undated).toEqual({ count: 2, amount: 650_00 });
    expect(run().undated).toEqual({ count: 0, amount: 0 });
  });

  it('zählt Überfälliges zum laufenden Monat', () => {
    const result = run({ obligations: [owe('alt', 300_00, '2026-05-01'), owe('gestern', 100_00, '2026-11-14')] });
    expect(result.months[0]).toMatchObject({ month: '2026-11', due: 400_00, balance: 600_00 });
    expect(result.months.map(({ due }) => due).slice(1)).toEqual([0, 0, 0, 0]);
    expect(result.undated.count).toBe(0);
  });

  it('reicht bis zur letzten Zahlung nach dem Fest', () => {
    const result = run({ obligations: [owe('nachher', 100_00, '2027-05-31'), owe('offen', 10_00)] });
    expect(result.months.map(({ month }) => month).slice(-3)).toEqual(['2027-03', '2027-04', '2027-05']);
    expect(result.months.map(({ due }) => due).slice(-3)).toEqual([10_00, 0, 100_00]);
  });

  it('bleibt über mehrere Jahre lückenlos', () => {
    const months = run({ weddingDate: '2029-01-06' }).months.map(({ month }) => month);
    expect(months).toHaveLength(27);
    expect(months[0]).toBe('2026-11');
    expect(months.at(-1)).toBe('2029-01');
    for (let index = 1; index < months.length; index += 1) {
      const [year, month] = months[index - 1]!.split('-').map(Number) as [number, number];
      expect(months[index]).toBe(month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`);
    }
  });

  it('hat nach dem Fest nur noch den laufenden Monat, auch für Beträge ohne Tag', () => {
    const result = run({ weddingDate: '2026-09-01', obligations: [owe('offen', 100_00)] });
    expect(result.months.map(({ month, due, balance }) => [month, due, balance]))
      .toEqual([['2026-11', 100_00, 900_00]]);
  });
});

describe('Reicht das Geld?', () => {
  it('ja: kein Fehlbetrag, der knappste Monat ist genannt', () => {
    const result = run({ obligations: [owe('dez', 1_200_00, '2026-12-01')] });
    expect(result.short).toBeUndefined();
    expect(result.tightest).toMatchObject({ month: '2026-12', balance: 300_00 });
  });

  it('genau aufgebraucht reicht noch', () => {
    expect(run({ obligations: [owe('feb', 2_500_00, '2027-02-01')] }).short).toBeUndefined();
  });

  it('nein: erster knapper Monat, Betrag dort, schlechtester Betrag und Mehrrate', () => {
    const result = run({
      obligations: [owe('dez', 800_00, '2026-12-01'), owe('feb', 2_000_00, '2027-02-10'), owe('offen', 650_00)],
    });
    // Februar: 300 € in 3 Monatsbeträgen = 100 €; März: 450 € in 4 = 112,50 €, aufgerundet auf volle 10 €.
    expect(result.short).toEqual({ month: '2027-02', amount: 300_00, most: 450_00, extra: 120_00 });
    expect(result.tightest.month).toBe('2027-03');
  });

  it('rundet die Mehrrate in Đồng auf volle 100.000 ₫ auf', () => {
    const pot = savings(10_000_000, 5_000_000, { currency: 'VND' });
    const short = (rest: number) =>
      run({ savings: pot, obligations: [owe('feb', rest, '2027-02-01', { currency: 'VND' })] }).short;
    expect(short(40_000_000)).toEqual({ month: '2027-02', amount: 15_000_000, most: 15_000_000, extra: 5_000_000 });
    expect(short(40_000_001)?.extra).toBe(5_100_000);
  });

  it('nennt keine Mehrrate, wenn es schon im laufenden Monat nicht reicht', () => {
    const result = run({ obligations: [owe('jetzt', 1_500_00, '2026-11-20')] });
    expect(result.short).toEqual({ month: '2026-11', amount: 500_00, most: 500_00 });
  });

  it('nennt eine Mehrrate, die wirklich reicht, und einen Schritt weniger reicht nicht', () => {
    const next = random(3);
    let checked = 0;
    for (let round = 0; round < 1_500; round += 1) {
      const currency: Currency = next(2) === 0 ? 'EUR' : 'VND';
      const unit = currency === 'EUR' ? 100 : 25_000;
      const step = currency === 'EUR' ? 10_00 : 100_000;
      // Auch länger zurückliegend eingetragen: Dann steckt der Monatsbetrag schon im Topf.
      const asOf = ['2026-11-15', '2026-09-02', '2025-12-31'][next(3)]!;
      const pot = savings(next(20_000) * unit, next(1_000) * unit + next(2), { currency, asOf });
      const dues = Array.from({ length: 1 + next(8) }, (_, index) =>
        owe(
          `o${index}`,
          next(15_000) * unit + next(100),
          next(4) === 0 ? undefined : `202${6 + next(3)}-${String(1 + next(12)).padStart(2, '0')}-01`,
          { currency },
        ),
      );
      const before = run({ savings: pot, obligations: dues });
      const label = JSON.stringify({ pot, dues: dues.map(({ rest, dueDate }) => [rest, dueDate]) });
      const first = before.months[0]!;
      if (!before.months.some(({ balance }) => balance < 0)) {
        expect(before.short, label).toBeUndefined();
        continue;
      }
      expect(before.short, label).toBeDefined();
      expect(before.short!.most, label).toBe(-Math.min(...balances(before)));
      if (first.balance < 0) {
        expect(before.short!.extra, label).toBeUndefined();
        continue;
      }
      const extra = before.short!.extra!;
      expect(extra % step, label).toBe(0);
      // So trägt es das Paar ein: der Topf von heute, ab nächstem Monat der höhere Betrag.
      const again = (more: number) =>
        run({ savings: savings(before.now, pot.monthly + more, { currency }), obligations: dues });
      expect(Math.min(...balances(again(extra))), label).toBeGreaterThanOrEqual(0);
      expect(again(extra).short, label).toBeUndefined();
      expect(Math.min(...balances(again(extra - step))), label).toBeLessThan(0);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(200);
  });
});

describe('Währungen', () => {
  const inDong = (rest: number, extra: Partial<Obligation> = {}) =>
    owe('dong', rest, '2026-12-01', { currency: 'VND', ...extra });

  it('rechnet in die Währung des Topfs um', () => {
    expect(run({ obligations: [inDong(27_000_000)], rate: RATE }).months[1]!.due).toBe(1_000_00);
  });

  it('nimmt den Betrag, den das Budget in der Topfwährung nennt (fixierter Kurs), auch ohne geltenden Kurs', () => {
    const entry = inDong(65_000_000, { counter: 2_333_33 });
    expect(run({ obligations: [entry], rate: RATE }).months[1]!.due).toBe(2_333_33);
    expect(run({ obligations: [entry] }).months[1]!.due).toBe(2_333_33);
  });

  it('ist ohne Kurs undefined, sobald etwas umzurechnen wäre', () => {
    expect(forecast(input({ obligations: [inDong(27_000_000)] }))).toBeUndefined();
    expect(forecast(input({ payments: [pay(27_000_000, TODAY, { currency: 'VND' })] }))).toBeUndefined();
    expect(forecast(input({ obligations: [owe('unbekannt', undefined, '2026-12-01')], rate: RATE }))).toBeUndefined();
  });

  it('braucht ohne fremde Währung keinen Kurs', () => {
    expect(forecast(input({ obligations: [owe('a', 1_00)] }))).toBeDefined();
  });
});

describe('Was heute im Topf ist', () => {
  const stored = savings(1_000_00, 500_00, { asOf: '2026-09-10' });

  it('wächst ab dem Monat nach dem Eintragen um den Monatsbetrag', () => {
    expect(potToday(stored, [], undefined, '2026-09-30')).toBe(1_000_00);
    expect(potToday(stored, [], undefined, '2026-10-01')).toBe(1_500_00);
    expect(potToday(stored, [], undefined, '2027-01-01')).toBe(3_000_00);
    // Eine nachgehende Uhr zieht nichts ab.
    expect(potToday(stored, [], undefined, '2026-08-01')).toBe(1_000_00);
  });

  it('verliert, was nach dem Eintragen gezahlt wurde, und nichts davor oder Künftiges', () => {
    const payments = [
      pay(1_00, '2026-09-09'),
      pay(20_00, '2026-09-11'),
      pay(300_00, TODAY),
      pay(4_000_00, '2026-11-16'),
    ];
    expect(potToday(stored, payments, undefined, TODAY)).toBe(2_000_00 - 320_00);
  });

  it('zählt Zahlungen vom Tag des Eintragens nur, wenn sie da noch nicht eingetragen waren', () => {
    const before = pay(10_00, '2026-09-10');
    const after = pay(40_00, '2026-09-10');
    const own = { ...stored, counted: [before.id] };
    expect(potToday(own, [before, after], undefined, '2026-09-10')).toBe(960_00);
    // Eine spätere Korrektur oder ein Umzug beim Buchen stempelt die Zahlung neu: Das Geld fließt nicht noch einmal.
    expect(potToday(own, [{ ...before, updatedAt: 9_999, budgetItemId: 'neu' }, after], undefined, '2026-09-10')).toBe(960_00);
  });

  it('rechnet Zahlungen in der anderen Währung mit ihrem fixierten Kurs, sonst mit dem geltenden', () => {
    const fixed = pay(2_500_000, '2026-09-11', { currency: 'VND', fixedRate: 25_000 });
    const open = pay(2_700_000, '2026-09-12', { currency: 'VND' });
    expect(potToday(stored, [fixed], undefined, '2026-09-30')).toBe(900_00);
    expect(potToday(stored, [fixed, open], RATE, '2026-09-30')).toBe(800_00);
    expect(potToday(stored, [fixed, open], undefined, '2026-09-30')).toBeUndefined();
  });
});

describe('Zahlungen nach dem Eintragen werden abgezogen und nie doppelt', () => {
  const venue = item('p', 5_000_00, {
    instalments: [
      { id: 'a', percent: 40, due: { date: '2026-12-01' } },
      { id: 'b', due: { offsetDays: -7 } },
    ],
  });
  const pot = savings(3_000_00, 500_00);
  const at = (payments: readonly PaymentRecord[], today = TODAY): Forecast =>
    run({
      savings: pot,
      payments,
      today,
      obligations: obligations([venue], payments, headcount([]), undefined, { weddingDate: WEDDING, today }),
    });
  // 3.000 € + 4 × 500 € − 5.000 €
  const END = 0;

  it('vorher: beide Raten stehen aus', () => {
    expect(at([]).now).toBe(3_000_00);
    expect(at([]).months.map(({ due }) => due)).toEqual([0, 2_000_00, 0, 0, 3_000_00]);
    expect(balances(at([])).at(-1)).toBe(END);
  });

  it('eine heute eingetragene Zahlung senkt den Topf und die Rate, nicht das Ergebnis', () => {
    const after = at([pay(2_000_00, TODAY)]);
    expect(after.now).toBe(1_000_00);
    expect(after.months.map(({ due }) => due)).toEqual([0, 0, 0, 0, 3_000_00]);
    expect(balances(after).at(-1)).toBe(END);
  });

  it('eine künftige Zahlung steht in ihrem Monat und wird erst an ihrem Tag aus dem Topf genommen', () => {
    const payments = [pay(500_00, '2027-01-05')];
    const planned = at(payments);
    expect(planned.now).toBe(3_000_00);
    expect(planned.months.map(({ due }) => due)).toEqual([0, 1_500_00, 500_00, 0, 3_000_00]);
    expect(balances(planned).at(-1)).toBe(END);

    const later = at(payments, '2027-01-05');
    // Zwei Monatsbeträge sind dazugekommen, die 500 € sind weg.
    expect(later.now).toBe(3_500_00);
    expect(later.months.map(({ month, due }) => [month, due]))
      .toEqual([['2027-01', 1_500_00], ['2027-02', 0], ['2027-03', 3_000_00]]);
    expect(balances(later).at(-1)).toBe(END);
  });

  it('eine schon vor dem Eintragen geleistete Zahlung zählt nur gegen den Plan, nicht noch einmal gegen den Topf', () => {
    const before = at([pay(2_000_00, '2026-11-01')]);
    expect(before.now).toBe(3_000_00);
    expect(balances(before).at(-1)).toBe(END + 2_000_00);
  });
});

describe('Rücklage eintragen (savings.counted)', () => {
  const realToday = clock.today;
  let run = 0;
  let id = '';

  beforeEach(async () => {
    run += 1;
    clock.today = TODAY;
    await store.init({ dbName: `forecast-${run}` });
    await store.create('wedding', { date: WEDDING }, 'setting:wedding');
    ({ id } = await store.create('budgetItem', { title: 'Saal Mẫu', plan: 5_000_00, currency: 'EUR', note: '' }));
  });

  afterEach(() => {
    clock.today = realToday;
  });

  const enter = (amount: number, date: string) =>
    store.create('payment', { budgetItemId: id, amount, currency: 'EUR', date, kind: 'deposit' });

  it('zieht schon Abgezogenes nicht noch einmal ab, Späteres schon', async () => {
    const before = await enter(2_000_00, TODAY);
    await enter(700_00, '2026-12-01');
    await setSavings({ saved: 3_000_00, monthly: 0, currency: 'EUR', ...potStand() });
    expect(store.get('savings', 'setting:savings')!.counted).toEqual([before.id]);
    expect(pot()).toBe(3_000_00);
    // Am selben Tag nach dem Eintragen gezahlt.
    await enter(300_00, TODAY);
    expect(pot()).toBe(2_700_00);
    // Die schon vorher für später eingetragene Zahlung geht an ihrem Tag ab: 3.000 − 300 − 700.
    clock.today = '2026-12-01';
    expect(pot()).toBe(2_000_00);
  });

  it('zieht eine schon gezählte Zahlung ab, sobald sie auf einem späteren Tag liegt', async () => {
    const { id: payment } = await enter(2_000_00, TODAY);
    await setSavings({ saved: 3_000_00, monthly: 0, currency: 'EUR', ...potStand() });
    // Doch erst am 1. Dezember gezahlt: verlegt oder gelöscht und neu eingetragen, die Kennung ist dieselbe.
    await store.update('payment', payment, { date: '2026-12-01' });
    expect(pot()).toBe(3_000_00);
    clock.today = '2026-12-01';
    expect(pot()).toBe(1_000_00);
  });

  it('zählt die Zahlung eines gelöschten Postens nirgends', async () => {
    await setSavings({ saved: 3_000_00, monthly: 0, currency: 'EUR', ...potStand() });
    await enter(2_000_00, TODAY);
    expect(pot()).toBe(1_000_00);
    await store.remove(id);
    // Ohne Posten zählt die Zahlung nicht, und von ihm ist nichts mehr zu zahlen.
    expect(pot()).toBe(3_000_00);
    expect(appForecast()!.months.map(({ due }) => due)).toEqual([0, 0, 0, 0, 0]);
    expect(appForecast()!.short).toBeUndefined();
  });
});
