import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fillRadius, INNER, OUTER, signPoint, traySegments, type TraySlice } from '../../src/screens/budget/tray';

const TURN = Math.PI * 2;
const slice = (key: string, plan: number, paid = 0): TraySlice => ({ key, color: 'red', plan, paid });
const width = (segment: { from: number; to: number }) => segment.to - segment.from;

/** Die vier Eckpunkte eines Fachs (außen Anfang und Ende, innen Ende und Anfang) als Winkel und Radius. */
function corners(path: string): { angle: number; radius: number }[] {
  const points = [...path.matchAll(/(?:M|L|A[\d.]+ [\d.]+ 0 [01] [01] )(-?[\d.]+) (-?[\d.]+)/g)];
  return points.map(([, x, y]) => ({
    angle: (Math.atan2(Number(x), -Number(y)) + TURN) % TURN,
    radius: Math.hypot(Number(x), Number(y)),
  }));
}

describe('Fächer des Lacktabletts', () => {
  it('teilen den ganzen Kreis lückenlos im Verhältnis der Planbeträge', () => {
    const segments = traySegments([slice('a', 500), slice('b', 300), slice('c', 200)]);
    expect(segments.map((segment) => width(segment) / TURN)).toEqual([
      expect.closeTo(0.5, 6),
      expect.closeTo(0.3, 6),
      expect.closeTo(0.2, 6),
    ]);
    expect(segments[0]!.from).toBe(0);
    expect(segments[1]!.from).toBeCloseTo(segments[0]!.to, 9);
    expect(segments[2]!.to).toBeCloseTo(TURN, 9);
  });

  it('lassen einen Steg, der innen und außen gleich breit ist', () => {
    const [first] = traySegments([slice('a', 1), slice('b', 1), slice('c', 1)]);
    const [outerStart, outerEnd, innerEnd, innerStart] = corners(first!.well);
    for (const corner of [outerStart!, outerEnd!]) expect(corner.radius).toBeCloseTo(OUTER, 1);
    for (const corner of [innerEnd!, innerStart!]) expect(corner.radius).toBeCloseTo(INNER, 1);
    const outerGap = (outerStart!.angle - first!.from) * OUTER;
    const innerGap = (innerStart!.angle - first!.from) * INNER;
    expect(outerGap).toBeGreaterThan(0.5);
    expect(innerGap).toBeCloseTo(outerGap, 1);
    expect((first!.to - outerEnd!.angle) * OUTER).toBeCloseTo(outerGap, 1);
  });

  it('geben einem einzigen Fach fast den vollen Kreis als großen Bogen', () => {
    const [only, ...rest] = traySegments([slice('a', 100, 50)]);
    expect(rest).toEqual([]);
    expect(width(only!)).toBeLessThan(TURN);
    expect(width(only!)).toBeGreaterThan(TURN * 0.999);
    expect(only!.well).toContain(`A${OUTER} ${OUTER} 0 1 1 `);
    // Anfang und Ende fallen nicht zusammen, sonst zeichnete SVG nichts.
    const [start, end] = corners(only!.well);
    expect(end!.angle - start!.angle).toBeGreaterThan(TURN * 0.98);
  });

  it('bleiben auch bei winzigem Anteil sichtbar, ohne die Summe zu sprengen', () => {
    const segments = traySegments([slice('groß', 1_000_000), slice('a', 1), slice('b', 1), slice('c', 500_000)]);
    const tiny = segments[1]!;
    expect(width(tiny)).toBeCloseTo(width(segments[2]!), 9);
    const [, , innerEnd, innerStart] = corners(tiny.well);
    expect((innerEnd!.angle - innerStart!.angle) * INNER).toBeGreaterThan(1);
    expect(segments.at(-1)!.to).toBeCloseTo(TURN, 9);
    // Die großen Fächer teilen sich den Rest weiter im richtigen Verhältnis.
    expect(width(segments[0]!) / width(segments[3]!)).toBeCloseTo(2, 6);
  });

  it('fehlen ohne Plan und Zahlung; Bezahltes ohne Plan bekommt ein volles Fach', () => {
    expect(traySegments([])).toEqual([]);
    const segments = traySegments([slice('leer', 0), slice('frei', 0, 100), slice('a', 100)]);
    expect(segments.map((segment) => segment.key)).toEqual(['frei', 'a']);
    expect(width(segments[0]!)).toBeCloseTo(width(segments[1]!), 9);
    expect(segments[0]).toMatchObject({ level: OUTER, over: false });
  });
});

describe('Goldfüllung', () => {
  const ring = (radius: number) => radius ** 2 - INNER ** 2;

  it('entspricht in der Fläche dem bezahlten Anteil', () => {
    for (const share of [0.1, 0.25, 0.5, 0.8]) {
      expect(ring(fillRadius(share)) / ring(OUTER)).toBeCloseTo(share, 9);
    }
    const [half] = traySegments([slice('a', 100, 50)]);
    expect(ring(half!.level) / ring(OUTER)).toBeCloseTo(0.5, 9);
  });

  it('beginnt am inneren Rand und endet am äußeren, auch über dem Plan', () => {
    const segments = traySegments([slice('leer', 100), slice('voll', 100, 100), slice('über', 100, 250)]);
    expect(segments.map((segment) => segment.level)).toEqual([INNER, OUTER, OUTER]);
    expect(segments.map((segment) => segment.over)).toEqual([false, false, true]);
    // Wer zu viel zahlt, bekommt kein breiteres Fach: Der Winkel ist der Plan.
    expect(width(segments[2]!)).toBeCloseTo(width(segments[0]!), 9);
  });
});

describe('Zeichen in den Fächern', () => {
  it('sitzen in der Mitte des Fachs nahe dem Außenrand', () => {
    const [first, second] = traySegments([slice('a', 1), slice('b', 1)]);
    for (const segment of [first!, second!]) {
      const at = signPoint(segment)!;
      expect(Math.hypot(at.x, at.y)).toBeCloseTo(83, 6);
      expect((Math.atan2(at.x, -at.y) + TURN) % TURN).toBeCloseTo((segment.from + segment.to) / 2, 6);
    }
  });

  it('fehlen, wo das Fach schmaler ist als das Zeichen', () => {
    const narrow = 22 / 83;
    expect(signPoint({ from: 1, to: 1 + narrow * 0.99 })).toBeUndefined();
    expect(signPoint({ from: 1, to: 1 + narrow * 1.01 })).toBeDefined();
  });

  it('behalten das Zeichen ihrer Kategorie', () => {
    const [segment] = traySegments([{ ...slice('a', 1), icon: 'venue' }]);
    expect(segment!.icon).toBe('venue');
  });
});

// Farben lassen sich in jsdom nicht messen; wie beim Kontrast zählt, welches Token im Quelltext steht.
describe('Farben im Budget', () => {
  const source = (file: string) => readFileSync(join(import.meta.dirname, '../../src/screens/budget', file), 'utf8');
  const rule = (file: string, selector: string) =>
    new RegExp(`\\n  ${selector.replaceAll('.', '\\.')} \\{([^}]*)\\}`).exec(source(file))![1]!;

  it('färben nur das überfällige Kalenderblatt rot', () => {
    expect(rule('DayLeaf.svelte', '.leaf')).toContain('color: var(--c-text);');
    expect(rule('DayLeaf.svelte', '.leaf.late')).toContain('color: var(--c-danger);');
  });

  it('geben dem Währungsschalter auf dem Blattgold einen deckenden Grund', () => {
    expect(rule('BudgetScreen.svelte', '.switch')).toContain('background: var(--c-lack-knob);');
  });
});
