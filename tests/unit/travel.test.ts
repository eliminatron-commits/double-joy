import { describe, expect, it } from 'vitest';
import { dietSummary, travelBoard } from '../../src/lib/model/travel';
import type { GuestRecord } from '../../src/lib/model/types';

function guest(id: string, patch: Partial<GuestRecord> = {}): GuestRecord {
  return {
    id,
    type: 'guest',
    updatedAt: 1,
    deleted: false,
    name: `Gast ${id}`,
    side: 'both',
    household: '',
    status: 'yes',
    companions: 0,
    note: '',
    fromGermany: true,
    ...patch,
  };
}

const guests = [
  guest('a', { arrival: '2028-03-01', departure: '2028-03-10', lodging: 'Hotel Mẫu', companions: 1 }),
  guest('b', { arrival: '2028-03-01', lodging: 'hotel mau ' }),
  guest('c', { departure: '2028-03-05', status: 'open' }),
  guest('d', { arrival: '2028-03-04', departure: '2028-03-05', lodging: 'Gästehaus Muster' }),
  guest('e', { status: 'no', arrival: '2028-03-01', lodging: 'Hotel Mẫu' }),
  guest('f', { fromGermany: false, arrival: '2028-03-01' }),
];

const ids = (list: readonly { id: string }[]) => list.map((g) => g.id);

describe('travelBoard', () => {
  const board = travelBoard(guests, { date: '2028-03-05' }, 'de');

  it('ordnet An- und Abreisen nach Tagen, nur für Reisende', () => {
    expect(board.days.map((d) => d.day)).toEqual(['2028-03-01', '2028-03-04', '2028-03-05', '2028-03-10']);
    const first = board.days[0]!;
    expect(first.arrivals.map((e) => [e.guest.id, e.persons, e.lodging])).toEqual([
      ['a', 2, 'Hotel Mẫu'],
      ['b', 1, 'hotel mau'],
    ]);
    expect(first.arrivingPersons).toBe(3);
    expect(board.days[2]!.departingPersons).toBe(2);
  });

  it('nennt, was noch fehlt', () => {
    expect(ids(board.missing.arrival)).toEqual(['c']);
    expect(ids(board.missing.departure)).toEqual(['b']);
    expect(ids(board.missing.lodging)).toEqual(['c']);
  });

  it('zählt die Personen vor Ort einschließlich An- und Abreisetag', () => {
    expect(board.present('2028-02-28')).toBe(0);
    expect(board.present('2028-03-01')).toBe(3);
    expect(board.present('2028-03-05')).toBe(4);
    expect(board.present('2028-03-10')).toBe(3);
    expect(board.present('2028-03-11')).toBe(1);
    expect(board.atWedding).toBe(4);
    expect(travelBoard(guests, undefined).atWedding).toBeUndefined();
  });

  it('rechnet Nächte nur bei stimmigen Tagen', () => {
    expect(board.stay(guests[0]!)).toBe(9);
    expect(board.stay(guests[1]!)).toBeUndefined();
    expect(board.stay({ arrival: '2028-03-02', departure: '2028-03-02' })).toBe(0);
    expect(board.stay({ arrival: '2028-03-02', departure: '2028-03-01' })).toBeUndefined();
  });

  it('behandelt eine Abreise vor der Ankunft wie eine fehlende', () => {
    const wrong = travelBoard(
      [guest('a', { arrival: '2028-03-05', departure: '2028-03-01', lodging: 'Hotel Mẫu' })],
      { date: '2028-03-05' },
    );
    expect(ids(wrong.missing.departure)).toEqual(['a']);
    expect(wrong.present('2028-03-03')).toBe(0);
    expect(wrong.present('2028-03-05')).toBe(1);
    expect(wrong.atWedding).toBe(1);
    expect(wrong.days.map((d) => [d.day, d.departingPersons])).toEqual([['2028-03-05', 0]]);
    expect([wrong.lodgings[0]!.from, wrong.lodgings[0]!.to]).toEqual(['2028-03-05', undefined]);
  });

  it('nennt für eine Unterkunft keinen rückwärts laufenden Zeitraum', () => {
    const [lodging] = travelBoard(
      [
        guest('a', { arrival: '2028-03-05', lodging: 'Hotel Mẫu' }),
        guest('b', { departure: '2028-03-01', lodging: 'Hotel Mẫu' }),
      ],
      undefined,
    ).lodgings;
    expect([lodging!.from, lodging!.to]).toEqual(['2028-03-05', undefined]);
  });

  it('fasst Unterkünfte trotz anderer Schreibweise zusammen', () => {
    expect(board.lodgings.map((l) => [l.name, ids(l.guests), l.persons, l.from, l.to])).toEqual([
      ['Gästehaus Muster', ['d'], 1, '2028-03-04', '2028-03-05'],
      ['Hotel Mẫu', ['a', 'b'], 3, '2028-03-01', '2028-03-10'],
    ]);
  });
});

describe('dietSummary', () => {
  it('gruppiert gleiche Angaben nicht abgesagter Gäste, häufigste zuerst', () => {
    const list = [
      guest('a', { diet: 'Nussallergie' }),
      guest('b', { diet: 'vegetarisch', companions: 2, dietCount: 3 }),
      guest('c', { diet: ' Vegetarisch', fromGermany: false, status: 'open' }),
      guest('d', { diet: 'vegetarisch', status: 'no' }),
      guest('e', { diet: '  ' }),
      guest('f'),
    ];
    expect(dietSummary(list, 'de').map((g) => [g.label, ids(g.guests), g.persons])).toEqual([
      ['vegetarisch', ['b', 'c'], 4],
      ['Nussallergie', ['a'], 1],
    ]);
  });

  it('zählt je Person: ohne Vermerk eine, sonst höchstens so viele, wie zum Eintrag gehören', () => {
    const persons = (patch: Partial<GuestRecord>) => dietSummary([guest('a', { diet: 'vegan', ...patch })], 'de')[0]!.persons;
    expect(persons({ companions: 3 })).toBe(1);
    expect(persons({ companions: 3, dietCount: 2 })).toBe(2);
    // Nachträglich weniger Begleitung: Der alte Vermerk zählt nicht über den Eintrag hinaus.
    expect(persons({ companions: 1, dietCount: 4 })).toBe(2);
    expect(persons({ companions: 0, dietCount: 4 })).toBe(1);
  });

  it('hält Angaben auseinander, die sich nur im Tonzeichen unterscheiden', () => {
    const list = [
      guest('a', { diet: 'Dị ứng bơ' }),
      guest('b', { diet: 'Dị ứng bò' }),
      guest('c', { diet: 'dị ứng dừa' }),
      guest('d', { diet: 'dị ứng dứa' }),
      guest('e', { diet: 'DỊ ỨNG   BƠ'.normalize('NFD') }),
    ];
    const groups = dietSummary(list, 'vi').map((g) => ids(g.guests).join());
    expect(groups.sort()).toEqual(['a,e', 'b', 'c', 'd']);
  });
});
