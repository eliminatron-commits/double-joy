import { describe, expect, it } from 'vitest';
import { headcount } from '../../src/lib/model/headcount';
import {
  inPercent,
  instalmentAmounts,
  itemRest,
  obligations,
  openPayments,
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
