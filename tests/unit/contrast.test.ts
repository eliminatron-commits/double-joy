// WCAG-Kontrast der Farb-Tokens: normaler Text mindestens 4,5:1, große Schrift und Bedienelemente 3:1.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEMPLATE_CATEGORIES } from '../../src/lib/template/template';

const SRC = join(import.meta.dirname, '../../src');
const css = readFileSync(join(SRC, 'app.css'), 'utf8');

/** Alle Komponenten mit ihrem Quelltext. */
const components = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.svelte'))
  .map((file) => ({ file, source: readFileSync(join(SRC, file), 'utf8') }));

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

  it('Marken: Text auf der eigenen Tönung', () => {
    expect(contrast(token('c-ok'), token('c-ok-soft'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('c-danger'), token('c-danger-soft'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('c-warn'), token('c-warn-soft'))).toBeGreaterThanOrEqual(4.5);
  });

  it('weiße Schrift auf dem Akzent', () => {
    expect(contrast(token('c-on-accent'), token('c-accent'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('c-on-accent'), token('c-accent-strong'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('c-on-accent'), token('c-text-muted'))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Schrift auf Lack erreicht AA', () => {
  // Der Lack trägt Köpfe, Hero-Flächen und die Lackbahnen; --c-gilt ist die einzige goldene Schriftfarbe.
  for (const ground of ['c-lack', 'c-lack-deep']) {
    for (const text of ['c-on-lack', 'c-on-lack-muted', 'c-gilt']) {
      it(`--${text} auf --${ground}`, () => {
        expect(contrast(token(text), token(ground))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe('Kategorien', () => {
  const names = [...css.matchAll(/--(k-\w+):/g)].map((match) => match[1]!);

  it('jede Kategorie der Vorlage hat eine eigene Farbe', () => {
    expect(names.sort()).toEqual(TEMPLATE_CATEGORIES.map((entry) => `k-${entry.key}`).sort());
    expect(new Set(names.map(token)).size).toBe(names.length);
  });

  it('Symbol und Schrift in der Kategoriefarbe sind auf hellem Grund lesbar', () => {
    for (const name of names) {
      expect(contrast(token(name), token('c-surface')), name).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(name), token('c-bg')), name).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('Gold bleibt Flächen und Linien vorbehalten', () => {
  it('würde als Text auf hellem Grund AA verfehlen (deshalb kein Gold-Text)', () => {
    expect(contrast(token('c-gold'), token('c-bg'))).toBeLessThan(4.5);
  });

  it('wird weder im Grundlayout noch in einer Komponente als Textfarbe verwendet', () => {
    const asText = /(^|[^-])color:\s*var\(--c-gold(-soft)?\)/;
    expect(asText.test('  color: var(--c-gold);')).toBe(true);
    expect(asText.test('  border-color: var(--c-gold);')).toBe(false);
    expect(asText.test(css)).toBe(false);
    expect(components.filter(({ source }) => asText.test(source)).map(({ file }) => file)).toEqual([]);
  });
});

describe('Farben stehen nur in den Tokens', () => {
  const literal = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\(/;

  it('die Suche erkennt Farbangaben', () => {
    expect(literal.test('background: #fff;')).toBe(true);
    expect(literal.test('background: rgb(58 26 20 / 40%);')).toBe(true);
    expect(literal.test('background: var(--c-surface);')).toBe(false);
  });

  it('keine Komponente nennt eine Farbe direkt', () => {
    expect(components.length).toBeGreaterThan(50);
    expect(components.filter(({ source }) => literal.test(source)).map(({ file }) => file)).toEqual([]);
  });
});
