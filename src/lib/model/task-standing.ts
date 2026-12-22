// Aufgaben kennen den Stand der App: Ist der Saal gebucht, ist „Saal buchen“ erledigt. Abgeleitet und nie
// gespeichert, wie der offene Rest im Budget: Fällt der Grund weg (Buchung zurückgenommen), steht die Aufgabe von
// selbst wieder da, und beim Abgleich kann nichts auseinanderlaufen. Nur Vorlagen-Aufgaben haben eine Regel.

import { isRelativeDue } from './dates';
import { headcount } from './headcount';
import { templateListId } from './ids';
import type { Obligation } from './instalments';
import { listProgress } from './lists';
import { ceremonyDay, papersStanding, type Paper } from './papers';
import { suggestedDay } from './plan-days';
import { needsHeadcount } from './pricing';
import { areaStanding, countGuests, linkedBudgetItem, seatingPlan } from './selectors';
import { isShare, shareOf } from './shares';
import type {
  BudgetItemRecord,
  CategoryRecord,
  DataOf,
  Day,
  EventRecord,
  GuestRecord,
  ListItemRecord,
  ListRecord,
  OfferRecord,
  PaymentRecord,
  SeatRecord,
  TableRecord,
  TaskRecord,
  VendorRecord,
  WeddingRecord,
} from './types';

/** Was die Zeile sagt; die Texte stehen unter `tasks.standing`. */
export type StandingKind =
  | 'date'
  | 'frame'
  | 'listed'
  | 'listClosed'
  | 'booked'
  | 'offers'
  | 'requested'
  | 'lodged'
  | 'invited'
  | 'ticked'
  | 'unseated'
  | 'seated'
  | 'unpaid'
  | 'paid'
  | 'papers'
  | 'ceremony'
  | 'married';

export interface TaskStanding {
  kind: StandingKind;
  /** Die Daten zeigen: erledigt. */
  done: boolean;
  n?: number;
  of?: number;
  /** Name des gebuchten Dienstleisters. */
  name?: string;
  /** Der vereinbarte Tag. */
  day?: Day;
  /** Alles getan für die, die schon dastehen: Es fehlt nur, dass die Gästeliste vollständig ist. */
  waits?: true;
}

/** Eine Aufgabe zum Anzeigen: mit ausgerechnetem Tag und abgeleitetem Stand. Formulare brauchen die gespeicherte. */
export interface PlannedTask extends TaskRecord {
  standing?: TaskStanding;
  /** Ein Vorschlag der Vorlage: Er wird nach seinem Tag nicht „überfällig“, sondern ist „jetzt dran“. */
  soft?: boolean;
}

export interface StandingInput {
  wedding: WeddingRecord | undefined;
  estimate: DataOf<'estimate'> | undefined;
  guests: readonly GuestRecord[];
  vendors: readonly VendorRecord[];
  offers: readonly OfferRecord[];
  categories: readonly CategoryRecord[];
  items: readonly BudgetItemRecord[];
  /** Geleistete Zahlungen. */
  payments: readonly PaymentRecord[];
  obligations: readonly Obligation[];
  lists: readonly ListRecord[];
  listItems: readonly ListItemRecord[];
  seats: readonly SeatRecord[];
  tables: readonly TableRecord[];
  papers: readonly Paper[];
  events: readonly EventRecord[];
}

interface RuleInput extends StandingInput {
  /** Das Paar hat die Aufgabe „Gästeliste“ selbst abgehakt. */
  listDone: boolean;
}

/**
 * Erst wenn alle Gäste in der Liste stehen, heißt „alle eingeladen“ auch wirklich alle. Ohne Schätzung gilt das Wort
 * des Paars.
 */
function isListComplete({ estimate, guests, listDone }: RuleInput): boolean {
  if (!estimate) return listDone;
  return estimate.closed === true || countGuests(guests).persons >= estimate.total;
}

/** Fertig, sobald auch die Gästeliste vollständig ist. */
function onceComplete(input: RuleInput, all: boolean): Pick<TaskStanding, 'done' | 'waits'> {
  if (!all) return { done: false };
  return isListComplete(input) ? { done: true } : { done: false, waits: true };
}

/** Der Stand einer Vorlagen-Kategorie; `needed` Buchungen machen sie fertig. */
function booking(input: StandingInput, keys: readonly string[], needed = 1): TaskStanding | undefined {
  const ids = new Set(input.categories.filter(({ tpl }) => tpl && keys.includes(tpl)).map(({ id }) => id));
  const vendors = input.vendors.filter(({ categoryId }) => categoryId !== undefined && ids.has(categoryId));
  const booked = vendors.filter(({ status }) => status === 'booked');
  if (booked.length > 0) {
    return {
      kind: 'booked',
      done: booked.length >= needed,
      name: booked.map(({ name }) => name).join(', '),
    };
  }
  const area = areaStanding(vendors, input.offers);
  if (area.kind === 'offers') return { kind: 'offers', done: false, n: area.count };
  return area.kind === 'requested' ? { kind: 'requested', done: false } : undefined;
}

function ticked(input: StandingInput, list: string): TaskStanding | undefined {
  const { done, total } = listProgress(templateListId(list), input.listItems, input.lists);
  return total === 0 ? undefined : { kind: 'ticked', done: done === total, n: done, of: total };
}

/** Wie viele von `guests` etwas schon haben. Fertig ist das erst mit vollständiger Liste. */
function share(
  input: RuleInput,
  kind: StandingKind,
  guests: readonly GuestRecord[],
  has: (guest: GuestRecord) => boolean,
): TaskStanding | undefined {
  if (guests.length === 0) return undefined;
  const n = guests.filter(has).length;
  return { kind, ...onceComplete(input, n === guests.length), n, of: guests.length };
}

/** Beträge, die jemand fordert. Was von einem Anteil neben seinen Posten übrig ist, ist keine Rechnung. */
function isOwed({ item, dueDate, part }: Obligation, items: readonly BudgetItemRecord[]): boolean {
  return Boolean(dueDate || part) || !isShare(item) || !items.some((other) => shareOf(other, items)?.id === item.id);
}

const RULES: Readonly<Record<string, (input: RuleInput) => TaskStanding | undefined>> = {
  weddingDate: ({ wedding }) => (wedding?.date ? { kind: 'date', done: true } : undefined),
  budgetFrame: ({ wedding }) => (wedding?.budget ? { kind: 'frame', done: true } : undefined),
  guestListDraft: ({ estimate, guests }) => {
    if (!estimate) return undefined;
    if (estimate.closed) return { kind: 'listClosed', done: true };
    const { persons } = countGuests(guests);
    return { kind: 'listed', done: persons >= estimate.total, n: persons, of: estimate.total };
  },
  venue: (input) => {
    // Steckt der Saal im Tischpreis des Essens, ist er mit dem Essen gebucht.
    const venue = input.categories.find(({ tpl }) => tpl === 'venue');
    const included = venue && input.items.some(({ includes }) => includes === venue.id);
    return booking(input, included ? ['venue', 'catering'] : ['venue']);
  },
  photoVideo: (input) => booking(input, ['photoVideo']),
  catering: (input) => booking(input, ['catering']),
  // Musik und Moderation sind meist zwei Leute; ist es einer, hakt das Paar selbst ab.
  musicMc: (input) => booking(input, ['music'], 2),
  decorationFlowers: (input) => booking(input, ['decoration']),
  accommodation: (input) =>
    share(
      input,
      'lodged',
      input.guests.filter(({ fromGermany, status }) => fromGermany && status !== 'no'),
      ({ lodging }) => (lodging ?? '').trim() !== '',
    ),
  invitationsSend: (input) =>
    share(
      input,
      'invited',
      input.guests.filter(({ status }) => status !== 'no'),
      // Wer schon zugesagt hat, braucht keine Einladung mehr.
      ({ invited, status }) => invited !== undefined || status === 'yes',
    ),
  betrothalGifts: (input) => ticked(input, 'betrothalGifts'),
  emergencyKit: (input) => ticked(input, 'emergencyBag'),
  marriagePaperwork: ({ papers }) => {
    const { stage, stepsDone, ready, total } = papersStanding(papers);
    // Wer abgegeben hat, hat alles beisammen, auch wenn einzelne Haken fehlen.
    const collecting = stage === 'start' || stage === 'collect';
    return stepsDone === 0 && collecting ? undefined : { kind: 'papers', done: !collecting, n: collecting ? ready : total, of: total };
  },
  marriageRegistration: ({ papers, events }) => {
    if (papersStanding(papers).stage === 'married') return { kind: 'married', done: true };
    const day = ceremonyDay(events);
    return day ? { kind: 'ceremony', done: true, day } : undefined;
  },
  seatingPlan: (input) => {
    if (input.tables.length === 0) return undefined;
    const { unassignedPersons } = seatingPlan(input.guests, input.seats, input.tables);
    if (unassignedPersons > 0) return { kind: 'unseated', done: false, n: unassignedPersons };
    return input.guests.some(({ status }) => status !== 'no')
      ? { kind: 'seated', ...onceComplete(input, true) }
      : undefined;
  },
  finalPayments: ({ payments, obligations, items, vendors, guests, estimate }) => {
    if (payments.length === 0) return undefined;
    const owed = obligations.filter((entry) => isOwed(entry, items)).length;
    if (owed > 0) return { kind: 'unpaid', done: false, n: owed };
    // Solange niemand gebucht ist oder von einem Gebuchten der Betrag fehlt, kommen die Rechnungen erst noch. Ein Preis
    // je Tisch ist ohne Gästezahl keiner.
    const head = headcount(guests, estimate);
    const booked = vendors.filter(({ status }) => status === 'booked').map(({ id }) => linkedBudgetItem(id, items));
    const known = booked.length > 0 && booked.every((item) => item && item.plan > 0 && !needsHeadcount(item, head));
    return known ? { kind: 'paid', done: true } : undefined;
  },
};

/** Vorlagen-Aufgaben, die sich an den Daten ablesen lassen. */
export const DERIVED_TASKS: readonly string[] = Object.keys(RULES);

export function plannedTasks(tasks: readonly TaskRecord[], input: StandingInput): PlannedTask[] {
  const { date, planFrom } = input.wedding ?? {};
  const facts = { ...input, listDone: tasks.some(({ tpl, done }) => tpl === 'guestListDraft' && done) };
  return tasks.map((task) => {
    const { tpl, due } = task;
    const standing = tpl && Object.hasOwn(RULES, tpl) ? RULES[tpl]!(facts) : undefined;
    const soft = isRelativeDue(due);
    return {
      ...task,
      done: task.done || (standing?.done === true && !task.own),
      ...(standing && { standing }),
      ...(soft && { soft }),
      ...(soft && date && { due: { date: suggestedDay(due.offsetDays, date, planFrom) } }),
    };
  });
}

/**
 * Die Änderung, wenn jemand den Haken setzt oder nimmt. Was die Daten als erledigt zeigen, bleibt nur offen, wenn
 * gemerkt ist, dass es jemand so will.
 */
export function toggled(task: PlannedTask): Pick<TaskRecord, 'done' | 'own'> {
  if (!task.done) return { done: true, own: undefined };
  return { done: false, own: task.standing?.done ? true : undefined };
}
