import { describe, expect, it } from 'vitest';
import { moveCategory } from '../../src/screens/settings/category-order';

const row = (id: string, order: number) => ({ id, order });

/** Wendet die Änderungen an und sortiert wie `sortCategories`. */
function after(list: { id: string; order: number }[], id: string, step: -1 | 1): string[] {
  const patches = new Map(moveCategory(list, id, step).map((entry) => [entry.id, entry.order]));
  return list
    .map((entry) => row(entry.id, patches.get(entry.id) ?? entry.order))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((entry) => entry.id);
}

describe('Reihenfolge der Kategorien', () => {
  const list = [row('a', 1), row('b', 4), row('c', 9)];

  it('tauscht nur die Werte der beiden Nachbarn', () => {
    expect(moveCategory(list, 'c', -1)).toEqual([row('c', 4), row('b', 9)]);
    expect(moveCategory(list, 'a', 1)).toEqual([row('b', 1), row('a', 4)]);
  });

  it('ändert am Rand und bei unbekannter Kennung nichts', () => {
    expect(moveCategory(list, 'a', -1)).toEqual([]);
    expect(moveCategory(list, 'c', 1)).toEqual([]);
    expect(moveCategory(list, 'x', 1)).toEqual([]);
  });

  it('verschiebt auch bei gleichen Werten um genau eine Stelle', () => {
    const equal = [row('a', 2), row('b', 2), row('c', 2), row('d', 3)];
    expect(after(equal, 'c', -1)).toEqual(['a', 'c', 'b', 'd']);
    expect(after(equal, 'a', 1)).toEqual(['b', 'a', 'c', 'd']);
  });
});
