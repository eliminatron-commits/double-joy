import { describe, expect, it } from 'vitest';
import { MAX_LENGTH, type ListItemRecord } from '../../src/lib/model/types';
import { parseLines } from '../../src/screens/lists/lines';
import { moveItem, peersOf } from '../../src/screens/lists/order';
import { MAX_SEGMENTS, ringArcs } from '../../src/screens/lists/ring';

describe('Korb: Ring aus Abschnitten', () => {
  it('hat je Eintrag einen gleich langen Abschnitt mit Lücke, die erledigten zuerst', () => {
    for (const total of [2, 7, MAX_SEGMENTS]) {
      const arcs = ringArcs(2, total);
      expect(arcs).toHaveLength(total);
      expect(arcs.map((arc) => arc.done)).toEqual(arcs.map((_, index) => index < 2));
      arcs.forEach((arc, index) => {
        expect(arc.length).toBeCloseTo(arcs[0]!.length, 10);
        expect(arc.length).toBeGreaterThan(0);
        const next = arcs[index + 1]?.from ?? 1 + arcs[0]!.from;
        expect(next - (arc.from + arc.length)).toBeGreaterThan(0.01);
      });
    }
  });

  it('ist leer ohne Einträge und bei einem einzigen geschlossen', () => {
    expect(ringArcs(0, 0)).toEqual([]);
    expect(ringArcs(1, 1)).toEqual([{ from: 0, length: 1, done: true }]);
  });

  it('wird über der Grenze zu einem geschlossenen Ring mit goldenem Anteil', () => {
    const total = MAX_SEGMENTS + 16;
    expect(ringArcs(0, total)).toEqual([{ from: 0, length: 1, done: false }]);
    expect(ringArcs(10, total)).toEqual([
      { from: 0, length: 1, done: false },
      { from: 0, length: 10 / total, done: true },
    ]);
  });
});

describe('Mehrere Zeilen einfügen', () => {
  it('macht aus jeder Zeile einen Eintrag, ohne Aufzählungszeichen und Leerzeilen', () => {
    expect(parseLines('- Reisepass\r\n• Adapter\n\n  2) Sonnencreme  \n3. Hut\n[ ] Fächer\n☐ Tee\n- [x] Karte\n')).toEqual([
      'Reisepass',
      'Adapter',
      'Sonnencreme',
      'Hut',
      'Fächer',
      'Tee',
      'Karte',
    ]);
  });

  it('lässt Zahlen und Zeichen stehen, die zum Text gehören', () => {
    expect(parseLines('3 Hemden\n1.5 Liter Wasser\n-5 Grad: Mütze\nKaffee – gemahlen')).toEqual([
      '3 Hemden',
      '1.5 Liter Wasser',
      '-5 Grad: Mütze',
      'Kaffee – gemahlen',
    ]);
  });

  it('kürzt auf die Längengrenze und liefert für Leerraum nichts', () => {
    expect(parseLines('x'.repeat(MAX_LENGTH.title + 40))[0]).toHaveLength(MAX_LENGTH.title);
    expect(parseLines(' \n\t\n')).toEqual([]);
  });
});

describe('Umsortieren', () => {
  const item = (id: string, order: number, done = false): ListItemRecord => ({
    id,
    type: 'listItem',
    updatedAt: 1,
    deleted: false,
    listId: 'l1',
    title: id,
    done,
    order,
  });

  /** Reihenfolge nach dem Anwenden der Änderungen. */
  function after(items: ListItemRecord[], id: string, delta: 1 | -1): string {
    const patches = new Map(moveItem(items, id, delta).map((patch) => [patch.id, patch.order]));
    return items
      .map((entry) => ({ ...entry, order: patches.get(entry.id) ?? entry.order }))
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
      .map((entry) => entry.id)
      .join('');
  }

  it('tauscht mit dem Nachbarn und ändert nur diese beiden', () => {
    const items = [item('a', 1), item('b', 2), item('c', 5)];
    expect(moveItem(items, 'b', 1)).toEqual([
      { id: 'c', order: 2 },
      { id: 'b', order: 5 },
    ]);
    expect(after(items, 'b', -1)).toBe('bac');
  });

  it('ändert am Rand und bei unbekannter Kennung nichts', () => {
    const items = [item('a', 1), item('b', 2)];
    expect(moveItem(items, 'a', -1)).toEqual([]);
    expect(moveItem(items, 'b', 1)).toEqual([]);
    expect(moveItem(items, 'x', 1)).toEqual([]);
  });

  it('überspringt Einträge der anderen Gruppe (erledigt oder offen)', () => {
    const items = [item('a', 1), item('b', 2, true), item('c', 3)];
    expect(peersOf(items, 'a').map((entry) => entry.id)).toEqual(['a', 'c']);
    expect(after(items, 'a', 1)).toBe('bca');
    expect(moveItem(items, 'b', 1)).toEqual([]);
  });

  it('wirkt auch bei gleichen Plätzen von zwei Geräten', () => {
    const items = [item('a', 1), item('b', 1), item('c', 1), item('d', 2)];
    expect(after(items, 'a', 1)).toBe('bacd');
    expect(after(items, 'c', -1)).toBe('acbd');
  });
});
