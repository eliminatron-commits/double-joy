// Erkennbar erfundene Testdaten und kleine Bedienschritte, die die Ablauf-Specs der Listenmodule teilen.
// Erwartete Texte kommen aus den Sprachdateien der App (wie in screens.spec.ts), erwartete Zahlen aus
// einfacher Rechnung im Test – nie aus den Auswertungen der App.
import { expect, type Locator, type Page } from '@playwright/test';
import { de } from '../../src/lib/i18n/de';
import { vi } from '../../src/lib/i18n/vi';
import { openApp, readRecords, seed, type SeedRecord } from './app';
import { expectScreenOk, shoot, simulateSafeArea } from './layout';
import { settled } from './settled';

export type Locale = 'de' | 'vi';
export type TabId = 'overview' | 'tasks' | 'budget' | 'vendors' | 'guests';

// ───────────────────────────── Zeit und Kurs ─────────────────────────────

/** „Heute“ in allen Abläufen mit fester Uhr; alle Beispieltage leiten sich davon ab. */
export const TODAY = '2027-06-15';
export const FIXED_NOW = new Date('2027-06-15T10:00:00');
export const WEDDING = '2028-03-04';
export const RATE = 27_000;

/** Der Tag `n` Tage nach (negativ: vor) `day`, als JJJJ-MM-TT. */
export function dayPlus(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Ganze Tage von `from` bis `to`. */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Umrechnung wie im Lastenheft beschrieben: Cent → Đồng und Đồng → Cent, kaufmännisch gerundet. */
export const eurToVnd = (cents: number, rate: number): number => Math.round((cents * rate) / 100);
export const vndToEur = (vnd: number, rate: number): number => Math.round((vnd * 100) / rate);

// ───────────────────────────── Texte und Formate ─────────────────────────────

const dictionaries = { de, vi } as const;
const INTL = { de: 'de-DE', vi: 'vi-VN' } as const;

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type TextKey = Leaves<typeof de>;
type PluralKey = TextKey extends infer K ? (K extends `${infer Base}.other` ? Base : never) : never;

/** Leerraum wie Playwright vergleicht: zusammengefasst, geschützte Leerzeichen als gewöhnliche. */
export const norm = (text: string): string => text.replace(/\s+/g, ' ').trim();

export const nfc = (text: string): string => text.normalize('NFC');

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Teile in dieser Reihenfolge, getrennt durch beliebigen Leerraum (auch keinen). */
export function seq(...parts: string[]): RegExp {
  // Muster vergleicht Playwright mit dem rohen Text: Dort stehen zwischen Zahl und Währung geschützte Leerzeichen.
  return new RegExp(parts.map((part) => escapeRegExp(norm(part)).replace(/ /g, '\\s+')).join('\\s*'));
}

/** Der Text einer Sprachdatei mit `{n}` als Zahl, als Muster, das die Zahl herausgibt. */
export function numberPattern(template: string): RegExp {
  return new RegExp(`^${escapeRegExp(norm(template)).replace(/ /g, '\\s+').replace(/\\\{n\\\}/g, '(\\d+)')}$`);
}

export function texts(locale: Locale) {
  const dict = dictionaries[locale];
  const intl = INTL[locale];

  const raw = (key: TextKey): string => {
    let node: unknown = dict;
    for (const part of key.split('.')) node = (node as Record<string, unknown>)[part];
    if (typeof node !== 'string') throw new Error(`kein Text für ${key}`);
    return node;
  };
  const t = (key: TextKey, params: Record<string, string | number> = {}): string =>
    raw(key).replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
  const tn = (key: PluralKey, n: number, params: Record<string, string | number> = {}): string => {
    const form = new Intl.PluralRules(intl).select(n) === 'one' ? 'one' : 'other';
    return t(`${key}.${form}` as TextKey, { n, ...params });
  };
  /** Betrag in kleinster Einheit; EUR mit zwei Stellen, VND ohne. */
  const money = (minor: number, currency: 'EUR' | 'VND'): string => {
    const digits = currency === 'VND' ? 0 : 2;
    return norm(
      new Intl.NumberFormat(intl, {
        style: 'currency',
        currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(currency === 'EUR' ? minor / 100 : minor),
    );
  };
  const day = (value: string, style: 'short' | 'medium' | 'long' | 'full' = 'medium'): string => {
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(y, m - 1, d, 12);
    // Vietnamesisch wie auf gedruckten Kalendern, nicht in der Form, die Intl vorgibt.
    if (locale === 'vi' && style !== 'short') {
      if (style === 'medium') return `${d}/${m}/${y}`;
      const long = `${d} tháng ${m} năm ${y}`;
      if (style === 'long') return long;
      return norm(`${new Intl.DateTimeFormat(intl, { weekday: 'long' }).format(date)}, ngày ${long}`);
    }
    return norm(new Intl.DateTimeFormat(intl, { dateStyle: style }).format(date));
  };
  /** „März 2028“ zu einem Kalendertag. */
  const month = (value: string): string => {
    const [y, m] = value.split('-').map(Number);
    return norm(new Intl.DateTimeFormat(intl, { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1, 12)));
  };
  const number = (value: number, maximumFractionDigits = 0): string =>
    norm(new Intl.NumberFormat(intl, { maximumFractionDigits }).format(value));
  /** „1 € = 27.000 ₫“ */
  const rate = (value: number): string => `${money(100, 'EUR').replace(/[,.]00/, '')} = ${money(Math.round(value), 'VND')}`;
  return { locale, raw, t, tn, money, day, month, number, rate };
}

export type Texts = ReturnType<typeof texts>;

// ───────────────────────────── Datensätze ─────────────────────────────

let stamp = 1_790_000_000_000;

export function rec(type: string, id: string, data: Record<string, unknown> = {}): SeedRecord {
  stamp += 1000;
  return { id, type, updatedAt: stamp, deleted: false, ...data };
}

export const wedding = (date: string): SeedRecord => rec('wedding', 'setting:wedding', { date });
/** Hochzeitsdatum mit Planbeginn heute, dazu weitere Felder. */
export const weddingWith = (data: Record<string, unknown> = {}): SeedRecord =>
  rec('wedding', 'setting:wedding', { date: WEDDING, planFrom: TODAY, ...data });
export const estimate = (total: number): SeedRecord => rec('estimate', 'setting:estimate', { total });
export const manualRate = (manual: number): SeedRecord => rec('rate', 'setting:rate', { manual });
export const category = (id: string, name: string, order: number): SeedRecord =>
  rec('category', id, { name: nfc(name), order });

export function task(id: string, title: string, data: Record<string, unknown> = {}): SeedRecord {
  return rec('task', id, { title: nfc(title), done: false, note: '', ...data });
}

export function budgetItem(
  id: string,
  title: string,
  plan: number,
  currency: 'EUR' | 'VND',
  data: Record<string, unknown> = {},
): SeedRecord {
  return rec('budgetItem', id, { title: nfc(title), plan, currency, note: '', ...data });
}

export function payment(
  id: string,
  budgetItemId: string,
  amount: number,
  currency: 'EUR' | 'VND',
  data: Record<string, unknown> = {},
): SeedRecord {
  return rec('payment', id, { budgetItemId, amount, currency, date: TODAY, kind: 'deposit', ...data });
}

export function vendor(id: string, name: string, data: Record<string, unknown> = {}): SeedRecord {
  return rec('vendor', id, {
    name: nfc(name),
    status: 'idea',
    phone: '',
    zalo: '',
    email: '',
    address: '',
    notes: '',
    ...data,
  });
}

export function offer(
  id: string,
  vendorId: string,
  title: string,
  price: number,
  currency: 'EUR' | 'VND',
  values: { label: string; value: string }[] = [],
): SeedRecord {
  return rec('offer', id, { vendorId, title: nfc(title), price, currency, values, note: '' });
}

export function guest(id: string, name: string, data: Record<string, unknown> = {}): SeedRecord {
  return rec('guest', id, {
    name: nfc(name),
    side: 'both',
    household: '',
    status: 'open',
    companions: 0,
    note: '',
    fromGermany: false,
    ...data,
  });
}

export const gift = (id: string, guestId: string, amount: number, currency: 'EUR' | 'VND', note = ''): SeedRecord =>
  rec('gift', id, { guestId, amount, currency, note });

/** Erfundene vietnamesische Beispielnamen mit Tonzeichen. */
export const VI_NAMES = {
  one: nfc('Mẫu Nguyễn Thị Ắng'),
  two: nfc('Mẫu Trần Văn Đức'),
  three: nfc('Mẫu Lê Thị Hồng Nhung'),
  four: nfc('Mẫu Phạm Ấn'),
} as const;

// ───────────────────────────── Bedienschritte ─────────────────────────────

/**
 * Öffnet die App mit fester Uhr (`TODAY`), spielt optional Datensätze und Meta-Werte ein und lädt neu.
 * Muss vor allem anderen auf der Seite stehen, die Uhr gilt ab dem ersten Laden.
 */
export async function openFixed(
  page: Page,
  records: SeedRecord[] = [],
  meta: Record<string, unknown> = {},
): Promise<void> {
  await page.clock.setFixedTime(FIXED_NOW);
  await openApp(page);
  if (records.length > 0 || Object.keys(meta).length > 0) await seed(page, records, meta);
}

export const tab = (page: Page, id: TabId): Promise<void> => page.locator(`[data-tab="${id}"]`).tap();

/** Das Formular (Sheet) mit diesem Titel. */
export const sheet = (page: Page, title: string): Locator => page.getByRole('dialog', { name: title, exact: true });

/** Zeilen einer Liste, die diesen Text enthalten. */
export const rowOf = (page: Page, text: string | RegExp): Locator => page.getByRole('listitem').filter({ hasText: text });

/** Tippt „Speichern“ im Formular und wartet, bis es zu ist. */
export async function saveSheet(dialog: Locator, x: Texts): Promise<void> {
  await dialog.getByRole('button', { name: x.t('common.save'), exact: true }).tap();
  await expect(dialog).toBeHidden();
}

/**
 * Beantwortet die Rückfrage vor dem Löschen (window.confirm) und merkt sich ihre Texte.
 * Mit `false` wird sie abgelehnt.
 */
export function answerConfirms(page: Page, accept = true): string[] {
  const messages: string[] = [];
  page.removeAllListeners('dialog');
  page.on('dialog', (dialog) => {
    messages.push(dialog.message());
    void (accept ? dialog.accept() : dialog.dismiss());
  });
  return messages;
}

/** Alle nicht gelöschten Datensätze eines Typs aus der IndexedDB. */
export async function liveRecords(page: Page, type: string): Promise<SeedRecord[]> {
  return (await readRecords(page)).filter((record) => record.type === type && !record.deleted);
}

/** Der Datensatz mit dieser Kennung in jedem Zustand oder undefined. */
export async function recordById(page: Page, id: string): Promise<SeedRecord | undefined> {
  return (await readRecords(page)).find((record) => record.id === id);
}

/**
 * Wartet, bis ein Datensatz in der IndexedDB die Felder hat. Für Änderungen ohne Formular (Haken, Felder
 * die beim Verlassen speichern): Die Oberfläche ändert sich vor dem Schreiben.
 */
export async function expectRecord(page: Page, id: string, fields: Record<string, unknown>): Promise<void> {
  await expect.poll(async () => recordById(page, id)).toMatchObject(fields);
}

/** Wartet, bis ein Feld eines Datensatzes fehlt (oder der Datensatz selbst). */
export async function expectNoField(page: Page, id: string, field: string): Promise<void> {
  await expect.poll(async () => (await recordById(page, id))?.[field]).toBeUndefined();
}

/** Einstellungen öffnen, auch wenn der Übersichts-Tab gerade eine andere Seite zeigt. */
export async function openSettings(page: Page, x: Texts): Promise<void> {
  const overview = page.locator('[data-tab="overview"]');
  // Der erste Tipp wechselt zum Tab, der zweite führt dessen Seitenstapel zur Startseite zurück.
  await overview.tap();
  await overview.tap();
  await page.getByRole('button', { name: x.t('settings.open'), exact: true }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('settings.title'));
}

/**
 * Eine Station der Layout-Prüfung: Überdeckung, Band, Tap-Ziele, Text, Schriftgröße, dazu ein Foto.
 * Die Fotos tragen „flow-“ vor dem Namen, damit sie die aus screens.spec.ts nicht überschreiben.
 */
export async function checkScreen(page: Page, locale: Locale, name: string): Promise<void> {
  await simulateSafeArea(page, 'portrait');
  await settled(page);
  // Erst das Foto: Scheitert die Prüfung, zeigt es den Zustand.
  await shoot(page, `${locale}/flow-${name}`);
  await expectScreenOk(page);
}

/** Klappt eine Kategorie im Budget auf, falls sie noch zu ist. */
export async function unfoldCategory(page: Page, name: string): Promise<void> {
  const head = page.getByRole('heading', { name, exact: true, level: 3 }).getByRole('button');
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.tap();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
}
