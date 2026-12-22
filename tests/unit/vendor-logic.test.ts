import { describe, expect, it } from 'vitest';
import type { CategoryRecord, Currency, OfferRecord, VendorRecord, VendorStatus } from '../../src/lib/model/types';
import {
  bookingAreas,
  cheapest,
  comparable,
  listPrice,
  offersInCategory,
  offerSuggestions,
  pathCounts,
  type SuggestionKey,
} from '../../src/screens/vendors/vendor-logic';
import { formatMoney } from '../../src/lib/i18n/format';
import { headcount } from '../../src/lib/model/headcount';
import { areaStanding, statusOf } from '../../src/lib/model/selectors';

const base = { updatedAt: 1, deleted: false };
/** Ohne Gäste und Schätzung; für Gesamtpreise braucht es keine Zahl. */
const NOBODY = headcount([]);
const expecting = (total: number) => headcount([], { total });

function category(id: string, order: number, tpl?: string): CategoryRecord {
  return { ...base, type: 'category', id, name: tpl ? '' : id, order, ...(tpl && { tpl }) };
}

function vendor(id: string, status: VendorStatus, categoryId?: string): VendorRecord {
  return { ...base, type: 'vendor', id, name: id, status, categoryId, phone: '', zalo: '', email: '', address: '', notes: '' };
}

function offer(id: string, vendorId: string, price = 1000, currency: Currency = 'EUR'): OfferRecord {
  return { ...base, type: 'offer', id, vendorId, title: id, price, currency, values: [], note: '' };
}

describe('Weg zur Buchung', () => {
  it('zählt je Station und lässt Abgesagte weg', () => {
    const vendors = [vendor('a', 'idea'), vendor('b', 'idea'), vendor('c', 'booked'), vendor('d', 'cancelled')];
    expect(pathCounts(vendors, [])).toEqual({ idea: 2, requested: 0, offer: 0, booked: 1 });
  });

  it('leitet „Angebot“ aus einem eingetragenen Angebot ab: nur „Idee“ und „Angefragt“ rücken vor', () => {
    const statuses = ['idea', 'requested', 'offer', 'booked', 'cancelled'] as const;
    const vendors = statuses.map((status) => vendor(status, status));
    const offers = statuses.map((status) => offer(`o-${status}`, status));
    expect(vendors.map((entry) => statusOf(entry, offers))).toEqual(['offer', 'offer', 'offer', 'booked', 'cancelled']);
    // Ein fremdes Angebot zählt nicht; ohne Angebot gilt, was gespeichert ist.
    expect(vendors.map((entry) => statusOf(entry, [offer('fremd', 'x')]))).toEqual([...statuses]);
    expect(pathCounts(vendors, offers)).toEqual({ idea: 0, requested: 0, offer: 3, booked: 1 });
  });
});

describe('Bereiche', () => {
  const venue = category('venue', 1, 'venue');
  const music = category('music', 2, 'music');
  const travel = category('travel', 3, 'travel');
  const other = category('other', 4, 'other');
  const own = category('Eigene Kategorie', 5);
  const all = [own, other, travel, music, venue];

  it('sind die Vorlagen-Kategorien, für die man jemanden bucht, in ihrer Reihenfolge', () => {
    expect(bookingAreas(all, []).map((area) => area.category.id)).toEqual(['venue', 'music']);
  });

  it('kommen dazu, sobald dort ein nicht abgesagter Dienstleister steht', () => {
    const areas = bookingAreas(all, [
      vendor('a', 'idea', own.id),
      vendor('b', 'booked', travel.id),
      vendor('c', 'cancelled', other.id),
      vendor('d', 'booked'),
    ]);
    expect(areas).toEqual([
      { category: venue, started: false, booked: false },
      { category: music, started: false, booked: false },
      { category: travel, started: true, booked: true },
      { category: own, started: true, booked: false },
    ]);
  });

  it('gelten nur mit einem Abgesagten als noch offen, und zwei Gebuchte zählen einmal', () => {
    const areas = bookingAreas([venue, music], [
      vendor('a', 'cancelled', venue.id),
      vendor('b', 'booked', music.id),
      vendor('c', 'booked', music.id),
    ]);
    expect(areas.map((area) => [area.started, area.booked])).toEqual([
      [false, false],
      [true, true],
    ]);
  });
});

describe('Stand eines Bereichs', () => {
  it('nennt das Weiteste, was erreicht ist', () => {
    const offers = [offer('o1', 'a'), offer('o2', 'a'), offer('o3', 'gone')];
    expect(areaStanding([vendor('b', 'idea')], offers)).toEqual({ kind: 'idea' });
    expect(areaStanding([vendor('b', 'idea'), vendor('c', 'requested')], offers)).toEqual({ kind: 'requested' });
    expect(areaStanding([vendor('a', 'requested'), vendor('b', 'idea')], offers)).toEqual({ kind: 'offers', count: 2 });
    expect(areaStanding([vendor('a', 'offer'), vendor('b', 'booked')], offers)).toEqual({ kind: 'booked' });
  });

  it('zählt den Status „Angebot“ auch ohne eingetragenes Angebot, Abgesagte nicht', () => {
    const vendors = [vendor('a', 'cancelled'), vendor('b', 'offer')];
    expect(areaStanding(vendors, [offer('o1', 'a')])).toEqual({ kind: 'offers', count: 1 });
  });

  it('ist erst mit Angeboten von zwei Dienstleistern vergleichbar', () => {
    const vendors = [vendor('a', 'offer'), vendor('b', 'offer')];
    expect(comparable(vendors, [offer('o1', 'a'), offer('o2', 'a')])).toBe(false);
    expect(comparable(vendors, [offer('o1', 'a'), offer('o2', 'b')])).toBe(true);
  });
});

describe('Günstigstes Angebot', () => {
  const ids = (offers: OfferRecord[]) => offers.map((entry) => entry.id);

  it('vergleicht über die Währungen hinweg zum Kurs', () => {
    // 2.000 € sind bei 25.000 genau 50.000.000 ₫.
    const offers = [offer('eur', 'a', 200_000), offer('vnd', 'b', 49_999_999, 'VND')];
    expect(ids(cheapest(offers, NOBODY, 25_000))).toEqual(['vnd']);
    expect(ids(cheapest([offers[0]!, offer('same', 'b', 50_000_000, 'VND')], NOBODY, 25_000))).toEqual(['eur', 'same']);
  });

  it('braucht in einer einzigen Währung keinen Kurs, bei gemischten schon', () => {
    expect(ids(cheapest([offer('x', 'a', 300), offer('y', 'b', 200)], NOBODY, undefined))).toEqual(['y']);
    expect(cheapest([offer('x', 'a', 300), offer('y', 'b', 200, 'VND')], NOBODY, undefined)).toEqual([]);
    expect(cheapest([], NOBODY, 25_000)).toEqual([]);
  });

  const perTable: OfferRecord = { ...offer('tisch', 'a', 4_500_000, 'VND'), per: 'table', service: 5, tax: 10 };
  const flat = offer('pauschal', 'b', 45_000_000, 'VND');

  it('richtet sich nach dem Endpreis für die eigene Gästezahl', () => {
    // 80 Gäste: 8 Tische, 36.000.000 × 1,05 × 1,10 = 41.580.000. 100 Gäste: 10 Tische, 51.975.000.
    expect(ids(cheapest([perTable, flat], expecting(80), undefined))).toEqual(['tisch']);
    expect(ids(cheapest([perTable, flat], expecting(100), undefined))).toEqual(['pauschal']);
  });

  it('rechnet Mindestzahl, einmaligen Betrag und Währung mit ein', () => {
    // 10 Gäste wären 1 Tisch; berechnet werden 8, dazu 4.000.000: (36 + 4) Millionen × 1,155 = 46.200.000.
    const least = { ...perTable, min: 8, extra: 4_000_000 };
    expect(ids(cheapest([least, flat], expecting(10), undefined))).toEqual(['pauschal']);
    // 1.800 € sind bei 25.000 genau 45.000.000 ₫, 60 × 30 € ebenso.
    const perPerson: OfferRecord = { ...offer('kopf', 'c', 3_000, 'EUR'), per: 'person' };
    expect(ids(cheapest([perPerson, flat], expecting(60), 25_000))).toEqual(['kopf', 'pauschal']);
    expect(ids(cheapest([perPerson, flat], expecting(61), 25_000))).toEqual(['pauschal']);
  });

  it('nennt keinen, solange ein Preis je Tisch ohne Gästezahl ist; mit Mindestzahl geht es', () => {
    expect(cheapest([perTable, flat], NOBODY, 25_000)).toEqual([]);
    expect(cheapest([perTable], NOBODY, 25_000)).toEqual([]);
    expect(ids(cheapest([{ ...perTable, min: 1 }, flat], NOBODY, undefined))).toEqual(['tisch']);
  });
});

describe('Genannter Preis als Text', () => {
  const vnd = (amount: number) => formatMoney(amount, 'VND');

  it('steht allein, solange er schon der Endpreis ist', () => {
    expect(listPrice(offer('a', 'x', 4_500_000, 'VND'))).toBe(vnd(4_500_000));
  });

  it('nennt die Bezugsgröße und alles, was dazukommt', () => {
    const full: OfferRecord = {
      ...offer('a', 'x', 4_500_000, 'VND'),
      per: 'table',
      min: 8,
      extra: 2_000_000,
      service: 5,
      tax: 8.5,
    };
    expect(listPrice(full)).toBe(`${vnd(4_500_000)} je Tisch + ${vnd(2_000_000)} + 5\u00a0% Service + 8,5\u00a0% Steuer, mindestens 8 Tische`);
    expect(listPrice({ ...offer('b', 'x', 1_850, 'EUR'), per: 'person' })).toBe(`${formatMoney(1_850, 'EUR')} je Person`);
  });
});

describe('Vorschläge für Vergleichswerte', () => {
  const wordings = (key: SuggestionKey) => [`de ${key}`, `vi ${key}`];

  it('richten sich nach der Kategorie; ohne Vorlage gibt es allgemeine', () => {
    expect(offerSuggestions(category('c', 1, 'traditions'), [], [], wordings)).toContain('de trays');
    expect(offerSuggestions(category('c', 1), [], [], wordings)).toEqual(['de included', 'de hours', 'de deposit']);
    expect(offerSuggestions(undefined, [], [], wordings)).toEqual(['de included', 'de hours', 'de deposit']);
  });

  it('nennen bei Saal und Essen weder den Preis je Tisch noch die Mindestzahl, die eigene Felder haben', () => {
    expect(offerSuggestions(category('c', 1, 'venue'), [], [], wordings)).toEqual(['de capacity', 'de hours', 'de included']);
    expect(offerSuggestions(category('c', 1, 'catering'), [], [], wordings)).toEqual(['de courses', 'de drinks', 'de included']);
  });

  it('stellen schon benutzte Bezeichnungen voran und bieten nichts doppelt an, auch nicht in der anderen Sprache', () => {
    const labels = offerSuggestions(undefined, ['Parkplätze', 'VI hours', 'Bühne'], ['buhne', 'de deposit'], wordings);
    expect(labels).toEqual(['Parkplätze', 'VI hours', 'de included']);
  });

  it('beziehen sich auf Angebote derselben Kategorie; eine gelöschte Kategorie gilt als keine', () => {
    const categories = [category('c1', 1)];
    const vendors = [vendor('a', 'idea', 'c1'), vendor('b', 'idea', 'gelöscht'), vendor('c', 'idea')];
    const offers = [offer('o1', 'a'), offer('o2', 'b'), offer('o3', 'c'), offer('o4', 'fremd')];
    expect(offersInCategory('c1', offers, vendors, categories).map((entry) => entry.id)).toEqual(['o1']);
    expect(offersInCategory(undefined, offers, vendors, categories).map((entry) => entry.id)).toEqual(['o2', 'o3']);
  });
});
