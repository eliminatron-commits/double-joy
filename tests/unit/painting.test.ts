import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boatProgress, lanternSpots } from '../../src/screens/overview/painting';

const source = readFileSync(join(import.meta.dirname, '../../src/screens/overview/Painting.svelte'), 'utf8');

/** Eine Zahl aus einer Stilregel des Lackbilds. */
function style(selector: string, pattern: RegExp): number {
  const start = source.indexOf(`\n  ${selector} {`);
  const value = pattern.exec(source.slice(start, source.indexOf('}', start)))?.[1];
  if (start < 0 || value === undefined) throw new Error(`${selector}: ${pattern} fehlt`);
  return Number(value);
}

// Maße der Bildebenen in Bildpunkten: Dschunke 452 × 400, Rumpf bis Zeile 353; Laterne 120 × 150.
const KEEL = 353 / 400;

describe('Lackbild: Boote', () => {
  it('kommen mit jedem Tag näher, liegen ohne Datum am Rand und bleiben nach der Hochzeit beieinander', () => {
    expect(boatProgress(undefined)).toBe(0);
    expect(boatProgress(2000)).toBe(0);
    for (let days = 500; days > 0; days--) expect(boatProgress(days - 1)).toBeGreaterThan(boatProgress(days));
    expect(boatProgress(0)).toBe(1);
    expect(boatProgress(-30)).toBe(1);
  });
});

describe('Lackbild: Spiegelung', () => {
  it('setzt den gespiegelten Kiel an die Unterkante des Rumpfs, damit kein Boot schwebt', () => {
    const top = style('.boat .mirror', /top: ([\d.]+)%/) / 100;
    const scale = style('.boat .mirror', /scaleY\((-[\d.]+)\)/);
    // Um die Mitte gespiegelt und um `top` versetzt; alles in Anteilen der Bildhöhe des Boots.
    expect(top + 0.5 + scale * (KEEL - 0.5)).toBeCloseTo(KEEL, 2);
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

  it('lässt alle unterhalb der Bootsrümpfe schwimmen, damit man sie nachzählen kann', () => {
    const hull = style('.lane', /top: ([\d.]+)cqw/) + style('.lane', /width: ([\d.]+)cqw/) * (353 / 452);
    for (const { y, size } of flat(48)) {
      // Oberkante der Laterne (52 % ihrer Höhe über dem Ankerpunkt); höchstens die Spitze berührt den Rumpf.
      expect(y - 0.52 * size * (150 / 120)).toBeGreaterThan(hull - 0.5);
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
