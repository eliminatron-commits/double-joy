import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { formatDay, formatMoney, formatRate } from '../../src/lib/i18n/format';
import { applyLocale, INTL_LOCALE, t, type Locale } from '../../src/lib/i18n/index.svelte';
import { seatId, WEDDING_ID } from '../../src/lib/model/ids';
import { summarizeBudget } from '../../src/lib/model/selectors';
import type {
  BudgetItemRecord,
  CategoryRecord,
  GuestRecord,
  PaymentRecord,
  SeatRecord,
  TableRecord,
} from '../../src/lib/model/types';
import { buildPdf, cleanText, MISSING_GLYPH, type PdfData, type PdfEnv } from '../../src/lib/pdf/build';
import { pdfFile } from '../../src/lib/pdf/pdf';

const fonts = {
  regular: new Uint8Array(readFileSync(new URL('../../src/assets/fonts/BeVietnamPro-Regular.ttf', import.meta.url))),
  semibold: new Uint8Array(readFileSync(new URL('../../src/assets/fonts/BeVietnamPro-SemiBold.ttf', import.meta.url))),
};

afterEach(() => applyLocale('de'));

const env = (locale: Locale): PdfEnv => {
  applyLocale(locale);
  return {
    t,
    locale: INTL_LOCALE[locale],
    formatMoney,
    formatDay,
    formatRate,
    categoryName: (category) => category?.name || t('common.noCategory'),
  };
};

const base = { updatedAt: 1, deleted: false };

const category = (id: string, name: string, order: number): CategoryRecord => ({ ...base, id, type: 'category', name, order });
const item = (id: string, data: Partial<BudgetItemRecord>): BudgetItemRecord => ({
  ...base, id, type: 'budgetItem', title: id, plan: 0, currency: 'EUR', note: '', ...data,
});
const payment = (id: string, data: Partial<PaymentRecord> & { budgetItemId: string }): PaymentRecord => ({
  ...base, id, type: 'payment', amount: 0, currency: 'EUR', date: '2026-05-01', kind: 'deposit', ...data,
});
const guest = (id: string, name: string, data: Partial<GuestRecord> = {}): GuestRecord => ({
  ...base, id, type: 'guest', name, side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false, ...data,
});
const table = (id: string, name: string, data: Partial<TableRecord> = {}): TableRecord => ({
  ...base, id, type: 'table', name, seats: 8, order: 1, ...data,
});
const seat = (guestId: string, tableId: string | undefined, deleted = false): SeatRecord => ({
  ...base, deleted, id: seatId(guestId), type: 'seat', guestId, tableId,
});

// Vietnamesische Testtexte mit gestapelten Tonzeichen; alle erkennbar erfunden.
const SEATED = 'Mẫu Ắng';
const AT_DELETED_TABLE = 'Khách Ẵng Ỗ';
const WITHOUT_SEAT = 'Mẫu Ợt Ữ';
const DECLINED = 'Gast Ẩy Eins';
const TABLE_NAME = 'Bàn Hỷ Ễ';
const DELETED_TABLE = 'Tisch Gelöscht';
const DELETED_ITEM = 'Posten Gelöscht';
const RATE = 27_150;

function sampleData(overrides: Partial<PdfData> = {}): PdfData {
  return {
    today: '2026-12-15',
    weddingDate: '2027-09-18',
    rate: { rate: RATE, kind: 'daily', sourceDate: '2026-12-14', source: 'frankfurter' },
    categories: [category('c1', 'Kategorie Ếch', 1), category('c2', 'Tiệc cưới Ỡ', 2)],
    items: [
      item('i1', { title: 'Áo dài Ẫu', plan: 120_000, currency: 'EUR', categoryId: 'c1' }),
      item('i2', { title: 'Tiệc Ợ Ỹ', plan: 50_000_000, currency: 'VND', categoryId: 'c2' }),
      item('i3', { title: 'Posten Ohne', plan: 9_900, currency: 'EUR' }),
      item('i4', { title: DELETED_ITEM, plan: 777_700, currency: 'EUR', deleted: true }),
    ],
    payments: [
      payment('p1', { budgetItemId: 'i1', amount: 50_000, currency: 'EUR' }),
      payment('p2', { budgetItemId: 'i2', amount: 20_000_000, currency: 'VND', fixedRate: 27_000 }),
      // Zahlung eines gelöschten Postens: zählt nirgends.
      payment('p3', { budgetItemId: 'i4', amount: 98_765_432, currency: 'VND' }),
    ],
    guests: [
      guest('g1', SEATED, { side: 'bride', status: 'yes', companions: 2, fromGermany: true }),
      guest('g2', AT_DELETED_TABLE, { side: 'groom' }),
      guest('g3', WITHOUT_SEAT),
      guest('g4', DECLINED, { status: 'no' }),
    ],
    tables: [table('t1', TABLE_NAME), table('t2', DELETED_TABLE, { deleted: true, order: 2 })],
    seats: [seat('g1', 't1'), seat('g2', 't2')],
    ...overrides,
  };
}

/** Intl setzt geschützte Leerzeichen; die Textauslese liefert sie nicht immer gleich. */
const flat = (text: string): string => text.replace(/[  ]/g, ' ').replace(/\s+/g, ' ');

async function readPdf(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    const content = await (await doc.getPage(n)).getTextContent();
    pages.push(flat(content.items.map((entry) => ('str' in entry ? entry.str : '')).join(' ')));
  }
  await task.destroy();
  return pages;
}

/** Text zwischen zwei Überschriften. */
function section(text: string, from: string, to?: string): string {
  const start = text.indexOf(flat(from));
  expect(start, from).toBeGreaterThanOrEqual(0);
  const end = to === undefined ? text.length : text.indexOf(flat(to), start);
  expect(end, to).toBeGreaterThan(start);
  return text.slice(start, end);
}

describe('PDF: Datei', () => {
  it('beginnt mit %PDF und hat mindestens eine Seite', async () => {
    const bytes = await buildPdf(sampleData(), env('de'), fonts);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect((await readPdf(bytes)).length).toBeGreaterThanOrEqual(1);
  });

  it('bettet beide Schnitte als TrueType ein, nie als WOFF2', async () => {
    const bytes = await buildPdf(sampleData(), env('vi'), fonts);
    const raw = Buffer.from(bytes).toString('latin1');
    expect(raw).not.toContain('wOF2');
    expect(raw).not.toContain('/FontFile3');
    const refs = [...raw.matchAll(/\/FontFile2 (\d+) 0 R/g)].map((match) => match[1]!);
    expect(new Set(refs).size).toBe(2);
    for (const ref of refs) {
      const start = raw.search(new RegExp(`(^|\\n)${ref} 0 obj`));
      expect(start).toBeGreaterThanOrEqual(0);
      const dict = raw.slice(start, raw.indexOf('stream', start));
      const length = Number(/\/Length (\d+)/.exec(dict)![1]);
      const dataStart = raw.indexOf('stream', start) + 'stream'.length + (raw[raw.indexOf('stream', start) + 6] === '\r' ? 2 : 1);
      let program = Buffer.from(bytes.slice(dataStart, dataStart + length));
      if (dict.includes('/FlateDecode')) program = inflateSync(program);
      // TrueType beginnt mit 00 01 00 00; WOFF2 mit „wOF2“.
      expect([...program.subarray(0, 4)]).toEqual([0, 1, 0, 0]);
      expect(program.subarray(0, 4).toString('latin1')).not.toBe('wOF2');
    }
  });
});

describe.each(['de', 'vi'] as const)('PDF: Inhalt (%s)', (locale) => {
  it('enthält Titel, Daten und die drei Abschnitte in der Sprache', async () => {
    const data = sampleData();
    const text = (await readPdf(await buildPdf(data, env(locale), fonts))).join(' ');
    for (const key of ['title', 'budget', 'guests', 'seating'] as const) {
      expect(text).toContain(flat(t(`exports.pdf.${key}`)));
    }
    expect(text).toContain(flat(t('exports.pdf.wedding', { date: formatDay(data.weddingDate!, 'long') })));
    expect(text).toContain(flat(t('exports.pdf.created', { date: formatDay(data.today, 'long') })));
    expect(text).toContain(flat(t('exports.pdf.page', { page: 1, pages: 1 })));
  });

  it('zeigt die Budgetsummen wie die Auswertung, mit Kurs und Datum', async () => {
    const data = sampleData();
    const text = (await readPdf(await buildPdf(data, env(locale), fonts))).join(' ');
    const live = <T extends { deleted: boolean }>(records: readonly T[]) => records.filter((record) => !record.deleted);
    const summary = summarizeBudget(live(data.items), live(data.payments), live(data.categories), RATE);
    const budget = section(text, t('exports.pdf.budget'), t('exports.pdf.guests'));
    for (const totals of [summary.plan.total!, summary.actual.total!]) {
      expect(budget).toContain(flat(formatMoney(totals.EUR, 'EUR')));
      expect(budget).toContain(flat(formatMoney(totals.VND, 'VND')));
    }
    expect(budget).toContain(flat(formatRate(RATE)));
    expect(budget).toContain(flat(formatDay('2026-12-14')));
    // Posten gruppiert nach Kategorie, mit Soll und Bezahlt.
    for (const name of ['Kategorie Ếch', 'Áo dài Ẫu', 'Tiệc cưới Ỡ', 'Tiệc Ợ Ỹ', t('common.noCategory'), 'Posten Ohne']) {
      expect(budget).toContain(name);
    }
    expect(budget.indexOf('Kategorie Ếch')).toBeLessThan(budget.indexOf('Áo dài Ẫu'));
    expect(budget).toContain(flat(formatMoney(120_000, 'EUR')));
    expect(budget).toContain(flat(formatMoney(50_000, 'EUR')));
    // Gelöschter Posten und seine Zahlung fehlen.
    expect(text).not.toContain(DELETED_ITEM);
    expect(text).not.toContain(flat(formatMoney(98_765_432, 'VND')));
  });

  it('nennt einen Posten ohne Titel wie seine Kategorie', async () => {
    const data = sampleData({ items: [item('i1', { title: '', plan: 120_000, categoryId: 'c1' })], payments: [] });
    const text = (await readPdf(await buildPdf(data, env(locale), fonts))).join(' ');
    // Einmal als Überschrift der Gruppe, einmal als Zeile mit Betrag.
    expect(text).toContain(`Kategorie Ếch Kategorie Ếch ${flat(formatMoney(120_000, 'EUR'))}`);
  });

  it('zeigt ohne Kurs die Summen je Währung, wie eingegeben', async () => {
    const data = sampleData({ rate: undefined });
    const text = (await readPdf(await buildPdf(data, env(locale), fonts))).join(' ');
    const live = <T extends { deleted: boolean }>(records: readonly T[]) => records.filter((record) => !record.deleted);
    const summary = summarizeBudget(live(data.items), live(data.payments), live(data.categories), undefined);
    expect(summary.plan.total).toBeNull();
    const budget = section(text, t('exports.pdf.budget'), t('exports.pdf.guests'));
    expect(budget).toContain(flat(formatMoney(summary.plan.native.EUR, 'EUR')));
    expect(budget).toContain(flat(formatMoney(summary.plan.native.VND, 'VND')));
    expect(budget).toContain(flat(t('exports.pdf.rateMissing')));
  });

  it('rechnet ohne Kurs nicht um, auch wenn ein fixierter Kurs einer Zahlung es erlaubte', async () => {
    // Alle Sollbeträge 0: Die Auswertung liefert dann trotz fehlendem Kurs Gesamtsummen.
    const data = sampleData({
      rate: undefined,
      items: [item('i1', { title: 'Posten Eins', plan: 0, currency: 'VND' }), item('i2', { title: 'Posten Zwei', plan: 0 })],
      payments: [payment('p1', { budgetItemId: 'i1', amount: 2_000_000, currency: 'VND', fixedRate: 27_000 })],
    });
    const summary = summarizeBudget(data.items, data.payments, data.categories, undefined);
    expect(summary.plan.total).not.toBeNull();
    expect(summary.actual.total).not.toBeNull();
    expect(summary.actual.total!.EUR).toBeGreaterThan(0);

    const text = (await readPdf(await buildPdf(data, env(locale), fonts))).join(' ');
    const budget = section(text, t('exports.pdf.budget'), t('exports.pdf.guests'));
    const eur = (amount: number) => flat(formatMoney(amount, 'EUR'));
    const vnd = (amount: number) => flat(formatMoney(amount, 'VND'));
    expect(budget).toContain(`${t('exports.pdf.plan')} ${eur(0)} ${vnd(0)}`);
    expect(budget).toContain(`${t('exports.pdf.actual')} ${eur(summary.actual.native.EUR)} ${vnd(summary.actual.native.VND)}`);
    expect(budget).not.toContain(eur(summary.actual.total!.EUR));
    expect(budget).toContain(flat(t('exports.pdf.rateMissing')));
  });

  it.each([
    ['manual', { rate: 26_500, kind: 'manual' }, () => t('exports.pdf.rateManual', { rate: formatRate(26_500) })],
    [
      'stale',
      { rate: 26_800, kind: 'stale', sourceDate: '2026-11-02', source: 'frankfurter' },
      () => t('exports.pdf.rateStale', { rate: formatRate(26_800), date: formatDay('2026-11-02') }),
    ],
  ] as const)('nennt den Kurs und seine Art (%s) und rechnet mit ihm um', async (_kind, rate, note) => {
    const data = sampleData({ rate: { ...rate } });
    const text = (await readPdf(await buildPdf(data, env(locale), fonts))).join(' ');
    const live = <T extends { deleted: boolean }>(records: readonly T[]) => records.filter((record) => !record.deleted);
    const summary = summarizeBudget(live(data.items), live(data.payments), live(data.categories), rate.rate);
    const budget = section(text, t('exports.pdf.budget'), t('exports.pdf.guests'));
    expect(budget).toContain(flat(note()));
    for (const [label, totals] of [['plan', summary.plan.total!], ['actual', summary.actual.total!]] as const) {
      expect(budget).toContain(
        `${t(`exports.pdf.${label}`)} ${flat(formatMoney(totals.EUR, 'EUR'))} ${flat(formatMoney(totals.VND, 'VND'))}`,
      );
    }
    expect(budget).not.toContain(flat(t('exports.pdf.rateMissing')));
  });

  it('enthält jeden Namen vollständig in der Gästeliste und im Tischplan', async () => {
    const text = (await readPdf(await buildPdf(sampleData(), env(locale), fonts))).join(' ');
    const guests = section(text, t('exports.pdf.guests'), t('exports.pdf.seating'));
    const seating = section(text, t('exports.pdf.seating'));

    for (const name of [SEATED, AT_DELETED_TABLE, WITHOUT_SEAT, DECLINED]) expect(guests).toContain(name);
    expect(guests).toContain(flat(t('exports.pdf.counters', { confirmed: 3, open: 2, declined: 1, guests: 4 })));
    // Tisch des Gasts in der Gästeliste.
    expect(guests).toContain(`${SEATED} ${t('common.sides.bride')} ${t('guests.status.yes')} 3 ${t('exports.pdf.yes')} ${TABLE_NAME}`);

    const tables = section(seating, TABLE_NAME, t('exports.pdf.unassigned', { n: 2 }));
    expect(tables).toContain(flat(t('exports.pdf.withCompanions', { name: SEATED, n: 2 })));
    expect(tables).toContain(flat(t('exports.pdf.occupancy', { occupied: 3, seats: 8 })));
    // Wer am gelöschten Tisch saß und wer keinen Platz hat, steht unter „Ohne Tisch“; Absagen fehlen.
    const unassigned = section(seating, t('exports.pdf.unassigned', { n: 2 }));
    expect(unassigned).toContain(AT_DELETED_TABLE);
    expect(unassigned).toContain(WITHOUT_SEAT);
    expect(seating).not.toContain(DECLINED);
    expect(text).not.toContain(DELETED_TABLE);
  });

  it('zeigt bei einer Absage mit altem Platz keinen Tisch, wie der Tischplan', async () => {
    const data = sampleData();
    const text = (await readPdf(await buildPdf({ ...data, seats: [...data.seats, seat('g4', 't1')] }, env(locale), fonts))).join(' ');
    const guests = section(text, t('exports.pdf.guests'), t('exports.pdf.seating'));
    const row = `${DECLINED} ${t('common.sides.both')} ${t('guests.status.no')} 1 ${t('exports.pdf.no')}`;
    expect(guests).toContain(row);
    expect(guests.slice(guests.indexOf(row) + row.length)).not.toMatch(new RegExp(`^ ${TABLE_NAME}`));
    // Der Tisch des zugesagten Gasts steht weiter in seiner Zeile; die Belegung zählt die Absage nicht.
    expect(guests).toContain(`${SEATED} ${t('common.sides.bride')} ${t('guests.status.yes')} 3 ${t('exports.pdf.yes')} ${TABLE_NAME}`);
    const seating = section(text, t('exports.pdf.seating'));
    expect(seating).toContain(flat(t('exports.pdf.occupancy', { occupied: 3, seats: 8 })));
    expect(seating).not.toContain(DECLINED);
  });
});

describe.each(['de', 'vi'] as const)('PDF: aus dem Tischplan (%s)', (locale) => {
  it('zeigt Gäste und Tischplan unter eigenem Titel, ohne ein Wort über Geld', async () => {
    const bytes = await buildPdf(sampleData(), env(locale), fonts, 'seating');
    const text = (await readPdf(bytes)).join(' ');
    const title = flat(t('exports.pdf.seatingTitle'));
    // Einmal als Überschrift, einmal in der Fußzeile.
    expect(text.split(title)).toHaveLength(3);
    expect(text).not.toContain(flat(t('exports.pdf.title')));
    const task = getDocument({ data: bytes.slice(), verbosity: 0 });
    const doc = await task.promise;
    expect((await doc.getMetadata()).info).toMatchObject({ Title: t('exports.pdf.seatingTitle') });
    await task.destroy();

    const guests = section(text, t('exports.pdf.guests'), t('exports.pdf.seating'));
    for (const name of [SEATED, AT_DELETED_TABLE, WITHOUT_SEAT, DECLINED]) expect(guests).toContain(name);
    expect(text).toContain(TABLE_NAME);

    // Kein Abschnitt, kein Posten, kein Betrag und kein Kurs.
    expect(text).not.toContain(flat(t('exports.pdf.budget')));
    expect(text).not.toMatch(/[€₫]/);
    for (const word of ['Kategorie Ếch', 'Áo dài Ẫu', 'Tiệc Ợ Ỹ', 'Posten Ohne', formatRate(RATE)]) {
      expect(text).not.toContain(flat(word));
    }
  });
});

describe('PDF: Zeichen ohne Glyphe', () => {
  const hasGlyph = (codePoint: number) => codePoint < 0x2000;

  it('ersetzt fehlende Zeichen, auch zusammengesetzte Emoji, durch genau ein Ersatzzeichen', () => {
    expect(cleanText('a👰‍♀️b', hasGlyph)).toBe(`a${MISSING_GLYPH}b`);
    expect(cleanText('x🎉 漢', hasGlyph)).toBe(`x${MISSING_GLYPH} ${MISSING_GLYPH}`);
    // Zerlegte Tonzeichen werden zusammengesetzt.
    expect(cleanText('Ắng', () => true)).toBe('Ắng');
  });

  it('bricht nicht ab und zeigt den Ersatz im PDF', async () => {
    const data = sampleData({
      guests: [guest('g1', 'Gast 🎉 Zwei 漢', { status: 'yes' })],
      tables: [table('t1', 'Tisch 👰‍♀️ Drei')],
      seats: [seat('g1', 't1')],
    });
    const text = (await readPdf(await buildPdf(data, env('de'), fonts))).join(' ');
    expect(text).toContain(`Gast ${MISSING_GLYPH} Zwei ${MISSING_GLYPH}`);
    expect(text).toContain(`Tisch ${MISSING_GLYPH} Drei`);
    expect(text).not.toContain('🎉');
  });
});

describe('PDF: viele Zeilen', () => {
  it('verteilt 300 Gäste auf mehrere Seiten mit Seitenzahlen', async () => {
    const guests = Array.from({ length: 300 }, (_, i) => guest(`g${i}`, `Gast Ẩu ${String(i + 1).padStart(3, '0')}`));
    const tables = Array.from({ length: 30 }, (_, i) => table(`t${i}`, `Tisch ${i + 1}`, { order: i, seats: 10 }));
    const seats = guests.map((entry, i) => seat(entry.id, `t${i % 30}`));
    const pages = await readPdf(await buildPdf(sampleData({ guests, tables, seats }), env('vi'), fonts));
    expect(pages.length).toBeGreaterThan(2);
    pages.forEach((page, i) => expect(page).toContain(flat(t('exports.pdf.page', { page: i + 1, pages: pages.length }))));
    const text = pages.join(' ');
    expect(text).toContain('Gast Ẩu 001');
    expect(text).toContain('Gast Ẩu 300');
  });
});

describe('PDF: Datei aus dem Speicher', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Die Schriften kommen über ihre Asset-Adressen; hier von der Platte. */
  const fontsFromDisk = (): string[] => {
    const fetched: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      fetched.push(url);
      const name = url.split('/').pop()!.split('?')[0]!;
      return new Response(readFileSync(new URL(`../../src/assets/fonts/${name}`, import.meta.url)));
    });
    return fetched;
  };

  it('baut aus dem aktuellen Stand eine application/pdf mit dem Kalendertag der App im Namen', async () => {
    await store.init({ dbName: 'pdf-file' });
    await store.create('wedding', { date: '2028-02-05' }, WEDDING_ID);
    const table = await store.create('table', { name: TABLE_NAME, seats: 6, order: 1 });
    const seated = await store.create('guest', {
      name: SEATED, side: 'bride', household: '', status: 'yes', companions: 0, note: '', fromGermany: false,
    });
    await store.create('seat', { guestId: seated.id, tableId: table.id }, seatId(seated.id));
    const gone = await store.create('guest', {
      name: DECLINED, side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false,
    });
    await store.remove(gone.id);
    await store.create('guest', {
      name: 'Gast Drei', side: 'both', household: '', status: 'yes', companions: 1, note: '', fromGermany: false,
    });
    await store.create('budgetItem', { title: 'Essen', plan: 1800, currency: 'EUR', note: '', per: 'person' });
    // Ein Tag, den keine Uhr liefert: Der Name muss aus clock.today kommen.
    clock.today = '2031-02-03';

    const fetched = fontsFromDisk();

    applyLocale('vi');
    const file = await pdfFile();
    // Die Sprache der App ist hier Vietnamesisch; der Namensteil folgt ihr.
    expect(file.name).toBe('double-joy-tong-quan-2031-02-03.pdf');
    expect(file.type).toBe('application/pdf');
    expect(fetched.map((url) => url.split('/').pop()).sort()).toEqual(['BeVietnamPro-Regular.ttf', 'BeVietnamPro-SemiBold.ttf']);

    const text = (await readPdf(new Uint8Array(await file.arrayBuffer()))).join(' ');
    expect(text).toContain(flat(t('exports.pdf.created', { date: formatDay('2031-02-03', 'long') })));
    expect(text).toContain(flat(t('exports.pdf.wedding', { date: formatDay('2028-02-05', 'long') })));
    expect(text).toContain(flat(t('exports.pdf.seating')));
    expect(text).toContain(`${SEATED} ${t('common.sides.bride')} ${t('guests.status.yes')} 1 ${t('exports.pdf.no')} ${TABLE_NAME}`);
    expect(text).not.toContain(DECLINED);
    // „Je Person“ steht hochgerechnet da: drei Personen zu 18,00 €.
    expect(text).toContain(flat(formatMoney(5400, 'EUR')));
    expect(text).not.toContain(flat(formatMoney(1800, 'EUR')));
  });

  it('zählt eine Zahlung mit künftigem Datum erst ab diesem Tag als bezahlt', async () => {
    await store.init({ dbName: 'pdf-future' });
    const item = await store.create('budgetItem', { title: 'Saal', plan: 10_000, currency: 'EUR', note: '' });
    const pay = (amount: number, date: string) =>
      store.create('payment', { budgetItemId: item.id, amount, currency: 'EUR', date, kind: 'deposit' });
    await pay(1_000, '2031-02-03');
    await pay(3_000, '2031-02-04');
    fontsFromDisk();
    const budget = async (today: string): Promise<string> => {
      clock.today = today;
      const file = await pdfFile();
      return (await readPdf(new Uint8Array(await file.arrayBuffer()))).join(' ');
    };
    const actual = (amount: number) => `${t('exports.pdf.actual')} ${flat(formatMoney(amount, 'EUR'))}`;
    expect(await budget('2031-02-03')).toContain(actual(1_000));
    expect(await budget('2031-02-04')).toContain(actual(4_000));
  });

  it.each([
    ['de', 'tischplan'],
    ['vi', 'so-do-ban'],
  ] as const)('heißt aus dem Tischplan nach dem Tischplan und lässt das Budget weg (%s)', async (locale, part) => {
    await store.init({ dbName: `pdf-seating-${locale}` });
    await store.create('budgetItem', { title: 'Posten Geheim', plan: 123_400, currency: 'EUR', note: '' });
    await store.create('guest', {
      name: SEATED, side: 'bride', household: '', status: 'yes', companions: 0, note: '', fromGermany: false,
    });
    clock.today = '2031-02-03';
    fontsFromDisk();
    applyLocale(locale);
    const file = await pdfFile('seating');
    expect(file.name).toBe(`double-joy-${part}-2031-02-03.pdf`);
    const text = (await readPdf(new Uint8Array(await file.arrayBuffer()))).join(' ');
    expect(text).toContain(flat(t('exports.pdf.seatingTitle')));
    expect(text).toContain(SEATED);
    expect(text).not.toContain('Posten Geheim');
    expect(text).not.toContain('€');
  });
});
