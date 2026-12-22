// Lesender und schreibender Zugriff auf die Einzelstücke (Hochzeitsdatum, manueller Kurs)
// und Beschriftungen, die von Daten und Sprache zugleich abhängen.

import { clock } from './clock.svelte';
import { store } from './db/store.svelte';
import { i18n, INTL_LOCALE, t, type TextKey } from './i18n/index.svelte';
import type { AgendaInput } from './model/agenda';
import type { FocusInput } from './model/focus';
import { forecast as forecastOf, potToday, type Forecast } from './model/forecast';
import { headcount, headFor, type Headcount } from './model/headcount';
import { ESTIMATE_ID, RATE_ID, SAVINGS_ID, WEDDING_ID } from './model/ids';
import {
  obligations as obligationsOf,
  openPayments as openPaymentsOf,
  type Obligation,
  type OpenPayment,
  type When,
} from './model/instalments';
import { deadlineOf, papersOf, papersStanding, type Deadline, type Paper, type PapersStanding } from './model/papers';
import { needsHeadcount } from './model/pricing';
import { sortCategories, summarizeBudget, titleCategory, type BudgetSummary, type Totals } from './model/selectors';
import { growsWithGuests, isShare, plannedBudget } from './model/shares';
import { plannedTasks as planTasks, type PlannedTask } from './model/task-standing';
import type {
  BudgetItemRecord,
  CategoryRecord,
  DataOf,
  Day,
  EstimateRecord,
  EventRecord,
  ListItemRecord,
  ListRecord,
  PaymentRecord,
  SavingsRecord,
  TaskRecord,
  WeddingRecord,
} from './model/types';
import { currentRate } from './rates/rates.svelte';
import { PAPERS } from './template/papers';

/** Alle Angaben zur Hochzeit (Datum, Namen, Ort) oder undefined, solange nichts eingetragen ist. */
export function wedding(): WeddingRecord | undefined {
  return store.get('wedding', WEDDING_ID);
}

/**
 * Ändert Angaben zur Hochzeit; `undefined` leert ein Feld. Mit einem neuen Datum beginnt der Plan heute: Die
 * Vorschläge der Vorlage verteilen sich auf die Zeit, die von jetzt an bleibt.
 */
export async function updateWedding(data: Partial<DataOf<'wedding'>>): Promise<void> {
  const moved = data.date !== undefined && data.date !== weddingDate() && !('planFrom' in data);
  await put('wedding', WEDDING_ID, { ...data, ...(moved && { planFrom: clock.today }) } as DataOf<'wedding'>);
}

/** Verteilt die offenen Vorschläge der Vorlage auf die Zeit von heute bis zum Fest. */
export async function refreshPlan(): Promise<void> {
  await updateWedding({ planFrom: clock.today });
}

/** Mit wie vielen Gästen das Paar rechnet; undefined, solange es nichts geschätzt hat. */
export function estimate(): EstimateRecord | undefined {
  return store.get('estimate', ESTIMATE_ID);
}

/** Ein Anteil am Essen oder an den Einladungen, der noch keiner Gästezahl zugeordnet ist. */
function isUnbound(item: BudgetItemRecord): boolean {
  return isShare(item) && !item.per && !item.forGuests && growsWithGuests(item.categoryId, item.includes);
}

/**
 * Merkt sich, mit wie vielen Gästen das Paar rechnet. Bei der ersten Zahl gelten die Anteile aus dem Budget-Start,
 * die an den Gästen hängen, für genau diese Zahl: Von da an verändern sie sich mit ihr. Das Ergebnis macht alles
 * rückgängig.
 */
export async function setEstimate({ total, split, closed }: DataOf<'estimate'>): Promise<() => Promise<void>> {
  const before = estimate();
  // Kam der Budget-Start vom anderen iPhone oder aus einer Sicherung, gilt er für die Zahl von bisher.
  await store.create('estimate', { total, split, closed }, ESTIMATE_ID);
  const forGuests = before?.total ?? head().expected;
  const bound = forGuests > 0 ? store.list('budgetItem').filter(isUnbound) : [];
  for (const { id } of bound) await store.update('budgetItem', id, { forGuests });
  return async () => {
    if (before) await store.create('estimate', { total: before.total, split: before.split, closed: before.closed }, ESTIMATE_ID);
    else await store.remove(ESTIMATE_ID);
    for (const { id } of bound) await store.update('budgetItem', id, { forGuests: undefined });
  };
}

/** „Eins & Zwei“, ein einzelner Name oder undefined, solange keiner eingetragen ist. */
export function coupleNames(): string | undefined {
  const names = [wedding()?.nameA, wedding()?.nameB].map((name) => name?.trim()).filter(Boolean);
  return names.length > 0 ? names.join(' & ') : undefined;
}

/** Personenzahlen aus Gästeliste und Schätzung, für Beträge „je Person“ und „je Tisch“. */
export function head(): Headcount {
  return headcount(store.list('guest'), estimate());
}

/** Der gemeinsame Topf; undefined, solange keiner eingetragen ist. */
export function savings(): SavingsRecord | undefined {
  return store.get('savings', SAVINGS_ID);
}

/** Der Stand, für den ein Betrag im Topf gilt: Was heute schon als gezahlt dasteht, fehlt darin bereits. */
export function potStand(): Pick<DataOf<'savings'>, 'asOf' | 'counted'> {
  const asOf = clock.today;
  return { asOf, counted: store.list('payment').flatMap(({ id, date }) => (date === asOf ? [id] : [])) };
}

export async function setSavings(data: DataOf<'savings'>): Promise<void> {
  await store.create('savings', data, SAVINGS_ID);
}

/** Zahlungen, deren Posten besteht: Ohne ihn zählen sie nirgends. */
export function payments(): PaymentRecord[] {
  return store.list('payment').filter(({ budgetItemId }) => store.get('budgetItem', budgetItemId));
}

/** Geleistete Zahlungen. Eine mit künftigem Datum zählt erst ab diesem Tag und steht bis dahin bei `obligations`. */
export function paidPayments(): PaymentRecord[] {
  return payments().filter(({ date }) => date <= clock.today);
}

/** Hochzeitstag und heute, für alles, was Fristen und künftige Zahlungen ausrechnet. */
export function when(): When {
  return { weddingDate: weddingDate(), today: clock.today };
}

/**
 * Die gespeicherten Budgetposten. Ein Anteil, der mit den Gästen wächst, aber noch keiner Zahl zugeordnet ist, gilt für
 * die geschätzte: Der Budget-Start und die Schätzung können von verschiedenen iPhones kommen.
 */
export function budgetItems(): BudgetItemRecord[] {
  const items = store.list('budgetItem');
  // Die geschätzte, nicht die erwartete: Mit jeder Absage soll der Betrag sinken.
  const forGuests = estimate()?.total;
  return forGuests ? items.map((item) => (isUnbound(item) ? { ...item, forGuests } : item)) : items;
}

/**
 * Budgetposten mit ausgerechnetem Planbetrag, der Anteil einer Kategorie ohne das schon Verplante – nur zum
 * Rechnen und Anzeigen, nicht für Formulare.
 */
export function plannedItems(): BudgetItemRecord[] {
  return plannedBudget(budgetItems(), payments(), head(), currentRate(), when());
}

/** Soll und Ist, wie sie das Budget zeigt; dieselbe Rechnung für alle Bildschirme. */
export function budgetSummary(): BudgetSummary {
  return summarizeBudget(plannedItems(), paidPayments(), categories(), currentRate(), INTL_LOCALE[i18n.locale]);
}

/** Alles, was noch zu zahlen ist: offene Reste, Raten und geplante Zahlungen, auch ohne Frist. */
export function obligations(): Obligation[] {
  return obligationsOf(plannedItems(), payments(), head(), currentRate(), when());
}

/** Davon alles mit einem Tag; Früheres zuerst. */
export function openPayments(): OpenPayment[] {
  return openPaymentsOf(plannedItems(), payments(), head(), currentRate(), when());
}

/** Was die Hochzeit mit einer anderen Personenzahl kosten würde, sonst alles wie jetzt. */
export function planFor(persons: number): Totals {
  const items = plannedBudget(budgetItems(), payments(), headFor(persons, head()), currentRate(), when());
  return summarizeBudget(items, [], categories(), currentRate()).plan;
}

/** Was heute im gemeinsamen Topf ist; undefined ohne Rücklage oder wenn der Kurs zum Umrechnen fehlt. */
export function pot(): number | undefined {
  const own = savings();
  return own && potToday(own, payments(), currentRate(), clock.today);
}

/** Ein Preis je Person oder Tisch wartet auf eine Gästezahl: Bis dahin ist unbekannt, was die Hochzeit kostet. */
export function needsGuests(): boolean {
  return store.list('budgetItem').some((item) => item.plan > 0 && needsHeadcount(item, head()));
}

/**
 * Der Topf Monat für Monat; undefined ohne Rücklage, ohne Datum, ohne nötige Gästezahl oder wenn der Kurs zum
 * Umrechnen fehlt.
 */
export function forecast(): Forecast | undefined {
  const own = savings();
  const date = weddingDate();
  if (!own || !date || needsGuests()) return undefined;
  return forecastOf({
    savings: own,
    obligations: obligations(),
    payments: payments(),
    weddingDate: date,
    rate: currentRate(),
    today: clock.today,
  });
}

/** Aufgaben mit ausgerechnetem Tag und abgeleitetem Stand – zum Anzeigen, nicht für Formulare. */
export function plannedTasks(): PlannedTask[] {
  return planTasks(store.list('task'), {
    wedding: wedding(),
    estimate: estimate(),
    guests: store.list('guest'),
    vendors: store.list('vendor'),
    offers: store.list('offer'),
    categories: store.list('category'),
    items: store.list('budgetItem'),
    payments: paidPayments(),
    obligations: obligations(),
    lists: store.list('list'),
    listItems: store.list('listItem'),
    seats: store.list('seat'),
    tables: store.list('table'),
    papers: papers(),
    events: store.list('event'),
  });
}

/** Alle Unterlagen fürs Standesamt mit ihrem Stand, auch die noch unberührten. */
export function papers(): Paper[] {
  return papersOf(PAPERS, store.list('paper'));
}

export function papersStand(): PapersStanding {
  return papersStanding(papers());
}

/** Bis wann das Paar standesamtlich heiraten muss; undefined, solange keine Frist läuft. */
export function weddingDeadline(): Deadline | undefined {
  return deadlineOf(papers(), store.list('event'), clock.today);
}

/** Alles mit Datum, für Startseite und Kalender. */
export function agendaInput(includeDone = false): AgendaInput {
  return {
    tasks: plannedTasks(),
    events: store.list('event'),
    items: plannedItems(),
    payments: payments(),
    guests: store.list('guest'),
    wedding: wedding(),
    rate: currentRate(),
    head: head(),
    today: clock.today,
    includeDone,
    locale: INTL_LOCALE[i18n.locale],
  };
}

/** Alles, woraus das Lagebild der Startseite entsteht. */
export function focusInput(): FocusInput {
  return {
    ...agendaInput(),
    today: clock.today,
    estimate: estimate(),
    vendors: store.list('vendor'),
    offers: store.list('offer'),
    categories: store.list('category'),
    plan: budgetSummary().plan,
    forecast: forecast(),
    deadline: weddingDeadline(),
  };
}

/** Das Hochzeitsdatum oder undefined, solange keines gesetzt ist. */
export function weddingDate(): Day | undefined {
  return store.get('wedding', WEDDING_ID)?.date;
}

/**
 * Einzelstücke entstehen mit der ersten Eingabe; danach wird nur das geänderte Feld geschrieben,
 * damit Felder erhalten bleiben, die erst eine neuere App-Version kennt.
 */
async function put<T extends 'wedding' | 'rate'>(type: T, id: string, data: DataOf<T>): Promise<void> {
  if (store.get(type, id)) await store.update(type, id, data);
  else await store.create(type, data, id);
}

export async function setWeddingDate(date: Day | undefined): Promise<void> {
  await updateWedding({ date });
}

/** Der manuelle Kurs (VND je 1 EUR) oder undefined. */
export function manualRate(): number | undefined {
  return store.get('rate', RATE_ID)?.manual;
}

export async function setManualRate(manual: number | undefined): Promise<void> {
  await put('rate', RATE_ID, { manual });
}

export function categories(): CategoryRecord[] {
  return sortCategories(store.list('category'));
}

/**
 * Name einer Kategorie. Vorlagen-Einträge ohne eigenen Namen zeigen den Text der Sprachdatei,
 * also auf jedem Gerät in dessen Sprache.
 */
export function categoryName(category: CategoryRecord | undefined): string {
  if (!category) return t('common.noCategory');
  if (category.name.trim() !== '') return category.name;
  return category.tpl ? t(`template.categories.${category.tpl}` as TextKey) : t('common.noCategory');
}

export function categoryOptions(): { value: string; label: string }[] {
  return [
    { value: '', label: t('common.noCategory') },
    ...categories().map((category) => ({ value: category.id, label: categoryName(category) })),
  ];
}

/** Titel einer Aufgabe; Vorlagen-Aufgaben ohne eigenen Titel zeigen den Text der Sprachdatei. */
export function taskTitle(task: TaskRecord): string {
  if (task.title.trim() !== '') return task.title;
  return task.tpl ? t(`template.tasks.${task.tpl}` as TextKey) : '';
}

/**
 * Titel eines Budgetpostens. Ohne eigenen Titel ist er der Anteil seiner Kategorie und heißt wie sie, auf
 * jedem Gerät in dessen Sprache.
 */
export function itemTitle(item: BudgetItemRecord): string {
  return item.title.trim() !== '' ? item.title : categoryName(titleCategory(item, store.list('category')));
}

/** Titel eines Programmpunkts; Vorlagen-Einträge ohne eigenen Titel zeigen den Text der Sprachdatei. */
export function eventTitle(event: Pick<EventRecord, 'title' | 'tpl' | 'appointment'>): string {
  if (event.title.trim() !== '' || !event.tpl) return event.title;
  // Vorlagen mit Termin gibt es nur beim Standesamt.
  return t((event.appointment ? `papers.events.${event.tpl}` : `program.events.${event.tpl}.title`) as TextKey);
}

/** Titel einer Unterlage fürs Standesamt; mitgelieferte zeigen den Text der Sprachdatei. */
export function paperTitle(paper: Pick<Paper, 'key' | 'title'>): string {
  return paper.key ? t(`papers.items.${paper.key}.title` as TextKey) : paper.title;
}

export function listName(list: ListRecord): string {
  if (list.name.trim() !== '') return list.name;
  return list.tpl ? t(`lists.templates.${list.tpl}.name` as TextKey) : '';
}

export function listItemTitle(item: ListItemRecord, list: ListRecord | undefined): string {
  if (item.title.trim() !== '') return item.title;
  return item.tpl && list?.tpl ? t(`lists.templates.${list.tpl}.items.${item.tpl}` as TextKey) : '';
}

export async function createCategory(name: string, id?: string): Promise<CategoryRecord> {
  const order = Math.max(0, ...store.list('category').map((category) => category.order)) + 1;
  return store.create('category', { name: name.trim(), order }, id);
}
