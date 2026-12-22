// Das Lagebild der Startseite: Liegen wir im Plan, was ist diese Woche dran, was klemmt? Rechnet auf denselben
// Einträgen wie der Kalender, damit nirgends etwas anderes steht.

import { agenda, type AgendaEntry, type AgendaInput } from './agenda';
import { addDays } from './dates';
import type { Forecast } from './forecast';
import { obligations } from './instalments';
import type { Deadline } from './papers';
import {
  areaStanding,
  frameStanding,
  isTaskNow,
  linkedBudgetItem,
  sortCategories,
  sortVendors,
  taskDay,
  type Totals,
} from './selectors';
import type { PlannedTask } from './task-standing';
import type { BudgetItemRecord, CategoryRecord, Currency, DataOf, Day, OfferRecord, VendorRecord } from './types';

/** So viele Dinge nennt die Startseite für diese Woche. */
const WEEK_ITEMS = 3;
/** Heute und die sechs Tage danach. */
const WEEK_DAYS = 6;
/** So weit reicht „Danach“. */
const AHEAD_DAYS = 120;
const NEXT_ITEMS = 3;
/** Ab so vielen liegengebliebenen Vorschlägen hilft kein „gut im Plan“ mehr, sondern ein neuer Zeitplan. */
const CATCH_UP = 5;
/** So lange vor dem Tag der Aufgabe wird eine offene Entscheidung zum Thema. */
const DECIDE_DAYS = 30;

/** Woran alles andere hängt, in dieser Reihenfolge. */
const BLOCKERS: readonly string[] = ['venue', 'guestListDraft', 'budgetFrame'];

export type FocusEntry =
  | Extract<AgendaEntry, { kind: 'payment' | 'event' | 'task' }>
  /** Grundfragen, ohne die Budget und Tische nur geraten sind. */
  | { kind: 'askGuests' }
  | { kind: 'askBudget' };

export type Stuck =
  /** Die Trauung im Standesamt passt nicht zu ihrer Frist. */
  | { kind: 'deadline'; problem: NonNullable<Deadline['problem']>; until: Day }
  | { kind: 'overFrame'; amount: number; currency: Currency }
  | { kind: 'short'; month: string; amount: number; currency: Currency }
  /** Gebucht, aber ohne Betrag im Budget. */
  | { kind: 'noAmount'; vendor: VendorRecord }
  /** Gebucht, aber niemand weiß, wann zu zahlen ist. */
  | { kind: 'noDue'; item: BudgetItemRecord }
  /** Angebote liegen vor, und die Zeit läuft. */
  | { kind: 'decide'; category: CategoryRecord; count: number };

export interface Focus {
  /**
   * noDate, start: Ohne Datum oder ohne jeden Eintrag gibt es keinen Plan, in dem man liegen könnte. late: Zahlungen
   * oder eigene Fristen sind vorbei. catchUp: Es ist viel liegen geblieben. money: Die Zeit stimmt, das Geld nicht.
   * today, after: Es ist der Tag des Fests, oder es ist vorbei.
   */
  mood: 'noDate' | 'start' | 'office' | 'late' | 'catchUp' | 'money' | 'onTrack' | 'today' | 'after';
  /** Zahl der überfälligen Zahlungen und eigenen Fristen. */
  late: number;
  /** Zahl der Vorschläge, deren Tag vorbei ist. */
  behind: number;
  /** Höchstens drei, das Wichtigste zuerst. */
  week: FocusEntry[];
  /** So viele wären es insgesamt. */
  weekTotal: number;
  stuck: Stuck[];
  next: AgendaEntry[];
}

export interface FocusInput extends AgendaInput {
  today: Day;
  estimate: DataOf<'estimate'> | undefined;
  vendors: readonly VendorRecord[];
  offers: readonly OfferRecord[];
  categories: readonly CategoryRecord[];
  /** Summe des Plans, wie sie das Budget zeigt. */
  plan: Totals;
  forecast: Forecast | undefined;
  /** Die Frist für die standesamtliche Trauung. */
  deadline: Deadline | undefined;
}

/** Vorschläge, deren Tag vorbei ist. */
export function leftBehind(tasks: readonly PlannedTask[], weddingDate: Day | undefined, today: Day): number {
  return tasks.filter((task) => isTaskNow(task, weddingDate, today)).length;
}

/**
 * Ob der Plan aufgefrischt werden sollte. Wer ihn vor diesen Fristen begonnen hat (ohne `planFrom`), bekommt das
 * Angebot beim ersten liegengebliebenen Vorschlag.
 */
export function needsRefresh(behind: number, planFrom: Day | undefined): boolean {
  return behind >= (planFrom === undefined ? 1 : CATCH_UP);
}

function isDone(tasks: readonly PlannedTask[], tpl: string): boolean {
  return tasks.some((task) => task.tpl === tpl && task.done);
}

/** Was klemmt, unabhängig vom Tag. `shown`: Aufgaben, die schon in der Woche stehen. */
function stuckOf(input: FocusInput, shown: readonly FocusEntry[]): Stuck[] {
  const { wedding, today, head, items, plan, forecast: money, deadline } = input;
  const stuck: Stuck[] = [];

  if (deadline?.problem) stuck.push({ kind: 'deadline', problem: deadline.problem, until: deadline.until });

  if (wedding?.budget) {
    const standing = frameStanding(plan, wedding.budget);
    if (standing?.kind === 'over') {
      stuck.push({ kind: 'overFrame', amount: standing.amount, currency: wedding.budget.currency });
    }
  }
  if (money?.short) {
    stuck.push({ kind: 'short', month: money.short.month, amount: money.short.amount, currency: money.currency });
  }

  for (const category of sortCategories(input.categories)) {
    const standing = areaStanding(
      input.vendors.filter(({ categoryId }) => categoryId === category.id),
      input.offers,
    );
    if (standing.kind !== 'offers') continue;
    const pressing = input.tasks.some((task) => {
      const day = task.categoryId === category.id && task.standing?.kind === 'offers' && !task.done && taskDay(task, wedding?.date);
      return day && day <= addDays(today, DECIDE_DAYS) && !shown.some((entry) => entry.kind === 'task' && entry.task.id === task.id);
    });
    if (pressing) stuck.push({ kind: 'decide', category, count: standing.count });
  }

  const booked = sortVendors(input.vendors.filter(({ status }) => status === 'booked'), input.locale);
  for (const vendor of booked) {
    const item = linkedBudgetItem(vendor.id, items);
    // Ohne Gästezahl ist jeder Preis je Person noch 0: Danach fragt die Startseite schon.
    if (!item || (item.plan === 0 && head.expected > 0)) stuck.push({ kind: 'noAmount', vendor });
  }
  const vendors = new Set(booked.map(({ id }) => id));
  // Ohne Hochzeitsdatum hat eine Rate „eine Woche vor dem Fest“ noch keinen Tag, vereinbart ist sie trotzdem.
  const when = { weddingDate: wedding?.date ?? today, today };
  const undated = obligations(items, input.payments, head, input.rate, when).filter(
    ({ item, dueDate }) => !dueDate && item.vendorId && vendors.has(item.vendorId),
  );
  for (const item of new Set(undated.map((entry) => entry.item))) stuck.push({ kind: 'noDue', item });
  return stuck;
}

export function focus(input: FocusInput): Focus {
  const { wedding, today, tasks } = input;
  const weekEnd = addDays(today, WEEK_DAYS);
  const after = wedding?.date !== undefined && wedding.date < today;
  const planning = !wedding?.date || wedding.date > today;

  const upToWeek = agenda({ ...input, includeDone: false }, '0000-01-01', weekEnd);
  // Programmpunkte der Festtage sind nichts, was noch zu erledigen wäre; sie stehen unter „Danach“.
  // Geld zuerst: Eine fällige Zahlung verschwindet nicht hinter drei älteren eigenen Fristen.
  const hard = [
    ...upToWeek.filter((entry) => entry.kind === 'payment'),
    ...upToWeek.filter(
      (entry): entry is FocusEntry & AgendaEntry =>
        (entry.kind === 'task' && !entry.task.soft) ||
        (entry.kind === 'event' && entry.event.appointment === true && entry.day >= today),
    ),
  ];

  const asks: FocusEntry[] = [];
  if (planning && !input.estimate && !isDone(tasks, 'guestListDraft')) asks.push({ kind: 'askGuests' });
  if (planning && !wedding?.budget && !isDone(tasks, 'budgetFrame')) asks.push({ kind: 'askBudget' });

  // Eine Grundfrage ist der Einstieg in ihre Aufgabe: Beides zugleich wäre dasselbe zweimal.
  const asked = (tpl: string | undefined): boolean =>
    asks.some(({ kind }) => tpl === (kind === 'askGuests' ? 'guestListDraft' : 'budgetFrame'));
  const rank = (task: PlannedTask): number => {
    const place = BLOCKERS.indexOf(task.tpl ?? '');
    return place < 0 ? BLOCKERS.length : place;
  };
  const soft = upToWeek
    .filter((entry) => entry.kind === 'task')
    .filter(({ task }) => task.soft && !asked(task.tpl))
    // Was vor dem Fest zu tun war, ist am Festtag hinfällig.
    .filter(({ day }) => planning || day >= wedding.date!)
    .sort((a, b) => rank(a.task) - rank(b.task));

  const all = [...hard, ...asks, ...soft];
  const week = all.slice(0, WEEK_ITEMS);
  const late = hard.filter(({ day }) => day < today).length;
  const behind = leftBehind(tasks, wedding?.date, today);
  const stuck = stuckOf(input, week);

  let mood: Focus['mood'] = 'onTrack';
  if (!wedding?.date) mood = 'noDate';
  else if (after) mood = 'after';
  else if (!planning) mood = 'today';
  // Vor allem anderen: Diese Frist holt niemand mehr auf, und „gut im Plan“ wäre falsch.
  else if (stuck.some(({ kind }) => kind === 'deadline')) mood = 'office';
  else if (tasks.length === 0 && input.items.length === 0) mood = 'start';
  else if (late > 0) mood = 'late';
  else if (needsRefresh(behind, wedding.planFrom)) mood = 'catchUp';
  else if (stuck.some(({ kind }) => kind === 'overFrame' || kind === 'short')) mood = 'money';

  // Eine offene Entscheidung steht schon unter „Klemmt gerade“, ihre Aufgabe muss nicht noch einmal folgen.
  const deciding = new Set(stuck.map((entry) => (entry.kind === 'decide' ? entry.category.id : undefined)));
  const next = agenda({ ...input, includeDone: false }, today, addDays(today, AHEAD_DAYS))
    .filter(
      (entry) =>
        entry.kind !== 'wedding' &&
        !(entry.kind === 'task' && (asked(entry.task.tpl) || isDecision(entry.task, deciding))) &&
        (entry.day > weekEnd || entry.kind === 'arrival' || entry.kind === 'departure' || isProgram(entry, today)),
    )
    .slice(0, NEXT_ITEMS);

  return { mood, late, behind, week, weekTotal: all.length, stuck, next };
}

function isDecision({ standing, categoryId }: PlannedTask, deciding: ReadonlySet<string | undefined>): boolean {
  return standing?.kind === 'offers' && categoryId !== undefined && deciding.has(categoryId);
}

/** Punkte von heute mit Uhrzeit zeigt der Festtag-Block der Startseite. */
function isProgram(entry: AgendaEntry, today: Day): boolean {
  return entry.kind === 'event' && !entry.event.appointment && !(entry.day === today && entry.event.start);
}
