// Ein fester, erkennbar erfundener Datenbestand für Bildschirmfotos und Abläufe über alle Module.
import type { SeedRecord } from './app';

/** „Heute“ in allen Abläufen mit fester Uhr. */
export const TODAY = '2027-06-15';
export const FIXED_NOW = new Date('2027-06-15T10:00:00');
export const WEDDING_DAY = '2028-03-04';
export const RATE = 27_000;

let stamp = 1_790_000_000_000;
function record(id: string, type: string, data: Record<string, unknown>): SeedRecord {
  stamp += 1000;
  return { id, type, updatedAt: stamp, deleted: false, ...data };
}

export function dataset(): SeedRecord[] {
  const guests = [
    ['g1', 'Mẫu Nguyễn Thị Ắng', 'bride', 'Haushalt Hà Nội', 'yes', 2, false],
    ['g2', 'Gast Eins', 'groom', 'Haushalt Nord', 'yes', 1, true],
    ['g3', 'Gast Zwei', 'groom', 'Haushalt Nord', 'open', 0, true],
    ['g4', 'Mẫu Trần Văn Đức', 'bride', '', 'no', 0, false],
    ['g5', 'Gast mit einem sehr langen Namen, der umbrechen muss', 'both', '', 'yes', 3, false],
    ['g6', 'Mẫu Lê Thị Hồng Nhung', 'bride', 'Haushalt Huế', 'open', 1, false],
  ] as const;
  return [
    record('setting:wedding', 'wedding', { date: WEDDING_DAY }),
    record('setting:rate', 'rate', { manual: 26_500 }),
    record('c-venue', 'category', { name: 'Saal und Location', order: 1 }),
    record('c-food', 'category', { name: 'Essen und Getränke', order: 2 }),
    record('c-photo', 'category', { name: 'Foto und Video', order: 3 }),

    record('t1', 'task', { title: 'Saal besichtigen', due: { date: '2027-05-20' }, categoryId: 'c-venue', done: false, note: '' }),
    record('t2', 'task', { title: 'Menü probieren (thử món)', due: { date: '2027-07-01' }, categoryId: 'c-food', done: false, note: 'Mit beiden Familien' }),
    record('t3', 'task', { title: 'Einladungen in zwei Sprachen entwerfen', due: { offsetDays: -120 }, done: false, note: '' }),
    record('t4', 'task', { title: 'Fotografin anfragen', done: false, note: '' }),
    record('t5', 'task', { title: 'Budgetrahmen festlegen', due: { date: '2027-04-01' }, done: true, note: '' }),

    record('v1', 'vendor', { name: 'Saal Süd', categoryId: 'c-venue', status: 'booked', rating: 4, phone: '+84 000 0000001', zalo: '0000000001', email: 'saal@example.invalid', address: 'Beispielstraße 1, Musterstadt', mapUrl: '', notes: 'Großer Saal mit Bühne' }),
    record('v2', 'vendor', { name: 'Saal Nord', categoryId: 'c-venue', status: 'offer', rating: 3, phone: '', zalo: '', email: '', address: '', mapUrl: '', notes: '' }),
    record('v3', 'vendor', { name: 'Studio Ảnh Mẫu', categoryId: 'c-photo', status: 'requested', phone: '', zalo: '', email: '', address: '', mapUrl: '', notes: '' }),
    record('o1', 'offer', { vendorId: 'v1', title: 'Paket Gold', price: 135_000_000, currency: 'VND', note: '', values: [{ label: 'Preis pro Tisch', value: '4.500.000 ₫' }, { label: 'Kapazität', value: '30 Tische' }] }),
    record('o2', 'offer', { vendorId: 'v2', title: 'Angebot Standard', price: 420_000, currency: 'EUR', note: '', values: [{ label: 'Kapazität', value: '25 Tische' }, { label: 'Parkplätze', value: '40' }] }),

    record('budget:v1', 'budgetItem', { title: 'Saal Süd', categoryId: 'c-venue', plan: 135_000_000, currency: 'VND', note: '', vendorId: 'v1' }),
    record('b2', 'budgetItem', { title: 'Bankettmenü', categoryId: 'c-food', plan: 600_000, currency: 'EUR', note: 'Zehn Gänge' }),
    record('b3', 'budgetItem', { title: 'Ringe', plan: 180_000, currency: 'EUR', note: '' }),
    record('p1', 'payment', { budgetItemId: 'budget:v1', amount: 40_000_000, currency: 'VND', date: '2027-05-02', kind: 'deposit', fixedRate: 26_800 }),
    record('p2', 'payment', { budgetItemId: 'b2', amount: 150_000, currency: 'EUR', date: '2027-06-01', kind: 'deposit' }),

    ...guests.map(([id, name, side, household, status, companions, fromGermany]) =>
      record(id, 'guest', {
        name,
        side,
        household,
        status,
        companions,
        note: '',
        fromGermany,
        ...(fromGermany ? { arrival: '2028-02-27', departure: '2028-03-12', lodging: 'Hotel Beispiel' } : {}),
      }),
    ),
    record('e1', 'event', { title: '', tpl: 'betrothal', on: { offsetDays: -1 }, start: '09:00', end: '11:00', place: 'Elternhaus der Braut', dress: '', note: '' }),
    record('e2', 'event', { title: '', tpl: 'tea', on: { offsetDays: 0 }, start: '09:00', end: '09:45', place: 'Elternhaus der Braut', dress: 'Áo dài', note: '' }),
    record('e3', 'event', { title: '', tpl: 'banquet', on: { offsetDays: 0 }, start: '18:00', end: '21:00', place: 'Saal Süd', dress: '', note: 'Reden vor dem dritten Gang' }),
    record('e4', 'event', { title: 'Ausflug mit den Gästen', on: { offsetDays: 2 }, start: '10:00', place: '', dress: '', note: '' }),
    record('l1', 'list', { name: 'Koffer', order: 1 }),
    record('li1', 'listItem', { listId: 'l1', title: 'Reisepässe', done: true, order: 1 }),
    record('li2', 'listItem', { listId: 'l1', title: 'Áo dài', done: false, order: 2 }),

    record('gift1', 'gift', { guestId: 'g1', amount: 2_000_000, currency: 'VND', note: 'Umschlag' }),
    record('gift2', 'gift', { guestId: 'g2', amount: 10_000, currency: 'EUR', note: '' }),

    record('tb1', 'table', { name: 'Tisch Eins', seats: 10, order: 1 }),
    record('tb2', 'table', { name: 'Bàn Hai', seats: 4, order: 2 }),
    record('seat:g1', 'seat', { guestId: 'g1', tableId: 'tb1' }),
    record('seat:g2', 'seat', { guestId: 'g2', tableId: 'tb2' }),
    record('seat:g5', 'seat', { guestId: 'g5', tableId: 'tb2' }),
  ];
}

/** Meta-Werte zum Datenbestand: Sprache, gemerkter Tageskurs, Vorlage entschieden. */
export function datasetMeta(locale: 'de' | 'vi'): Record<string, unknown> {
  return {
    locale,
    onboarded: true,
    rate: { rate: RATE, sourceDate: TODAY, fetchedAt: FIXED_NOW.getTime(), source: 'frankfurter' },
    rateAttemptAt: FIXED_NOW.getTime(),
  };
}
