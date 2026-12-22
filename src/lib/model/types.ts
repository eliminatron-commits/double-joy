// Datenmodell aller Module. Jeder Datensatz trägt id, type, updatedAt und eine Löschmarke.
// Beträge sind ganze Zahlen in der kleinsten Einheit der eingegebenen Währung (Cent bzw. Đồng).

/** Version des Datensatz-Schemas. Bei jeder Änderung erhöhen und in migrations.ts einen Schritt ergänzen. */
export const SCHEMA_VERSION = 6;

export type Currency = 'EUR' | 'VND';
export const CURRENCIES: readonly Currency[] = ['EUR', 'VND'];

/** Betrag in kleinster Einheit mit der Währung, in der er eingegeben wurde. */
export interface Money {
  amount: number;
  currency: Currency;
}

/** Kalendertag ohne Uhrzeit und Zeitzone: JJJJ-MM-TT. */
export type Day = string;

/** HH:MM ohne Zeitzone: beim Festprogramm die Ortszeit des Fests, bei Terminen dort, wo man dann ist. */
export type Time = string;

/** Frist: fester Tag oder Abstand in Tagen zum Hochzeitsdatum (negativ = davor). */
export type Due = { date: Day } | { offsetDays: number };

export type Side = 'bride' | 'groom' | 'both';
export type GuestStatus = 'open' | 'yes' | 'no';
export type VendorStatus = 'idea' | 'requested' | 'offer' | 'booked' | 'cancelled';
export type PaymentKind = 'deposit' | 'rest';
/** Bezugsgröße eines Planbetrags: je erwarteter Person oder je Tisch; ohne Angabe gilt er als Gesamtbetrag. */
export type PlanBasis = 'person' | 'table';

/**
 * Wie sich aus einem genannten Preis der Endpreis ergibt (pricing.ts). Säle nennen oft den Preis je Tisch, dazu
 * kommen Service und Steuer. Ohne Angaben ist der Preis schon der Endpreis.
 */
export interface Pricing {
  per?: PlanBasis;
  /** So viele Personen bzw. Tische werden mindestens berechnet; nur mit `per`. */
  min?: number;
  /** Einmalig dazu, z. B. die Saalmiete; in der Währung des Preises. */
  extra?: number;
  /** Zuschlag in Prozent, der noch nicht im Preis steckt. */
  service?: number;
  /** Steuer in Prozent auf Preis und Service, wenn sie noch nicht im Preis steckt. */
  tax?: number;
}

/** Eine Rate. Die letzte eines Postens trägt immer den Rest; ihre Höhe wird ausgerechnet (instalments.ts). */
export interface Instalment {
  /** Eindeutig innerhalb des Postens. */
  id: string;
  /** Fester Betrag in der Währung des Postens … */
  amount?: number;
  /** … oder Anteil am Planbetrag in Prozent. */
  percent?: number;
  /** Fester Tag oder Abstand zum Hochzeitstag; ein Abstand wandert mit dem Datum. */
  due?: Due;
}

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
  /** Namen des Paars für Startseite und Einladungskarte. */
  nameA?: string;
  nameB?: string;
  /** Ort des Fests, z. B. die Stadt. */
  place?: string;
  /** Geburtstage des Paars; nur für den Vergleich der Tierkreiszeichen in der Tagesprüfung. */
  birthA?: Day;
  birthB?: Day;
  /** Bis wann Gäste antworten sollen; steht auf der Einladungskarte. */
  replyBy?: Day;
  /** Der Rahmen des Paars: was die Hochzeit insgesamt kosten darf. */
  budget?: Money;
  /** Seit diesem Tag gilt der Plan: Auf die Zeit von hier bis zum Fest verteilen sich die Vorschläge der Vorlage. */
  planFrom?: Day;
}

/**
 * Einzelstück `setting:estimate`: mit wie vielen Personen das Paar rechnet, solange die Gästeliste noch wächst
 * (headcount.ts). Getrennt von der Hochzeit, weil beide iPhones die Fragen der Startseite gleichzeitig beantworten.
 */
export interface EstimateRecord extends Base<'estimate'> {
  total: number;
  split?: Record<Side, number>;
  /** Die Liste ist vollständig, ab dann zählt nur noch sie. */
  closed?: boolean;
}

/** Einzelstück `setting:savings`: der gemeinsame Topf und was jeden Monat dazukommt (forecast.ts). */
export interface SavingsRecord extends Base<'savings'> {
  /** Zurückgelegt am Tag `asOf`. */
  saved: number;
  monthly: number;
  currency: Currency;
  asOf: Day;
  /** Zahlungen dieses Tages, die beim Eintragen schon dastanden: Sie fehlen in `saved` bereits. */
  counted: string[];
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
  /** Von Hand wieder geöffnet: Der abgeleitete Stand (task-standing.ts) hakt sie nicht mehr ab. */
  own?: boolean;
  note: string;
}

export interface BudgetItemRecord extends Base<'budgetItem'>, Pricing {
  categoryId?: string;
  title: string;
  /** Gesamtbetrag; mit `per` der Betrag je Person bzw. je Tisch, dazu die übrigen Angaben aus `Pricing`. */
  plan: number;
  /** Der Anteil einer Kategorie gilt für so viele Personen und verändert sich mit der Gästezahl im gleichen Verhältnis. */
  forGuests?: number;
  currency: Currency;
  /** Bis wann der offene Rest zu zahlen ist. Mit Raten gelten deren Tage. */
  dueDate?: Day;
  /** Mehrere Raten in der Reihenfolge, in der sie fällig werden. */
  instalments?: Instalment[];
  note: string;
  /** Verknüpfter Dienstleister. */
  vendorId?: string;
  /** Beim Budget-Start ausgelassene Kategorie, deren Posten in diesem Anteil stecken (Saal im Tischpreis). */
  includes?: string;
}

export interface PaymentRecord extends Base<'payment'> {
  budgetItemId: string;
  amount: number;
  currency: Currency;
  date: Day;
  kind: PaymentKind;
  /** Tatsächlich gezahlter Kurs, VND je 1 EUR. */
  fixedRate?: number;
  /**
   * Hat diese Zahlung einen Anteil ganz bezahlt (shares.ts): sein Planbetrag in der Währung des Anteils und der Kurs
   * in dem Moment. Sonst stünde der Anteil mit jedem neuen Tageskurs wieder offen.
   */
  settles?: { plan: number; rate?: number };
  /**
   * Welche Raten diese Zahlung trägt (instalments.ts). Verändern Gästezahl, Preis oder Kurs danach den Planbetrag,
   * gehen beglichene nicht wieder auf: Den Unterschied trägt die letzte.
   */
  parts?: PaidPart[];
}

export interface PaidPart {
  /** Kennung der Rate. */
  id: string;
  /** Was von der Zahlung auf sie entfällt, in der Währung des Postens. */
  amount: number;
  /** Mit dieser Zahlung ist die Rate beglichen: bei dieser Höhe. */
  of?: number;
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

export interface OfferRecord extends Base<'offer'>, Pricing {
  vendorId: string;
  title: string;
  /** Der genannte Preis; was daraus insgesamt wird, sagt `Pricing`. */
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
  phone?: string;
  /** Ernährung und Unverträglichkeiten, z. B. „vegetarisch“. */
  diet?: string;
  /** Für wie viele Personen des Eintrags `diet` gilt; ohne Angabe für eine. */
  dietCount?: number;
  /** Tag, an dem die Einladung verschickt wurde. */
  invited?: Day;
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

/** Programmpunkt der Festtage; der Tag ist fest oder ein Abstand zum Hochzeitsdatum (0 = Hochzeitstag). */
export interface EventRecord extends Base<'event'> {
  title: string;
  /** Schlüssel des Vorlagen-Eintrags; liefert Titel und Erklärung, solange kein eigener Titel gesetzt ist. */
  tpl?: string;
  on: Due;
  start?: Time;
  end?: Time;
  place: string;
  /** Kleidung, z. B. „Áo dài“. */
  dress: string;
  note: string;
  /** Ein Termin, etwa mit einem Dienstleister: Er steht im Kalender, gehört aber nicht zum Festprogramm. */
  appointment?: boolean;
  /** Dienstleister, auf dessen Seite der Termin angelegt wurde; der Treffpunkt kann ein anderer Ort sein. */
  vendorId?: string;
}

/** Eine Liste zum Abhaken (Koffer, Brautgaben, Fotos …). */
export interface ListRecord extends Base<'list'> {
  name: string;
  tpl?: string;
  order: number;
}

export interface ListItemRecord extends Base<'listItem'> {
  listId: string;
  title: string;
  tpl?: string;
  done: boolean;
  order: number;
}

/**
 * Eine Unterlage fürs Standesamt oder ein Schritt dort (papers.ts). Mitgelieferte haben eine feste Kennung und
 * entstehen mit der ersten Änderung; bis dahin ist nichts erledigt.
 */
export interface PaperRecord extends Base<'paper'> {
  /** Schlüssel der mitgelieferten Unterlage; eigene haben keinen. */
  tpl?: string;
  /** Titel einer eigenen Unterlage. */
  title: string;
  /** Erledigte Schritte. */
  steps: string[];
  note: string;
  /** Ausstellungstag, ab dem eine Frist läuft. */
  day?: Day;
  /** Das Paar braucht sie nicht. */
  skipped?: boolean;
}

export type AnyRecord =
  | WeddingRecord
  | RateRecord
  | EstimateRecord
  | SavingsRecord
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
  | SeatRecord
  | EventRecord
  | ListRecord
  | ListItemRecord
  | PaperRecord;

export type RecordType = AnyRecord['type'];

export const RECORD_TYPES: readonly RecordType[] = [
  'wedding',
  'rate',
  'estimate',
  'savings',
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
  'event',
  'list',
  'listItem',
  'paper',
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
  /** Höchstzahl der Raten je Posten. */
  instalments: 12,
} as const;
