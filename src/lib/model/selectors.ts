// Auswertungen über den Datenbestand. Reine Funktionen: Bildschirme, Übersicht, CSV und PDF rechnen
// alle hiermit, damit überall dieselben Zahlen stehen.
//
// Grundregel: Ein Datensatz zählt nur, wenn er und sein Elterndatensatz bestehen (Zahlung → Posten,
// Angebot → Dienstleister, Geschenk und Sitzplatz → Gast). Die übergebenen Listen enthalten nur
// nicht gelöschte Datensätze (so liefert sie `store.list`).

import { budgetIdForVendor, seatId, templateCategoryKey } from './ids';
import { compareDue, effectiveDay, isOverdue } from './dates';
import { convert, isValidRate, type DualAmount } from './money';
import { endPrice, needsHeadcount } from './pricing';
import type { Headcount } from './headcount';
import { CURRENCIES } from './types';
import type {
  BudgetItemRecord,
  CategoryRecord,
  Currency,
  Day,
  GiftRecord,
  GuestRecord,
  GuestStatus,
  Money,
  OfferRecord,
  PaymentRecord,
  SeatRecord,
  Side,
  TableRecord,
  TaskRecord,
  VendorRecord,
  VendorStatus,
} from './types';

// ───────────────────────────── Allgemein ─────────────────────────────

/** Für die Suche: ohne Groß/Klein und ohne Tonzeichen („Nguyễn“ wird über „nguyen“ gefunden). */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .trim();
}

/** Wahr, wenn jedes Wort der Suche in einem der Texte vorkommt. Leere Suche trifft alles. */
export function matchesSearch(texts: readonly (string | undefined)[], query: string): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = foldText(texts.filter(Boolean).join(' '));
  return words.every((word) => haystack.includes(word));
}

/**
 * Sortierfolge für Namen und Titel: die der App-Sprache (Vietnamesisch ordnet A Ă Â … D Đ), nicht
 * die des Geräts – sonst stünden dieselben Namen je Modul in anderer Reihenfolge.
 */
function collatorFor(locale: string | undefined): Intl.Collator {
  return new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
}

/**
 * Schlüssel für Namensvorschläge: Groß/Klein ist egal, Tonzeichen nicht. Die Suche darf „Ba“ und
 * „Bà“ gleich behandeln; ein Vorschlag aber soll den Namen so zurückgeben, wie er geschrieben
 * wurde – und „Nhà Bà Lan“ ist ein anderer Haushalt als „Nhà Ba Lan“.
 */
function suggestionKey(text: string): string {
  return text.normalize('NFC').trim().toLowerCase();
}

export function sortCategories(categories: readonly CategoryRecord[]): CategoryRecord[] {
  return [...categories].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** Die Kategorie eines Datensatzes; eine gelöschte oder fehlende Kategorie gilt als „ohne Kategorie“. */
export function categoryOf(
  categoryId: string | undefined,
  categories: readonly CategoryRecord[],
): CategoryRecord | undefined {
  return categoryId ? categories.find((category) => category.id === categoryId) : undefined;
}

/**
 * Die Kategorie, nach der ein Budgetposten ohne eigenen Titel heißt. Auch nach dem Löschen einer
 * Vorlagen-Kategorie: Sonst hießen ihre Posten alle „Ohne Kategorie“, und niemand wüsste, welcher Betrag wofür war.
 */
export function titleCategory(
  item: BudgetItemRecord,
  categories: readonly CategoryRecord[],
): CategoryRecord | undefined {
  const category = categoryOf(item.categoryId, categories);
  const tpl = templateCategoryKey(item.categoryId);
  if (category || !tpl) return category;
  return { id: item.categoryId!, type: 'category', updatedAt: 0, deleted: true, name: '', tpl, order: 0 };
}

// ───────────────────────────── Aufgaben ─────────────────────────────

/** Aufgaben kommen gespeichert oder ausgerechnet (`plannedTasks`); `soft` kennzeichnet einen Vorschlag der Vorlage. */
type AnyTask = TaskRecord & { soft?: boolean };

export interface SortedTasks<T extends TaskRecord = TaskRecord> {
  /** Offene Aufgaben nach Frist; überfällige stehen dadurch oben. */
  open: T[];
  /** Erledigte Aufgaben nach Frist. */
  done: T[];
}

export function sortTasks<T extends TaskRecord>(tasks: readonly T[], weddingDate: Day | undefined): SortedTasks<T> {
  const byDue = (a: T, b: T) =>
    compareDue(a.due, b.due, weddingDate) || a.id.localeCompare(b.id);
  return {
    open: tasks.filter((task) => !task.done).sort(byDue),
    done: tasks.filter((task) => task.done).sort(byDue),
  };
}

/** Überfällig ist nur, wofür das Paar selbst einen Tag gesetzt hat; ein Vorschlag ist dann „jetzt dran“. */
export function isTaskOverdue(task: AnyTask, weddingDate: Day | undefined, now: Day): boolean {
  return !task.done && !task.soft && isOverdue(task.due, weddingDate, now);
}

/** Ein Vorschlag, dessen Tag vorbei ist. */
export function isTaskNow(task: AnyTask, weddingDate: Day | undefined, now: Day): boolean {
  return !task.done && task.soft === true && isOverdue(task.due, weddingDate, now);
}

/** Die nächsten fälligen offenen Aufgaben für die Übersicht (überfällige zuerst). */
export function nextTasks<T extends TaskRecord>(tasks: readonly T[], weddingDate: Day | undefined, count: number): T[] {
  return sortTasks(tasks, weddingDate)
    .open.filter((task) => task.due !== undefined)
    .slice(0, count);
}

export interface TaskCounts {
  open: number;
  done: number;
  overdue: number;
}

export function countTasks(tasks: readonly AnyTask[], weddingDate: Day | undefined, now: Day): TaskCounts {
  const counts: TaskCounts = { open: 0, done: 0, overdue: 0 };
  for (const task of tasks) {
    if (task.done) counts.done += 1;
    else {
      counts.open += 1;
      if (isTaskOverdue(task, weddingDate, now)) counts.overdue += 1;
    }
  }
  return counts;
}

/** Tag einer Aufgabe für Anzeige und Sortierung. */
export function taskDay(task: TaskRecord, weddingDate: Day | undefined): Day | undefined {
  return effectiveDay(task.due, weddingDate);
}

// ───────────────────────────── Budget ─────────────────────────────

/** Summen je eingegebener Währung und – wenn ein Kurs gilt – die Gesamtsumme in beiden Währungen. */
export interface Totals {
  /** Wie eingegeben, ohne Umrechnung. */
  native: DualAmount;
  /** Alles zusammen in EUR und in VND; null, wenn ohne Kurs nicht umgerechnet werden kann. */
  total: DualAmount | null;
  /**
   * Zahl der Zahlungen, die einzeln umgerechnet und gerundet in `total` stecken (fehlt: höchstens
   * eine, wie bei Soll-Summen, die je Währung einmal umgerechnet werden). Jede Rundung verschiebt
   * die Summe um höchstens eine halbe kleinste Einheit.
   */
  rounded?: number;
}

const zero = (): DualAmount => ({ EUR: 0, VND: 0 });

function emptyTotals(): Totals {
  return { native: zero(), total: zero() };
}

/**
 * Zählt einen Betrag zu Summen hinzu. `rate` ist der Kurs für die Umrechnung dieses Betrags
 * (bei Zahlungen der fixierte Kurs, sonst der geltende). Fehlt er, gibt es keine Gesamtsumme mehr.
 */
function addAmount(totals: Totals, amount: number, currency: Currency, rate: number | undefined): void {
  totals.native[currency] += amount;
  if (totals.total === null) return;
  const other: Currency = currency === 'EUR' ? 'VND' : 'EUR';
  if (!isValidRate(rate)) {
    if (amount !== 0) totals.total = null;
    return;
  }
  totals.total[currency] += amount;
  totals.total[other] += convert(amount, currency, other, rate);
}

/** Die Zahlungen eines Postens, älteste zuerst. */
export function paymentsOf(itemId: string, payments: readonly PaymentRecord[]): PaymentRecord[] {
  return payments
    .filter((payment) => payment.budgetItemId === itemId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

/** Summe von Zahlungen; jede Zahlung mit fixiertem Kurs wird zu ihrem Kurs umgerechnet. */
export function sumPayments(payments: readonly PaymentRecord[], rate: number | undefined): Totals {
  const totals = emptyTotals();
  for (const payment of payments) {
    addAmount(totals, payment.amount, payment.currency, payment.fixedRate ?? rate);
    if (payment.amount !== 0) totals.rounded = (totals.rounded ?? 0) + 1;
  }
  return totals;
}

export interface BudgetLine {
  item: BudgetItemRecord;
  plan: Totals;
  actual: Totals;
  payments: PaymentRecord[];
}

export interface BudgetGroup {
  /** undefined = ohne Kategorie. */
  category: CategoryRecord | undefined;
  lines: BudgetLine[];
  plan: Totals;
  actual: Totals;
}

export interface BudgetSummary {
  groups: BudgetGroup[];
  plan: Totals;
  actual: Totals;
}

function mergeTotals(target: Totals, source: Totals): void {
  if (source.rounded) target.rounded = (target.rounded ?? 0) + source.rounded;
  target.native.EUR += source.native.EUR;
  target.native.VND += source.native.VND;
  if (target.total === null || source.total === null) {
    target.total = null;
    return;
  }
  target.total.EUR += source.total.EUR;
  target.total.VND += source.total.VND;
}

/**
 * Soll und Ist je Kategorie und gesamt. Planbeträge werden je Währung summiert und zum geltenden
 * Kurs umgerechnet; Zahlungen einzeln zu ihrem fixierten Kurs, sonst zum geltenden.
 * Zahlungen ohne bestehenden Posten zählen nicht.
 */
export function summarizeBudget(
  items: readonly BudgetItemRecord[],
  payments: readonly PaymentRecord[],
  categories: readonly CategoryRecord[],
  rate: number | undefined,
  locale?: string,
): BudgetSummary {
  const groups = new Map<string, BudgetGroup>();
  const order = sortCategories(categories);
  const groupFor = (category: CategoryRecord | undefined): BudgetGroup => {
    const key = category?.id ?? '';
    let group = groups.get(key);
    if (!group) {
      group = { category, lines: [], plan: emptyTotals(), actual: emptyTotals() };
      groups.set(key, group);
    }
    return group;
  };

  const byTitle = collatorFor(locale);
  const sortedItems = [...items].sort((a, b) => byTitle.compare(a.title, b.title) || a.id.localeCompare(b.id));
  for (const item of sortedItems) {
    const line: BudgetLine = {
      item,
      plan: emptyTotals(),
      actual: emptyTotals(),
      payments: paymentsOf(item.id, payments),
    };
    addAmount(line.plan, item.plan, item.currency, rate);
    line.actual = sumPayments(line.payments, rate);
    const group = groupFor(categoryOf(item.categoryId, categories));
    group.lines.push(line);
  }

  const summary: BudgetSummary = { groups: [], plan: emptyTotals(), actual: emptyTotals() };
  const ranked = [...groups.values()].sort((a, b) => {
    if (!a.category) return 1;
    if (!b.category) return -1;
    return order.indexOf(a.category) - order.indexOf(b.category);
  });
  for (const group of ranked) {
    // Planbeträge: erst je Währung summieren, dann umrechnen.
    const native = zero();
    for (const line of group.lines) native[line.item.currency] += line.item.plan;
    group.plan = totalsFromNative(native, rate);
    for (const line of group.lines) mergeTotals(group.actual, line.actual);
    summary.groups.push(group);
  }
  const planNative = zero();
  for (const item of items) planNative[item.currency] += item.plan;
  summary.plan = totalsFromNative(planNative, rate);
  for (const group of summary.groups) mergeTotals(summary.actual, group.actual);
  return summary;
}

export interface BudgetProgress {
  /** Anteil des Ist am Soll, 0 bis 1 (über dem Soll: 1). */
  share: number;
  /**
   * Derselbe Anteil in ganzen Prozent, nicht begrenzt; ohne Soll gibt es keinen. Er widerspricht
   * dem Rest nie: 100 nur, wenn genau das Soll bezahlt ist, darunter höchstens 99, darüber
   * mindestens 101, und mindestens 1, sobald überhaupt etwas bezahlt ist.
   */
  percent: number | undefined;
  /** Das Ist liegt über dem Soll. */
  over: boolean;
  /**
   * Abstand zum Soll (Rest oder Überschreitung), immer positiv; zuerst die Währung, in der
   * entschieden wurde. Die zweite Währung steht nur dabei, wenn sie dasselbe sagt.
   */
  rest: { amount: number; currency: Currency }[];
  /**
   * Entscheidet VND, sagt EUR aber wegen fixierter Kurse das Gegenteil (über die Rundung hinaus):
   * der Abstand in EUR. Die Anzeige nennt ihn ausdrücklich – die großen Zahlen stehen in EUR, und
   * der Balken widerspräche ihnen sonst ohne Erklärung.
   */
  split?: { over: boolean; amount: number; currency: Currency };
}

/**
 * Wie das Ist zum Soll steht. Sind Soll und Ist in derselben einen Währung eingegeben, entscheidet
 * diese Währung – genau, ohne Umrechnung. Sonst entscheidet die Währung, in der das Soll steht: Einem Saal
 * schuldet man 90.000.000 ₫, auch wenn die Anzahlung in Euro ging; nach dem angebotenen Rest in Đồng muss
 * er bezahlt sein, gleich wie der Kurs heute steht. Ist schon das Soll gemischt, entscheidet EUR. Ohne Kurs
 * lässt sich Gemischtes nicht vergleichen (`null`).
 *
 * Eine Zahlung mit fixiertem Kurs wird zu ihrem eigenen Kurs umgerechnet, das Soll zum geltenden:
 * Die Abstände in EUR und in VND können deshalb verschiedene Vorzeichen haben. Unter „Rest“ steht
 * nie ein Betrag, der in Wahrheit eine Überschreitung ist (und umgekehrt). Entscheidet VND, steht
 * ein Widerspruch in EUR getrennt in `split` – nur, wenn er größer ist, als die Rundung erklären
 * könnte; dann stimmt auch seine Richtung. Das gilt für einen Posten wie für jede Summe.
 */
export function budgetProgress(plan: Totals, actual: Totals): BudgetProgress | null {
  const single = CURRENCIES.find((currency) => {
    const other: Currency = currency === 'EUR' ? 'VND' : 'EUR';
    return plan.native[other] === 0 && actual.native[other] === 0;
  });
  const both = plan.total && actual.total ? { plan: plan.total, actual: actual.total } : undefined;
  if (!single && !both) return null;

  const lead: Currency = single ?? (plan.native.EUR === 0 && plan.native.VND !== 0 ? 'VND' : 'EUR');
  const planned = single ? plan.native[single] : both!.plan[lead];
  let done = single ? actual.native[single] : both!.actual[lead];
  if (!single && lead === 'VND') {
    // Mit Cent lassen sich Đồng nicht genau treffen: Was in der Rundung auf Cent verschwindet, ist bezahlt.
    const cent = both!.plan.VND / Math.max(1, both!.plan.EUR);
    if (Math.abs(planned - done) <= (((actual.rounded ?? 1) + 1) / 2) * cent) done = planned;
  }
  const over = done > planned;
  const rest: BudgetProgress['rest'] = [{ amount: Math.abs(planned - done), currency: lead }];
  let split: BudgetProgress['split'];
  if (both) {
    const second: Currency = lead === 'EUR' ? 'VND' : 'EUR';
    const difference = both.actual[second] - both.plan[second];
    // Genau bezahlt ist genau bezahlt: Ein Abstand in der anderen Währung wäre dann kein Rest.
    const agrees = over ? difference > 0 : done === planned ? difference === 0 : difference < 0;
    if (agrees) rest.push({ amount: Math.abs(difference), currency: second });
    // Die VND-Seite ist genau (nicht umgerechnet); die EUR-Summen tragen je umgerechnetem Betrag
    // höchstens einen halben Cent Rundung. Ein Widerspruch bis zu dieser Grenze ist nicht sicher
    // von Rundung zu unterscheiden – ohne fixierten Kurs ist er nie mehr als das. Die Grenze ist um
    // einen halben Cent großzügig: Abstand für Gleitkomma-Fehler genau auf ,5.
    else if (lead === 'VND' && Math.abs(difference) > ((plan.rounded ?? 1) + (actual.rounded ?? 1)) / 2) {
      split = { over: difference > 0, amount: Math.abs(difference), currency: second };
    }
  }

  let percent: number | undefined;
  if (planned > 0) {
    const exact = (done / planned) * 100;
    if (done === planned) percent = 100;
    else if (done < planned) percent = Math.min(99, Math.max(done > 0 ? 1 : 0, Math.floor(exact)));
    else percent = Math.max(101, Math.ceil(exact));
  }
  return {
    share: planned > 0 ? Math.min(1, done / planned) : done > 0 ? 1 : 0,
    percent,
    over,
    rest,
    ...(split && { split }),
  };
}

/** Rund ein Euro: Was darunter liegt, stammt vom Umrechnen und nicht vom Planen. */
const NEGLIGIBLE: Readonly<Record<Currency, number>> = { EUR: 1_00, VND: 30_000 };

export interface FrameStanding {
  kind: 'over' | 'under' | 'within';
  amount: number;
}

/** Wie der Plan zum Rahmen des Paars steht, in dessen Währung. undefined, wenn sich beide ohne Kurs nicht vergleichen lassen. */
export function frameStanding(plan: Totals, frame: Money): FrameStanding | undefined {
  const { currency } = frame;
  const planned = plan.total ? plan.total[currency] : plan.native[currency];
  if (!plan.total && plan.native[currency === 'EUR' ? 'VND' : 'EUR'] !== 0) return undefined;
  const amount = Math.abs(planned - frame.amount);
  if (amount < NEGLIGIBLE[currency]) return { kind: 'within', amount: 0 };
  return { kind: planned > frame.amount ? 'over' : 'under', amount };
}

/** Aus Summen je Währung die Gesamtsumme in beiden Währungen. */
export function totalsFromNative(native: DualAmount, rate: number | undefined): Totals {
  if (!isValidRate(rate)) {
    // Ohne Kurs gibt es keine Gesamtsumme – außer es ist ohnehin nichts da.
    return { native: { ...native }, total: native.EUR === 0 && native.VND === 0 ? zero() : null };
  }
  return {
    native: { ...native },
    total: {
      EUR: native.EUR + convert(native.VND, 'VND', 'EUR', rate),
      VND: native.VND + convert(native.EUR, 'EUR', 'VND', rate),
    },
  };
}

/** Ein Betrag in beiden Währungen (für Vergleich und Anzeige); null ohne Kurs. */
export function inBoth(amount: number, currency: Currency, rate: number | undefined): DualAmount | null {
  if (!isValidRate(rate)) return null;
  return {
    EUR: convert(amount, currency, 'EUR', rate),
    VND: convert(amount, currency, 'VND', rate),
  };
}

// ───────────────────────────── Dienstleister ─────────────────────────────

export function offersOf(vendorId: string, offers: readonly OfferRecord[], locale?: string): OfferRecord[] {
  const byTitle = collatorFor(locale);
  return offers
    .filter((offer) => offer.vendorId === vendorId)
    .sort((a, b) => byTitle.compare(a.title, b.title) || a.id.localeCompare(b.id));
}

/**
 * Der angezeigte Stand: Mit einem Angebot ist aus „Idee“ und „Angefragt“ „Angebot“ geworden. Abgeleitet
 * statt gespeichert: Ein Schreiben am Dienstleister ersetzte beim Abgleich den ganzen Datensatz und damit,
 * was das andere Telefon inzwischen eingetragen hat; außerdem gilt nach dem Löschen wieder der alte Stand.
 */
export function statusOf(vendor: VendorRecord, offers: readonly OfferRecord[]): VendorStatus {
  const early = vendor.status === 'idea' || vendor.status === 'requested';
  return early && offers.some((offer) => offer.vendorId === vendor.id) ? 'offer' : vendor.status;
}

/** Der mit einem Dienstleister verknüpfte Budgetposten (es gibt höchstens einen). */
export function linkedBudgetItem(
  vendorId: string,
  items: readonly BudgetItemRecord[],
): BudgetItemRecord | undefined {
  const id = budgetIdForVendor(vendorId);
  return items.find((item) => item.id === id);
}

/** Die Zahlungen des verknüpften Budgetpostens, sichtbar auch beim Dienstleister. */
export function vendorPayments(
  vendorId: string,
  items: readonly BudgetItemRecord[],
  payments: readonly PaymentRecord[],
): PaymentRecord[] {
  const item = linkedBudgetItem(vendorId, items);
  return item ? paymentsOf(item.id, payments) : [];
}

/** Der Endpreis eines Angebots in seiner Währung; undefined, solange die Personenzahl fehlt, mit der es zu rechnen wäre. */
export function offerTotal(offer: OfferRecord, head: Headcount): number | undefined {
  return needsHeadcount(offer, head) ? undefined : endPrice(offer.price, offer, head);
}

export type AreaStanding = { kind: 'booked' | 'requested' | 'idea' } | { kind: 'offers'; count: number };

/** Der Stand eines Bereichs: das Weiteste, was einer seiner Dienstleister erreicht hat. */
export function areaStanding(vendors: readonly VendorRecord[], offers: readonly OfferRecord[]): AreaStanding {
  const active = vendors.filter((vendor) => vendor.status !== 'cancelled');
  if (active.some((vendor) => vendor.status === 'booked')) return { kind: 'booked' };
  // Wer auf „Angebot“ steht, hat eines, auch wenn es hier noch nicht eingetragen ist.
  const count = active.reduce(
    (sum, vendor) =>
      sum + Math.max(offers.filter((offer) => offer.vendorId === vendor.id).length, vendor.status === 'offer' ? 1 : 0),
    0,
  );
  if (count > 0) return { kind: 'offers', count };
  return { kind: active.some((vendor) => vendor.status === 'requested') ? 'requested' : 'idea' };
}

export interface ComparisonColumn {
  vendor: VendorRecord;
  offer: OfferRecord;
  /** Endpreis in beiden Währungen; null ohne Kurs oder solange die Personenzahl fehlt. */
  price: DualAmount | null;
  /** Werte in der Reihenfolge von `Comparison.labels`; undefined, wo das Angebot nichts nennt. */
  values: (string | undefined)[];
}

export interface Comparison {
  /** Alle Vergleichswerte der Kategorie in der Reihenfolge ihres ersten Auftretens. */
  labels: string[];
  /** Je Angebot eine Spalte; Dienstleister ohne Angebot erscheinen nicht. */
  columns: ComparisonColumn[];
  /** Dienstleister der Kategorie ohne Angebot. */
  withoutOffer: VendorRecord[];
}

/**
 * Vergleich je Kategorie: Dienstleister nebeneinander mit ihren Angeboten. Gleich benannte
 * Vergleichswerte (ohne Groß/Klein und Tonzeichen) stehen in derselben Zeile. Abgesagte
 * Dienstleister fehlen im Vergleich.
 */
export function compareVendors(
  vendors: readonly VendorRecord[],
  offers: readonly OfferRecord[],
  categoryId: string | undefined,
  rate: number | undefined,
  locale: string,
  categories: readonly CategoryRecord[],
  head: Headcount,
): Comparison {
  // Wie in der Liste: Ein Dienstleister mit gelöschter Kategorie gilt als „ohne Kategorie“.
  const inCategory = sortVendors(
    vendors.filter(
      (vendor) => categoryOf(vendor.categoryId, categories)?.id === categoryId && vendor.status !== 'cancelled',
    ),
    locale,
  );
  const labels: string[] = [];
  const keys: string[] = [];
  const perVendor = inCategory.map((vendor) => ({ vendor, offers: offersOf(vendor.id, offers, locale) }));
  for (const { offers: list } of perVendor) {
    for (const offer of list) {
      for (const value of offer.values) {
        const key = foldText(value.label);
        if (key !== '' && !keys.includes(key)) {
          keys.push(key);
          labels.push(value.label.trim());
        }
      }
    }
  }
  const columns: ComparisonColumn[] = [];
  const withoutOffer: VendorRecord[] = [];
  for (const { vendor, offers: list } of perVendor) {
    if (list.length === 0) withoutOffer.push(vendor);
    for (const offer of list) {
      const total = offerTotal(offer, head);
      columns.push({
        vendor,
        offer,
        price: total === undefined ? null : inBoth(total, offer.currency, rate),
        // Ein leer gelassener Wert gilt wie ein fehlender.
        values: keys.map(
          (key) => offer.values.find((value) => foldText(value.label) === key)?.value.trim() || undefined,
        ),
      });
    }
  }
  return { labels, columns, withoutOffer };
}

/** Vorschläge für die Namen von Vergleichswerten aus den vorhandenen Angeboten. */
export function knownOfferLabels(offers: readonly OfferRecord[], locale?: string): string[] {
  const seen = new Map<string, string>();
  for (const offer of offers) {
    for (const value of offer.values) {
      // Wie im Vergleich selbst zählen „Kapazität“ und „kapazitat“ als dieselbe Zeile.
      const key = foldText(value.label);
      if (key !== '' && !seen.has(key)) seen.set(key, value.label.trim());
    }
  }
  return [...seen.values()].sort(collatorFor(locale).compare);
}

/** Karten-Link: der eigene Link, sonst eine Kartensuche nach der Adresse. */
/**
 * Macht aus der Eingabe im Feld „Kartenlink“ einen Link: ergänzt `https://`, wenn es fehlt.
 * `undefined` = leer, `null` = kein Link (z. B. eine eingetippte Adresse).
 */
export function mapUrlFromInput(input: string): string | undefined | null {
  const text = input.trim();
  if (text === '') return undefined;
  if (/\s/.test(text)) return null;
  const candidate = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    return new URL(candidate).hostname.includes('.') ? candidate : null;
  } catch {
    return null;
  }
}

export function mapLink(vendor: Pick<VendorRecord, 'mapUrl' | 'address' | 'name'>): string | undefined {
  const own = vendor.mapUrl?.trim();
  if (own && /^https?:\/\/\S+$/i.test(own)) return own;
  const address = vendor.address.trim();
  if (address === '') return undefined;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function phoneLink(phone: string): string | undefined {
  const digits = phone.replace(/[^\d+]/g, '');
  return digits.length >= 3 ? `tel:${digits}` : undefined;
}

export function mailLink(email: string): string | undefined {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+$/.test(trimmed) ? `mailto:${trimmed}` : undefined;
}

/** Zalo öffnet einen Chat über die Telefonnummer. */
export function zaloLink(zalo: string): string | undefined {
  const digits = zalo.replace(/\D/g, '');
  return digits.length >= 6 ? `https://zalo.me/${digits}` : undefined;
}

// ───────────────────────────── Gäste ─────────────────────────────

/** Personen, die ein Gast mitbringt, einschließlich seiner selbst. */
export function partySize(guest: Pick<GuestRecord, 'companions'>): number {
  return 1 + Math.max(0, guest.companions);
}

export interface GuestCounts {
  /** Einträge in der Gästeliste. */
  guests: number;
  /** Personen einschließlich Begleitung. */
  persons: number;
  /** Zusagen einschließlich Begleitung. */
  confirmed: number;
  open: number;
  declined: number;
}

export function countGuests(guests: readonly GuestRecord[]): GuestCounts {
  const counts: GuestCounts = { guests: guests.length, persons: 0, confirmed: 0, open: 0, declined: 0 };
  for (const guest of guests) {
    const size = partySize(guest);
    counts.persons += size;
    if (guest.status === 'yes') counts.confirmed += size;
    else if (guest.status === 'open') counts.open += size;
    else counts.declined += size;
  }
  return counts;
}

export interface GuestFilter {
  query: string;
  side: Side | 'all';
  status: GuestStatus | 'all';
  /** Anreise aus Deutschland. */
  travel: 'all' | 'yes' | 'no';
}

export const NO_GUEST_FILTER: GuestFilter = { query: '', side: 'all', status: 'all', travel: 'all' };

/** `dietText` übersetzt die Ernährung wie in der Zeile: Was dort steht, findet die Suche darüber auch. */
export function filterGuests(
  guests: readonly GuestRecord[],
  filter: GuestFilter,
  dietText?: (diet: string) => string,
): GuestRecord[] {
  return guests.filter(
    (guest) =>
      (filter.side === 'all' || guest.side === filter.side) &&
      (filter.status === 'all' || guest.status === filter.status) &&
      (filter.travel === 'all' || guest.fromGermany === (filter.travel === 'yes')) &&
      matchesSearch(
        // Die Nummer auch ohne Trennzeichen, wie man sie eintippt.
        [
          guest.name,
          guest.household,
          guest.note,
          guest.lodging,
          guest.diet,
          guest.diet && dietText?.(guest.diet),
          guest.phone,
          guest.phone?.replace(/\D/g, ''),
        ],
        filter.query,
      ),
  );
}

/** Nach Namen in der Sortierung der Sprache. */
/**
 * Dienstleister nach Namen – dieselbe Namensfolge für Liste und Vergleich. Die Liste stellt darüber
 * hinaus nach oben, wer auf dem Weg zur Buchung am weitesten ist.
 */
export function sortVendors(vendors: readonly VendorRecord[], locale?: string): VendorRecord[] {
  const collator = collatorFor(locale);
  return [...vendors].sort((a, b) => collator.compare(a.name, b.name) || a.id.localeCompare(b.id));
}

export interface VendorGroup {
  /** `undefined` = ohne Kategorie (auch: Kategorie gelöscht). */
  category: CategoryRecord | undefined;
  vendors: VendorRecord[];
}

/** Dienstleister je Kategorie in deren Reihenfolge, „ohne Kategorie“ zuletzt; leere Gruppen entfallen. */
export function groupVendors(
  vendors: readonly VendorRecord[],
  categories: readonly CategoryRecord[],
  locale: string,
): VendorGroup[] {
  const sorted = sortVendors(vendors, locale);
  const groups: VendorGroup[] = sortCategories(categories).map((category) => ({
    category,
    vendors: sorted.filter((vendor) => categoryOf(vendor.categoryId, categories)?.id === category.id),
  }));
  groups.push({ category: undefined, vendors: sorted.filter((vendor) => !categoryOf(vendor.categoryId, categories)) });
  return groups.filter((group) => group.vendors.length > 0);
}

export function sortGuests(guests: readonly GuestRecord[], locale?: string): GuestRecord[] {
  const collator = collatorFor(locale);
  return [...guests].sort((a, b) => collator.compare(a.name, b.name) || a.id.localeCompare(b.id));
}

/** Vorhandene Haushalte als Vorschläge. */
export function knownHouseholds(guests: readonly GuestRecord[], locale?: string): string[] {
  const seen = new Map<string, string>();
  for (const guest of guests) {
    const key = suggestionKey(guest.household);
    if (key !== '' && !seen.has(key)) seen.set(key, guest.household.trim().normalize('NFC'));
  }
  // Namen, die sich nur im Tonzeichen unterscheiden, gelten der Sortierfolge als gleich: Damit die
  // Reihenfolge trotzdem feststeht, entscheidet dann der Zeichenwert.
  const collator = collatorFor(locale);
  return [...seen.values()].sort((a, b) => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0));
}

// ───────────────────────────── Geschenke ─────────────────────────────

export interface GiftSums {
  /** Summen je Währung über alle Geschenke. */
  total: DualAmount;
  /** Summen je Währung und Seite. */
  bySide: Record<Side, DualAmount>;
  count: number;
}

/** Geschenke je Gast: Summen je Währung und Seite. Geschenke ohne bestehenden Gast zählen nicht. */
export function sumGifts(gifts: readonly GiftRecord[], guests: readonly GuestRecord[]): GiftSums {
  const sideOf = new Map(guests.map((guest) => [guest.id, guest.side]));
  const sums: GiftSums = {
    total: zero(),
    bySide: { bride: zero(), groom: zero(), both: zero() },
    count: 0,
  };
  for (const gift of gifts) {
    const side = sideOf.get(gift.guestId);
    if (!side) continue;
    sums.total[gift.currency] += gift.amount;
    sums.bySide[side][gift.currency] += gift.amount;
    sums.count += 1;
  }
  return sums;
}

export function giftsOf(guestId: string, gifts: readonly GiftRecord[]): GiftRecord[] {
  return gifts.filter((gift) => gift.guestId === guestId).sort((a, b) => a.id.localeCompare(b.id));
}

// ───────────────────────────── Tischplan ─────────────────────────────

export interface TableSeating {
  table: TableRecord;
  guests: GuestRecord[];
  /** Belegte Plätze: je Gast 1 + Begleitung. */
  occupied: number;
  /** Mehr belegt als Plätze vorhanden. */
  over: boolean;
}

export interface SeatingPlan {
  tables: TableSeating[];
  /** Gäste ohne Tisch (abgesagte Gäste brauchen keinen Platz). */
  unassigned: GuestRecord[];
  /** Personen ohne Tisch: die Einträge samt Begleitung – vergleichbar mit den freien Plätzen. */
  unassignedPersons: number;
  /** Summe der Plätze und der belegten Plätze über alle Tische. */
  seats: number;
  occupied: number;
}

/**
 * Wer sitzt wo. Je Gast gibt es höchstens einen Sitzplatz (feste Kennung). Ein Sitzplatz an einem
 * gelöschten Tisch gilt als nicht zugeordnet; Sitzplätze gelöschter Gäste zählen nicht.
 */
export function seatingPlan(
  guests: readonly GuestRecord[],
  seats: readonly SeatRecord[],
  tables: readonly TableRecord[],
  locale?: string,
): SeatingPlan {
  const tableOf = new Map(seats.map((seat) => [seat.id, seat.tableId]));
  const byTable = new Map<string, TableSeating>();
  const ordered = [...tables].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  for (const table of ordered) byTable.set(table.id, { table, guests: [], occupied: 0, over: false });

  const unassigned: GuestRecord[] = [];
  for (const guest of sortGuests(guests, locale)) {
    if (guest.status === 'no') continue;
    const tableId = tableOf.get(seatId(guest.id));
    const seating = tableId ? byTable.get(tableId) : undefined;
    if (!seating) {
      unassigned.push(guest);
      continue;
    }
    seating.guests.push(guest);
    seating.occupied += partySize(guest);
  }

  const plan: SeatingPlan = {
    tables: [...byTable.values()],
    unassigned,
    unassignedPersons: unassigned.reduce((sum, guest) => sum + partySize(guest), 0),
    seats: 0,
    occupied: 0,
  };
  for (const seating of plan.tables) {
    seating.over = seating.occupied > seating.table.seats;
    plan.seats += seating.table.seats;
    plan.occupied += seating.occupied;
  }
  return plan;
}

/** Wie viele Personen mehr am Tisch sitzen, als er Plätze hat (0, wenn er nicht überbelegt ist). */
export function overBy(seating: TableSeating): number {
  return Math.max(0, seating.occupied - seating.table.seats);
}

/** Der Tisch eines Gasts oder undefined. */
export function tableOfGuest(
  guestId: string,
  seats: readonly SeatRecord[],
  tables: readonly TableRecord[],
): TableRecord | undefined {
  const seat = seats.find((entry) => entry.id === seatId(guestId));
  return seat?.tableId ? tables.find((table) => table.id === seat.tableId) : undefined;
}

/**
 * Der Tisch, an dem ein Gast im Plan sitzt – wie in `seatingPlan`: Wer abgesagt hat, sitzt nirgends,
 * auch wenn sein Sitzplatz noch gespeichert ist.
 */
export function seatedTable(
  guest: GuestRecord,
  seats: readonly SeatRecord[],
  tables: readonly TableRecord[],
): TableRecord | undefined {
  return guest.status === 'no' ? undefined : tableOfGuest(guest.id, seats, tables);
}

/** Reihenfolge für einen neuen Tisch: hinter allen vorhandenen. */
export function nextTableOrder(tables: readonly TableRecord[]): number {
  return tables.reduce((max, table) => Math.max(max, table.order), 0) + 1;
}
