import { describe, expect, it } from 'vitest';
import { headcount } from '../../src/lib/model/headcount';
import {
  inPercent,
  instalmentAmounts,
  itemRest,
  obligations,
  openPayments,
  partsInCurrency,
  partsPaidBy,
  spreadPayments,
  type When,
} from '../../src/lib/model/instalments';
import type { BudgetItemRecord, Instalment, PaymentRecord } from '../../src/lib/model/types';

const base = { updatedAt: 1, deleted: false } as const;
const RATE = 27_000;
const WEDDING = '2027-06-12';
const TODAY = '2027-03-01';
const NOW: When = { weddingDate: WEDDING, today: TODAY };

const item = (id: string, plan: number, extra: Partial<BudgetItemRecord> = {}): BudgetItemRecord => ({
  ...base, id, type: 'budgetItem', title: id, plan, currency: 'EUR', note: '', ...extra,
});
let paymentNumber = 0;
const pay = (budgetItemId: string, amount: number, extra: Partial<PaymentRecord> = {}): PaymentRecord => ({
  ...base, id: `z${(paymentNumber += 1)}`, type: 'payment', budgetItemId, amount, currency: 'EUR', date: '2027-02-01',
  kind: 'deposit', ...extra,
});
const nobody = headcount([]);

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

/** 1 bis 12 Raten: Prozente auch über 100, feste Beträge auch über dem Plan, die letzte oft ohne Höhe. */
function randomInstalments(next: (below: number) => number, plan: number): Instalment[] {
  return Array.from({ length: 1 + next(12) }, (_, index) => {
    const kind = next(3);
    return {
      id: `r${index}`,
      ...(kind === 0 && { percent: next(25_001) / 100 }),
      ...(kind === 1 && { amount: next(2 * plan + 2) }),
    };
  });
}

const sum = (values: readonly (number | undefined)[]): number =>
  values.reduce<number>((all, value) => all + (value ?? 0), 0);

describe('Höhe der Raten', () => {
  it('nimmt Prozente und Beträge und gibt der letzten den Rest', () => {
    expect(instalmentAmounts(10_000_00, [{ id: 'a', percent: 30 }, { id: 'b', amount: 5_000_00 }, { id: 'c' }]))
      .toEqual([3_000_00, 5_000_00, 2_000_00]);
  });

  it('rechnet die letzte immer als Rest, auch wenn an ihr eine andere Höhe steht', () => {
    expect(instalmentAmounts(1_000, [{ id: 'a', percent: 30 }, { id: 'b', amount: 1 }])).toEqual([300, 700]);
    expect(instalmentAmounts(1_000, [{ id: 'a', percent: 30 }])).toEqual([1_000]);
  });

  it('rundet auf die kleinste Einheit, der Rest fängt die Rundung auf', () => {
    expect(instalmentAmounts(100_01, [{ id: 'a', percent: 33.33 }, { id: 'b', percent: 33.33 }, { id: 'c' }]))
      .toEqual([33_33, 33_33, 33_35]);
    expect(instalmentAmounts(100_000_001, [{ id: 'a', percent: 30 }, { id: 'b' }])).toEqual([30_000_000, 70_000_001]);
  });

  it('kappt Prozente über 100 und feste Beträge über dem Plan', () => {
    expect(instalmentAmounts(1_000, [{ id: 'a', percent: 150 }, { id: 'b' }])).toEqual([1_000, 0]);
    expect(instalmentAmounts(1_000, [{ id: 'a', percent: 60 }, { id: 'b', percent: 60 }, { id: 'c' }]))
      .toEqual([600, 400, 0]);
    expect(instalmentAmounts(1_000, [{ id: 'a', amount: 1_200 }, { id: 'b', amount: 100 }, { id: 'c' }]))
      .toEqual([1_000, 0, 0]);
  });

  it('ergibt bei Plan 0 lauter Nullen und ohne Raten nichts', () => {
    expect(instalmentAmounts(0, [{ id: 'a', percent: 30 }, { id: 'b', amount: 5 }, { id: 'c' }])).toEqual([0, 0, 0]);
    expect(instalmentAmounts(1_000, [])).toEqual([]);
  });

  it('ergibt für viele erzeugte Beträge und Prozente zusammen immer den Planbetrag', () => {
    const next = random(1);
    for (let round = 0; round < 5_000; round += 1) {
      const plan = next(3) === 0 ? next(1_000) : next(2_000_000_000);
      const instalments = randomInstalments(next, plan);
      const amounts = instalmentAmounts(plan, instalments);
      const label = `${plan}: ${JSON.stringify(instalments)}`;
      expect(amounts, label).toHaveLength(instalments.length);
      expect(sum(amounts), label).toBe(plan);
      let left = plan;
      for (const [index, amount] of amounts.entries()) {
        const { percent, amount: fixed = 0 } = instalments[index]!;
        const wanted = percent === undefined ? fixed : Math.round((plan * percent) / 100);
        const last = index === amounts.length - 1;
        expect(amount, label).toBe(last ? left : Math.min(left, wanted));
        expect(Number.isInteger(amount) && amount >= 0, label).toBe(true);
        left -= amount;
      }
    }
  });
});

describe('Feste Beträge als Anteile (Währungswechsel)', () => {
  it('macht aus Beträgen Prozente mit zwei Stellen und lässt Frist und Kennung stehen', () => {
    const due = { offsetDays: -30 };
    expect(inPercent(90_000_000, [{ id: 'a', amount: 30_000_000, due }, { id: 'b', amount: 45_000_000 }, { id: 'c' }]))
      .toEqual([{ id: 'a', percent: 33.33, due }, { id: 'b', percent: 50 }, { id: 'c' }]);
  });

  it('lässt Prozente, wie sie sind, und geht nie über 100', () => {
    expect(inPercent(1_000, [{ id: 'a', percent: 30 }, { id: 'b', amount: 2_000 }]))
      .toEqual([{ id: 'a', percent: 30 }, { id: 'b', percent: 100 }]);
  });

  it('lässt ohne Planbetrag die Beträge weg, statt durch null zu teilen', () => {
    expect(inPercent(0, [{ id: 'a', amount: 30_000_000 }])).toStrictEqual([{ id: 'a' }]);
  });
});

describe('Offener Rest eines Postens', () => {
  const venue = item('saal', 90_000_000, { currency: 'VND' });

  it('ist ohne Zahlung der Planbetrag, dazu derselbe Wert in der anderen Währung', () => {
    expect(itemRest(item('s', 27_000_000, { currency: 'VND' }), [], nobody, RATE))
      .toEqual({ rest: 27_000_000, counter: 1_000_00 });
    expect(itemRest(item('s', 1_000_00), [], nobody, undefined)).toEqual({ rest: 1_000_00 });
  });

  it('zieht nur die Zahlungen dieses Postens ab', () => {
    expect(itemRest(item('s', 1_000), [pay('s', 300), pay('anderer', 500)], nobody, undefined).rest).toBe(700);
  });

  it('ist 0, wenn so viel oder mehr gezahlt ist als geplant', () => {
    expect(itemRest(item('s', 1_000), [pay('s', 1_000)], nobody, RATE).rest).toBe(0);
    expect(itemRest(item('s', 1_000), [pay('s', 4_000)], nobody, RATE).rest).toBe(0);
    expect(itemRest(item('s', 0), [], nobody, RATE).rest).toBe(0);
  });

  it('rechnet eine Zahlung in der anderen Währung mit ihrem fixierten Kurs, nicht mit dem geltenden', () => {
    const paid = [pay(venue.id, 1_000_00, { fixedRate: 25_000 })];
    // 90 Mio. − 25 Mio.; in Euro zeigt das Budget 3.333,33 € − 1.000 €.
    expect(itemRest(venue, paid, nobody, RATE)).toEqual({ rest: 65_000_000, counter: 2_333_33 });
    expect(itemRest(venue, paid, nobody, undefined).rest).toBe(65_000_000);
  });

  it('nimmt für den Posten in Euro ebenso den fixierten Kurs der Đồng-Zahlung', () => {
    const paid = [pay('s', 50_000_000, { currency: 'VND', fixedRate: 25_000 })];
    expect(itemRest(item('s', 5_000_00), paid, nobody, undefined).rest).toBe(3_000_00);
    expect(itemRest(item('s', 5_000_00), paid, nobody, RATE).rest).toBe(3_000_00);
  });

  it('nennt ohne jeden Kurs keinen Rest, außer die Postenwährung allein deckt ihn', () => {
    const euro = pay(venue.id, 1_000_00);
    expect(itemRest(venue, [euro], nobody, undefined).rest).toBeUndefined();
    const full = pay(venue.id, 90_000_000, { currency: 'VND' });
    expect(itemRest(venue, [euro, full], nobody, undefined).rest).toBe(0);
  });

  it('rechnet mit dem Endpreis für die eigene Gästezahl', () => {
    const catering = item('essen', 5_000_000, { currency: 'VND', per: 'table', service: 10 });
    const head = headcount([], { total: 120 });
    expect(itemRest(catering, [pay('essen', 6_000_000, { currency: 'VND' })], head, undefined).rest).toBe(60_000_000);
  });
});

describe('Was noch zu zahlen ist, ohne Raten', () => {
  const photo = item('foto', 1_000_00, { dueDate: '2027-05-01' });

  it('ist ein Eintrag mit dem offenen Rest und der Frist des Postens', () => {
    expect(obligations([photo], [pay('foto', 300_00)], nobody, undefined, NOW)).toEqual([
      { key: 'foto', item: photo, dueDate: '2027-05-01', rest: 700_00, currency: 'EUR' },
    ]);
  });

  it('ist leer, wenn alles bezahlt ist oder der Plan unter das Gezahlte gefallen ist', () => {
    expect(obligations([photo], [pay('foto', 1_000_00)], nobody, undefined, NOW)).toEqual([]);
    expect(obligations([item('foto', 200_00)], [pay('foto', 300_00)], nobody, undefined, NOW)).toEqual([]);
  });

  it('führt eine künftige Zahlung als eigenen Eintrag und zählt sie erst ab ihrem Tag als bezahlt', () => {
    const later = pay('foto', 300_00, { date: '2027-04-01' });
    expect(obligations([photo], [later], nobody, undefined, NOW)).toEqual([
      { key: later.id, item: photo, dueDate: '2027-04-01', rest: 300_00, currency: 'EUR', payment: later },
      { key: 'foto', item: photo, dueDate: '2027-05-01', rest: 700_00, currency: 'EUR' },
    ]);
    for (const today of ['2027-04-01', '2027-04-02', undefined]) {
      const open = obligations([photo], [later], nobody, undefined, { weddingDate: WEDDING, today });
      expect(open.map(({ key, rest }) => [key, rest]), String(today)).toEqual([['foto', 700_00]]);
    }
  });

  it('nennt neben einer künftigen Zahlung, die alles deckt oder übersteigt, keinen weiteren Rest', () => {
    for (const amount of [1_000_00, 1_500_00]) {
      const later = pay('foto', amount, { date: '2027-04-01' });
      const open = obligations([photo], [later], nobody, undefined, NOW);
      expect(open.map(({ key, rest }) => [key, rest])).toEqual([[later.id, amount]]);
    }
  });

  it('führt eine künftige Zahlung auch an einem Posten ohne Planbetrag', () => {
    // Gebucht ohne Preis, die Anzahlung ist schon für später eingetragen.
    const later = pay('band', 200_00, { date: '2027-04-01' });
    const open = obligations([item('band', 0)], [later], nobody, undefined, NOW);
    expect(open.map(({ key, rest }) => [key, rest])).toEqual([[later.id, 200_00]]);
  });

  it('führt eine künftige Zahlung auch, wenn der Planbetrag schon bezahlt ist', () => {
    const later = pay('foto', 150_00, { date: '2027-04-01' });
    const open = obligations([photo], [pay('foto', 1_000_00), later], nobody, undefined, NOW);
    expect(open.map(({ key, rest }) => [key, rest])).toEqual([[later.id, 150_00]]);
  });

  it('rechnet eine künftige Zahlung in der anderen Währung mit ihrem fixierten Kurs', () => {
    const venue = item('saal', 90_000_000, { currency: 'VND' });
    const later = pay('saal', 1_000_00, { date: '2027-04-01', fixedRate: 25_000 });
    const [planned, open, ...more] = obligations([venue], [later], nobody, RATE, NOW);
    expect(more).toEqual([]);
    expect(planned).toMatchObject({ rest: 25_000_000, currency: 'VND', counter: 1_000_00 });
    expect(open).toMatchObject({ key: 'saal', rest: 65_000_000, currency: 'VND' });
  });

  it('nimmt für eine künftige Zahlung ohne fixierten Kurs den geltenden', () => {
    const venue = item('saal', 90_000_000, { currency: 'VND' });
    const later = pay('saal', 1_000_00, { date: '2027-04-01' });
    expect(obligations([venue], [later], nobody, RATE, NOW).map(({ rest }) => rest)).toEqual([27_000_000, 63_000_000]);
  });

  it('lässt neben einer künftigen Euro-Zahlung über den ganzen Đồng-Betrag keinen Rundungsrest stehen', () => {
    // 10.000.000 ₫ sind 370,37 €. Ist die Zahlung geleistet, gilt der Posten als bezahlt; vorher darf neben ihr
    // deshalb nichts weiter offen stehen (370,37 € × 27.000 = 9.999.990 ₫).
    const flowers = item('blumen', 10_000_000, { currency: 'VND' });
    const later = pay('blumen', 370_37, { date: '2027-04-01' });
    expect(obligations([flowers], [later], nobody, RATE, { today: '2027-04-01' })).toEqual([]);
    expect(obligations([flowers], [later], nobody, RATE, NOW).map(({ key }) => key)).toEqual([later.id]);
  });
});

describe('Was noch zu zahlen ist, mit Raten', () => {
  const instalments: Instalment[] = [
    { id: 'a', percent: 30, due: { date: '2027-01-15' } },
    { id: 'b', percent: 50, due: { offsetDays: -30 } },
    { id: 'c', due: { offsetDays: -7 } },
  ];
  const venue = item('saal', 90_000_000, { currency: 'VND', instalments, dueDate: '2027-02-02' });
  const paid = (amount: number): PaymentRecord => pay('saal', amount, { currency: 'VND' });
  const rows = (items: readonly BudgetItemRecord[], payments: readonly PaymentRecord[], when: When = NOW) =>
    obligations(items, payments, nobody, undefined, when).map(({ key, dueDate, rest }) => [key, dueDate, rest]);

  it('listet jede Rate einzeln mit ihrem Tag; die Frist des ganzen Postens gilt daneben nicht', () => {
    const open = obligations([venue], [], nobody, undefined, NOW);
    expect(rows([venue], [])).toEqual([
      ['saal:a', '2027-01-15', 27_000_000],
      ['saal:b', '2027-05-13', 45_000_000],
      ['saal:c', '2027-06-05', 18_000_000],
    ]);
    expect(open.map(({ part }) => part)).toEqual([
      { id: 'a', index: 0, count: 3 },
      { id: 'b', index: 1, count: 3 },
      { id: 'c', index: 2, count: 3 },
    ]);
  });

  it('wandert mit dem Hochzeitsdatum, feste Tage bleiben', () => {
    expect(rows([venue], [], { weddingDate: '2027-09-04', today: TODAY }).map(([, day]) => day))
      .toEqual(['2027-01-15', '2027-08-05', '2027-08-28']);
  });

  it('hat ohne Hochzeitsdatum für Abstände keinen Tag; openPayments lässt sie dann weg', () => {
    expect(rows([venue], [], { today: TODAY }).map(([, day]) => day)).toEqual(['2027-01-15', undefined, undefined]);
    expect(openPayments([venue], [], nobody, undefined, { today: TODAY }).map(({ key }) => key)).toEqual(['saal:a']);
  });

  it('deckt mit Zahlungen die Raten in ihrer Reihenfolge', () => {
    expect(rows([venue], [paid(27_000_000)])).toEqual([
      ['saal:b', '2027-05-13', 45_000_000],
      ['saal:c', '2027-06-05', 18_000_000],
    ]);
    expect(rows([venue], [paid(20_000_000), paid(20_000_000)])).toEqual([
      ['saal:b', '2027-05-13', 32_000_000],
      ['saal:c', '2027-06-05', 18_000_000],
    ]);
    expect(rows([venue], [paid(80_000_000)])).toEqual([['saal:c', '2027-06-05', 10_000_000]]);
    expect(rows([venue], [paid(90_000_000)])).toEqual([]);
    expect(rows([venue], [paid(95_000_000)])).toEqual([]);
  });

  it('führt nach einer Preiserhöhung den Zuwachs der ersten Rate wieder als offen', () => {
    expect(rows([{ ...venue, plan: 100_000_000 }], [paid(27_000_000)]).map(([, , rest]) => rest))
      .toEqual([3_000_000, 50_000_000, 20_000_000]);
  });

  it('lässt Raten weg, für die nach festen Beträgen über dem Plan nichts bleibt', () => {
    const fixed = item('saal', 60_000_000, {
      currency: 'VND',
      instalments: [{ id: 'a', amount: 50_000_000 }, { id: 'b', amount: 30_000_000 }, { id: 'c' }],
    });
    expect(rows([fixed], []).map(([key, , rest]) => [key, rest]))
      .toEqual([['saal:a', 50_000_000], ['saal:b', 10_000_000]]);
  });

  it('rechnet die Raten vom Endpreis für die Gästezahl', () => {
    const catering = item('essen', 5_000_000, {
      currency: 'VND', per: 'table', service: 10, instalments: [{ id: 'a', percent: 30 }, { id: 'b' }],
    });
    const amounts = (total: number) =>
      obligations([catering], [], headcount([], { total }), undefined, NOW).map(({ rest }) => rest);
    expect(amounts(120)).toEqual([19_800_000, 46_200_000]);
    expect(amounts(150)).toEqual([24_750_000, 57_750_000]);
  });

  it('nennt eine einzige Rate ohne Zählung', () => {
    const one = item('s', 1_000, { instalments: [{ id: 'a', due: { offsetDays: 0 } }] });
    const [only] = obligations([one], [], nobody, undefined, NOW);
    expect(only).toMatchObject({ key: 's:a', dueDate: WEDDING, rest: 1_000 });
    expect(only!.part).toBeUndefined();
  });

  it('lässt eine künftige Zahlung die früheste offene Rate übernehmen', () => {
    const later = paid(27_000_000);
    later.date = '2027-04-01';
    expect(rows([venue], [later])).toEqual([
      [later.id, '2027-04-01', 27_000_000],
      ['saal:b', '2027-05-13', 45_000_000],
      ['saal:c', '2027-06-05', 18_000_000],
    ]);
  });

  it('listet ohne Kurs alle Raten ohne Betrag, statt einen falschen zu nennen', () => {
    expect(rows([venue], [pay('saal', 100_00)]).map(([, , rest]) => rest)).toEqual([undefined, undefined, undefined]);
  });

  it('ergibt für viele erzeugte Pläne und Zahlungen zusammen immer den offenen Planbetrag', () => {
    const next = random(2);
    for (let round = 0; round < 3_000; round += 1) {
      const currency = next(2) === 0 ? 'EUR' : 'VND';
      const plan = 1 + next(2_000_000_000);
      const costs = item('p', plan, { currency, instalments: randomInstalments(next, plan) });
      const before = next(3) === 0 ? 0 : next(plan + (next(5) === 0 ? plan : 0));
      const open = Math.max(0, plan - before);
      // Künftige Zahlungen nur, wo noch etwas offen ist; der bezahlte Fall steht oben.
      const later = open > 0 && next(2) === 0 ? 1 + next(open + (next(5) === 0 ? plan : 0)) : 0;
      const payments = [
        ...(before ? [pay('p', before, { currency })] : []),
        ...(later ? [pay('p', later, { currency, date: '2027-04-01' })] : []),
      ];
      const entries = obligations([costs], payments, nobody, undefined, NOW);
      const label = JSON.stringify({ plan, before, later, instalments: costs.instalments });
      expect(sum(entries.map(({ rest }) => rest)), label).toBe(Math.max(open, later));
      expect(entries.every(({ rest }) => rest! > 0), label).toBe(true);
      expect(new Set(entries.map(({ key }) => key)).size, label).toBe(entries.length);

      // Offen sind immer die letzten Raten: Nur die früheste davon darf angebrochen sein.
      const full = instalmentAmounts(plan, costs.instalments!);
      const parts = entries.filter(({ payment }) => !payment);
      const expected = full
        .map((amount, index) => ({ key: `p:r${index}`, amount }))
        .filter(({ amount }) => amount > 0);
      const tail = expected.slice(expected.length - parts.length);
      expect(parts.map(({ key }) => key), label).toEqual(tail.map(({ key }) => key));
      for (const [index, part] of parts.entries()) {
        if (index === 0) expect(part.rest!, label).toBeLessThanOrEqual(tail[0]!.amount);
        else expect(part.rest, label).toBe(tail[index]!.amount);
      }
    }
  });
});

describe('Offene Zahlungen mit Tag', () => {
  it('stehen nach Tag, am selben Tag nach dem Posten; Überfälliges bleibt dabei', () => {
    const items = [
      item('b', 100, { dueDate: '2027-05-01' }),
      item('a', 100, { dueDate: '2027-05-01' }),
      item('alt', 100, { dueDate: '2027-01-01' }),
      item('ohne', 100),
    ];
    expect(openPayments(items, [], nobody, undefined, NOW).map((entry) => entry.item.id)).toEqual(['alt', 'a', 'b']);
    expect(obligations(items, [], nobody, undefined, NOW).map((entry) => entry.item.id)).toContain('ohne');
  });
});

describe('Beglichene Raten bleiben zu (parts)', () => {
  const instalments: Instalment[] = [
    { id: 'a', percent: 30, due: { date: '2027-01-15' } },
    { id: 'b', percent: 40, due: { offsetDays: -30 } },
    { id: 'c', due: { offsetDays: -7 } },
  ];
  // 50 € je Person, bei 100 Gästen 5.000 €: a = 1.500 €, b = 2.000 €, c = 1.500 €.
  const food = item('essen', 50_00, { per: 'person', instalments });
  const guests = (total: number) => headcount([], { total });
  const paidA = () => pay('essen', 1_500_00, { parts: [{ id: 'a', amount: 1_500_00, of: 1_500_00 }] });
  const rows = (
    costs: BudgetItemRecord,
    payments: readonly PaymentRecord[],
    total = 100,
    rate: number | undefined = undefined,
  ) => obligations([costs], payments, guests(total), rate, NOW).map(({ key, rest }) => [key.split(':')[1] ?? key, rest]);

  it.each([
    // 6.000 €: b = 2.400 €, c = 6.000 − 1.500 − 2.400 = 2.100 € (1.800 € und die 300 € Unterschied aus a).
    ['mehr Gäste', 50_00, 120, 2_400_00, 2_100_00],
    ['höherer Preis', 60_00, 100, 2_400_00, 2_100_00],
    // 4.000 €: b = 1.600 €, c = 4.000 − 1.500 − 1.600 = 900 € (1.200 € abzüglich der 300 € zu viel an a).
    ['weniger Gäste', 50_00, 80, 1_600_00, 900_00],
    ['niedrigerer Preis', 40_00, 100, 1_600_00, 900_00],
  ])('%s: Die erste Rate bleibt bezahlt, den Unterschied trägt die letzte', (_what, plan, total, b, c) => {
    expect(rows({ ...food, plan }, [paidA()], total)).toEqual([['b', b], ['c', c]]);
  });

  it('nimmt, was der letzten nicht mehr abzuziehen ist, von der davor, nie von der bezahlten', () => {
    // 40 Gäste: 2.000 €, noch 500 € offen. b wäre 800 €, für c blieben 500 − 800 = −300 €.
    expect(rows(food, [paidA()], 40)).toEqual([['b', 500_00]]);
    // 20 Gäste: 1.000 € und damit weniger als schon gezahlt.
    expect(rows(food, [paidA()], 20)).toEqual([]);
  });

  // 90 Mio. ₫ in 30 %, 50 % und Rest: 27, 45 und 18 Mio. Die erste ist mit 1.000 € beglichen (bei 27.000 genau).
  const venue = item('saal', 90_000_000, {
    currency: 'VND',
    instalments: [{ id: 'a', percent: 30 }, { id: 'b', percent: 50 }, { id: 'c' }],
  });
  const euros = (extra: Partial<PaymentRecord> = {}) =>
    pay('saal', 1_000_00, { parts: [{ id: 'a', amount: 27_000_000, of: 27_000_000 }], ...extra });

  it.each([
    [27_000, 45_000_000, 18_000_000],
    // 1.000 € sind nur noch 25 Mio.: offen 65 Mio., b bleibt 45 Mio., c trägt 20 Mio.
    [25_000, 45_000_000, 20_000_000],
    // 1.000 € sind jetzt 30 Mio.: offen 60 Mio., b bleibt 45 Mio., c trägt nur noch 15 Mio.
    [30_000, 45_000_000, 15_000_000],
  ])('bei Kurs %i bleibt die erste Rate zu und der Unterschied liegt bei der letzten', (rate, b, c) => {
    expect(rows(venue, [euros()], 100, rate)).toEqual([['b', b], ['c', c]]);
  });

  it('rührt mit fixiertem Kurs kein späterer Tageskurs an', () => {
    for (const rate of [25_000, 30_000, undefined]) {
      expect(rows(venue, [euros({ fixedRate: 27_000 })], 100, rate)).toEqual([['b', 45_000_000], ['c', 18_000_000]]);
    }
  });

  it('bleibt auch ohne jeden Kurs zu; die übrigen nennen dann keinen Betrag', () => {
    expect(rows(venue, [euros()])).toEqual([['b', undefined], ['c', undefined]]);
  });

  it('gilt auch für Raten ohne Termin', () => {
    const open = item('essen', 50_00, { per: 'person', instalments: [{ id: 'a', percent: 30 }, { id: 'b' }] });
    const [only, ...more] = obligations([open], [paidA()], guests(120), undefined, NOW);
    expect(more).toEqual([]);
    // 6.000 € − 1.500 €
    expect(only).toMatchObject({ key: 'essen:b', rest: 4_500_00, part: { id: 'b', index: 1, count: 2 } });
    expect(only!.dueDate).toBeUndefined();
    expect(openPayments([open], [paidA()], guests(120), undefined, NOW)).toEqual([]);
  });

  it('hält mit einer Zahlung über zwei Raten beide zu', () => {
    const both = pay('essen', 3_500_00, {
      parts: [{ id: 'a', amount: 1_500_00, of: 1_500_00 }, { id: 'b', amount: 2_000_00, of: 2_000_00 }],
    });
    // 6.000 € − 3.500 €; ohne den Vermerk stünden bei a 300 € und bei b 400 € wieder offen.
    expect(rows(food, [both], 120)).toEqual([['c', 2_500_00]]);
  });

  it('hält eine für später eingetragene Zahlung ihre Rate auch dann zu, wenn sich die Zahl ändert', () => {
    const later = { ...paidA(), date: '2027-04-01' };
    expect(obligations([food], [later], guests(120), undefined, NOW).map(({ key, rest }) => [key, rest])).toEqual([
      [later.id, 1_500_00],
      ['essen:b', 2_400_00],
      ['essen:c', 2_100_00],
    ]);
  });

  it('rechnet eine Teilzahlung nach der bezahlten Rate auf die nächste an', () => {
    const partial = pay('essen', 500_00);
    // 6.000 €: b = 2.400 − 500 = 1.900 €, c = 6.000 − 2.000 − 1.900 = 2.100 €.
    expect(rows(food, [paidA(), partial], 120)).toEqual([['b', 1_900_00], ['c', 2_100_00]]);
  });

  it('lässt ältere Zahlungen ohne Vermerk weiter der Reihe nach decken, neben den vermerkten', () => {
    const old = pay('essen', 1_500_00);
    const rateB = pay('essen', 2_000_00, { parts: [{ id: 'b', amount: 2_000_00, of: 2_000_00 }] });
    // 6.000 €, offen 2.500 €: Die alte Zahlung deckt 1.500 € von a (1.800 €), b bleibt zu, c = 2.500 − 300.
    expect(rows(food, [old, rateB], 120)).toEqual([['a', 300_00], ['c', 2_200_00]]);
  });

  it('beachtet den Vermerk zu einer entfernten Rate nicht; das Geld zählt weiter', () => {
    const gone = pay('essen', 1_500_00, { parts: [{ id: 'weg', amount: 1_500_00, of: 1_500_00 }] });
    expect(rows(food, [gone])).toEqual([['b', 2_000_00], ['c', 1_500_00]]);
  });

  it('geht wieder auf, wenn eine der beiden Teilzahlungen gelöscht wird', () => {
    const first = pay('essen', 500_00, { parts: [{ id: 'a', amount: 500_00 }] });
    const second = pay('essen', 1_000_00, { parts: [{ id: 'a', amount: 1_000_00, of: 1_500_00 }] });
    expect(rows(food, [first, second], 120)).toEqual([['b', 2_400_00], ['c', 2_100_00]]);
    // Bei 100 Gästen fehlen von a wieder genau die 500 €.
    expect(rows(food, [second])).toEqual([['a', 500_00], ['b', 2_000_00], ['c', 1_500_00]]);
  });

  it('schiebt weder Kursgewinn noch Rundung auf die nächste Rate', () => {
    // 1.031,21 € zu 26.183 sind 27.000.171 ₫: Die 171 ₫ über der ersten Rate mindern die letzte, nicht b.
    const crooked = pay('saal', 1_031_21, { fixedRate: 26_183 });
    const parts = partsPaidBy(venue, crooked, [], guests(100), 27_000);
    expect(parts[0]).toEqual({ id: 'a', amount: 27_000_000, of: 27_000_000 });
    const [b, c] = rows(venue, [{ ...crooked, parts }], 100, 27_000);
    expect(b![1]).toBeGreaterThanOrEqual(45_000_000 - 270);
    expect((b![1] as number) + (c![1] as number)).toBe(90_000_000 - 27_000_171);
  });
});

describe('Welche Raten eine Zahlung begleicht', () => {
  // 5.000 €: a = 1.500 €, b = 2.000 €, c (Rest) = 1.500 €.
  const costs = item('p', 5_000_00, {
    instalments: [{ id: 'a', percent: 30 }, { id: 'b', percent: 40 }, { id: 'c' }],
  });
  const A = { id: 'a', amount: 1_500_00, of: 1_500_00 };
  const B = { id: 'b', amount: 2_000_00, of: 2_000_00 };
  const dueOf = (id: string, payments: readonly PaymentRecord[] = []) =>
    obligations([costs], payments, nobody, undefined, NOW).find((entry) => entry.part?.id === id)!;
  const by = (amount: number, others: readonly PaymentRecord[] = [], due?: ReturnType<typeof dueOf>) =>
    partsPaidBy(costs, pay('p', amount), others, nobody, undefined, due);

  it('sind der Reihe nach alle, für die sie reicht; was nicht mehr reicht, zählt als Teil der nächsten', () => {
    expect(by(1_499_99)).toEqual([{ id: 'a', amount: 1_499_99 }]);
    expect(by(1_500_00)).toEqual([A]);
    expect(by(2_000_00)).toEqual([A, { id: 'b', amount: 500_00 }]);
    expect(by(3_500_00)).toEqual([A, B]);
    // Die letzte trägt immer, was übrig ist: Sie gilt nie als beglichen bei einer bestimmten Höhe.
    expect(by(5_000_00)).toEqual([A, B, { id: 'c', amount: 1_500_00 }]);
  });

  it('zählen eine frühere Teilzahlung mit und nennen nichts zweimal', () => {
    expect(by(500_00, [pay('p', 1_000_00, { parts: by(1_000_00) })])).toEqual([{ id: 'a', amount: 500_00, of: 1_500_00 }]);
    expect(by(2_000_00, [pay('p', 1_500_00, { parts: [A] })])).toEqual([B]);
  });

  it('ist die angetippte Rate, auch wenn eine frühere noch offen ist', () => {
    const parts = by(2_000_00, [], dueOf('b'));
    expect(parts).toEqual([B]);
    const open = obligations([costs], [pay('p', 2_000_00, { parts })], nobody, undefined, NOW);
    expect(open.map(({ key, rest }) => [key, rest])).toEqual([['p:a', 1_500_00], ['p:c', 1_500_00]]);
  });

  it('gilt auch für die letzte: Wer sie zuerst zahlt, hat die davor noch offen', () => {
    const parts = by(1_500_00, [], dueOf('c'));
    const open = obligations([costs], [pay('p', 1_500_00, { parts })], nobody, undefined, NOW);
    expect(open.map(({ key, rest }) => [key, rest])).toEqual([['p:a', 1_500_00], ['p:b', 2_000_00]]);
  });

  it('begleicht mit zu wenig Geld die angetippte Rate nicht, trägt aber einen Teil', () => {
    expect(by(1_000_00, [], dueOf('b'))).toEqual([{ id: 'b', amount: 1_000_00 }]);
  });

  it('sind beide, wenn vom Blatt einer Rate aus gleich die nächste mitbezahlt wird', () => {
    // Im Blatt zur ersten Rate den Betrag auf 3.500 € geändert: Auch die zweite ist damit bezahlt.
    expect(by(3_500_00, [], dueOf('a'))).toEqual([A, B]);
  });

  it('ist ohne jeden Kurs keine, wenn sich Zahlung und Rate nicht vergleichen lassen', () => {
    // 1 € aus dem Blatt einer Rate über 27 Mio. ₫: Ob das reicht, weiß ohne Kurs niemand.
    const venue = item('saal', 90_000_000, { currency: 'VND', instalments: costs.instalments });
    const [due] = obligations([venue], [], nobody, undefined, NOW);
    expect(partsPaidBy(venue, pay('saal', 1_00), [], nobody, undefined, due)).toEqual([]);
  });

  it('behält beim Ändern einer Zahlung, wofür sie war, auch wenn die Rate inzwischen teurer ist', () => {
    // 6.000 €: a wäre jetzt 1.800 €. Wer die alten 1.500 € auf 1.600 € berichtigt, hat a weiter bezahlt.
    const dearer = { ...costs, plan: 6_000_00 };
    const edited = pay('p', 1_600_00, { parts: [A] });
    // Die 100 € darüber gehen wie jedes übrige Geld an die nächste.
    expect(partsPaidBy(dearer, edited, [], nobody, undefined)).toEqual([A, { id: 'b', amount: 100_00 }]);
    // Auf 1.000 € berichtigt, ist sie es nicht mehr.
    expect(partsPaidBy(dearer, { ...edited, amount: 1_000_00 }, [], nobody, undefined)).toEqual([{ id: 'a', amount: 1_000_00 }]);
  });

  it('verteilen sich nach einer neuen Vereinbarung nach Tag auf die neuen Raten', () => {
    const early = pay('p', 1_000_00, { date: '2027-01-02' });
    const late = pay('p', 2_000_00, { date: '2027-02-02' });
    expect(spreadPayments(costs, [late, early], nobody, undefined).map(({ id, parts }) => [id, parts])).toEqual([
      [early.id, [{ id: 'a', amount: 1_000_00 }]],
      [late.id, [{ id: 'a', amount: 500_00, of: 1_500_00 }, { id: 'b', amount: 1_500_00 }]],
    ]);
    // Ohne Raten gibt es nichts zu vermerken.
    expect(spreadPayments(item('p', 5_000_00), [early], nobody, undefined)).toEqual([early]);
  });

  describe('bleibt beim neuen Verteilen beglichen', () => {
    // 10.000 €: a = 3.000 €, b = 3.000 €, c (Rest) = 4.000 €.
    const agreed = { instalments: [{ id: 'a', percent: 30 }, { id: 'b', percent: 30 }, { id: 'c' }] };
    const hall = (plan = 10_000_00) => item('p', plan, agreed);
    const open = (own: BudgetItemRecord, payments: readonly PaymentRecord[], rate?: number) =>
      obligations([own], payments, nobody, rate, NOW).map(({ key, rest }) => [key, rest]);
    const spread = (own: BudgetItemRecord, payments: readonly PaymentRecord[]) => spreadPayments(own, payments, nobody, undefined);

    it('auch wenn ihre Zahlung eine frühere mit angezahlt hat', () => {
      const [, b] = obligations([hall()], [], nobody, undefined, NOW);
      const bare = pay('p', 4_000_00);
      const paid = { ...bare, parts: partsPaidBy(hall(), bare, [], nobody, undefined, b) };
      const before = [['p:a', 2_000_00], ['p:c', 4_000_00]];
      expect(open(hall(), [paid])).toEqual(before);
      expect(open(hall(), spread(hall(), [paid]))).toEqual(before);
      // Auf 4.100 € berichtigt: 100 € mehr für a.
      const more = { ...paid, amount: 4_100_00 };
      const parts = partsPaidBy(hall(), more, [], nobody, undefined);
      expect(open(hall(), [{ ...more, parts }])).toEqual([['p:a', 1_900_00], ['p:c', 4_000_00]]);
    });

    it('auch nach mehrmaligem Speichern bei gesunkenem Preis', () => {
      const paid = pay('p', 3_000_00, { parts: [{ id: 'b', amount: 3_000_00, of: 3_000_00 }] });
      let payments: PaymentRecord[] = [paid];
      for (let time = 0; time < 3; time += 1) payments = spread(hall(9_000_00), payments);
      expect(payments).toEqual([paid]);
    });

    it.each(['2027-04-01', '2027-03-01'])('auch wenn die abschließende Zahlung vor der Teilzahlung vom %s an die Reihe kommt', (date) => {
      const closing = pay('p', 2_000_00, { date: '2027-03-01', parts: [{ id: 'a', amount: 2_000_00, of: 3_000_00 }] });
      const partly = pay('p', 1_000_00, { date, parts: [{ id: 'a', amount: 1_000_00 }] });
      const dearer = hall(12_000_00);
      const after = spread(dearer, [closing, partly]);
      expect(open(dearer, after)).toEqual(open(dearer, [closing, partly]));
      expect(after.every(({ parts }) => parts!.length === 1)).toBe(true);
    });

    it('auch nach einem Währungswechsel, wenn der fixierte Kurs unter dem heutigen liegt', () => {
      const paid = pay('p', 78_000_000, { currency: 'VND', fixedRate: 26_000, parts: [{ id: 'a', amount: 3_000_00, of: 3_000_00 }] });
      const inDong = item('p', 270_000_000, { ...agreed, currency: 'VND' });
      const after = spreadPayments(inDong, partsInCurrency([paid], 'EUR', 'VND', 27_000), nobody, 27_000);
      expect(after[0]!.parts).toEqual([{ id: 'a', amount: 78_000_000, of: 78_000_000 }]);
      expect(open(inDong, after, 27_000)).toEqual([['p:b', 81_000_000], ['p:c', 111_000_000]]);
      // Zurück in Euro steht derselbe Stand da.
      const back = spreadPayments(hall(), partsInCurrency(after, 'VND', 'EUR', 27_000), nobody, 27_000);
      expect(back[0]!.parts).toEqual(paid.parts);
    });

    it('auch wenn eine Zahlung ohne fixierten Kurs heute weniger wert ist als am Tag der Zahlung', () => {
      const inDong = item('p', 270_000_000, { ...agreed, currency: 'VND' });
      const paid = pay('p', 3_000_00, { parts: [{ id: 'a', amount: 81_000_000, of: 81_000_000 }] });
      expect(spreadPayments(inDong, [paid], nobody, 26_000)).toEqual([paid]);
      expect(open(inDong, [paid], 26_000).map(([key]) => key)).toEqual(['p:b', 'p:c']);
    });

    it('und das Geld einer Rate, deren Höhe neu vereinbart ist, bleibt zuerst bei ihr', () => {
      const paid = pay('p', 3_000_00, { parts: [{ id: 'b', amount: 0 }] });
      const now = item('p', 10_000_00, { instalments: [{ id: 'a', percent: 30 }, { id: 'b', percent: 40 }, { id: 'c' }] });
      expect(open(now, spread(now, [paid]))).toEqual([['p:a', 3_000_00], ['p:b', 1_000_00], ['p:c', 3_000_00]]);
    });
  });

  it('hält über viele erzeugte Abläufe jede vermerkte Rate zu und die Summe des Offenen richtig', () => {
    const next = random(4);
    let closedChecked = 0;
    for (let round = 0; round < 3_000; round += 1) {
      const plan = 1 + next(2_000_000);
      const own = item('p', plan, { instalments: randomInstalments(next, plan) });
      const payments: PaymentRecord[] = [];
      for (let step = next(4); step >= 0; step -= 1) {
        const open = obligations([own], payments, nobody, undefined, NOW);
        if (open.length === 0) break;
        // Mal „Bezahlt“ an irgendeiner Rate, mal ein frei eingetippter Betrag.
        const due = next(2) === 0 ? open[next(open.length)] : undefined;
        const payment = pay('p', due ? due.rest! : 1 + next(plan));
        const parts = partsPaidBy(own, payment, payments, nobody, undefined, due);
        payments.push(parts.length > 0 ? { ...payment, parts } : payment);
      }
      const changed = { ...own, plan: next(2 * plan + 1) };
      const entries = obligations([changed], payments, nobody, undefined, NOW);
      const paid = sum(payments.map(({ amount }) => amount));
      const label = JSON.stringify({
        plan, changed: changed.plan, instalments: own.instalments,
        payments: payments.map(({ amount, parts }) => ({ amount, parts })),
      });
      expect(sum(entries.map(({ rest }) => rest)), label).toBe(Math.max(0, changed.plan - paid));
      expect(entries.every(({ rest }) => rest! > 0), label).toBe(true);
      expect(new Set(entries.map(({ key }) => key)).size, label).toBe(entries.length);

      // Noch einmal gespeichert, ohne etwas zu ändern: Alles steht da wie zuvor. Nur was über den damaligen Betrag
      // hinaus gezahlt war, hatte noch keine Rate und findet jetzt eine.
      const again = obligations([changed], spreadPayments(changed, payments, nobody, undefined), nobody, undefined, NOW);
      const shown = (list: typeof entries) => list.map(({ key, rest }) => [key, rest]);
      if (paid <= plan) expect(shown(again), label).toEqual(shown(entries));
      expect(sum(again.map(({ rest }) => rest)), label).toBe(Math.max(0, changed.plan - paid));

      const last = own.instalments!.at(-1)!.id;
      const closed = payments.flatMap(({ parts = [] }) => parts.filter(({ of }) => of !== undefined).map(({ id }) => id));
      closedChecked += closed.length;
      const full = instalmentAmounts(changed.plan, own.instalments!);
      for (const { key, rest } of [...entries, ...again]) {
        const id = key.split(':')[1] ?? own.instalments![0]!.id;
        expect(closed, label).not.toContain(id);
        const index = own.instalments!.findIndex((entry) => entry.id === id);
        if (id !== last) expect(rest!, label).toBeLessThanOrEqual(full[index]!);
      }
    }
    expect(closedChecked).toBeGreaterThan(1_000);
  });
});
