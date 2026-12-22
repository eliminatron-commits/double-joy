// CSV-Export nach V22: UTF-8 mit BOM, Semikolon, CRLF, Dezimalkomma ohne Tausenderpunkt.
// Excel und Numbers mit deutschen wie vietnamesischen Einstellungen öffnen genau diese Form.

import { clock } from '../clock.svelte';
import type { exports as de } from '../i18n/de/exports';
import type { t as translate } from '../i18n/index.svelte';
import type { Headcount } from '../model/headcount';
import { MINOR_UNITS } from '../model/money';
import {
  categoryOf,
  giftsOf,
  linkedBudgetItem,
  offersOf,
  offerTotal,
  partySize,
  paymentsOf,
  sortGuests,
  sortVendors,
  statusOf,
  summarizeBudget,
  seatedTable,
  titleCategory,
} from '../model/selectors';
import type {
  BudgetItemRecord,
  CategoryRecord,
  Currency,
  Day,
  GiftRecord,
  GuestRecord,
  OfferRecord,
  PaymentRecord,
  SeatRecord,
  TableRecord,
  VendorRecord,
} from '../model/types';

export type Cell =
  | string
  | { text: string }
  | { amount: number; currency: Currency }
  | { day: string | undefined }
  | { number: number };

export type Row = readonly Cell[];

const BOM = [0xef, 0xbb, 0xbf];
const SEPARATOR = ';';
const LINE_END = '\r\n';

/** Betrag in kleinster Einheit als Dezimalzahl mit Komma: EUR zwei Stellen, VND ganz. */
function amountText(minor: number, currency: Currency): string {
  const unit = MINOR_UNITS[currency];
  const digits = String(unit).length - 1;
  const rounded = Math.round(minor);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  if (digits === 0) return `${sign}${abs}`;
  const fraction = String(abs % unit).padStart(digits, '0');
  return `${sign}${Math.floor(abs / unit)},${fraction}`;
}

/** Text, der in Excel oder Numbers als Formel gelten könnte, bekommt ein Hochkomma vorangestellt. */
function guardFormula(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** Reine Ziffernfolge einer Telefonspalte: Das Hochkomma hält Excel davon ab, die führende Null zu verlieren. */
function keepAsText(text: string): string {
  return /^\d+$/.test(text) ? `'${text}` : text;
}

function quote(field: string): string {
  return /[;"\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field;
}

function renderCell(cell: Cell): string {
  if (typeof cell === 'string') return quote(guardFormula(cell));
  // Zahlen aus dem Export selbst (auch negative) sind keine Textzellen: kein Formelschutz.
  if ('text' in cell) return quote(guardFormula(cell.text));
  if ('amount' in cell) return amountText(cell.amount, cell.currency);
  if ('day' in cell) return cell.day ?? '';
  return Number.isFinite(cell.number) ? String(cell.number).replace('.', ',') : '';
}

export function encodeCsv(rows: readonly Row[]): Uint8Array<ArrayBuffer> {
  const text = rows.map((row) => row.map(renderCell).join(SEPARATOR) + LINE_END).join('');
  const body = new TextEncoder().encode(text);
  const out = new Uint8Array(BOM.length + body.length);
  out.set(BOM, 0);
  out.set(body, BOM.length);
  return out;
}

/** `kind` ist der Namensteil aus `exports.files.*`, also in der Sprache der App. */
export function csvFile(kind: string, rows: readonly Row[], day: string = clock.today): File {
  return new File([encodeCsv(rows)], `double-joy-${kind}-${day}.csv`, { type: 'text/csv' });
}

/** Was die Aufbereitung aus der Oberfläche braucht; so bleibt sie ohne Speicher und Sprachzustand prüfbar. */
export interface CsvEnv {
  t: typeof translate;
  /** Für die Sortierung wie in der Liste. */
  locale: string;
  categoryName: (category: CategoryRecord | undefined) => string;
}

const live = <T extends { deleted: boolean }>(records: readonly T[]): T[] => records.filter((record) => !record.deleted);

/** Ein Posten ohne eigenen Titel heißt wie seine Kategorie. */
const itemTitle = (env: CsvEnv, item: BudgetItemRecord, categories: readonly CategoryRecord[]): string =>
  item.title.trim() !== '' ? item.title : env.categoryName(titleCategory(item, categories));

const yesNo = (env: CsvEnv, value: boolean): string => env.t(value ? 'common.yes' : 'common.no');

const header = (env: CsvEnv, keys: readonly (keyof typeof de.csv.columns)[]): Row =>
  keys.map((key) => env.t(`exports.csv.columns.${key}` as const));

export interface BudgetCsvData {
  items: readonly BudgetItemRecord[];
  payments: readonly PaymentRecord[];
  vendors: readonly VendorRecord[];
  categories: readonly CategoryRecord[];
  /** Zahlungen nach diesem Tag stehen in der Liste, zählen aber noch nicht als bezahlt. */
  today: Day;
}

export function budgetCsv(data: BudgetCsvData, env: CsvEnv): Row[] {
  const items = live(data.items);
  const vendors = live(data.vendors);
  // Zahlungen ohne bestehenden Posten zählt summarizeBudget nicht.
  const categories = live(data.categories);
  const booked = live(data.payments);
  const paid = booked.filter(({ date }) => date <= data.today);
  const summary = summarizeBudget(items, paid, categories, undefined, env.locale);
  const lines = summary.groups.flatMap((group) => group.lines.map((line) => ({ group, line })));

  const rows: Row[] = [
    header(env, [
      'category', 'title', 'currency', 'planned', 'paid', 'paidEur', 'paidVnd', 'paymentCount', 'vendor', 'note',
    ]),
  ];
  for (const { group, line } of lines) {
    const { item, payments } = line;
    const native = line.actual.native;
    // „Bezahlt“ in der Währung des Postens nur, wenn keine Zahlung in einer anderen Währung vorliegt.
    const sameCurrency = payments.every((payment) => payment.currency === item.currency);
    const vendor = vendors.find((entry) => entry.id === item.vendorId);
    rows.push([
      env.categoryName(group.category),
      itemTitle(env, item, categories),
      item.currency,
      { amount: item.plan, currency: item.currency },
      sameCurrency ? { amount: native[item.currency], currency: item.currency } : '',
      { amount: native.EUR, currency: 'EUR' },
      { amount: native.VND, currency: 'VND' },
      { number: payments.length },
      vendor?.name ?? '',
      item.note,
    ]);
  }

  rows.push([]);
  rows.push(header(env, ['item', 'date', 'kind', 'amount', 'currency', 'fixedRate']));
  for (const { group, line } of lines) {
    for (const payment of paymentsOf(line.item.id, booked)) {
      rows.push([
        itemTitle(env, line.item, categories),
        { day: payment.date },
        env.t(payment.date > data.today ? 'budget.payment.futureTag' : (`budget.kind.${payment.kind}` as const)),
        { amount: payment.amount, currency: payment.currency },
        payment.currency,
        payment.fixedRate === undefined ? '' : { number: payment.fixedRate },
      ]);
    }
  }
  return rows;
}

export interface GuestsCsvData {
  guests: readonly GuestRecord[];
  gifts: readonly GiftRecord[];
  seats: readonly SeatRecord[];
  tables: readonly TableRecord[];
}

export function guestsCsv(data: GuestsCsvData, env: CsvEnv): Row[] {
  const gifts = live(data.gifts);
  const seats = live(data.seats);
  const tables = live(data.tables);

  const rows: Row[] = [
    header(env, [
      'name', 'side', 'household', 'status', 'companions', 'persons', 'fromGermany', 'arrival', 'departure',
      'lodging', 'table', 'giftsEur', 'giftsVnd', 'note',
    ]),
  ];
  for (const guest of sortGuests(live(data.guests), env.locale)) {
    const given = { EUR: 0, VND: 0 };
    for (const gift of giftsOf(guest.id, gifts)) given[gift.currency] += gift.amount;
    rows.push([
      guest.name,
      env.t(`common.sides.${guest.side}` as const),
      guest.household,
      env.t(`guests.status.${guest.status}` as const),
      { number: guest.companions },
      { number: partySize(guest) },
      yesNo(env, guest.fromGermany),
      { day: guest.arrival },
      { day: guest.departure },
      guest.lodging ?? '',
      seatedTable(guest, seats, tables)?.name ?? '',
      { amount: given.EUR, currency: 'EUR' },
      { amount: given.VND, currency: 'VND' },
      guest.note,
    ]);
  }
  return rows;
}

export interface VendorsCsvData {
  vendors: readonly VendorRecord[];
  offers: readonly OfferRecord[];
  items: readonly BudgetItemRecord[];
  categories: readonly CategoryRecord[];
  head: Headcount;
}

export function vendorsCsv(data: VendorsCsvData, env: CsvEnv): Row[] {
  const vendors = sortVendors(live(data.vendors), env.locale);
  const offers = live(data.offers);
  const items = live(data.items);
  const categories = live(data.categories);

  const rows: Row[] = [
    header(env, [
      'category', 'name', 'status', 'rating', 'phone', 'zalo', 'email', 'address', 'mapLink', 'notes', 'offerCount',
      'budgetItem',
    ]),
  ];
  for (const vendor of vendors) {
    const item = linkedBudgetItem(vendor.id, items);
    rows.push([
      env.categoryName(categoryOf(vendor.categoryId, categories)),
      vendor.name,
      env.t(`vendors.status.${statusOf(vendor, offers)}` as const),
      vendor.rating === undefined ? '' : { number: vendor.rating },
      keepAsText(vendor.phone),
      keepAsText(vendor.zalo),
      vendor.email,
      vendor.address,
      // Nur der eigene Kartenlink; die aus der Adresse gebaute Suche wäre eine Adresse, die niemand eingegeben hat.
      vendor.mapUrl?.trim() ?? '',
      vendor.notes,
      { number: offersOf(vendor.id, offers, env.locale).length },
      item ? itemTitle(env, item, categories) : '',
    ]);
  }

  rows.push([]);
  rows.push(header(env, ['vendor', 'offerTitle', 'price', 'basis', 'endPrice', 'currency', 'values']));
  for (const vendor of vendors) {
    for (const offer of offersOf(vendor.id, offers, env.locale)) {
      const total = offerTotal(offer, data.head);
      rows.push([
        vendor.name,
        offer.title,
        { amount: offer.price, currency: offer.currency },
        env.t(`budget.basis.${offer.per ?? 'total'}` as const),
        total === undefined ? '' : { amount: total, currency: offer.currency },
        offer.currency,
        offer.values.map((entry) => `${entry.label}: ${entry.value}`).join(' | '),
      ]);
    }
  }
  return rows;
}
