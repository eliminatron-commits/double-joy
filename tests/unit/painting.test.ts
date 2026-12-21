import { describe, expect, it } from 'vitest';
import { boatProgress, lanternSpots } from '../../src/screens/overview/painting';

describe('Lackbild: Boote', () => {
  it('kommen mit jedem Tag näher, liegen ohne Datum am Rand und bleiben nach der Hochzeit beieinander', () => {
    expect(boatProgress(undefined)).toBe(0);
    expect(boatProgress(2000)).toBe(0);
    for (let days = 500; days > 0; days--) expect(boatProgress(days - 1)).toBeGreaterThan(boatProgress(days));
    expect(boatProgress(0)).toBe(1);
    expect(boatProgress(-30)).toBe(1);
  });
});

describe('Lackbild: Laternen', () => {
  const flat = (count: number) => lanternSpots(count).flat().sort((a, b) => a.id - b.id);

  it('zeichnet je erledigter Aufgabe eine, und die vorhandenen bleiben an ihrem Platz', () => {
    expect(flat(0)).toEqual([]);
    for (let count = 1; count <= 40; count++) {
      const spots = flat(count);
      expect(spots).toHaveLength(count);
      expect(spots.slice(0, -1)).toEqual(flat(count - 1));
    }
  });

  it('hält alle im Bild und auf dem Wasser, auch bei sehr vielen Aufgaben', () => {
    const spots = flat(500);
    expect(spots.length).toBeLessThan(500);
    for (const { x, y, size } of spots) {
      expect(x - size / 2).toBeGreaterThanOrEqual(0);
      expect(x + size / 2).toBeLessThanOrEqual(100);
      // Die Wasserlinie liegt bei 1130 von 1320 Bildeinheiten Breite, der untere Bildrand bei 131,82.
      expect(y).toBeGreaterThan((1130 / 1320) * 100);
      expect(y).toBeLessThan(131.82);
    }
  });
});
