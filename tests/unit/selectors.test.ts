import { describe, expect, it } from 'vitest';
import { headcount } from '../../src/lib/model/headcount';
import { budgetIdForVendor, seatId } from '../../src/lib/model/ids';
import {
  budgetProgress,
  compareVendors,
  countGuests,
  countTasks,
  filterGuests,
  foldText,
  frameStanding,
  isTaskNow,
  isTaskOverdue,
  groupVendors,
  knownHouseholds,
  knownOfferLabels,
  linkedBudgetItem,
  mailLink,
  mapLink,
  mapUrlFromInput,
  matchesSearch,
  nextTableOrder,
  nextTasks,
  offersOf,
  offerTotal,
  NO_GUEST_FILTER,
  overBy,
  phoneLink,
  seatingPlan,
  sortGuests,
  sortTasks,
  sumGifts,
  summarizeBudget,
  sumPayments,
  tableOfGuest,
  totalsFromNative,
  vendorPayments,
  zaloLink,
} from '../../src/lib/model/selectors';
import type {
  BudgetItemRecord,
  CategoryRecord,
  GiftRecord,
  GuestRecord,
  OfferRecord,
  PaymentRecord,
  SeatRecord,
  TableRecord,
  TaskRecord,
  VendorRecord,
} from '../../src/lib/model/types';

const base = { updatedAt: 1, deleted: false } as const;
const RATE = 27_000;
/** Ohne Gäste und Schätzung; für Gesamtpreise braucht es keine Zahl. */
const NOBODY = headcount([]);

const task = (id: string, extra: Partial<TaskRecord> = {}): TaskRecord => ({
  ...base, id, type: 'task', title: id, done: false, note: '', ...extra,
});
const category = (id: string, order: number): CategoryRecord => ({ ...base, id, type: 'category', name: id, order });
const item = (id: string, plan: number, currency: 'EUR' | 'VND', extra: Partial<BudgetItemRecord> = {}): BudgetItemRecord => ({
  ...base, id, type: 'budgetItem', title: id, plan, currency, note: '', ...extra,
});
const payment = (id: string, budgetItemId: string, amount: number, currency: 'EUR' | 'VND', extra: Partial<PaymentRecord> = {}): PaymentRecord => ({
  ...base, id, type: 'payment', budgetItemId, amount, currency, date: '2027-06-01', kind: 'deposit', ...extra,
});
const guest = (id: string, extra: Partial<GuestRecord> = {}): GuestRecord => ({
  ...base, id, type: 'guest', name: id, side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false, ...extra,
});
const vendor = (id: string, extra: Partial<VendorRecord> = {}): VendorRecord => ({
  ...base, id, type: 'vendor', name: id, phone: '', zalo: '', email: '', address: '', status: 'idea', notes: '', ...extra,
});
const offer = (id: string, vendorId: string, price: number, currency: 'EUR' | 'VND', values: [string, string][] = []): OfferRecord => ({
  ...base, id, type: 'offer', vendorId, title: id, price, currency, values: values.map(([label, value]) => ({ label, value })), note: '',
});

describe('Suche', () => {
  it('ignoriert Groß/Klein und Tonzeichen', () => {
    expect(foldText('Nguyễn Thị Ánh')).toBe('nguyen thi anh');
    expect(foldText('Đặng')).toBe('dang');
    expect(foldText('Größe')).toBe('grosse');
    expect(matchesSearch(['Nguyễn Thị Ánh', 'Haushalt Süd'], 'nguyen sud')).toBe(true);
    expect(matchesSearch(['Nguyễn Thị Ánh'], 'tran')).toBe(false);
    expect(matchesSearch(['irgendwas'], '   ')).toBe(true);
    // Auch zerlegt eingegebene Zeichen (NFD) treffen.
    expect(matchesSearch(['Mẫu Ắng'], 'Mẫu Ắng'.normalize('NFD'))).toBe(true);
  });
});

describe('Aufgaben', () => {
  const wedding = '2028-02-05';
  const tasks = [
    task('ohne'),
    task('relativ-spät', { due: { offsetDays: -30 } }),
    task('fest-früh', { due: { date: '2027-03-01' } }),
    task('relativ-früh', { due: { offsetDays: -300 } }),
    task('erledigt', { due: { date: '2027-01-01' }, done: true }),
    task('fest-spät', { due: { date: '2028-01-20' } }),
  ];

  it('sortiert offene Aufgaben nach Frist; überfällige stehen oben, erledigte getrennt', () => {
    const sorted = sortTasks(tasks, wedding);
    expect(sorted.open.map((t) => t.id)).toEqual(['fest-früh', 'relativ-früh', 'relativ-spät', 'fest-spät', 'ohne']);
    expect(sorted.done.map((t) => t.id)).toEqual(['erledigt']);
  });

  it('stellt ohne Hochzeitsdatum relative Fristen hinter die datierten, nach Abstand', () => {
    const sorted = sortTasks(tasks, undefined);
    expect(sorted.open.map((t) => t.id)).toEqual(['fest-früh', 'fest-spät', 'relativ-früh', 'relativ-spät', 'ohne']);
  });

  it('zählt offene, erledigte und überfällige Aufgaben', () => {
    expect(countTasks(tasks, wedding, '2027-06-01')).toEqual({ open: 5, done: 1, overdue: 2 });
    // Ohne Hochzeitsdatum sind relative Fristen nie überfällig.
    expect(countTasks(tasks, undefined, '2027-06-01')).toEqual({ open: 5, done: 1, overdue: 1 });
  });

  it('nennt einen verstrichenen Vorschlag der Vorlage „jetzt dran“ und nie überfällig', () => {
    const day = '2027-06-01';
    const own = task('selbst', { due: { date: '2027-05-01' } });
    const suggested = { ...task('vorschlag', { due: { date: '2027-05-01' } }), soft: true };
    expect([isTaskOverdue(own, wedding, day), isTaskNow(own, wedding, day)]).toEqual([true, false]);
    expect([isTaskOverdue(suggested, wedding, day), isTaskNow(suggested, wedding, day)]).toEqual([false, true]);
    // Erledigt oder noch nicht verstrichen ist weder das eine noch das andere.
    expect(isTaskNow({ ...suggested, done: true }, wedding, day)).toBe(false);
    expect(isTaskNow(suggested, wedding, '2027-05-01')).toBe(false);
    expect(countTasks([own, suggested], wedding, day)).toEqual({ open: 2, done: 0, overdue: 1 });
  });

  it('nennt die nächsten fälligen offenen Aufgaben', () => {
    expect(nextTasks(tasks, wedding, 3).map((t) => t.id)).toEqual(['fest-früh', 'relativ-früh', 'relativ-spät']);
    expect(nextTasks(tasks, wedding, 10).map((t) => t.id)).not.toContain('ohne');
  });
});

describe('Stand des Budgets (Ist gegen Soll)', () => {
  const totals = (eur: number, vnd: number, rate: number | undefined) => totalsFromNative({ EUR: eur, VND: vnd }, rate);

  it('nennt mit Kurs Anteil und Rest in beiden Währungen', () => {
    // Soll 1.000,00 € + 27.000.000 ₫ = 2.000,00 €; Ist 500,00 €.
    const progress = budgetProgress(totals(100_000, 27_000_000, RATE), totals(50_000, 0, RATE));
    expect(progress).toEqual({
      share: 0.25,
      percent: 25,
      over: false,
      rest: [
        { amount: 150_000, currency: 'EUR' },
        { amount: 40_500_000, currency: 'VND' },
      ],
    });
  });

  it('meldet eine Überschreitung mit ihrem Betrag und begrenzt den Anteil auf das Ganze', () => {
    const progress = budgetProgress(totals(100_000, 0, RATE), totals(130_000, 0, RATE))!;
    expect(progress.over).toBe(true);
    // Der Balken ist voll, die Prozentzahl sagt, um wie viel es darüber liegt.
    expect(progress.share).toBe(1);
    expect(progress.percent).toBe(130);
    expect(progress.rest[0]).toEqual({ amount: 30_000, currency: 'EUR' });
  });

  it('gilt genau am Soll nicht als überschritten, und ohne Soll zählt jede Zahlung als darüber', () => {
    expect(budgetProgress(totals(100_000, 0, RATE), totals(100_000, 0, RATE))).toMatchObject({ share: 1, over: false });
    expect(budgetProgress(totals(0, 0, RATE), totals(0, 0, RATE))).toMatchObject({ share: 0, over: false });
    expect(budgetProgress(totals(0, 0, RATE), totals(1, 0, RATE))).toMatchObject({ share: 1, over: true, percent: undefined });
  });

  describe('mit fixiertem Kurs einer Zahlung', () => {
    // Posten 27.000.000 ₫ Soll beim geltenden Kurs 27.000; die Zahlung trägt ihren eigenen Kurs.
    const line = (paid: number, fixedRate: number) =>
      summarizeBudget(
        [item('saal', 27_000_000, 'VND')],
        [payment('p', 'saal', paid, 'VND', { fixedRate })],
        [],
        RATE,
      ).groups[0]!.lines[0]!;

    it('entscheidet ein Posten in einer Währung in dieser Währung, ohne Umrechnung', () => {
      // 26.500.000 ₫ zum Kurs 26.000 wären in EUR mehr als das Soll – in VND fehlen 500.000 ₫.
      const under = line(26_500_000, 26_000);
      expect(under.actual.total!.EUR).toBeGreaterThan(under.plan.total!.EUR);
      expect(budgetProgress(under.plan, under.actual)).toEqual({
        share: 26_500_000 / 27_000_000,
        percent: 98,
        over: false,
        rest: [{ amount: 500_000, currency: 'VND' }],
        // Was EUR sagt, steht getrennt da: Sonst widerspräche der Balken den Beträgen in EUR.
        split: { over: true, amount: under.actual.total!.EUR - under.plan.total!.EUR, currency: 'EUR' },
      });
    });

    it('nennt unter „Rest“ nie eine Überschreitung und unter „Über dem Soll“ nie eine Null', () => {
      // Genau das Soll bezahlt: weder Rest noch Überschreitung, auch wenn die EUR-Summen abweichen.
      const exact = line(27_000_000, 26_000);
      expect(budgetProgress(exact.plan, exact.actual)).toEqual({
        share: 1,
        percent: 100,
        over: false,
        rest: [{ amount: 0, currency: 'VND' }],
        split: { over: true, amount: exact.actual.total!.EUR - exact.plan.total!.EUR, currency: 'EUR' },
      });
      // 500.000 ₫ mehr als geplant, zum Kurs 28.000 in EUR aber weniger als das Soll.
      const more = line(27_500_000, 28_000);
      expect(more.actual.total!.EUR).toBeLessThan(more.plan.total!.EUR);
      expect(budgetProgress(more.plan, more.actual)).toEqual({
        share: 1,
        percent: 102,
        over: true,
        rest: [{ amount: 500_000, currency: 'VND' }],
        split: { over: false, amount: more.plan.total!.EUR - more.actual.total!.EUR, currency: 'EUR' },
      });
    });

    it('nennt bei gemischten Währungen die zweite nur, wenn sie dasselbe sagt', () => {
      // Soll 1.000,00 € und 27.000.000 ₫ (= 2.000,00 €); bezahlt 53.000.000 ₫ zum Kurs 26.000:
      // in EUR 2.038,46 € (darüber), in VND 53.000.000 von 54.000.000 (darunter).
      const summary = summarizeBudget(
        [item('a', 100_000, 'EUR'), item('b', 27_000_000, 'VND')],
        [payment('p', 'b', 53_000_000, 'VND', { fixedRate: 26_000 })],
        [],
        RATE,
      );
      const progress = budgetProgress(summary.plan, summary.actual)!;
      expect(progress.over).toBe(true);
      expect(progress.rest).toEqual([{ amount: summary.actual.total!.EUR - summary.plan.total!.EUR, currency: 'EUR' }]);
      // Entscheidet EUR, stehen Balken und große Zahlen in derselben Währung: kein eigener Hinweis.
      expect(summary.actual.total!.VND).toBeLessThan(summary.plan.total!.VND);
      expect(progress.split).toBeUndefined();
    });

    it('entscheidet einen VND-Posten auch dann in VND, wenn die Anzahlung in Euro ging', () => {
      // 1.000 € zu 26.000 sind 26.000.000 ₫: In Đồng fehlt noch eine Million, in EUR scheint alles bezahlt.
      const summary = summarizeBudget(
        [item('saal', 27_000_000, 'VND')],
        [payment('p', 'saal', 100_000, 'EUR', { fixedRate: 26_000 })],
        [],
        27_100,
      );
      const progress = budgetProgress(summary.plan, summary.actual)!;
      expect(progress).toMatchObject({ over: false, percent: 96, rest: [{ amount: 1_000_000, currency: 'VND' }] });
      expect(progress.split).toEqual({ over: true, amount: 100_000 - summary.plan.total!.EUR, currency: 'EUR' });
    });

    it('nennt bei genau bezahltem Posten keinen Rest, auch wenn EUR darunter liegt', () => {
      const exact = line(27_000_000, 28_000);
      expect(budgetProgress(exact.plan, exact.actual)).toEqual({
        share: 1,
        percent: 100,
        over: false,
        rest: [{ amount: 0, currency: 'VND' }],
        split: { over: false, amount: exact.plan.total!.EUR - exact.actual.total!.EUR, currency: 'EUR' },
      });
    });

    it('entscheidet auch eine Summe nur in VND in VND und nennt EUR getrennt', () => {
      // Das ganze Budget in VND (wie Summenkarte und Übersicht es zusammenzählen).
      const summary = summarizeBudget(
        [item('a', 27_000_000, 'VND'), item('b', 13_500_000, 'VND')],
        [payment('p', 'a', 26_500_000, 'VND', { fixedRate: 26_000 }), payment('q', 'b', 13_500_000, 'VND')],
        [],
        RATE,
      );
      const progress = budgetProgress(summary.plan, summary.actual)!;
      expect(progress.over).toBe(false);
      expect(progress.rest).toEqual([{ amount: 500_000, currency: 'VND' }]);
      expect(progress.split).toEqual({
        over: true,
        amount: summary.actual.total!.EUR - summary.plan.total!.EUR,
        currency: 'EUR',
      });
    });

    it('nennt nichts getrennt, wenn beide Währungen dasselbe sagen', () => {
      // 13.000.000 ₫ zum Kurs 26.000 = 500,00 €: in beiden Währungen ein Rest.
      const half = line(13_000_000, 26_000);
      expect(budgetProgress(half.plan, half.actual)!.split).toBeUndefined();
    });

    it('nennt nichts getrennt, wenn EUR nur durch Rundung abweicht', () => {
      // Genau das Soll in zwei Raten ohne fixierten Kurs: Jede Rate wird einzeln auf Cent gerundet,
      // das Soll als Summe – in EUR steht deshalb 1 Cent mehr, obwohl nichts zu viel bezahlt ist.
      const summary = summarizeBudget(
        [item('saal', 27_000_000, 'VND')],
        [payment('p', 'saal', 13_500_135, 'VND'), payment('q', 'saal', 13_499_865, 'VND')],
        [],
        RATE,
      );
      const exact = summary.groups[0]!.lines[0]!;
      expect(exact.actual.total!.EUR).not.toBe(exact.plan.total!.EUR);
      for (const [plan, actual] of [
        [exact.plan, exact.actual],
        [summary.plan, summary.actual],
      ] as const) {
        expect(budgetProgress(plan, actual)).toEqual({ share: 1, percent: 100, over: false, rest: [{ amount: 0, currency: 'VND' }] });
      }
      // Ein fixierter Kurs, der dem geltenden gleicht, ändert daran nichts.
      const same = line(27_000_000, RATE);
      expect(budgetProgress(same.plan, same.actual)!.split).toBeUndefined();
    });

    it('nennt einen echten Widerspruch, sobald er größer ist, als die Rundung erklären kann', () => {
      // Eine Rate und das Soll: zusammen höchstens 1 Cent Rundung. 26.999.000 ₫ zum Kurs 26.998,5 sind
      // ungerundet 1.000,0185 € – 2 Cent über dem Soll, in VND fehlen noch 1.000 ₫.
      const close = line(26_999_000, 26_998.5);
      const beyond = close.actual.total!.EUR - close.plan.total!.EUR;
      expect(beyond).toBe(2);
      expect(budgetProgress(close.plan, close.actual)).toMatchObject({
        over: false,
        rest: [{ amount: 1_000, currency: 'VND' }],
        split: { over: true, amount: beyond, currency: 'EUR' },
      });
    });

    it('nennt auch mit fixierten Kursen keinen Unterschied, den die Rundung erklären könnte', () => {
      const exactly = (rate: number, plan: number, entries: [number, number | undefined][]) => {
        const summary = summarizeBudget(
          [item('saal', plan, 'VND')],
          entries.map(([amount, fixedRate], index) => payment(`p${index}`, 'saal', amount, 'VND', { fixedRate })),
          [],
          rate,
        );
        const sum = entries.reduce((total, [amount]) => total + amount, 0);
        expect(sum).toBe(plan);
        return summary.groups[0]!.lines[0]!;
      };
      // Eine kleine Zahlung zu einem abweichenden Kurs: in EUR 1 Cent über dem Soll, ohne Rundung darunter.
      const small = exactly(27_000, 38_201_000, [
        [25_171_000, undefined],
        [13_029_000, undefined],
        [1_000, 28_000],
      ]);
      expect(small.actual.total!.EUR - small.plan.total!.EUR).toBe(1);
      expect(budgetProgress(small.plan, small.actual)!.split).toBeUndefined();
      // Der Kurs der Quelle hat Nachkommastellen; fixiert wird der angezeigte, gerundete Kurs.
      const shown = exactly(30_159.74, 3_039_000, [
        [1_916_000, 30_160],
        [1_123_000, undefined],
      ]);
      expect(shown.actual.total!.EUR).not.toBe(shown.plan.total!.EUR);
      expect(budgetProgress(shown.plan, shown.actual)!.split).toBeUndefined();
      // Vier Raten ohne fixierten Kurs, alle zur selben Seite gerundet: 2 Cent – die Grenze wächst mit
      // der Zahl der Raten.
      const many = exactly(27_000, 27_000_000, [
        [6_750_135, undefined],
        [6_750_135, undefined],
        [6_749_865, undefined],
        [6_749_865, undefined],
      ]);
      expect(many.actual.total!.EUR - many.plan.total!.EUR).toBe(2);
      expect(budgetProgress(many.plan, many.actual)!.split).toBeUndefined();
    });
  });

  it('rundet den Anteil nie gegen den Rest: 100 % nur am Soll, darunter höchstens 99, darüber mindestens 101', () => {
    const at = (paid: number) => budgetProgress(totals(100_000, 0, RATE), totals(paid, 0, RATE))!.percent;
    expect(at(99_600)).toBe(99);
    expect(at(100_000)).toBe(100);
    expect(at(100_400)).toBe(101);
    expect(at(400)).toBe(1);
    expect(at(0)).toBe(0);
    expect(at(50_000)).toBe(50);
  });

  it('vergleicht ohne Kurs nur innerhalb einer Währung', () => {
    expect(budgetProgress(totals(0, 10_000_000, undefined), totals(0, 4_000_000, undefined))).toEqual({
      share: 0.4,
      percent: 40,
      over: false,
      rest: [{ amount: 6_000_000, currency: 'VND' }],
    });
    // Soll in EUR, Zahlung in VND: Ohne Kurs lässt sich nichts sagen.
    expect(budgetProgress(totals(100_000, 0, undefined), totals(0, 4_000_000, undefined))).toBeNull();
  });
});

describe('Budget mit festem Kurs 27.000', () => {
  const categories = [category('catering', 2), category('location', 1)];
  const items = [
    item('saal', 200_000, 'EUR', { categoryId: 'location' }), // 2.000 €
    item('deko', 13_500_000, 'VND', { categoryId: 'location' }), // 500 €
    item('menü', 54_000_000, 'VND', { categoryId: 'catering' }), // 2.000 €
    item('sonstiges', 10_000, 'EUR'), // 100 €
  ];
  const payments = [
    payment('p1', 'saal', 50_000, 'EUR'), // 500 €
    payment('p2', 'menü', 27_000_000, 'VND'), // 1.000 € zum geltenden Kurs
    payment('p3', 'menü', 13_000_000, 'VND', { fixedRate: 26_000 }), // 500 € zum fixierten Kurs
    payment('p4', 'gelöscht', 99_900, 'EUR'), // Posten besteht nicht → zählt nicht
  ];

  it('summiert Soll und Ist je Kategorie und gesamt in EUR und VND', () => {
    const summary = summarizeBudget(items, payments, categories, RATE);
    expect(summary.groups.map((g) => g.category?.id)).toEqual(['location', 'catering', undefined]);

    const [location, catering, none] = summary.groups;
    expect(location!.plan).toEqual({
      native: { EUR: 200_000, VND: 13_500_000 },
      total: { EUR: 250_000, VND: 67_500_000 },
    });
    expect(location!.actual.total).toEqual({ EUR: 50_000, VND: 13_500_000 });
    expect(catering!.plan.total).toEqual({ EUR: 200_000, VND: 54_000_000 });
    // 27.000.000 ₫ zu 27.000 = 1.000 €; 13.000.000 ₫ zu 26.000 = 500 € (und bleiben 13.000.000 ₫).
    // Die Summe merkt sich, wie viele Zahlungen einzeln umgerechnet (und gerundet) in ihr stecken.
    expect(catering!.actual).toEqual({
      native: { EUR: 0, VND: 40_000_000 },
      total: { EUR: 150_000, VND: 40_000_000 },
      rounded: 2,
    });
    expect(location!.actual.rounded).toBe(1);
    expect(none!.plan.total).toEqual({ EUR: 10_000, VND: 2_700_000 });

    expect(summary.plan).toEqual({
      native: { EUR: 210_000, VND: 67_500_000 },
      total: { EUR: 460_000, VND: 124_200_000 },
    });
    expect(summary.actual).toEqual({
      native: { EUR: 50_000, VND: 40_000_000 },
      total: { EUR: 200_000, VND: 53_500_000 },
      rounded: 3,
    });
  });

  it('rechnet eine Euro-Zahlung mit fixiertem Kurs zu diesem Kurs in Đồng um', () => {
    const totals = sumPayments([payment('p', 'saal', 100_000, 'EUR', { fixedRate: 28_500 })], RATE);
    expect(totals.total).toEqual({ EUR: 100_000, VND: 28_500_000 });
  });

  it('zeigt ohne Kurs nur die Summen je Währung', () => {
    const summary = summarizeBudget(items, payments, categories, undefined);
    expect(summary.plan).toEqual({ native: { EUR: 210_000, VND: 67_500_000 }, total: null });
    expect(summary.actual.native).toEqual({ EUR: 50_000, VND: 40_000_000 });
    expect(summary.actual.total).toBeNull();
    expect(totalsFromNative({ EUR: 0, VND: 0 }, undefined).total).toEqual({ EUR: 0, VND: 0 });
  });

  it('rechnet Zahlungen mit fixiertem Kurs auch ohne geltenden Kurs um', () => {
    const totals = sumPayments([payment('p', 'menü', 26_000_000, 'VND', { fixedRate: 26_000 })], undefined);
    expect(totals.total).toEqual({ EUR: 100_000, VND: 26_000_000 });
  });

  it('summiert Planbeträge je Währung, bevor umgerechnet wird', () => {
    // Drei Posten zu je 10.000 ₫: einzeln gerundet 3 × 37 = 111 Cent, gemeinsam 30.000 / 27.000 = 1,11 €.
    const small = [item('a', 10_000, 'VND'), item('b', 10_000, 'VND'), item('c', 5_000, 'VND')];
    expect(summarizeBudget(small, [], [], RATE).plan.total).toEqual({ EUR: 93, VND: 25_000 });
  });
});

describe('Plan gegen den Rahmen', () => {
  const planned = (eur: number, vnd: number, rate: number | undefined) => totalsFromNative({ EUR: eur, VND: vnd }, rate);
  const frame = { amount: 1_000_000, currency: 'EUR' } as const;

  it('nennt in der Währung des Rahmens, wie viel darüber oder darunter geplant ist', () => {
    expect(frameStanding(planned(1_200_000, 0, RATE), frame)).toEqual({ kind: 'over', amount: 200_000 });
    // 27.000.000 ₫ sind bei 27.000 genau 1.000 €; zusammen mit 8.000 € bleiben 1.000 € Luft.
    expect(frameStanding(planned(800_000, 27_000_000, RATE), frame)).toEqual({ kind: 'under', amount: 100_000 });
    expect(frameStanding(planned(1_000_099, 0, RATE), frame)).toEqual({ kind: 'within', amount: 0 });
    expect(frameStanding(planned(1_000_100, 0, RATE), frame)).toEqual({ kind: 'over', amount: 100 });
  });

  it('vergleicht ohne Kurs nur, was in der Währung des Rahmens geplant ist', () => {
    expect(frameStanding(planned(900_000, 0, undefined), frame)).toEqual({ kind: 'under', amount: 100_000 });
    expect(frameStanding(planned(900_000, 1, undefined), frame)).toBeUndefined();
  });
});

describe('Dienstleister', () => {
  const categories = [category('catering', 2), category('location', 1)];
  const vendors = [
    vendor('Saal Süd', { categoryId: 'location', status: 'offer' }),
    vendor('Saal Nord', { categoryId: 'location', status: 'requested' }),
    vendor('Saal Ost', { categoryId: 'location', status: 'cancelled' }),
    vendor('Saal West', { categoryId: 'location' }),
    vendor('Küche', { categoryId: 'catering' }),
  ];
  const offers = [
    offer('o1', 'Saal Süd', 81_000_000, 'VND', [['Preis pro Tisch', '4.500.000'], ['Kapazität', '30 Tische']]),
    offer('o2', 'Saal Nord', 350_000, 'EUR', [['kapazitat', '25 Tische'], ['Parkplätze', '40']]),
    offer('o3', 'Saal Ost', 100, 'EUR'),
    offer('o4', 'gelöscht', 100, 'EUR'),
  ];

  it('stellt die Angebote einer Kategorie nebeneinander und rechnet in beide Währungen um', () => {
    const comparison = compareVendors(vendors, offers, 'location', RATE, 'de-DE', categories, NOBODY);
    expect(comparison.columns.map((c) => c.vendor.id)).toEqual(['Saal Nord', 'Saal Süd']);
    expect(comparison.withoutOffer.map((v) => v.id)).toEqual(['Saal West']);
    expect(comparison.labels).toEqual(['kapazitat', 'Parkplätze', 'Preis pro Tisch']);
    expect(comparison.columns[0]!.price).toEqual({ EUR: 350_000, VND: 94_500_000 });
    expect(comparison.columns[1]!.price).toEqual({ EUR: 300_000, VND: 81_000_000 });
    // „Kapazität“ und „kapazitat“ stehen in derselben Zeile.
    expect(comparison.columns[0]!.values).toEqual(['25 Tische', '40', undefined]);
    expect(comparison.columns[1]!.values).toEqual(['30 Tische', undefined, '4.500.000']);
  });

  it('zählt Dienstleister mit gelöschter Kategorie zu „ohne Kategorie“', () => {
    const orphan = [vendor('Saal Verwaist', { categoryId: 'gibt-es-nicht' }), vendor('Saal Frei', {})];
    const priced = [offer('o5', 'Saal Verwaist', 100, 'EUR'), offer('o6', 'Saal Frei', 200, 'EUR')];
    const comparison = compareVendors(orphan, priced, undefined, RATE, 'de-DE', categories, NOBODY);
    expect(comparison.columns.map((c) => c.vendor.id)).toEqual(['Saal Frei', 'Saal Verwaist']);
    expect(compareVendors(orphan, priced, 'gibt-es-nicht', RATE, 'de-DE', categories, NOBODY).columns).toEqual([]);
  });

  it('sortiert Titel und Namen nach der App-Sprache, nicht nach der des Geräts', () => {
    // Vietnamesisch ordnet A < Ă < Â und D < Đ; die deutsche Folge wirft die Buchstaben zusammen.
    const titles = ['Đèn hoa', 'Dz Test', 'Âm thanh', 'An toàn', 'Ăn hỏi'];
    const vi = ['An toàn', 'Ăn hỏi', 'Âm thanh', 'Dz Test', 'Đèn hoa'];
    const items = titles.map((title) => item(title, 100, 'EUR'));
    expect(summarizeBudget(items, [], [], RATE, 'vi-VN').groups[0]!.lines.map((line) => line.item.title)).toEqual(vi);
    expect(summarizeBudget(items, [], [], RATE, 'de-DE').groups[0]!.lines.map((line) => line.item.title)).not.toEqual(vi);

    const offers = titles.map((title) => offer(title, 'Saal Süd', 100, 'EUR', [[title, '1']]));
    expect(offersOf('Saal Süd', offers, 'vi-VN').map((entry) => entry.title)).toEqual(vi);
    // Auch der Vergleich ordnet die Angebote eines Dienstleisters in dieser Folge.
    const compared = compareVendors([vendor('Saal Süd', { status: 'offer' })], offers, undefined, RATE, 'vi-VN', [], NOBODY);
    expect(compared.columns.map((column) => column.offer.title)).toEqual(vi);
    expect(knownOfferLabels(offers, 'vi-VN')).toEqual(vi);

    const guests = titles.map((name) => guest(name, { household: name }));
    expect(knownHouseholds(guests, 'vi-VN')).toEqual(vi);
    expect(seatingPlan(guests, [], [], 'vi-VN').unassigned.map((entry) => entry.name)).toEqual(vi);
  });

  it('gruppiert die Liste nach Kategorie in deren Reihenfolge, „ohne Kategorie“ zuletzt', () => {
    const list = [...vendors, vendor('Saal Verwaist', { categoryId: 'gibt-es-nicht' }), vendor('Ganz frei', {})];
    const groups = groupVendors(list, [...categories, category('leer', 0)], 'de-DE');
    expect(groups.map((group) => [group.category?.id, group.vendors.map((v) => v.id)])).toEqual([
      ['location', ['Saal Nord', 'Saal Ost', 'Saal Süd', 'Saal West']],
      ['catering', ['Küche']],
      [undefined, ['Ganz frei', 'Saal Verwaist']],
    ]);
    expect(groupVendors([], categories, 'de-DE')).toEqual([]);
  });

  const perTable: OfferRecord = {
    ...offer('tisch', 'Saal Süd', 4_500_000, 'VND'),
    per: 'table',
    service: 5,
    tax: 10,
  };

  it('rechnet den Endpreis eines Angebots für die eigene Gästezahl', () => {
    // 80 Gäste sind 8 Tische: 36.000.000 × 1,05 = 37.800.000, × 1,10 = 41.580.000.
    expect(offerTotal(perTable, headcount([], { total: 80 }))).toBe(41_580_000);
    // 81 Gäste brauchen den neunten Tisch: 40.500.000 × 1,155.
    expect(offerTotal(perTable, headcount([], { total: 81 }))).toBe(46_777_500);
    // Je Person mit Mindestzahl und Saalmiete: (100 × 20 € + 500 €) × 1,08.
    const perPerson: OfferRecord = { ...offer('kopf', 'x', 2_000, 'EUR'), per: 'person', min: 100, extra: 50_000, tax: 8 };
    expect(offerTotal(perPerson, headcount([], { total: 80 }))).toBe(270_000);
    expect(offerTotal(offer('fest', 'x', 100, 'EUR'), NOBODY)).toBe(100);
    expect(offerTotal(perTable, NOBODY)).toBeUndefined();
  });

  it('vergleicht Endpreise, nicht die genannten Preise', () => {
    const compared = compareVendors(vendors, [perTable], 'location', RATE, 'de-DE', categories, headcount([], { total: 80 }));
    // 41.580.000 ₫ bei Kurs 27.000 sind 1.540 €.
    expect(compared.columns[0]!.price).toEqual({ EUR: 154_000, VND: 41_580_000 });
  });

  it('hat im Vergleich keinen Preis, solange die Gästezahl fehlt', () => {
    const compared = compareVendors(vendors, [perTable], 'location', RATE, 'de-DE', categories, NOBODY);
    expect(compared.columns[0]!.price).toBeNull();
  });

  it('zeigt ohne Kurs keine umgerechneten Preise', () => {
    expect(compareVendors(vendors, offers, 'location', undefined, 'de-DE', categories, NOBODY).columns[0]!.price).toBeNull();
  });

  it('macht aus der Eingabe einen Kartenlink oder meldet, dass es keiner ist', () => {
    expect(mapUrlFromInput('')).toBeUndefined();
    expect(mapUrlFromInput('  maps.example.org/saal ')).toBe('https://maps.example.org/saal');
    expect(mapUrlFromInput('http://maps.example.org/x')).toBe('http://maps.example.org/x');
    expect(mapUrlFromInput('12 Phố Mẫu, Quận Eins')).toBeNull();
    expect(mapUrlFromInput('Beispielweg')).toBeNull();
    // Ein gespeicherter Wert mit Leerzeichen ist kein Link: Dann wird die Adresse gesucht.
    expect(mapLink({ name: 'Saal', address: 'Beispielweg 1', mapUrl: 'https://12 Phố Mẫu' })).toContain('google.com/maps/search');
  });

  it('behandelt einen leer gelassenen Vergleichswert wie einen fehlenden', () => {
    const two = [vendor('Saal A', { categoryId: 'location' }), vendor('Saal B', { categoryId: 'location' })];
    const filled = [offer('o7', 'Saal A', 100, 'EUR', [['Gäste', '  ']]), offer('o8', 'Saal B', 100, 'EUR', [['Gäste', '200']])];
    expect(compareVendors(two, filled, 'location', RATE, 'de-DE', categories, NOBODY).columns.map((c) => c.values)).toEqual([[undefined], ['200']]);
  });

  it('schlägt vorhandene Vergleichswerte vor', () => {
    expect(knownOfferLabels(offers)).toEqual(['Kapazität', 'Parkplätze', 'Preis pro Tisch']);
  });

  it('findet den einen verknüpften Budgetposten und dessen Zahlungen', () => {
    const linked = item(budgetIdForVendor('Saal Süd'), 81_000_000, 'VND', { vendorId: 'Saal Süd' });
    const items = [linked, item('anderes', 1, 'EUR')];
    const payments = [payment('p1', linked.id, 20_000_000, 'VND'), payment('p2', 'anderes', 1, 'EUR')];
    expect(linkedBudgetItem('Saal Süd', items)).toBe(linked);
    expect(linkedBudgetItem('Saal Nord', items)).toBeUndefined();
    expect(vendorPayments('Saal Süd', items, payments).map((p) => p.id)).toEqual(['p1']);
    expect(vendorPayments('Saal Nord', items, payments)).toEqual([]);
  });

  it('baut Links für Karte, Telefon, E-Mail und Zalo', () => {
    expect(mapLink({ name: 'x', address: 'Musterstraße 1, Musterstadt', mapUrl: undefined })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Musterstra%C3%9Fe%201%2C%20Musterstadt',
    );
    expect(mapLink({ name: 'x', address: 'egal', mapUrl: 'https://maps.example/abc' })).toBe('https://maps.example/abc');
    expect(mapLink({ name: 'x', address: '  ', mapUrl: 'kein link' })).toBeUndefined();
    expect(phoneLink('+84 90 000 00 00')).toBe('tel:+84900000000');
    expect(phoneLink('')).toBeUndefined();
    expect(mailLink(' info@example.org ')).toBe('mailto:info@example.org');
    expect(mailLink('kein-at')).toBeUndefined();
    expect(zaloLink('+84 90 000 00 00')).toBe('https://zalo.me/84900000000');
    expect(zaloLink('abc')).toBeUndefined();
  });
});

describe('Gäste', () => {
  const guests = [
    guest('Ánh', { side: 'bride', status: 'yes', companions: 2, household: 'Haus Eins' }),
    guest('Bernd', { side: 'groom', status: 'yes', fromGermany: true, lodging: 'Hotel Muster' }),
    guest('Chi', { side: 'bride', status: 'open', companions: 1 }),
    guest('Dieter', { side: 'groom', status: 'no', companions: 3, fromGermany: true }),
    guest('Äbc', { side: 'both', status: 'open', household: 'haus eins' }),
  ];

  it('zählt Zusagen einschließlich Begleitung', () => {
    expect(countGuests(guests)).toEqual({ guests: 5, persons: 11, confirmed: 4, open: 3, declined: 4 });
  });

  it('filtert nach Seite, Status, Anreise und Suche', () => {
    expect(filterGuests(guests, { ...NO_GUEST_FILTER, side: 'bride' }).map((g) => g.id)).toEqual(['Ánh', 'Chi']);
    expect(filterGuests(guests, { ...NO_GUEST_FILTER, status: 'yes' }).map((g) => g.id)).toEqual(['Ánh', 'Bernd']);
    expect(filterGuests(guests, { ...NO_GUEST_FILTER, travel: 'yes' }).map((g) => g.id)).toEqual(['Bernd', 'Dieter']);
    expect(filterGuests(guests, { ...NO_GUEST_FILTER, travel: 'yes', status: 'yes' }).map((g) => g.id)).toEqual(['Bernd']);
    expect(filterGuests(guests, { ...NO_GUEST_FILTER, query: 'anh' }).map((g) => g.id)).toEqual(['Ánh']);
    expect(filterGuests(guests, { ...NO_GUEST_FILTER, query: 'hotel' }).map((g) => g.id)).toEqual(['Bernd']);
    expect(filterGuests(guests, NO_GUEST_FILTER)).toHaveLength(5);
  });

  it('sucht Gäste auch nach Ernährung und Telefonnummer, wie sie in der Zeile stehen', () => {
    const [first, second] = guests;
    const list = [{ ...first!, diet: 'vegan' }, { ...second!, phone: '000 000 0001' }];
    const found = (query: string) => filterGuests(list, { ...NO_GUEST_FILTER, query }).map((g) => g.id);
    expect(found('Vegan')).toEqual([first!.id]);
    expect(found('0000000001')).toEqual([second!.id]);
    expect(found('000 000')).toEqual([second!.id]);
  });

  it('sucht die Ernährung auch im Wortlaut der Anzeige', () => {
    const list = [{ ...guests[0]!, diet: 'vegetarisch' }, guests[1]!];
    const translate = (diet: string) => (diet === 'vegetarisch' ? 'ăn chay' : diet);
    const found = (query: string) => filterGuests(list, { ...NO_GUEST_FILTER, query }, translate).map((g) => g.id);
    expect(found('ăn chay')).toEqual([list[0]!.id]);
    expect(found('vegetarisch')).toEqual([list[0]!.id]);
  });

  it('sortiert nach Namen in der Sortierung der Sprache', () => {
    expect(sortGuests(guests, 'de-DE').map((g) => g.id)).toEqual(['Äbc', 'Ánh', 'Bernd', 'Chi', 'Dieter']);
  });

  it('schlägt vorhandene Haushalte einmal vor', () => {
    expect(knownHouseholds(guests)).toEqual(['Haus Eins']);
  });

  it('hält bei Haushalten Tonzeichen auseinander und führt nur Groß/Klein zusammen', () => {
    const list = [
      guest('1', { household: 'Nhà Bà Lan' }),
      guest('2', { household: 'Nhà Ba Lan' }),
      guest('3', { household: ' nhà bà lan ' }),
      // Zerlegt geschrieben (NFD) ist es derselbe Name.
      guest('4', { household: 'Nhà Bà Lan'.normalize('NFD') }),
    ];
    expect(knownHouseholds(list, 'vi-VN')).toEqual(['Nhà Ba Lan', 'Nhà Bà Lan']);
  });
});

describe('Geschenke', () => {
  it('summiert je Währung und Seite; Geschenke ohne bestehenden Gast zählen nicht', () => {
    const guests = [guest('g1', { side: 'bride' }), guest('g2', { side: 'groom' }), guest('g3', { side: 'bride' })];
    const gift = (id: string, guestId: string, amount: number, currency: 'EUR' | 'VND'): GiftRecord => ({
      ...base, id, type: 'gift', guestId, amount, currency, note: '',
    });
    const sums = sumGifts(
      [gift('a', 'g1', 2_000_000, 'VND'), gift('b', 'g2', 10_000, 'EUR'), gift('c', 'g3', 1_000_000, 'VND'), gift('d', 'g3', 5_000, 'EUR'), gift('e', 'weg', 9_999_999, 'VND')],
      guests,
    );
    expect(sums.count).toBe(4);
    expect(sums.total).toEqual({ EUR: 15_000, VND: 3_000_000 });
    expect(sums.bySide.bride).toEqual({ EUR: 5_000, VND: 3_000_000 });
    expect(sums.bySide.groom).toEqual({ EUR: 10_000, VND: 0 });
    expect(sums.bySide.both).toEqual({ EUR: 0, VND: 0 });
  });
});

describe('Tischplan', () => {
  const tables: TableRecord[] = [
    { ...base, id: 't2', type: 'table', name: 'Tisch 2', seats: 10, order: 2 },
    { ...base, id: 't1', type: 'table', name: 'Tisch 1', seats: 4, order: 1 },
  ];
  const guests = [
    guest('a', { companions: 2 }),
    guest('b', { companions: 1 }),
    guest('c'),
    guest('d', { status: 'no', companions: 5 }),
    guest('e'),
  ];
  const seat = (guestId: string, tableId?: string): SeatRecord => ({ ...base, id: seatId(guestId), type: 'seat', guestId, tableId });

  it('zählt je Gast 1 + Begleitung, zeigt Überbelegung und nicht Zugeordnete', () => {
    const plan = seatingPlan(guests, [seat('a', 't1'), seat('b', 't1'), seat('c', 't2'), seat('d', 't2'), seat('fremd', 't2')], tables);
    expect(plan.tables.map((t) => t.table.id)).toEqual(['t1', 't2']);
    expect(plan.tables[0]).toMatchObject({ occupied: 5, over: true });
    expect(plan.tables[0]!.guests.map((g) => g.id)).toEqual(['a', 'b']);
    // Der abgesagte Gast belegt keinen Platz und steht nicht bei den nicht Zugeordneten.
    expect(plan.tables[1]).toMatchObject({ occupied: 1, over: false });
    expect(plan.unassigned.map((g) => g.id)).toEqual(['e']);
    expect(plan.seats).toBe(14);
    expect(plan.occupied).toBe(6);
  });

  it('behandelt Sitzplätze an gelöschten Tischen und leere Zuordnungen als nicht zugeordnet', () => {
    const plan = seatingPlan(guests, [seat('a', 'gelöscht'), seat('b', undefined)], tables);
    // Ohne Tisch sind vier Einträge, mit Begleitung sieben Personen (a 3, b 2, c 1, e 1).
    expect(plan.unassignedPersons).toBe(7);
    expect(plan.unassigned.map((g) => g.id)).toEqual(['a', 'b', 'c', 'e']);
    expect(tableOfGuest('a', [seat('a', 'gelöscht')], tables)).toBeUndefined();
    expect(tableOfGuest('c', [seat('c', 't2')], tables)?.id).toBe('t2');
  });

  it('bleibt widerspruchsfrei: jeder Gast sitzt an höchstens einem Tisch', () => {
    // Zwei Geräte setzen denselben Gast gleichzeitig um – es gibt nur einen Sitzplatz-Datensatz je Gast.
    const plan = seatingPlan(guests, [seat('a', 't2')], tables);
    const seated = plan.tables.flatMap((t) => t.guests.map((g) => g.id));
    expect(seated.filter((id) => id === 'a')).toHaveLength(1);
    expect(new Set([...seated, ...plan.unassigned.map((g) => g.id)]).size).toBe(4);
  });
});

describe('Reihenfolge neuer Tische', () => {
  const table = (id: string, order: number): TableRecord => ({ ...base, id, type: 'table', name: id, seats: 10, order });

  it('setzt einen neuen Tisch hinter den mit der höchsten Reihenfolge, auch nach Lücken', () => {
    expect(nextTableOrder([])).toBe(1);
    expect(nextTableOrder([table('t1', 1), table('t5', 5), table('t3', 3)])).toBe(6);
  });
});

describe('Überbelegung eines Tisches', () => {
  const table: TableRecord = { ...base, id: 't1', type: 'table', name: 'Tisch Eins', seats: 4, order: 1 };
  const seat = (guestId: string): SeatRecord => ({ ...base, id: seatId(guestId), type: 'seat', guestId, tableId: 't1' });

  it('zählt die Personen über den Plätzen, mit Begleitung, und ist sonst 0', () => {
    const full = seatingPlan([guest('a', { companions: 3 })], [seat('a')], [table]).tables[0]!;
    expect(overBy(full)).toBe(0);
    const over = seatingPlan([guest('a', { companions: 3 }), guest('b', { companions: 1 })], [seat('a'), seat('b')], [table]).tables[0]!;
    expect(over.over).toBe(true);
    expect(overBy(over)).toBe(2);
    expect(overBy(seatingPlan([], [], [table]).tables[0]!)).toBe(0);
  });
});
