import { describe, expect, it } from 'vitest';
import type { CategoryRecord, Currency, OfferRecord, VendorRecord, VendorStatus } from '../../src/lib/model/types';
import {
  bookingAreas,
  cheapest,
  comparable,
  offersInCategory,
  offerSuggestions,
  pathCounts,
  standing,
  type SuggestionKey,
} from '../../src/screens/vendors/vendor-logic';
import { statusOf } from '../../src/lib/model/selectors';

const base = { updatedAt: 1, deleted: false };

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
    expect(standing([vendor('b', 'idea')], offers)).toEqual({ kind: 'idea' });
    expect(standing([vendor('b', 'idea'), vendor('c', 'requested')], offers)).toEqual({ kind: 'requested' });
    expect(standing([vendor('a', 'requested'), vendor('b', 'idea')], offers)).toEqual({ kind: 'offers', count: 2 });
    expect(standing([vendor('a', 'offer'), vendor('b', 'booked')], offers)).toEqual({ kind: 'booked' });
  });

  it('zählt den Status „Angebot“ auch ohne eingetragenes Angebot, Abgesagte nicht', () => {
    const vendors = [vendor('a', 'cancelled'), vendor('b', 'offer')];
    expect(standing(vendors, [offer('o1', 'a')])).toEqual({ kind: 'offers', count: 1 });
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
    expect(ids(cheapest(offers, 25_000))).toEqual(['vnd']);
    expect(ids(cheapest([offers[0]!, offer('same', 'b', 50_000_000, 'VND')], 25_000))).toEqual(['eur', 'same']);
  });

  it('braucht in einer einzigen Währung keinen Kurs, bei gemischten schon', () => {
    expect(ids(cheapest([offer('x', 'a', 300), offer('y', 'b', 200)], undefined))).toEqual(['y']);
    expect(cheapest([offer('x', 'a', 300), offer('y', 'b', 200, 'VND')], undefined)).toEqual([]);
    expect(cheapest([], 25_000)).toEqual([]);
  });
});

describe('Vorschläge für Vergleichswerte', () => {
  const wordings = (key: SuggestionKey) => [`de ${key}`, `vi ${key}`];

  it('richten sich nach der Kategorie; ohne Vorlage gibt es allgemeine', () => {
    expect(offerSuggestions(category('c', 1, 'traditions'), [], [], wordings)).toContain('de trays');
    expect(offerSuggestions(category('c', 1), [], [], wordings)).toEqual(['de included', 'de hours', 'de deposit']);
    expect(offerSuggestions(undefined, [], [], wordings)).toEqual(['de included', 'de hours', 'de deposit']);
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
