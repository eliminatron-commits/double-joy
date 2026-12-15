import { describe, expect, it } from 'vitest';
import { CHIP_GAP, chipPosition, EDGE_PX, edgeScrollStep, MAX_EDGE_STEP } from '../../src/lib/seating/drag';

describe('Randscrollen beim Ziehen', () => {
  const top = 100;
  const bottom = 900;

  it('scrollt nur in den Randzonen, nach oben negativ und nach unten positiv', () => {
    expect(edgeScrollStep(500, top, bottom)).toBe(0);
    expect(edgeScrollStep(top + EDGE_PX, top, bottom)).toBe(0);
    expect(edgeScrollStep(bottom - EDGE_PX, top, bottom)).toBe(0);
    expect(edgeScrollStep(top + EDGE_PX - 1, top, bottom)).toBeLessThan(0);
    expect(edgeScrollStep(bottom - EDGE_PX + 1, top, bottom)).toBeGreaterThan(0);
  });

  it('wird zum Rand hin schneller und bleibt begrenzt, auch außerhalb des Bereichs', () => {
    const near = edgeScrollStep(top + EDGE_PX - 4, top, bottom);
    const nearer = edgeScrollStep(top + 4, top, bottom);
    expect(Math.abs(nearer)).toBeGreaterThan(Math.abs(near));
    expect(edgeScrollStep(top - 500, top, bottom)).toBe(-MAX_EDGE_STEP);
    expect(edgeScrollStep(bottom + 500, top, bottom)).toBe(MAX_EDGE_STEP);
  });

  it('scrollt nicht, wenn der Bereich kleiner als beide Randzonen ist', () => {
    expect(edgeScrollStep(top + 1, top, top + EDGE_PX * 2)).toBe(0);
  });
});

describe('Lage des Namens-Chips', () => {
  it('steht mittig über dem Finger', () => {
    expect(chipPosition(220, 500, 100, 40, 440)).toEqual({ left: 170, top: 500 - CHIP_GAP - 40 });
  });

  it('bleibt seitlich im Bildschirm', () => {
    expect(chipPosition(10, 500, 100, 40, 440).left).toBe(8);
    expect(chipPosition(435, 500, 100, 40, 440).left).toBe(440 - 100 - 8);
  });

  it('rutscht unter den Finger, wenn oben kein Platz ist', () => {
    expect(chipPosition(220, 30, 100, 40, 440).top).toBe(30 + CHIP_GAP);
  });
});
