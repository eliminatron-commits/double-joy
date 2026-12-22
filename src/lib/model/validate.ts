// Prüft Datensätze aus einer Datei, bevor sie in den Speicher gelangen. Eine Sicherung kann von
// Hand verändert oder beschädigt sein; ein fehlerhafter Datensatz darf die App nicht zum Absturz bringen.

import { isDay, isTime } from './dates';
import { RECORD_TYPES, type AnyRecord, type RecordType } from './types';

type Check = (value: unknown) => boolean;

const MAX_OFFSET_DAYS = 36_500;

const text: Check = (value) => typeof value === 'string';
const flag: Check = (value) => typeof value === 'boolean';
const amount: Check = (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const positive: Check = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;
const count: Check = (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const order: Check = (value) => typeof value === 'number' && Number.isFinite(value);
const oneOf =
  (...allowed: string[]): Check =>
  (value) =>
    typeof value === 'string' && allowed.includes(value);
// Nur „fehlt“ gilt als leer: `null` kennt die App nicht, und ein `null` an der Stelle einer Frist
// oder eines Datums ließe Auswertungen abstürzen.
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || check(value);
const currency = oneOf('EUR', 'VND');

const due: Check = (value) => {
  if (value === null || typeof value !== 'object') return false;
  const candidate = value as { date?: unknown; offsetDays?: unknown };
  if ('date' in candidate) return isDay(candidate.date);
  // Abstände jenseits von 100 Jahren ergäben kein gültiges Datum mehr.
  return (
    typeof candidate.offsetDays === 'number' &&
    Number.isInteger(candidate.offsetDays) &&
    Math.abs(candidate.offsetDays) <= MAX_OFFSET_DAYS
  );
};

const money: Check = (value) => {
  if (value === null || typeof value !== 'object') return false;
  const candidate = value as { amount?: unknown; currency?: unknown };
  return amount(candidate.amount) && currency(candidate.currency);
};

const settlement: Check = (value) => {
  if (value === null || typeof value !== 'object') return false;
  const candidate = value as { plan?: unknown; rate?: unknown };
  return amount(candidate.plan) && optional(positive)(candidate.rate);
};

const percent: Check = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;

const SIDES = ['bride', 'groom', 'both'] as const;

const split: Check = (value) =>
  value !== null && typeof value === 'object' && SIDES.every((side) => count((value as Record<string, unknown>)[side]));

const paidParts: Check = (value) =>
  Array.isArray(value) &&
  value.every((entry) => {
    if (entry === null || typeof entry !== 'object') return false;
    const part = entry as { id?: unknown; amount?: unknown; of?: unknown };
    return text(part.id) && amount(part.amount) && optional(amount)(part.of);
  });

const instalments: Check = (value) =>
  Array.isArray(value) &&
  value.every((entry) => {
    if (entry === null || typeof entry !== 'object') return false;
    const part = entry as { id?: unknown; amount?: unknown; percent?: unknown; due?: unknown };
    return text(part.id) && optional(amount)(part.amount) && optional(percent)(part.percent) && optional(due)(part.due);
  });

/** Die Angaben aus `Pricing`, bei Angebot und Budgetposten dieselben. */
const pricing: Record<string, Check> = {
  per: optional(oneOf('person', 'table')),
  min: optional(count),
  extra: optional(amount),
  service: optional(percent),
  tax: optional(percent),
};

const offerValues: Check = (value) =>
  Array.isArray(value) &&
  value.every(
    (entry) =>
      entry !== null &&
      typeof entry === 'object' &&
      typeof (entry as { label?: unknown }).label === 'string' &&
      typeof (entry as { value?: unknown }).value === 'string',
  );

/** Je Typ die Felder, die vorhanden und vom richtigen Typ sein müssen. */
const FIELDS: Record<RecordType, Record<string, Check>> = {
  wedding: {
    date: optional(isDay),
    nameA: optional(text),
    nameB: optional(text),
    place: optional(text),
    birthA: optional(isDay),
    birthB: optional(isDay),
    replyBy: optional(isDay),
    budget: optional(money),
    planFrom: optional(isDay),
  },
  rate: { manual: optional(positive) },
  estimate: { total: count, split: optional(split), closed: optional(flag) },
  savings: {
    saved: amount,
    monthly: amount,
    currency,
    asOf: isDay,
    counted: (value) => Array.isArray(value) && value.every(text),
  },
  profile: { name: text },
  category: { name: text, tpl: optional(text), order },
  task: {
    title: text,
    tpl: optional(text),
    due: optional(due),
    categoryId: optional(text),
    done: flag,
    own: optional(flag),
    note: text,
  },
  budgetItem: {
    categoryId: optional(text),
    title: text,
    plan: amount,
    ...pricing,
    forGuests: optional(count),
    currency,
    dueDate: optional(isDay),
    instalments: optional(instalments),
    note: text,
    vendorId: optional(text),
    includes: optional(text),
  },
  payment: {
    budgetItemId: text,
    amount,
    currency,
    date: isDay,
    kind: oneOf('deposit', 'rest'),
    fixedRate: optional(positive),
    settles: optional(settlement),
    parts: optional(paidParts),
  },
  vendor: {
    name: text,
    categoryId: optional(text),
    phone: text,
    zalo: text,
    email: text,
    address: text,
    mapUrl: optional(text),
    status: oneOf('idea', 'requested', 'offer', 'booked', 'cancelled'),
    notes: text,
    rating: optional((value) => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5),
  },
  offer: { vendorId: text, title: text, price: amount, ...pricing, currency, values: offerValues, note: text },
  guest: {
    name: text,
    side: oneOf('bride', 'groom', 'both'),
    household: text,
    status: oneOf('open', 'yes', 'no'),
    companions: count,
    note: text,
    fromGermany: flag,
    arrival: optional(isDay),
    departure: optional(isDay),
    lodging: optional(text),
    phone: optional(text),
    diet: optional(text),
    dietCount: optional(count),
    invited: optional(isDay),
  },
  gift: { guestId: text, amount, currency, note: text },
  table: { name: text, seats: count, order },
  seat: { guestId: text, tableId: optional(text) },
  event: {
    title: text,
    tpl: optional(text),
    on: due,
    start: optional(isTime),
    end: optional(isTime),
    place: text,
    dress: text,
    note: text,
    appointment: optional(flag),
    vendorId: optional(text),
  },
  list: { name: text, tpl: optional(text), order },
  listItem: { listId: text, title: text, tpl: optional(text), done: flag, order },
  paper: {
    tpl: optional(text),
    title: text,
    steps: (value) => Array.isArray(value) && value.every(text),
    note: text,
    day: optional(isDay),
    skipped: optional(flag),
  },
};

/** Wahr, wenn `value` ein vollständiger Datensatz eines bekannten Typs ist. */
export function isValidRecord(value: unknown): value is AnyRecord {
  if (value === null || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || record.id === '') return false;
  if (typeof record.type !== 'string' || !(RECORD_TYPES as readonly string[]).includes(record.type)) return false;
  // Ganzzahlig wie vom Server verlangt: Ein gebrochener Zeitstempel ließe jede Sendung scheitern.
  if (typeof record.updatedAt !== 'number' || !Number.isSafeInteger(record.updatedAt) || record.updatedAt <= 0) return false;
  if (typeof record.deleted !== 'boolean') return false;
  // Löschmarken tragen keine Inhalte.
  if (record.deleted) return true;
  const fields = FIELDS[record.type as RecordType];
  return Object.entries(fields).every(([name, check]) => check(record[name]));
}
