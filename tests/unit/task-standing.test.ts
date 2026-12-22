import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/lib/model/dates';
import { headcount } from '../../src/lib/model/headcount';
import { paperEventId, paperId, templateCategoryId, templateListId, templateTaskId } from '../../src/lib/model/ids';
import { obligations } from '../../src/lib/model/instalments';
import { papersOf } from '../../src/lib/model/papers';
import {
  DERIVED_TASKS,
  plannedTasks,
  toggled,
  type StandingInput,
  type TaskStanding,
} from '../../src/lib/model/task-standing';
import type {
  BudgetItemRecord,
  CategoryRecord,
  EventRecord,
  GuestRecord,
  ListItemRecord,
  ListRecord,
  OfferRecord,
  PaperRecord,
  PaymentRecord,
  SeatRecord,
  TableRecord,
  TaskRecord,
  VendorRecord,
  WeddingRecord,
} from '../../src/lib/model/types';
import { PAPERS } from '../../src/lib/template/papers';
import { TEMPLATE_TASKS } from '../../src/lib/template/template';

const base = { updatedAt: 1, deleted: false } as const;

const wedding = (extra: Partial<WeddingRecord> = {}): WeddingRecord => ({
  ...base, id: 'setting:wedding', type: 'wedding', ...extra,
});
const task = (tpl: string, extra: Partial<TaskRecord> = {}): TaskRecord => ({
  ...base, id: templateTaskId(tpl), type: 'task', title: '', tpl, done: false, note: '', ...extra,
});
const guest = (id: string, extra: Partial<GuestRecord> = {}): GuestRecord => ({
  ...base, id, type: 'guest', name: id, side: 'both', household: '', status: 'open', companions: 0, note: '',
  fromGermany: false, ...extra,
});
const category = (tpl: string): CategoryRecord => ({
  ...base, id: templateCategoryId(tpl), type: 'category', name: '', tpl, order: 1,
});
const vendor = (id: string, tpl: string, extra: Partial<VendorRecord> = {}): VendorRecord => ({
  ...base, id, type: 'vendor', name: id, categoryId: templateCategoryId(tpl), phone: '', zalo: '', email: '',
  address: '', status: 'booked', notes: '', ...extra,
});
const offer = (id: string, vendorId: string): OfferRecord => ({
  ...base, id, type: 'offer', vendorId, title: id, price: 100, currency: 'EUR', values: [], note: '',
});
const item: BudgetItemRecord = {
  ...base, id: 'budget:Saal Eins', type: 'budgetItem', title: 'Posten Eins', plan: 1000, currency: 'EUR', note: '',
  vendorId: 'Saal Eins',
};
const payment = (amount: number): PaymentRecord => ({
  ...base, id: 'zahlung', type: 'payment', budgetItemId: item.id, amount, currency: 'EUR', date: '2027-01-02',
  kind: 'deposit',
});
const list = (key: string): ListRecord => ({ ...base, id: templateListId(key), type: 'list', name: '', tpl: key, order: 1 });
const entry = (id: string, key: string, done: boolean): ListItemRecord => ({
  ...base, id, type: 'listItem', listId: templateListId(key), title: id, order: 1, done,
});
const table: TableRecord = { ...base, id: 'tisch', type: 'table', name: 'Tisch Eins', seats: 10, order: 1 };
const seat = (guestId: string): SeatRecord => ({
  ...base, id: `seat:${guestId}`, type: 'seat', guestId, tableId: table.id,
});

const DOCUMENTS = PAPERS.filter(({ group }) => group !== 'office');
const paper = (key: string, steps: readonly string[]): PaperRecord => ({
  ...base, id: paperId(key), type: 'paper', tpl: key, title: '', steps: [...steps], note: '',
});
const ceremony = (date: string): EventRecord => ({
  ...base, id: paperEventId('ceremony'), type: 'event', title: '', tpl: 'ceremony', on: { date }, place: '', dress: '',
  note: '', appointment: true,
});

const CATEGORIES = ['venue', 'catering', 'photoVideo', 'music', 'decoration'].map(category);

const input = (extra: Partial<StandingInput> = {}): StandingInput => ({
  wedding: undefined, estimate: undefined, guests: [], vendors: [], offers: [], categories: CATEGORIES, items: [], payments: [],
  obligations: [], lists: [], listItems: [], seats: [], tables: [], papers: papersOf(PAPERS, []), events: [], ...extra,
});

/** Die Liste gilt als vollständig. */
const closed = { total: 1, closed: true };

const paying = (paid: number): Partial<StandingInput> => {
  const payments = [payment(paid)];
  const vendors = [vendor('Saal Eins', 'venue')];
  return { items: [item], payments, vendors, obligations: obligations([item], payments, headcount([]), undefined) };
};

interface Case {
  /** Daten, die die Aufgabe erledigen. */
  done: Partial<StandingInput>;
  reason: TaskStanding;
  /** Dieselbe Lage, nachdem der Grund weggefallen ist. */
  gone: Partial<StandingInput>;
  /** Was die Zeile dann noch sagt. */
  left?: TaskStanding;
}

const lodged = guest('Gast Eins', { fromGermany: true, lodging: 'Hotel Eins', companions: 1 });
const invited = guest('Gast Eins', { invited: '2027-01-02' });

const CASES: Record<string, Case> = {
  weddingDate: {
    done: { wedding: wedding({ date: '2028-03-01' }) },
    reason: { kind: 'date', done: true },
    gone: { wedding: wedding() },
  },
  budgetFrame: {
    done: { wedding: wedding({ budget: { amount: 100_00, currency: 'EUR' } }) },
    reason: { kind: 'frame', done: true },
    gone: { wedding: wedding() },
  },
  guestListDraft: {
    // Drei Personen von geschätzt drei.
    done: { estimate: { total: 3 }, guests: [guest('Gast Eins', { companions: 2 })] },
    reason: { kind: 'listed', done: true, n: 3, of: 3 },
    gone: { estimate: { total: 3 }, guests: [guest('Gast Eins', { companions: 1 })] },
    left: { kind: 'listed', done: false, n: 2, of: 3 },
  },
  venue: {
    done: { vendors: [vendor('Saal Eins', 'venue')] },
    reason: { kind: 'booked', done: true, name: 'Saal Eins' },
    gone: { vendors: [vendor('Saal Eins', 'venue', { status: 'cancelled' })] },
  },
  photoVideo: {
    done: { vendors: [vendor('Foto Eins', 'photoVideo')] },
    reason: { kind: 'booked', done: true, name: 'Foto Eins' },
    gone: { vendors: [vendor('Foto Eins', 'photoVideo', { status: 'requested' })] },
    left: { kind: 'requested', done: false },
  },
  catering: {
    done: { vendors: [vendor('Küche Eins', 'catering')] },
    reason: { kind: 'booked', done: true, name: 'Küche Eins' },
    gone: { vendors: [vendor('Küche Eins', 'catering', { status: 'offer' })], offers: [offer('a', 'Küche Eins')] },
    left: { kind: 'offers', done: false, n: 1 },
  },
  musicMc: {
    done: { vendors: [vendor('Band Eins', 'music'), vendor('MC Eins', 'music')] },
    reason: { kind: 'booked', done: true, name: 'Band Eins, MC Eins' },
    gone: { vendors: [vendor('Band Eins', 'music')] },
    left: { kind: 'booked', done: false, name: 'Band Eins' },
  },
  decorationFlowers: {
    done: { vendors: [vendor('Blumen Eins', 'decoration')] },
    reason: { kind: 'booked', done: true, name: 'Blumen Eins' },
    gone: { vendors: [] },
  },
  accommodation: {
    done: { estimate: closed, guests: [lodged] },
    reason: { kind: 'lodged', done: true, n: 1, of: 1 },
    gone: { estimate: closed, guests: [lodged, guest('Gast Zwei', { fromGermany: true, lodging: '  ' })] },
    left: { kind: 'lodged', done: false, n: 1, of: 2 },
  },
  invitationsSend: {
    done: { estimate: closed, guests: [invited] },
    reason: { kind: 'invited', done: true, n: 1, of: 1 },
    gone: { estimate: closed, guests: [invited, guest('Gast Zwei')] },
    left: { kind: 'invited', done: false, n: 1, of: 2 },
  },
  betrothalGifts: {
    done: { lists: [list('betrothalGifts')], listItems: [entry('tee', 'betrothalGifts', true)] },
    reason: { kind: 'ticked', done: true, n: 1, of: 1 },
    gone: {
      lists: [list('betrothalGifts')],
      listItems: [entry('tee', 'betrothalGifts', true), entry('obst', 'betrothalGifts', false)],
    },
    left: { kind: 'ticked', done: false, n: 1, of: 2 },
  },
  emergencyKit: {
    done: { lists: [list('emergencyBag')], listItems: [entry('nadel', 'emergencyBag', true)] },
    reason: { kind: 'ticked', done: true, n: 1, of: 1 },
    // Ohne die Liste zählen ihre Einträge nicht.
    gone: { lists: [], listItems: [entry('nadel', 'emergencyBag', true)] },
  },
  marriagePaperwork: {
    done: { papers: papersOf(PAPERS, DOCUMENTS.map(({ key, steps }) => paper(key, steps))) },
    reason: { kind: 'papers', done: true, n: DOCUMENTS.length, of: DOCUMENTS.length },
    gone: { papers: papersOf(PAPERS, DOCUMENTS.slice(1).map(({ key, steps }) => paper(key, steps))) },
    left: { kind: 'papers', done: false, n: DOCUMENTS.length - 1, of: DOCUMENTS.length },
  },
  marriageRegistration: {
    done: { events: [ceremony('2027-11-05')] },
    reason: { kind: 'ceremony', done: true, day: '2027-11-05' },
    gone: { events: [] },
  },
  seatingPlan: {
    done: { estimate: closed, guests: [guest('Gast Eins')], tables: [table], seats: [seat('Gast Eins')] },
    reason: { kind: 'seated', done: true },
    gone: {
      estimate: closed,
      guests: [guest('Gast Eins'), guest('Gast Zwei', { companions: 1 })],
      tables: [table],
      seats: [seat('Gast Eins')],
    },
    left: { kind: 'unseated', done: false, n: 2 },
  },
  finalPayments: {
    done: paying(1000),
    reason: { kind: 'paid', done: true },
    gone: paying(400),
    left: { kind: 'unpaid', done: false, n: 1 },
  },
};

/** Die eine Aufgabe zum Anzeigen. */
const shown = (tpl: string, data: Partial<StandingInput>, extra: Partial<TaskRecord> = {}) =>
  plannedTasks([task(tpl, extra)], input(data))[0]!;

describe('Aufgaben, die sich selbst abhaken (P8-A3)', () => {
  it('prüft jede Regel, und jede gehört zu einer Aufgabe der Vorlage', () => {
    expect([...DERIVED_TASKS].sort()).toEqual(Object.keys(CASES).sort());
    const known = new Set(TEMPLATE_TASKS.map(({ key }) => key));
    for (const key of DERIVED_TASKS) expect(known.has(key), key).toBe(true);
  });

  describe.each(Object.entries(CASES))('%s', (tpl, { done, reason, gone, left }) => {
    it('ist erledigt, sobald die Daten es zeigen, mit Grund', () => {
      const result = shown(tpl, done);
      expect(result.done).toBe(true);
      expect(result.standing).toEqual(reason);
    });

    it('ist ohne jede Angabe offen und ohne Grund', () => {
      const result = shown(tpl, {});
      expect(result.done).toBe(false);
      expect(result.standing).toBeUndefined();
    });

    it('ist wieder offen, sobald der Grund wegfällt', () => {
      const result = shown(tpl, gone);
      expect(result.done).toBe(false);
      expect(result.standing).toEqual(left);
    });

    it('bleibt offen, wenn sie von Hand geöffnet wurde, und nennt den Stand weiter', () => {
      const result = shown(tpl, done, { own: true });
      expect(result.done).toBe(false);
      expect(result.standing).toEqual(reason);
    });
  });

  it('speichert den abgeleiteten Stand nie', () => {
    const stored = task('venue', { due: { offsetDays: -540 } });
    const before = structuredClone(stored);
    plannedTasks([stored], input({ ...CASES.venue!.done, wedding: wedding({ date: '2028-03-01' }) }));
    expect(stored).toEqual(before);
  });

  it('bleibt von Hand abgehakt, auch wenn die Daten nichts zeigen', () => {
    expect(shown('venue', {}, { done: true }).done).toBe(true);
  });

  it('lässt eigene Aufgaben und Vorlagen-Aufgaben ohne Regel, wie sie sind', () => {
    const own: TaskRecord = { ...base, id: 'eigene', type: 'task', title: 'Saal buchen', done: false, note: '' };
    const [first, second] = plannedTasks([own, task('rings')], input({ vendors: [vendor('Saal Eins', 'venue')] }));
    expect(first).toEqual(own);
    expect(second!.done).toBe(false);
    expect(second!.standing).toBeUndefined();
  });
});

describe('Haken setzen und nehmen', () => {
  /** Speichert die Änderung am Haken und liest die Aufgabe wieder. */
  const click = (stored: TaskRecord, data: Partial<StandingInput>): TaskRecord => ({
    ...stored,
    ...toggled(plannedTasks([stored], input(data))[0]!),
  });
  const { done: booked, gone: cancelled } = CASES.venue!;

  it('hält eine von den Daten erledigte Aufgabe offen, bis jemand sie wieder abhakt', () => {
    const opened = click(task('venue'), booked);
    expect(opened).toMatchObject({ done: false, own: true });
    expect(plannedTasks([opened], input(booked))[0]!.done).toBe(false);

    const ticked = click(opened, booked);
    expect(ticked.done).toBe(true);
    expect(ticked.own).toBeUndefined();
    // Danach gilt wieder, was die Daten zeigen, auch beim nächsten Öffnen und Abhaken.
    expect(plannedTasks([ticked], input(booked))[0]!.done).toBe(true);
  });

  it('merkt sich beim Öffnen einer von Hand erledigten Aufgabe nichts, wenn die Daten nichts zeigen', () => {
    const opened = click(task('venue', { done: true }), cancelled);
    expect(opened.done).toBe(false);
    expect(opened.own).toBeUndefined();
    // Wird später gebucht, hakt sie sich ab.
    expect(plannedTasks([opened], input(booked))[0]!.done).toBe(true);
  });

  it('hält sie offen, wenn sie von Hand und durch die Daten erledigt war', () => {
    const opened = click(task('venue', { done: true }), booked);
    expect(opened).toMatchObject({ done: false, own: true });
    expect(plannedTasks([opened], input(booked))[0]!.done).toBe(false);
  });
});

describe('Regeln im Einzelnen', () => {
  it('zählt den Saal als gebucht, wenn er im gebuchten Essen steckt', () => {
    const share: BudgetItemRecord = { ...item, title: '', includes: templateCategoryId('venue') };
    const vendors = [vendor('Küche Eins', 'catering')];
    expect(shown('venue', { vendors }).done).toBe(false);
    expect(shown('venue', { vendors, items: [share] }).standing).toEqual({
      kind: 'booked', done: true, name: 'Küche Eins',
    });
  });

  it('nennt bei mehreren Angeboten ihre Zahl', () => {
    const vendors = [vendor('Saal Eins', 'venue', { status: 'offer' }), vendor('Saal Zwei', 'venue', { status: 'idea' })];
    const offers = [offer('a', 'Saal Eins'), offer('b', 'Saal Zwei'), offer('c', 'Saal Zwei')];
    expect(shown('venue', { vendors, offers }).standing).toEqual({ kind: 'offers', done: false, n: 3 });
  });

  it('erklärt die Gästeliste mit „Liste vollständig“ für fertig, auch mit weniger als geschätzt', () => {
    const data = { estimate: { total: 100, closed: true }, guests: [guest('Gast Eins')] };
    expect(shown('guestListDraft', data).standing).toEqual({ kind: 'listClosed', done: true });
  });

  it.each([
    ['accommodation', [lodged]],
    ['invitationsSend', [invited]],
    ['seatingPlan', [guest('Gast Eins')]],
  ])('hält %s offen, solange noch Gäste in der Liste fehlen', (tpl, guests) => {
    const data: Partial<StandingInput> = {
      estimate: { total: 50 }, guests, tables: [table], seats: [seat('Gast Eins')],
    };
    expect(shown(tpl, data).done).toBe(false);
  });

  it('verlangt Unterkunft nur für Gäste aus Deutschland, die nicht abgesagt haben', () => {
    const guests = [lodged, guest('Gast Zwei'), guest('Gast Drei', { fromGermany: true, status: 'no' })];
    expect(shown('accommodation', { estimate: closed, guests }).standing).toEqual({
      kind: 'lodged', done: true, n: 1, of: 1,
    });
  });

  it('braucht für Zugesagte keine Einladung mehr und für Abgesagte keine', () => {
    const guests = [invited, guest('Gast Zwei', { status: 'yes' }), guest('Gast Drei', { status: 'no' })];
    expect(shown('invitationsSend', { estimate: closed, guests }).standing).toEqual({
      kind: 'invited', done: true, n: 2, of: 2,
    });
  });

  it('zählt eine Zahlung, deren Posten gelöscht ist, nicht als „alles bezahlt“', () => {
    // CLAUDE.md: Ein Datensatz zählt nur, wenn er und sein Elterndatensatz bestehen (Zahlung → Posten).
    const result = shown('finalPayments', { items: [], payments: [payment(1000)], obligations: [] });
    expect(result.done).toBe(false);
  });
});

describe('Tag einer Aufgabe zum Anzeigen', () => {
  const data = { wedding: wedding({ date: '2028-03-01', planFrom: '2027-03-01' }) };

  it('rechnet den Abstand der Vorlage in einen Vorschlag um, der nicht vor dem Planbeginn liegt', () => {
    const result = shown('venue', data, { due: { offsetDays: -540 } });
    expect(result.soft).toBe(true);
    const due = result.due as { date: string };
    expect(due.date >= '2027-03-01').toBe(true);
    expect(due.date < '2028-03-01').toBe(true);
  });

  it('nimmt ohne Planbeginn den Abstand der Vorlage', () => {
    const result = shown('venue', { wedding: wedding({ date: '2028-03-01' }) }, { due: { offsetDays: -540 } });
    expect(result.due).toEqual({ date: addDays('2028-03-01', -540) });
  });

  it('lässt einen selbst gesetzten Tag, wie er ist: kein Vorschlag', () => {
    const result = shown('venue', data, { due: { date: '2027-01-15' } });
    expect(result.due).toEqual({ date: '2027-01-15' });
    expect(result.soft).toBeFalsy();
  });

  it('behält ohne Hochzeitsdatum den Abstand', () => {
    const result = shown('venue', {}, { due: { offsetDays: -540 } });
    expect(result.due).toEqual({ offsetDays: -540 });
    expect(result.soft).toBe(true);
  });
});

describe('Warten auf die vollständige Gästeliste', () => {
  const ready: [string, Partial<StandingInput>, TaskStanding][] = [
    ['accommodation', { guests: [lodged] }, { kind: 'lodged', done: false, waits: true, n: 1, of: 1 }],
    ['invitationsSend', { guests: [invited] }, { kind: 'invited', done: false, waits: true, n: 1, of: 1 }],
    [
      'seatingPlan',
      { guests: [guest('Gast Eins')], tables: [table], seats: [seat('Gast Eins')] },
      { kind: 'seated', done: false, waits: true },
    ],
  ];
  const listTask = (done: boolean) => task('guestListDraft', { done });
  const standingOf = (tpl: string, data: Partial<StandingInput>, listDone: boolean) =>
    plannedTasks([task(tpl), listTask(listDone)], input(data))[0]!.standing;

  it.each(ready)('%s wartet ohne Schätzung, bis das Paar die Gästeliste abhakt', (tpl, data, waiting) => {
    expect(standingOf(tpl, data, false)).toEqual(waiting);
    const { waits: _waits, ...rest } = waiting;
    expect(standingOf(tpl, data, true)).toEqual({ ...rest, done: true });
  });

  it.each(ready)('%s richtet sich mit Schätzung nach der Liste, nicht nach dem Haken', (tpl, data, waiting) => {
    // Geschätzt 50, in der Liste eine oder zwei Personen: Der Haken an der Gästeliste zählt nicht.
    expect(standingOf(tpl, { ...data, estimate: { total: 50 } }, true)).toEqual(waiting);
    const persons = data.guests!.reduce((sum, { companions }) => sum + 1 + companions, 0);
    expect(standingOf(tpl, { ...data, estimate: { total: persons } }, false)?.done).toBe(true);
    expect(standingOf(tpl, { ...data, estimate: { total: 50, closed: true } }, false)?.done).toBe(true);
  });

  it('nennt kein Warten, solange für die Eingetragenen selbst noch etwas fehlt', () => {
    const data = { estimate: { total: 50 }, guests: [invited, guest('Gast Zwei')] };
    expect(standingOf('invitationsSend', data, false)).toEqual({ kind: 'invited', done: false, n: 1, of: 2 });
  });
});

describe('Letzte Zahlungen ohne vollständiges Bild', () => {
  const result = (data: Partial<StandingInput>) => shown('finalPayments', data);
  const paid = paying(1000);

  it('gelten ohne gebuchten Dienstleister nie als erledigt', () => {
    const free: BudgetItemRecord = { ...item, id: 'frei', vendorId: undefined };
    const payments = [{ ...payment(1000), budgetItemId: free.id }];
    const done = result({ items: [free], payments, obligations: [] });
    expect(done.done).toBe(false);
    expect(done.standing).toBeUndefined();
    const asked = result({ ...paid, vendors: [vendor('Saal Eins', 'venue', { status: 'offer' })] });
    expect(asked.standing).toBeUndefined();
  });

  it('machen keine Aussage, solange von einem Gebuchten der Betrag fehlt', () => {
    const vendors = [...paid.vendors!, vendor('Foto Eins', 'photoVideo')];
    // Ohne Posten, und mit Posten ohne Betrag.
    const empty: BudgetItemRecord = { ...item, id: 'budget:Foto Eins', vendorId: 'Foto Eins', plan: 0 };
    for (const items of [[item], [item, empty]]) {
      const open = result({ ...paid, items, vendors });
      expect(open.done).toBe(false);
      expect(open.standing).toBeUndefined();
    }
  });

  it('machen keine Aussage, solange ein Preis je Tisch auf die Gästezahl wartet', () => {
    // 100 € je Tisch, 400 € angezahlt: Ohne Gästezahl weiß niemand, was der Saal kostet.
    const items: BudgetItemRecord[] = [{ ...item, plan: 100, per: 'table' }];
    const data = { ...paid, items, obligations: [] };
    expect(result(data).standing).toBeUndefined();
    expect(result({ ...data, estimate: { total: 40 } }).standing).toEqual({ kind: 'paid', done: true });
  });

  it('beachten Abgesagte nicht', () => {
    const vendors = [...paid.vendors!, vendor('Foto Eins', 'photoVideo', { status: 'cancelled' })];
    expect(result({ ...paid, vendors }).standing).toEqual({ kind: 'paid', done: true });
  });

  it('nennen Offenes auch dann, wenn anderswo ein Betrag fehlt', () => {
    const vendors = [...paying(400).vendors!, vendor('Foto Eins', 'photoVideo')];
    expect(result({ ...paying(400), vendors }).standing).toEqual({ kind: 'unpaid', done: false, n: 1 });
  });

  it('zählen den Rest eines Anteils neben seinen Posten nicht als Rechnung, ohne Posten schon', () => {
    const share: BudgetItemRecord = {
      ...item, id: 'anteil', title: '', vendorId: undefined, categoryId: templateCategoryId('catering'), plan: 500,
    };
    const inside: BudgetItemRecord = { ...item, categoryId: templateCategoryId('catering') };
    const owing = (items: BudgetItemRecord[], payments: PaymentRecord[]) =>
      obligations(items, payments, headcount([]), undefined);
    const payments = [payment(1000)];
    expect(result({ ...paid, items: [inside, share], obligations: owing([inside, share], payments) }).standing).toEqual({
      kind: 'paid', done: true,
    });
    const alone = [{ ...item, categoryId: templateCategoryId('venue') }, share];
    expect(result({ ...paid, items: alone, obligations: owing(alone, payments) }).standing).toEqual({
      kind: 'unpaid', done: false, n: 1,
    });
  });
});

describe('Papierkram fürs Standesamt (P9-A7)', () => {
  it('gilt als beisammen, sobald abgegeben ist, auch wenn einzelne Haken fehlen', () => {
    const papers = papersOf(PAPERS, [paper('handIn', ['handedIn'])]);
    const total = DOCUMENTS.length;
    expect(shown('marriagePaperwork', { papers })).toMatchObject({ done: true, standing: { kind: 'papers', n: total, of: total } });
  });

  it('nach der Trauung ist auch ihr Termin erledigt, mit und ohne Eintrag im Kalender', () => {
    const papers = papersOf(PAPERS, [paper('ceremony', ['married'])]);
    expect(shown('marriageRegistration', { papers })).toMatchObject({ done: true, standing: { kind: 'married' } });
    expect(shown('marriageRegistration', { papers, events: [ceremony('2027-11-05')] })).toMatchObject({ standing: { kind: 'married' } });
  });
});
