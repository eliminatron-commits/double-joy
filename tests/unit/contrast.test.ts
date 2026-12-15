// WCAG-Kontrast der Farb-Tokens: normaler Text mindestens 4,5:1, große Schrift und Bedienelemente 3:1.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '../../src/app.css'), 'utf8');

function token(name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(css);
  if (!match) throw new Error(`Token --${name} fehlt in app.css`);
  return match[1]!;
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

describe('Kontrastrechnung', () => {
  it('stimmt für bekannte Paare', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});

describe('Text auf Grund erreicht AA (4,5:1)', () => {
  const backgrounds = ['c-bg', 'c-surface', 'c-surface-2', 'c-gold-soft'];
  const texts = ['c-text', 'c-text-muted', 'c-accent', 'c-danger', 'c-ok', 'c-warn'];

  for (const background of backgrounds) {
    for (const text of texts) {
      it(`--${text} auf --${background}`, () => {
        expect(contrast(token(text), token(background))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it('weiße Schrift auf dem Akzent', () => {
    expect(contrast(token('c-on-accent'), token('c-accent'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('c-on-accent'), token('c-accent-strong'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('c-on-accent'), token('c-text-muted'))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Gold bleibt Flächen und Linien vorbehalten', () => {
  it('würde als Text auf hellem Grund AA verfehlen (deshalb kein Gold-Text)', () => {
    expect(contrast(token('c-gold'), token('c-bg'))).toBeLessThan(4.5);
  });

  it('wird in keiner Komponente als Textfarbe verwendet', () => {
    const offenders = (css.match(/(^|[^-])color:\s*var\(--c-gold\)/g) ?? []).length;
    expect(offenders).toBe(0);
  });
});
