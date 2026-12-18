// Datenmodell aller Module. Jeder Datensatz trägt id, type, updatedAt und eine Löschmarke.
// Beträge sind ganze Zahlen in der kleinsten Einheit der eingegebenen Währung (Cent bzw. Đồng).

/** Version des Datensatz-Schemas. Bei jeder Änderung erhöhen und in migrations.ts einen Schritt ergänzen. */
export const SCHEMA_VERSION = 2;

export type Currency = 'EUR' | 'VND';
export const CURRENCIES: readonly Currency[] = ['EUR', 'VND'];

/** Kalendertag ohne Uhrzeit und Zeitzone: JJJJ-MM-TT. */
export type Day = string;

/** Frist: fester Tag oder Abstand in Tagen zum Hochzeitsdatum (negativ = davor). */
export type Due = { date: Day } | { offsetDays: number };

export type Side = 'bride' | 'groom' | 'both';
export type GuestStatus = 'open' | 'yes' | 'no';
export type VendorStatus = 'idea' | 'requested' | 'offer' | 'booked' | 'cancelled';
export type PaymentKind = 'deposit' | 'rest';

interface Base<T extends string> {
  id: string;
  type: T;
  /** Millisekunden; bestimmt beim Abgleich, welche Änderung gewinnt. */
  updatedAt: number;
  /** Löschmarke: gelöschte Datensätze bleiben erhalten, damit die Löschung abgeglichen wird. */
  deleted: boolean;
}

/**
 * Einzelstück `setting:wedding`. Entsteht erst mit der ersten echten Eingabe; bis dahin gilt
 * „kein Datum“. Getrennt vom Kurs, damit zwei Geräte beide Werte gleichzeitig ändern können.
 */
export interface WeddingRecord extends Base<'wedding'> {
  date?: Day;
}

/** Einzelstück `setting:rate`: der manuelle Kurs (VND je 1 EUR) als Rückfall. */
export interface RateRecord extends Base<'rate'> {
  manual?: number;
}

/**
 * Profile gibt es seit Schema-Version 2 nicht mehr (das Paar plant alles gemeinsam); die Migration macht
 * sie zur Löschmarke. Der Typ bleibt bekannt, damit Sicherungen und Geräte mit Version 1 lesbar bleiben.
 */
export interface ProfileRecord extends Base<'profile'> {
  name: string;
}

export interface CategoryRecord extends Base<'category'> {
  /** Leer, solange ein Vorlagen-Eintrag seinen Text aus der Sprachdatei bezieht. */
  name: string;
  /** Schlüssel des Vorlagen-Eintrags. */
  tpl?: string;
  order: number;
}

export interface TaskRecord extends Base<'task'> {
  title: string;
  tpl?: string;
  due?: Due;
  categoryId?: string;
  done: boolean;
  note: string;
}

export interface BudgetItemRecord extends Base<'budgetItem'> {
  categoryId?: string;
  title: string;
  plan: number;
  currency: Currency;
  note: string;
  /** Verknüpfter Dienstleister. */
  vendorId?: string;
}

export interface PaymentRecord extends Base<'payment'> {
  budgetItemId: string;
  amount: number;
  currency: Currency;
  date: Day;
  kind: PaymentKind;
  /** Tatsächlich gezahlter Kurs, VND je 1 EUR. */
  fixedRate?: number;
}

export interface VendorRecord extends Base<'vendor'> {
  name: string;
  categoryId?: string;
  phone: string;
  zalo: string;
  email: string;
  address: string;
  mapUrl?: string;
  status: VendorStatus;
  notes: string;
  /** 1 bis 5. */
  rating?: number;
}

export interface OfferValue {
  label: string;
  value: string;
}

export interface OfferRecord extends Base<'offer'> {
  vendorId: string;
  title: string;
  price: number;
  currency: Currency;
  values: OfferValue[];
  note: string;
}

export interface GuestRecord extends Base<'guest'> {
  name: string;
  side: Side;
  household: string;
  status: GuestStatus;
  companions: number;
  note: string;
  fromGermany: boolean;
  arrival?: Day;
  departure?: Day;
  lodging?: string;
}

export interface GiftRecord extends Base<'gift'> {
  guestId: string;
  amount: number;
  currency: Currency;
  note: string;
}

export interface TableRecord extends Base<'table'> {
  name: string;
  seats: number;
  order: number;
}

export interface SeatRecord extends Base<'seat'> {
  guestId: string;
  /** Leer = nicht zugeordnet. */
  tableId?: string;
}

export type AnyRecord =
  | WeddingRecord
  | RateRecord
  | ProfileRecord
  | CategoryRecord
  | TaskRecord
  | BudgetItemRecord
  | PaymentRecord
  | VendorRecord
  | OfferRecord
  | GuestRecord
  | GiftRecord
  | TableRecord
  | SeatRecord;

export type RecordType = AnyRecord['type'];

export const RECORD_TYPES: readonly RecordType[] = [
  'wedding',
  'rate',
  'profile',
  'category',
  'task',
  'budgetItem',
  'payment',
  'vendor',
  'offer',
  'guest',
  'gift',
  'table',
  'seat',
];

export type RecordOf<T extends RecordType> = Extract<AnyRecord, { type: T }>;

/** Die fachlichen Felder eines Typs ohne die Verwaltungsfelder. */
export type DataOf<T extends RecordType> = Omit<RecordOf<T>, 'id' | 'type' | 'updatedAt' | 'deleted'>;

export const DEFAULT_TABLE_SEATS = 10;

/**
 * Längengrenzen für Texteingaben. Sie halten jeden Datensatz weit unter der Größe, die der
 * Server je Datensatz annimmt (16 KiB verschlüsselt).
 */
export const MAX_LENGTH = {
  name: 120,
  title: 160,
  short: 200,
  note: 3000,
  /** Höchstzahl frei benennbarer Vergleichswerte je Angebot. */
  offerValues: 20,
} as const;
