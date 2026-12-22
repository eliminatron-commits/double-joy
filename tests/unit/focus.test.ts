import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/lib/model/dates';
import { focus, leftBehind, needsRefresh, type Focus, type FocusInput } from '../../src/lib/model/focus';
import type { Forecast } from '../../src/lib/model/forecast';
import { headcount } from '../../src/lib/model/headcount';
import { budgetIdForVendor } from '../../src/lib/model/ids';
import { totalsFromNative } from '../../src/lib/model/selectors';
import type { PlannedTask } from '../../src/lib/model/task-standing';
import type {
  BudgetItemRecord,
  CategoryRecord,
  EventRecord,
  GuestRecord,
  OfferRecord,
  VendorRecord,
  WeddingRecord,
} from '../../src/lib/model/types';

const base = { updatedAt: 1, deleted: false } as const;
const TODAY = '2027-03-10';
const WEDDING = '2028-03-01';
const day = (offset: number): string => addDays(TODAY, offset);

/** Ein Datum, eine Schätzung und ein Rahmen: keine offenen Grundfragen. */
const wedding = (extra: Partial<WeddingRecord> = {}): WeddingRecord => ({
  ...base, id: 'setting:wedding', type: 'wedding', date: WEDDING, planFrom: '2026-12-01',
  budget: { amount: 10_000_00, currency: 'EUR' }, ...extra,
});
/** Selbst gesetzte Frist. */
const own = (id: string, date: string, extra: Partial<PlannedTask> = {}): PlannedTask => ({
  ...base, id, type: 'task', title: id, done: false, note: '', due: { date }, ...extra,
});
/** Vorschlag der Vorlage. */
const soft = (id: string, date: string, extra: Partial<PlannedTask> = {}): PlannedTask =>
  own(id, date, { soft: true, ...extra });
const item = (id: string, extra: Partial<BudgetItemRecord> = {}): BudgetItemRecord => ({
  ...base, id, type: 'budgetItem', title: id, plan: 500_00, currency: 'EUR', note: '', ...extra,
});
const event = (id: string, date: string, extra: Partial<EventRecord> = {}): EventRecord => ({
  ...base, id, type: 'event', title: id, on: { date }, place: '', dress: '', note: '', ...extra,
});
const appointment = (id: string, date: string): EventRecord => event(id, date, { appointment: true });
const guest = (id: string, extra: Partial<GuestRecord> = {}): GuestRecord => ({
  ...base, id, type: 'guest', name: id, side: 'both', household: '', status: 'open', companions: 0, note: '',
  fromGermany: true, ...extra,
});
const category = (id: string, order = 1): CategoryRecord => ({ ...base, id, type: 'category', name: id, order });
const vendor = (id: string, extra: Partial<VendorRecord> = {}): VendorRecord => ({
  ...base, id, type: 'vendor', name: id, categoryId: 'saal', phone: '', zalo: '', email: '', address: '',
  status: 'booked', notes: '', ...extra,
});
const offer = (id: string, vendorId: string): OfferRecord => ({
  ...base, id, type: 'offer', vendorId, title: id, price: 100, currency: 'EUR', values: [], note: '',
});

const input = (extra: Partial<FocusInput> = {}): FocusInput => ({
  today: TODAY, wedding: wedding(), estimate: { total: 100 }, tasks: [soft('später', day(200))], events: [], items: [], payments: [],
  guests: [], rate: undefined, head: headcount([], { total: 100 }), locale: 'de', vendors: [], offers: [],
  categories: [], plan: totalsFromNative({ EUR: 0, VND: 0 }, undefined), forecast: undefined, deadline: undefined, ...extra,
});

/** Kurzform eines Eintrags: die Kennung oder die Art der Grundfrage. */
const names = (entries: Focus['week'] | Focus['next']): string[] =>
  entries.map((entry) => {
    switch (entry.kind) {
      case 'task':
        return entry.task.id;
      case 'payment':
        return entry.item.id;
      case 'event':
        return entry.event.id;
      default:
        return entry.kind;
    }
  });
const week = (extra: Partial<FocusInput>): string[] => names(focus(input(extra)).week);
const next = (extra: Partial<FocusInput>): string[] => names(focus(input(extra)).next);
const unasked = wedding({ budget: undefined });

describe('Diese Woche', () => {
  it('nennt zuerst Zahlungen, Termine und selbst gesetzte Fristen, nach Tag', () => {
    const picture = focus(
      input({
        wedding: unasked, estimate: undefined,
        tasks: [soft('venue', day(-30), { tpl: 'venue' }), own('frist', day(2))],
        events: [appointment('anprobe', day(3))],
        items: [item('anzahlung', { dueDate: day(-1) })],
      }),
    );
    expect(names(picture.week)).toEqual(['anzahlung', 'frist', 'anprobe']);
    // Dazu zwei Grundfragen und der Saal.
    expect(picture.weekTotal).toBe(6);
  });

  it('nennt höchstens drei Dinge und zählt alle', () => {
    const picture = focus(input({ tasks: [1, 2, 3, 4, 5].map((n) => own(`a${n}`, day(n))) }));
    expect(names(picture.week)).toEqual(['a1', 'a2', 'a3']);
    expect(picture.weekTotal).toBe(5);
  });

  it('stellt danach die offenen Grundfragen vor alles, was die Vorlage vorschlägt', () => {
    expect(week({ wedding: unasked, estimate: undefined, tasks: [soft('saal', day(-20), { tpl: 'venue' })] })).toEqual([
      'askGuests',
      'askBudget',
      'saal',
    ]);
  });

  it('ordnet die Vorschläge: Saal, Gästeliste, Rahmen, dann der Rest', () => {
    const tasks = [
      soft('rest', day(-90)),
      soft('rahmen', day(-30), { tpl: 'budgetFrame' }),
      soft('liste', day(-20), { tpl: 'guestListDraft' }),
      soft('saal', day(-10), { tpl: 'venue' }),
    ];
    expect(week({ tasks })).toEqual(['saal', 'liste', 'rahmen']);
    expect(week({ tasks: [soft('b', day(-1)), soft('a', day(-5)), soft('saal', day(5), { tpl: 'venue' })] })).toEqual([
      'saal',
      'a',
      'b',
    ]);
  });

  it('reicht von heute bis in sechs Tagen', () => {
    expect(week({ tasks: [own('sechs', day(6)), own('sieben', day(7))] })).toEqual(['sechs']);
    expect(week({ tasks: [soft('sechs', day(6)), soft('sieben', day(7))] })).toEqual(['sechs']);
  });

  it('nennt keine vergangenen Termine und keine Programmpunkte', () => {
    const events = [appointment('gestern', day(-1)), event('programm', day(1)), appointment('heute', TODAY)];
    expect(week({ events })).toEqual(['heute']);
  });

  it('nennt nichts Erledigtes', () => {
    expect(week({ tasks: [own('frist', day(1), { done: true }), soft('saal', day(-1), { done: true })] })).toEqual([]);
  });

  it('nennt eine Grundfrage und ihre Aufgabe nicht zugleich', () => {
    const tasks = [
      soft('liste', day(-2), { tpl: 'guestListDraft' }),
      soft('rahmen', day(-1), { tpl: 'budgetFrame' }),
    ];
    const picture = focus(input({ wedding: unasked, estimate: undefined, tasks }));
    expect(names(picture.week)).toEqual(['askGuests', 'askBudget']);
    expect(picture.weekTotal).toBe(2);
    expect(names(picture.next)).toEqual([]);
  });

  it('fragt nicht, was schon beantwortet oder abgehakt ist', () => {
    expect(week({ wedding: wedding() })).toEqual([]);
    const tasks = [
      soft('liste', day(-2), { tpl: 'guestListDraft', done: true }),
      soft('rahmen', day(-1), { tpl: 'budgetFrame', done: true }),
    ];
    expect(week({ wedding: unasked, estimate: undefined, tasks })).toEqual([]);
  });

  it('fragt am Hochzeitstag und danach nichts mehr', () => {
    for (const date of [TODAY, day(-1)]) {
      expect(week({ wedding: wedding({ date, budget: undefined }), estimate: undefined })).toEqual([]);
    }
  });
});

describe('Stimmung', () => {
  const mood = (extra: Partial<FocusInput>) => focus(input(extra)).mood;

  it('behauptet ohne Hochzeitsdatum nie, im Plan zu liegen (P8-A2)', () => {
    expect(mood({ wedding: undefined, tasks: [] })).toBe('noDate');
    expect(mood({ wedding: wedding({ date: undefined }) })).toBe('noDate');
    expect(mood({ wedding: wedding({ date: undefined }), tasks: [own('frist', day(-3))] })).toBe('noDate');
  });

  it('nennt ohne Aufgaben und Posten den Anfang', () => {
    expect(mood({ tasks: [], items: [] })).toBe('start');
  });

  it('nennt am Tag des Fests und danach nur noch das', () => {
    const late = [own('frist', day(-10))];
    expect(mood({ wedding: wedding({ date: TODAY }), tasks: late })).toBe('today');
    expect(mood({ wedding: wedding({ date: day(-1) }), tasks: late })).toBe('after');
  });

  it('liegt im Plan, wenn nichts überfällig ist und wenig liegen blieb', () => {
    const tasks = [1, 2, 3, 4].map((n) => soft(`v${n}`, day(-n)));
    const picture = focus(input({ tasks }));
    expect(picture.mood).toBe('onTrack');
    expect(picture.behind).toBe(4);
    expect(picture.late).toBe(0);
  });

  it('nennt ab fünf liegengebliebenen Vorschlägen, dass einiges liegt, nie „überfällig“', () => {
    const picture = focus(input({ tasks: [1, 2, 3, 4, 5].map((n) => soft(`v${n}`, day(-n))) }));
    expect(picture.mood).toBe('catchUp');
    expect(picture.behind).toBe(5);
    expect(picture.late).toBe(0);
  });

  it('zählt als überfällig nur Zahlungen und selbst gesetzte Fristen', () => {
    const picture = focus(
      input({
        tasks: [own('frist', day(-1)), own('heute', TODAY), soft('vorschlag', day(-40))],
        items: [item('rest', { dueDate: day(-5) })],
        events: [appointment('gewesen', day(-5))],
      }),
    );
    expect(picture.mood).toBe('late');
    expect(picture.late).toBe(2);
  });

  const over = totalsFromNative({ EUR: 12_000_00, VND: 0 }, undefined);
  const short = { currency: 'EUR', short: { month: '2027-09', amount: 300_00, most: 300_00 } } as Forecast;

  it('nennt das Geld, wenn die Zeit stimmt und der Plan den Rahmen sprengt oder das Geld nicht reicht', () => {
    expect(mood({ plan: over })).toBe('money');
    expect(mood({ forecast: short })).toBe('money');
  });

  it('stellt Überfälliges vor Liegengebliebenes und Liegengebliebenes vor das Geld', () => {
    const behind = [1, 2, 3, 4, 5].map((n) => soft(`v${n}`, day(-n)));
    expect(mood({ tasks: behind, plan: over })).toBe('catchUp');
    expect(mood({ tasks: [...behind, own('frist', day(-1))], plan: over })).toBe('late');
  });
});

describe('Klemmt gerade', () => {
  const stuck = (extra: Partial<FocusInput>) => focus(input(extra)).stuck;

  it('ist leer, wenn nichts klemmt', () => {
    expect(stuck({})).toEqual([]);
  });

  it('nennt, um wie viel der Plan über dem Rahmen liegt und wann wie viel fehlt', () => {
    const forecast = { currency: 'EUR', short: { month: '2027-09', amount: 300_00, most: 500_00 } } as Forecast;
    expect(stuck({ plan: totalsFromNative({ EUR: 12_000_00, VND: 0 }, undefined), forecast })).toEqual([
      { kind: 'overFrame', amount: 2_000_00, currency: 'EUR' },
      { kind: 'short', month: '2027-09', amount: 300_00, currency: 'EUR' },
    ]);
  });

  const booked = vendor('Saal Eins');
  const linked = (extra: Partial<BudgetItemRecord> = {}) =>
    item(budgetIdForVendor(booked.id), { vendorId: booked.id, dueDate: day(100), ...extra });

  it('nennt Gebuchtes ohne Posten oder ohne Betrag', () => {
    expect(stuck({ vendors: [booked] })).toEqual([{ kind: 'noAmount', vendor: booked }]);
    expect(stuck({ vendors: [booked], items: [linked({ plan: 0 })] })).toEqual([{ kind: 'noAmount', vendor: booked }]);
    expect(stuck({ vendors: [booked], items: [linked()] })).toEqual([]);
  });

  it('fragt ohne Gästezahl nicht nach dem Betrag eines Preises je Person', () => {
    expect(stuck({ vendors: [booked], items: [linked({ plan: 0 })], head: headcount([]) })).toEqual([]);
  });

  it('nennt Gebuchtes, dessen Zahlung keinen Tag hat, je Posten einmal', () => {
    const undated = linked({ dueDate: undefined, instalments: [{ id: '1', amount: 100_00 }, { id: '2' }] });
    expect(stuck({ vendors: [booked], items: [undated] })).toEqual([{ kind: 'noDue', item: undated }]);
  });

  it('fragt nicht nach dem Tag, wenn nichts mehr offen ist oder niemand gebucht wurde', () => {
    const undated = linked({ dueDate: undefined });
    const paid = {
      ...base, id: 'p', type: 'payment' as const, budgetItemId: undated.id, amount: 500_00, currency: 'EUR' as const,
      date: day(-1), kind: 'rest' as const,
    };
    expect(stuck({ vendors: [booked], items: [undated], payments: [paid] })).toEqual([]);
    expect(stuck({ items: [item('frei')] })).toEqual([]);
  });

  const saal = category('saal');
  const offering = [vendor('Saal Eins', { status: 'offer' }), vendor('Saal Zwei', { status: 'offer' })];
  const offers = [offer('a', 'Saal Eins'), offer('b', 'Saal Zwei')];
  const deciding = (date: string, extra: Partial<PlannedTask> = {}): PlannedTask =>
    soft('saal-buchen', date, {
      tpl: 'venue', categoryId: saal.id, standing: { kind: 'offers', done: false, n: 2 }, ...extra,
    });
  const data = { categories: [saal], vendors: offering, offers };

  it('nennt eine offene Entscheidung, wenn ihre Aufgabe binnen dreißig Tagen dran ist', () => {
    expect(stuck({ ...data, tasks: [deciding(day(30))] })).toEqual([{ kind: 'decide', category: saal, count: 2 }]);
    expect(stuck({ ...data, tasks: [deciding(day(31))] })).toEqual([]);
    expect(stuck({ ...data, tasks: [deciding(day(20), { done: true })] })).toEqual([]);
  });

  it('nennt die Entscheidung nicht noch einmal, wenn ihre Aufgabe schon in der Woche steht', () => {
    const picture = focus(input({ ...data, tasks: [deciding(day(2))] }));
    expect(names(picture.week)).toEqual(['saal-buchen']);
    expect(picture.stuck).toEqual([]);
  });

  it('nennt eine Aufgabe, deren Entscheidung klemmt, nicht noch einmal unter „Danach“', () => {
    const picture = focus(input({ ...data, tasks: [deciding(day(20)), soft('sonst', day(21))] }));
    expect(picture.stuck).toHaveLength(1);
    expect(names(picture.next)).toEqual(['sonst']);
  });

  it('lässt die Aufgabe unter „Danach“, solange die Entscheidung noch nicht klemmt', () => {
    expect(next({ ...data, tasks: [deciding(day(60))] })).toEqual(['saal-buchen']);
  });
});

describe('Danach', () => {
  it('nennt höchstens drei Einträge nach dieser Woche, höchstens 120 Tage voraus', () => {
    const tasks = [own('a', day(7)), own('b', day(8)), own('c', day(9)), own('d', day(10))];
    expect(next({ tasks })).toEqual(['a', 'b', 'c']);
    expect(next({ tasks: [own('knapp', day(120)), own('fern', day(121))] })).toEqual(['knapp']);
  });

  it('wiederholt nichts aus dieser Woche, auch nicht das vierte Ding', () => {
    const tasks = [1, 2, 3, 4].map((n) => own(`a${n}`, day(n)));
    const picture = focus(
      input({ tasks: [...tasks, own('b', day(8))], events: [appointment('termin', day(5))] }),
    );
    expect(names(picture.week)).toEqual(['a1', 'a2', 'a3']);
    expect(names(picture.next)).toEqual(['b']);
  });

  it('nennt Ankünfte und Programmpunkte auch innerhalb der Woche', () => {
    const picture = focus(
      input({ events: [event('probe', day(2))], guests: [guest('Gast Eins', { arrival: day(1) })] }),
    );
    expect(picture.next.map(({ kind }) => kind)).toEqual(['arrival', 'event']);
    expect(picture.week).toEqual([]);
  });

  it('lässt den Hochzeitstag selbst weg', () => {
    const picture = focus(input({ wedding: wedding({ date: day(20) }), tasks: [own('a', day(10))] }));
    expect(names(picture.next)).toEqual(['a']);
  });
});

describe('Plan auffrischen', () => {
  it('wird ohne Planbeginn beim ersten Liegengebliebenen angeboten, sonst ab fünf', () => {
    expect([0, 1].map((behind) => needsRefresh(behind, undefined))).toEqual([false, true]);
    expect([1, 4, 5].map((behind) => needsRefresh(behind, '2026-12-01'))).toEqual([false, false, true]);
  });

  it('zählt als liegengeblieben nur offene Vorschläge, deren Tag vorbei ist', () => {
    const tasks = [
      soft('gestern', day(-1)),
      soft('alt', day(-90)),
      soft('heute', TODAY),
      soft('morgen', day(1)),
      soft('erledigt', day(-5), { done: true }),
      own('frist', day(-5)),
    ];
    expect(leftBehind(tasks, WEDDING, TODAY)).toBe(2);
  });

  it('nennt ohne Planbeginn schon bei einem, dass etwas liegt', () => {
    const tasks = [soft('gestern', day(-1))];
    expect(focus(input({ wedding: wedding({ planFrom: undefined }), tasks })).mood).toBe('catchUp');
    expect(focus(input({ tasks })).mood).toBe('onTrack');
  });
});

describe('Ab dem Festtag', () => {
  const past = [soft('saal', '2027-01-10', { tpl: 'venue' }), soft('ringe', '2027-02-10')];
  const after = (weddingDay: string) => ({ wedding: wedding({ date: weddingDay }), tasks: [...past, soft('dank', day(3)), own('frist', day(-5))] });

  it('drängt nichts mehr, was vor dem Fest zu tun war; eigene Fristen und der Dank bleiben', () => {
    expect(week(after(TODAY))).toEqual(['frist', 'dank']);
    expect(week(after(day(-8)))).toEqual(['frist', 'dank']);
    // Am Tag davor sind die Vorschläge noch dran.
    expect(week(after(day(1)))).toEqual(['frist', 'saal', 'ringe']);
  });
});

describe('Vereinbarte Raten ohne Hochzeitsdatum', () => {
  const booked = { vendors: [vendor('Saal Mẫu')], wedding: wedding({ date: undefined }) };
  const linked = (extra: Partial<BudgetItemRecord>) => ({
    ...booked, items: [item(budgetIdForVendor('Saal Mẫu'), { vendorId: 'Saal Mẫu', ...extra })],
  });
  const stuck = (extra: Partial<BudgetItemRecord>) => focus(input(linked(extra))).stuck.map(({ kind }) => kind);

  it('fragt nicht nach dem Tag, wenn eine Rate am Abstand zum Fest hängt, sonst schon', () => {
    const instalments = [{ id: 'a', percent: 30, due: { date: day(30) } }, { id: 'b', due: { offsetDays: -7 } }];
    expect(stuck({ instalments })).toEqual([]);
    expect(stuck({ instalments: [instalments[0]!, { id: 'b' }] })).toEqual(['noDue']);
    expect(stuck({})).toEqual(['noDue']);
  });
});

describe('Zahlungen vor Terminen', () => {
  it('nennt eine Zahlung Ende der Woche vor dem Termin von heute und vor alten Fristen', () => {
    const items = [item('anzahlung', { dueDate: day(6) })];
    expect(week({ items, events: [appointment('anprobe', TODAY)] })).toEqual(['anzahlung', 'anprobe']);
    const tasks = [own('a', day(-30)), own('b', day(-20)), own('c', day(-10))];
    expect(week({ items, tasks })).toEqual(['anzahlung', 'a', 'b']);
  });
});

describe('Frist fürs Standesamt (P9-A4)', () => {
  it('klemmt zuerst, wenn der Trautermin nicht passt, die Frist vorbei ist oder bald abläuft', () => {
    for (const problem of ['late', 'past', 'pressing'] as const) {
      const { stuck, mood } = focus(input({ deadline: { until: day(30), problem }, vendors: [vendor('Saal Mẫu')] }));
      expect(stuck[0]).toEqual({ kind: 'deadline', problem, until: day(30) });
      expect(stuck.map(({ kind }) => kind)).toEqual(['deadline', 'noAmount']);
      // „Ihr liegt gut im Plan“ stünde sonst direkt darüber.
      expect(mood).toBe('office');
    }
  });

  it('geht überfälligen Aufgaben vor, nach dem Fest nicht mehr dem Dank', () => {
    const deadline = { until: day(-3), problem: 'past' } as const;
    expect(focus(input({ deadline, tasks: [own('frist', day(-5))] })).mood).toBe('office');
    expect(focus(input({ deadline, wedding: wedding({ date: day(-8) }) })).mood).toBe('after');
  });

  it('schweigt, solange alles passt', () => {
    expect(focus(input({ deadline: { until: day(150), ceremony: day(100) } })).stuck).toEqual([]);
  });
});
