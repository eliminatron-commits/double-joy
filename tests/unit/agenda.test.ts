import { describe, expect, it } from 'vitest';
import { agenda, dueNow, monthGrid, monthMap, overdue, type AgendaInput } from '../../src/lib/model/agenda';
import { headcount } from '../../src/lib/model/headcount';
import { itemsOf, listProgress, nextOrder, sortLists } from '../../src/lib/model/lists';
import type { PlannedTask } from '../../src/lib/model/task-standing';
import type {
  BudgetItemRecord,
  EventRecord,
  GuestRecord,
  ListItemRecord,
  ListRecord,
  PaymentRecord,
  TaskRecord,
  WeddingRecord,
} from '../../src/lib/model/types';

const base = { updatedAt: 1, deleted: false } as const;
const wedding: WeddingRecord = { ...base, id: 'setting:wedding', type: 'wedding', date: '2028-03-01' };

const task = (id: string, extra: Partial<PlannedTask> = {}): TaskRecord & PlannedTask => ({
  ...base, id, type: 'task', title: id, done: false, note: '', ...extra,
});
const guest = (id: string, extra: Partial<GuestRecord> = {}): GuestRecord => ({
  ...base, id, type: 'guest', name: id, side: 'both', household: '', status: 'open', companions: 0, note: '',
  fromGermany: true, ...extra,
});
const event: EventRecord = {
  ...base, id: 'feier', type: 'event', title: 'feier', on: { offsetDays: 0 }, place: '', dress: '', note: '',
};
const item: BudgetItemRecord = {
  ...base, id: 'saal', type: 'budgetItem', title: 'saal', plan: 500, currency: 'EUR', note: '', dueDate: '2028-03-01',
};

const input = (extra: Partial<AgendaInput> = {}): AgendaInput => ({
  tasks: [], events: [], items: [], payments: [], guests: [], wedding: undefined, rate: undefined,
  head: headcount([]), ...extra,
});

describe('Agenda', () => {
  const full = input({
    wedding,
    events: [event],
    items: [item],
    tasks: [
      task('relativ', { due: { offsetDays: -1 } }),
      task('fest', { due: { date: '2028-03-01' } }),
      task('erledigt', { due: { date: '2028-03-01' }, done: true }),
      task('ohne'),
    ],
    guests: [
      guest('Gast Zwei', { arrival: '2028-02-28', departure: '2028-03-05', companions: 2 }),
      guest('Gast Eins', { arrival: '2028-02-28' }),
      guest('Gast Drei', { arrival: '2028-02-28', status: 'no' }),
    ],
  });

  it('sortiert nach Tag und innerhalb des Tages nach Art', () => {
    expect(agenda(full, '2028-01-01', '2028-12-31').map((entry) => [entry.day, entry.kind])).toEqual([
      ['2028-02-28', 'arrival'],
      ['2028-02-29', 'task'],
      ['2028-03-01', 'wedding'],
      ['2028-03-01', 'event'],
      ['2028-03-01', 'task'],
      ['2028-03-01', 'payment'],
      ['2028-03-05', 'departure'],
    ]);
  });

  it('bündelt Ankünfte je Tag ohne Abgesagte, nach Namen', () => {
    const [arrival] = agenda(full, '2028-02-28', '2028-02-28');
    if (arrival?.kind !== 'arrival') throw new Error('Ankunft fehlt');
    expect(arrival.guests.map((entry) => entry.name)).toEqual(['Gast Eins', 'Gast Zwei']);
    expect(arrival.persons).toBe(4);
  });

  it('nimmt Erledigtes nur auf Wunsch mit', () => {
    const titles = (includeDone: boolean) =>
      agenda({ ...full, includeDone }, '2028-03-01', '2028-03-01').flatMap((entry) =>
        entry.kind === 'task' ? [entry.task.id] : [],
      );
    expect(titles(false)).toEqual(['fest']);
    expect(titles(true)).toEqual(['fest', 'erledigt']);
  });

  it('lässt ohne Hochzeitsdatum weg, was keinen Tag hat', () => {
    const kinds = agenda({ ...full, wedding: undefined }, '2028-03-01', '2028-03-01').map((entry) => entry.kind);
    expect(kinds).toEqual(['task', 'payment']);
  });

  it('nennt überfällig nur Offenes vor heute', () => {
    const ids = (source: AgendaInput, now: string) =>
      overdue(source, now).map((entry) => (entry.kind === 'task' ? entry.task.id : entry.kind === 'payment' ? entry.item.id : entry.kind));
    expect(ids(full, '2028-03-01')).toEqual(['relativ']);
    expect(ids(input({ tasks: full.tasks }), '2028-03-02')).toEqual(['fest']);
    // Auch eine offene Zahlung bleibt nach ihrem Tag offen, ein vergangener Programmpunkt nicht.
    expect(ids(full, '2028-03-02')).toEqual(['relativ', 'fest', 'saal']);
  });

  const idOf = (entry: ReturnType<typeof agenda>[number]) =>
    entry.kind === 'task' ? entry.task.id : entry.kind === 'payment' ? entry.item.id : entry.kind;

  it('nennt einen Vorschlag der Vorlage nie überfällig, sondern „jetzt dran“ (P8-A4)', () => {
    const source = input({
      wedding,
      items: [item],
      events: [event],
      tasks: [
        task('vorschlag', { due: { date: '2028-02-01' }, soft: true }),
        task('selbst', { due: { date: '2028-02-02' } }),
        task('erledigt', { due: { date: '2028-02-01' }, soft: true, done: true }),
        task('heute', { due: { date: '2028-03-02' }, soft: true }),
      ],
    });
    expect(overdue(source, '2028-03-02').map(idOf)).toEqual(['selbst', 'saal']);
    expect(dueNow(source, '2028-03-02').map(idOf)).toEqual(['vorschlag']);
  });
});

describe('Zahlungen in der Agenda', () => {
  const payments = (source: AgendaInput) =>
    agenda(source, '0000-01-01', '9999-12-31').flatMap((entry) => (entry.kind === 'payment' ? [entry] : []));
  const rated: BudgetItemRecord = {
    ...item,
    plan: 1000_00,
    dueDate: undefined,
    instalments: [
      { id: 'anzahlung', percent: 30, due: { date: '2027-05-01' } },
      { id: 'zweite', amount: 200_00, due: { offsetDays: -30 } },
      { id: 'rest', due: { offsetDays: 0 } },
    ],
  };

  it('stehen je Rate einzeln, ergeben zusammen den Planbetrag und wandern mit dem Datum (P8-A7)', () => {
    const rows = (date: string) =>
      payments(input({ wedding: { ...wedding, date }, items: [rated] })).map(({ day, rest }) => [day, rest]);
    expect(rows('2028-03-01')).toEqual([
      ['2027-05-01', 300_00],
      ['2028-01-31', 200_00],
      ['2028-03-01', 500_00],
    ]);
    expect(rows('2028-04-01')).toEqual([
      ['2027-05-01', 300_00],
      ['2028-03-02', 200_00],
      ['2028-04-01', 500_00],
    ]);
  });

  const later: PaymentRecord = {
    ...base, id: 'geplant', type: 'payment', budgetItemId: item.id, amount: 200, currency: 'EUR', date: '2028-01-15',
    kind: 'deposit',
  };
  const rows = (today: string) =>
    payments(input({ items: [item], payments: [later], today })).map(({ day, rest }) => [day, rest]);

  it('zeigen eine Zahlung mit künftigem Datum bis dahin als geplant (P8-A10)', () => {
    expect(rows('2028-01-14')).toEqual([
      ['2028-01-15', 200],
      ['2028-03-01', 300],
    ]);
    expect(rows('2028-01-15')).toEqual([['2028-03-01', 300]]);
  });
});

describe('Kalenderblatt', () => {
  it('beginnt montags, endet sonntags und enthält den Schalttag', () => {
    const weeks = monthGrid('2028-02');
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0]![0]).toBe('2028-01-31');
    expect(weeks.at(-1)!.at(-1)).toBe('2028-03-05');
    expect(weeks.flat()).toContain('2028-02-29');
  });

  it('braucht je nach Monat vier bis sechs Wochen', () => {
    // Februar 2027 beginnt an einem Montag, Januar 2028 an einem Samstag, Oktober 2028 an einem Sonntag.
    expect(monthGrid('2027-02')).toHaveLength(4);
    expect(monthGrid('2028-01')[0]![0]).toBe('2027-12-27');
    expect(monthGrid('2028-10')).toHaveLength(6);
    expect(monthGrid('2027-12').at(-1)!.at(-1)).toBe('2028-01-02');
  });

  it('ordnet Einträge auch den sichtbaren Nachbartagen zu', () => {
    const tasks = [
      task('davor', { due: { date: '2028-01-30' } }),
      task('rand', { due: { date: '2028-01-31' } }),
      task('nach', { due: { date: '2028-03-05' } }),
      task('dahinter', { due: { date: '2028-03-06' } }),
    ];
    const map = monthMap(input({ tasks }), '2028-02');
    expect([...map.keys()]).toEqual(['2028-01-31', '2028-03-05']);
  });
});

describe('Listen', () => {
  const list = (id: string, order: number): ListRecord => ({ ...base, id, type: 'list', name: id, order });
  const entry = (id: string, listId: string, order: number, done = false): ListItemRecord => ({
    ...base, id, type: 'listItem', listId, title: id, order, done,
  });
  const lists = [list('b', 2), list('a', 1)];
  const items = [entry('2', 'a', 2, true), entry('1', 'a', 1), entry('3', 'weg', 1, true)];

  it('sortiert Listen und Einträge und zählt Erledigtes', () => {
    expect(sortLists(lists).map((record) => record.id)).toEqual(['a', 'b']);
    expect(itemsOf('a', items, lists).map((record) => record.id)).toEqual(['1', '2']);
    expect(listProgress('a', items, lists)).toEqual({ done: 1, total: 2 });
  });

  it('zählt Einträge ohne bestehende Liste nicht', () => {
    expect(itemsOf('weg', items, lists)).toEqual([]);
    expect(listProgress('weg', items, lists)).toEqual({ done: 0, total: 0 });
  });

  it('hängt Neues hinten an', () => {
    expect(nextOrder([])).toBe(1);
    expect(nextOrder(lists)).toBe(3);
  });
});
