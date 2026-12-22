import { describe, expect, it } from 'vitest';
import { budgetCsv, csvFile, encodeCsv, guestsCsv, vendorsCsv, type CsvEnv, type Row } from '../../src/lib/export/csv';
import { clock } from '../../src/lib/clock.svelte';
import { applyLocale, t } from '../../src/lib/i18n/index.svelte';
import { headcount } from '../../src/lib/model/headcount';
import { budgetIdForVendor, seatId } from '../../src/lib/model/ids';
import type {
  BudgetItemRecord,
  CategoryRecord,
  GiftRecord,
  GuestRecord,
  OfferRecord,
  PaymentRecord,
  SeatRecord,
  TableRecord,
  VendorRecord,
} from '../../src/lib/model/types';

const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes.slice(3));

/** Liest Text nach RFC 4180 mit Semikolon: Zeilen aus Feldern, Anführungszeichen aufgelöst. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ';') {
      row.push(field);
      field = '';
    } else if (char === '\r' && text[i + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else field += char;
  }
  return rows;
}

const table_ = (bytes: Uint8Array): string[][] => parseCsv(decode(bytes));

describe('CSV: Bytes', () => {
  it('beginnt mit dem BOM EF BB BF', () => {
    const bytes = encodeCsv([['a']]);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes).startsWith('﻿')).toBe(true);
  });

  it('trennt mit Semikolon und beendet jede Zeile, auch die letzte, mit CRLF', () => {
    const bytes = encodeCsv([['a', 'b'], ['c', 'd']]);
    expect(decode(bytes)).toBe('a;b\r\nc;d\r\n');
    const raw = [...bytes];
    expect(raw.slice(-2)).toEqual([0x0d, 0x0a]);
    // Kein einzelnes LF und kein einzelnes CR außerhalb von CRLF.
    const text = decode(bytes);
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('gibt eine leere Zeile als leere Zeile aus', () => {
    expect(decode(encodeCsv([['a'], [], ['b']]))).toBe('a\r\n\r\nb\r\n');
  });

  it('setzt Felder mit Semikolon, Anführungszeichen oder Zeilenumbruch in Anführungszeichen', () => {
    const rows: Row[] = [['a;b', 'sagt "hallo"', 'zwei\r\nZeilen', 'eins\nzwei', 'schlicht']];
    expect(decode(encodeCsv(rows))).toBe('"a;b";"sagt ""hallo""";"zwei\r\nZeilen";"eins\nzwei";schlicht\r\n');
  });

  it('lässt Zeilenumbrüche einer Notiz im Feld stehen, ohne die Zeile zu teilen', () => {
    const text = decode(encodeCsv([[{ text: 'oben\r\nunten' }, 'rest']]));
    expect(text).toBe('"oben\r\nunten";rest\r\n');
  });

  it.each(['=1+1', '+49 1', '-x', '@SUM(A1)', '\tTab', '\rCR'])('schützt Text, der mit %j beginnt, vor Formeln', (text) => {
    const [row] = table_(encodeCsv([[text, { text }]]));
    expect(row).toEqual([`'${text}`, `'${text}`]);
  });

  it('lässt Text ohne Formelzeichen am Anfang unverändert', () => {
    const [row] = table_(encodeCsv([['a=b', 'x-y', 'Mẫu']]));
    expect(row).toEqual(['a=b', 'x-y', 'Mẫu']);
  });

  it('schützt nur Textzellen, nicht Zahlen und Beträge des Exports, auch negative nicht', () => {
    const out = decode(encodeCsv([[{ amount: -1250, currency: 'EUR' }, { amount: -5000, currency: 'VND' }, { number: -3 }]]));
    expect(out).toBe('-12,50;-5000;-3\r\n');
  });

  it('schreibt Beträge mit Dezimalkomma ohne Tausenderpunkt: EUR mit zwei Stellen, VND ganz', () => {
    const out = decode(
      encodeCsv([
        [
          { amount: 123450, currency: 'EUR' },
          { amount: 5, currency: 'EUR' },
          { amount: 0, currency: 'EUR' },
          { amount: 1000000, currency: 'EUR' },
          { amount: 30000000, currency: 'VND' },
          { amount: 0, currency: 'VND' },
        ],
      ]),
    );
    expect(out).toBe('1234,50;0,05;0,00;10000,00;30000000;0\r\n');
    expect(out).not.toMatch(/\d\.\d/);
  });

  it('schreibt Zahlen mit Dezimalkomma und Tage als JJJJ-MM-TT; fehlender Tag bleibt leer', () => {
    expect(decode(encodeCsv([[{ number: 26850.5 }, { number: 4 }, { day: '2027-06-01' }, { day: undefined }]]))).toBe(
      '26850,5;4;2027-06-01;\r\n',
    );
  });

  it('gibt vietnamesischen Text Byte für Byte unverändert aus', () => {
    const text = 'Mẫu Ắng – Gast Ếỗ Đặng';
    expect(text).toBe(text.normalize('NFC'));
    const bytes = encodeCsv([[text]]);
    expect(decode(bytes)).toBe(`${text}\r\n`);
    expect([...bytes.slice(3)]).toEqual([...new TextEncoder().encode(`${text}\r\n`)]);
  });
});

describe('CSV: Datei', () => {
  const rows: Row[] = [['Mẫu Ắng']];

  it('heißt double-joy-<Namensteil>-<Tag>.csv und hat den Typ text/csv', async () => {
    const file = csvFile('budget', rows, '2027-06-01');
    expect(file.name).toBe('double-joy-budget-2027-06-01.csv');
    expect(file.type).toBe('text/csv');
    expect([...new Uint8Array(await file.arrayBuffer())]).toEqual([...encodeCsv(rows)]);
  });

  it('nimmt ohne Angabe den heutigen Tag der App (clock.today)', () => {
    const before = clock.today;
    try {
      // Ein Tag, der nicht der echte heutige sein kann, beweist, dass die App-Uhr gelesen wird.
      clock.today = '2031-02-03';
      expect(csvFile('guests', rows).name).toBe('double-joy-guests-2031-02-03.csv');
    } finally {
      clock.today = before;
    }
  });

  it.each(['de', 'vi'] as const)('hat Namensteile aus nur a–z und Bindestrich (%s)', (locale) => {
    try {
      applyLocale(locale);
      const parts = (['overview', 'budget', 'guests', 'vendors'] as const).map((key) => t(`exports.files.${key}`));
      for (const part of parts) expect(part).toMatch(/^[a-z-]+$/);
      expect(new Set(parts).size).toBe(parts.length);
    } finally {
      applyLocale('de');
    }
  });
});

// ───────────────────────────── Aufbereitung ─────────────────────────────

const base = { updatedAt: 1, deleted: false } as const;
const category = (id: string, name: string, order: number): CategoryRecord => ({ ...base, id, type: 'category', name, order });
const item = (id: string, extra: Partial<BudgetItemRecord> = {}): BudgetItemRecord => ({
  ...base, id, type: 'budgetItem', title: id, plan: 0, currency: 'EUR', note: '', ...extra,
});
const payment = (id: string, budgetItemId: string, amount: number, currency: 'EUR' | 'VND', extra: Partial<PaymentRecord> = {}): PaymentRecord => ({
  ...base, id, type: 'payment', budgetItemId, amount, currency, date: '2027-06-01', kind: 'deposit', ...extra,
});
const vendor = (id: string, extra: Partial<VendorRecord> = {}): VendorRecord => ({
  ...base, id, type: 'vendor', name: id, phone: '', zalo: '', email: '', address: '', status: 'idea', notes: '', ...extra,
});
const offer = (id: string, vendorId: string, price: number, currency: 'EUR' | 'VND', values: [string, string][] = []): OfferRecord => ({
  ...base, id, type: 'offer', vendorId, title: id, price, currency, values: values.map(([label, value]) => ({ label, value })), note: '',
});
const guest = (id: string, extra: Partial<GuestRecord> = {}): GuestRecord => ({
  ...base, id, type: 'guest', name: id, side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false, ...extra,
});
const gift = (id: string, guestId: string, amount: number, currency: 'EUR' | 'VND'): GiftRecord => ({
  ...base, id, type: 'gift', guestId, amount, currency, note: '',
});
const table = (id: string, name: string): TableRecord => ({ ...base, id, type: 'table', name, seats: 10, order: 1 });
const seat = (guestId: string, tableId?: string): SeatRecord => ({ ...base, id: seatId(guestId), type: 'seat', guestId, tableId });

const env: CsvEnv = {
  t,
  locale: 'de-DE',
  categoryName: (entry) => entry?.name ?? t('common.noCategory'),
};

const cells = (rows: readonly Row[]): string[][] => table_(encodeCsv(rows));
/** Stichtag der Exporte; die Zahlungen der Beispiele liegen an oder vor ihm. */
const TODAY = '2027-06-01';
/** Ohne Gäste und Schätzung; für Gesamtpreise braucht es keine Zahl. */
const NOBODY = headcount([]);

describe('CSV: Budget', () => {
  const categories = [category('cat-saal', 'Saal Sued', 1)];
  const items = [
    item('Saalmiete', { categoryId: 'cat-saal', plan: 500000, vendorId: 'saal', note: 'Mitte; Juni' }),
    item('Blumen', { plan: 20000000, currency: 'VND' }),
    item('Gemischt', { categoryId: 'cat-saal', plan: 100000 }),
    item('Geloescht', { deleted: true, plan: 1 }),
  ];
  const payments = [
    payment('p1', 'Saalmiete', 100000, 'EUR', { date: '2027-03-01', kind: 'deposit' }),
    payment('p2', 'Saalmiete', 150050, 'EUR', { date: '2027-05-01', kind: 'rest', fixedRate: 26850.5 }),
    payment('p3', 'Gemischt', 20000, 'EUR'),
    payment('p4', 'Gemischt', 5000000, 'VND'),
    payment('p5', 'Geloescht', 999, 'EUR'),
    payment('p6', 'Saalmiete', 777, 'EUR', { deleted: true }),
  ];
  const vendors = [vendor('saal', { name: 'Saal Sued' })];
  const rows = budgetCsv({ items, payments, vendors, categories, today: TODAY }, env);
  const parsed = cells(rows);

  it('hat übersetzte Kopfzeilen und je Posten eine Zeile, ohne gelöschte Posten', () => {
    const labels = (keys: string[]) => keys.map((key) => t(`exports.csv.columns.${key}` as never));
    expect(parsed[0]).toEqual(labels(['category', 'title', 'currency', 'planned', 'paid', 'paidEur', 'paidVnd', 'paymentCount', 'vendor', 'note']));
    const titles = parsed.slice(1, 4).map((row) => row[1]);
    expect(titles).toEqual(['Gemischt', 'Saalmiete', 'Blumen']);
    expect(parsed.flat()).not.toContain('Geloescht');
  });

  it('zählt je Posten nur bestehende Zahlungen und zeigt Soll und Bezahlt in der Währung des Postens', () => {
    const rent = parsed.find((row) => row[1] === 'Saalmiete')!;
    // Zahlungen p1 + p2; p6 ist gelöscht.
    expect(rent.slice(2)).toEqual(['EUR', '5000,00', '2500,50', '2500,50', '0', '2', 'Saal Sued', 'Mitte; Juni']);
    const flowers = parsed.find((row) => row[1] === 'Blumen')!;
    expect(flowers.slice(2)).toEqual(['VND', '20000000', '0', '0,00', '0', '0', '', '']);
  });

  it('lässt „bezahlt“ bei gemischten Währungen leer und füllt die Summen je Währung', () => {
    const mixed = parsed.find((row) => row[1] === 'Gemischt')!;
    expect(mixed.slice(2, 8)).toEqual(['EUR', '1000,00', '', '200,00', '5000000', '2']);
  });

  it('schreibt die Zahlungen nach einer Leerzeile in einem zweiten Block mit eigener Kopfzeile', () => {
    const blank = parsed.findIndex((row) => row.length === 1 && row[0] === '');
    expect(blank).toBe(4);
    const block = parsed.slice(blank + 1);
    expect(block[0]).toEqual(['item', 'date', 'kind', 'amount', 'currency', 'fixedRate'].map((key) => t(`exports.csv.columns.${key}` as never)));
    // Nur bestehende Zahlungen bestehender Posten: p3, p4 (Gemischt), p1, p2 (Saalmiete).
    expect(block.slice(1)).toEqual([
      ['Gemischt', '2027-06-01', 'Anzahlung', '200,00', 'EUR', ''],
      ['Gemischt', '2027-06-01', 'Anzahlung', '5000000', 'VND', ''],
      ['Saalmiete', '2027-03-01', 'Anzahlung', '1000,00', 'EUR', ''],
      ['Saalmiete', '2027-05-01', 'Rest', '1500,50', 'EUR', '26850,5'],
    ]);
  });

  it('führt Zahlungen mit künftigem Datum in der Liste, zählt sie aber erst ab diesem Tag als bezahlt', () => {
    const due = [item('Saal', { plan: 100_000 })];
    const booked = [
      payment('p1', 'Saal', 30_000, 'EUR', { date: '2027-06-01' }),
      payment('p2', 'Saal', 20_000, 'EUR', { date: '2027-06-02', kind: 'rest' }),
    ];
    const on = (today: string) => cells(budgetCsv({ items: due, payments: booked, vendors: [], categories: [], today }, env));
    const before = on('2027-06-01');
    // Bezahlt, Bezahlt EUR
    expect(before[1]!.slice(4, 6)).toEqual(['300,00', '300,00']);
    expect(before.slice(4).map((row) => [row[1], row[3]])).toEqual([
      ['2027-06-01', '300,00'],
      ['2027-06-02', '200,00'],
    ]);
    expect(on('2027-06-02')[1]!.slice(4, 6)).toEqual(['500,00', '500,00']);
  });

  it('nennt eine künftige Zahlung „geplant“ statt ihrer Art, ab ihrem Tag wieder die Art', () => {
    const due = [item('Saal', { plan: 100_000 })];
    const booked = [payment('p1', 'Saal', 20_000, 'EUR', { date: '2027-06-02', kind: 'rest' })];
    const kind = (today: string) =>
      cells(budgetCsv({ items: due, payments: booked, vendors: [], categories: [], today }, env)).at(-1)![2];
    expect(kind('2027-06-01')).toBe('geplant');
    expect(kind('2027-06-02')).toBe(t('budget.kind.rest'));
  });

  it('nennt einen Posten ohne Titel in beiden Blöcken wie seine Kategorie', () => {
    const untitled = [
      item('i1', { title: '', categoryId: 'cat-saal', plan: 1000 }),
      item('i2', { title: '', plan: 2000 }),
    ];
    const paid = [payment('p1', 'i1', 500, 'EUR'), payment('p2', 'i2', 500, 'EUR')];
    const lines = cells(budgetCsv({ items: untitled, payments: paid, vendors: [], categories, today: TODAY }, env));
    expect(lines.slice(1, 3).map((row) => row[1])).toEqual(['Saal Sued', t('common.noCategory')]);
    expect(lines.slice(5).map((row) => row[0])).toEqual(['Saal Sued', t('common.noCategory')]);
  });

  it('nennt ihn auch nach dem Löschen seiner Vorlagen-Kategorie noch mit deren Namen', () => {
    const untitled = [
      item('i1', { title: '', categoryId: 'tpl:cat:music', plan: 1000 }),
      item('i2', { title: '', categoryId: 'tpl:cat:travel', plan: 2000 }),
    ];
    const named: CsvEnv = { ...env, categoryName: (entry) => (entry ? `Vorlage ${entry.tpl}` : t('common.noCategory')) };
    const lines = cells(budgetCsv({ items: untitled, payments: [], vendors: [], categories, today: TODAY }, named));
    // Die Gruppe selbst gibt es nicht mehr.
    expect(lines.slice(1, 3).map((row) => row[0])).toEqual([t('common.noCategory'), t('common.noCategory')]);
    expect(lines.slice(1, 3).map((row) => row[1])).toEqual(['Vorlage music', 'Vorlage travel']);
  });

  it('nimmt Beträge nie als Tausenderpunkt-Zahl und keine Zahlung eines gelöschten Postens auf', () => {
    const text = decode(encodeCsv(rows));
    expect(text).not.toMatch(/\d\.\d{3}/);
    expect(text).not.toContain('9,99');
  });
});

describe('CSV: Gäste', () => {
  const guests = [
    guest('Gast Zwei', { side: 'groom', status: 'yes', fromGermany: true, companions: 2, arrival: '2027-06-09', departure: '2027-06-13', lodging: 'Hotel Sued', household: 'Haus Eins' }),
    guest('Mẫu Ắng', { side: 'bride', note: '=Gruss\nzweite Zeile' }),
    guest('Gast Alt', { deleted: true }),
  ];
  const gifts = [
    gift('g1', 'Gast Zwei', 5000, 'EUR'),
    gift('g2', 'Gast Zwei', 2500, 'EUR'),
    gift('g3', 'Gast Zwei', 1000000, 'VND'),
    gift('g4', 'Gast Alt', 9999, 'EUR'),
    gift('g5', 'unbekannt', 8888, 'EUR'),
  ];
  const tables = [table('t1', 'Tisch Saal'), { ...table('t2', 'Tisch Weg'), deleted: true }];
  const seats = [seat('Gast Zwei', 't1'), seat('Mẫu Ắng', 't2'), seat('Gast Alt', 't1')];
  const rows = guestsCsv({ guests, gifts, seats, tables }, env);

  it('sortiert wie die Liste und lässt gelöschte Gäste weg', () => {
    const parsed = cells(rows);
    expect(parsed.slice(1).map((row) => row[0])).toEqual(['Gast Zwei', 'Mẫu Ắng']);
  });

  it('füllt Personen, Reise, Tisch und Geschenke je Währung', () => {
    const row = cells(rows)[1]!;
    expect(row).toEqual([
      'Gast Zwei', 'Bräutigam', 'Haus Eins', 'Zugesagt', '2', '3', 'Ja', '2027-06-09', '2027-06-13', 'Hotel Sued', 'Tisch Saal', '75,00', '1000000', '',
    ]);
  });

  it('lässt den Tisch leer, wenn er gelöscht ist, und schützt Notizen mit Formelzeichen', () => {
    const row = cells(rows)[2]!;
    expect(row).toEqual(['Mẫu Ắng', 'Braut', '', 'Offen', '0', '1', 'Nein', '', '', '', '', '0,00', '0', "'=Gruss\nzweite Zeile"]);
    // Der Zeilenumbruch bleibt im Feld stehen.
    expect(decode(encodeCsv(rows))).toContain('"\'=Gruss\nzweite Zeile"\r\n');
  });
});

describe('CSV: Dienstleister', () => {
  const categories = [category('cat-saal', 'Saal Sued', 1)];
  const vendors = [
    vendor('Saal Sued', {
      categoryId: 'cat-saal', status: 'booked', rating: 4, phone: '+49 000 0000', zalo: '0900000000', email: 'saal@example.invalid',
      address: 'Beispielweg 1', mapUrl: 'https://maps.example.invalid/saal', notes: 'Ruhig; hell',
    }),
    vendor('Foto Eins', { address: 'Beispielweg 2' }),
    vendor('Weg', { deleted: true }),
  ];
  const offers = [
    offer('Paket Klein', 'Saal Sued', 300000, 'EUR', [['Stunden', '6'], ['Anfahrt', 'inklusive']]),
    offer('Paket Gross', 'Saal Sued', 90000000, 'VND'),
    offer('Verwaist', 'Weg', 1, 'EUR'),
    { ...offer('Gestrichen', 'Saal Sued', 5, 'EUR'), deleted: true },
  ];
  const items = [item('Saalmiete', { id: budgetIdForVendor('Saal Sued') })];
  const rows = vendorsCsv({ vendors, offers, items, categories, head: NOBODY }, env);
  const all = cells(rows);

  it('schreibt je Dienstleister eine Zeile, sortiert nach Namen, ohne gelöschte', () => {
    expect(all.slice(1, 3).map((row) => row[1])).toEqual(['Foto Eins', 'Saal Sued']);
    expect(all.flat()).not.toContain('Weg');
    // Ohne eigenen Kartenlink bleibt die Spalte leer, auch wenn eine Adresse da ist.
    expect(all[1]!.slice(2)).toEqual(['Idee', '', '', '', '', 'Beispielweg 2', '', '', '0', '']);
  });

  it('nennt Kategorie, Status, Bewertung, Kontakt, Kartenlink und gebuchten Posten', () => {
    expect(all[2]).toEqual([
      'Saal Sued', 'Saal Sued', 'Gebucht', '4', "'+49 000 0000", "'0900000000", 'saal@example.invalid', 'Beispielweg 1',
      'https://maps.example.invalid/saal', 'Ruhig; hell', '2', 'Saalmiete',
    ]);
  });

  it('nennt einen gebuchten Posten ohne Titel wie seine Kategorie', () => {
    const untitled = [item('i', { id: budgetIdForVendor('Saal Sued'), title: '', categoryId: 'cat-saal' })];
    const lines = cells(vendorsCsv({ vendors, offers, items: untitled, categories, head: NOBODY }, env));
    expect(lines[2]!.at(-1)).toBe('Saal Sued');
    expect(lines[1]!.at(-1)).toBe('');
  });

  it('nennt den angezeigten Status: Mit einem Angebot steht bei „Idee“ und „Angefragt“ „Angebot“', () => {
    // Gespeichert bleibt die frühere Stufe; die Datei soll trotzdem sagen, was die App zeigt.
    const vendors = [vendor('a', { status: 'idea' }), vendor('b', { status: 'requested' }), vendor('c', { status: 'requested' })];
    const offers = [offer('o1', 'a', 100, 'EUR'), offer('o2', 'b', 100, 'EUR'), { ...offer('o3', 'c', 100, 'EUR'), deleted: true }];
    const rows = vendorsCsv({ vendors, offers, items: [], categories: [], head: NOBODY }, env);
    const status = (key: 'offer' | 'requested') => t(`vendors.status.${key}`);
    expect(rows.slice(1, 4).map((row) => row[2])).toEqual([status('offer'), status('offer'), status('requested')]);
  });

  it('hält Telefon und Zalo aus reinen Ziffern als Text, damit Excel die führende Null behält', () => {
    const rows = vendorsCsv(
      {
        vendors: [vendor('Foto Eins', { phone: '0912345678', zalo: '0900000000', address: '0123', notes: '0456', name: '0789' })],
        offers: [], items: [], categories: [], head: NOBODY,
      },
      env,
    );
    const row = cells(rows)[1]!;
    // Spalten: category, name, status, rating, phone, zalo, … – Telefon und Zalo mit Hochkomma, alles andere unverändert.
    expect(row.slice(4, 6)).toEqual(["'0912345678", "'0900000000"]);
    expect([row[1], row[7], row[9]]).toEqual(['0789', '0123', '0456']);
    // Nummern mit Zeichen bleiben, wie sie sind (außer dem Formelschutz bei führendem Plus).
    const other = cells(
      vendorsCsv({ vendors: [vendor('Foto Zwei', { phone: '091 234 5678', zalo: '+84912345678' })], offers: [], items: [], categories: [], head: NOBODY }, env),
    )[1]!;
    expect(other.slice(4, 6)).toEqual(['091 234 5678', "'+84912345678"]);
  });

  it('schreibt die Angebote nach einer Leerzeile mit Vergleichswerten „Bezeichnung: Wert“, getrennt durch „ | “', () => {
    const blank = all.findIndex((row) => row.length === 1 && row[0] === '');
    expect(blank).toBe(3);
    expect(all[blank + 1]).toEqual(
      ['vendor', 'offerTitle', 'price', 'basis', 'endPrice', 'currency', 'values'].map((key) => t(`exports.csv.columns.${key}` as never)),
    );
    // Ein Gesamtpreis ohne Zuschläge ist selbst der Endpreis.
    expect(all.slice(blank + 2)).toEqual([
      ['Saal Sued', 'Paket Gross', '90000000', 'gesamt', '90000000', 'VND', ''],
      ['Saal Sued', 'Paket Klein', '3000,00', 'gesamt', '3000,00', 'EUR', 'Stunden: 6 | Anfahrt: inklusive'],
    ]);
  });

  const priced: OfferRecord[] = [
    { ...offer('A Tisch', 'Saal', 4_500_000, 'VND'), per: 'table', service: 5, tax: 10 },
    { ...offer('B Kopf', 'Saal', 1_850, 'EUR'), per: 'person', min: 80, extra: 20_000, tax: 8 },
    { ...offer('C Gesamt', 'Saal', 100_000, 'EUR'), service: 5 },
  ];
  const offerRows = (head: ReturnType<typeof headcount>) =>
    cells(vendorsCsv({ vendors: [vendor('Saal')], offers: priced, items: [], categories: [], head }, env)).slice(-3);

  it('nennt zum genannten Preis die Bezugsgröße und den Endpreis für die eigene Gästezahl', () => {
    // 60 Gäste: 6 Tische × 4.500.000 × 1,155 = 31.185.000. Je Person gelten mindestens 80:
    // (80 × 18,50 € + 200 €) × 1,08 = 1.814,40 €. Gesamt: 1.000 € + 5 % = 1.050 €.
    expect(offerRows(headcount([], { total: 60 }))).toEqual([
      ['Saal', 'A Tisch', '4500000', 'je Tisch', '31185000', 'VND', ''],
      ['Saal', 'B Kopf', '18,50', 'je Person', '1814,40', 'EUR', ''],
      ['Saal', 'C Gesamt', '1000,00', 'gesamt', '1050,00', 'EUR', ''],
    ]);
  });

  it('lässt den Endpreis leer, solange es keine Zahl zum Malnehmen gibt', () => {
    // Die Mindestzahl reicht zum Rechnen auch ohne Gäste.
    expect(offerRows(NOBODY).map((row) => row[4])).toEqual(['', '1814,40', '1050,00']);
  });
});

describe('CSV: Sprache', () => {
  it('übersetzt die Kopfzeilen mit der Sprache der Oberfläche', () => {
    try {
      applyLocale('vi');
      const first = cells(guestsCsv({ guests: [], gifts: [], seats: [], tables: [] }, env))[0]!;
      expect(first[0]).toBe(t('exports.csv.columns.name'));
      applyLocale('de');
      expect(first[0]).not.toBe(t('exports.csv.columns.name'));
    } finally {
      applyLocale('de');
    }
  });

  it('nennt auf Vietnamesisch Posten und Bezahltes wie die App selbst', () => {
    try {
      applyLocale('vi');
      // Ein Posten heißt überall „khoản“, das Bezahlte „Đã trả“ – nicht im Export plötzlich anders.
      expect(t('exports.csv.columns.item')).toBe('Khoản');
      expect(t('exports.pdf.columns.item')).toBe('Khoản');
      expect(t('exports.csv.columns.budgetItem')).toBe('Khoản ngân sách');
      expect(t('exports.pdf.noItems')).toBe('Chưa có khoản ngân sách nào.');
      expect(t('exports.pdf.actual')).toBe(t('budget.actual'));
    } finally {
      applyLocale('de');
    }
  });
});
