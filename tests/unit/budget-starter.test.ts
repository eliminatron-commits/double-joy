import { afterEach, describe, expect, it } from 'vitest';
import { formatWholeMoney } from '../../src/lib/i18n/format';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { templateCategoryId } from '../../src/lib/model/ids';
import type { CategoryRecord, Currency } from '../../src/lib/model/types';
import { TEMPLATE_CATEGORIES } from '../../src/lib/template/template';
import {
  splitPlan,
  STARTER_AMOUNTS,
  STARTER_SHARES,
  starterCategories,
  starterPercents,
} from '../../src/screens/budget/starter';

const never = () => false;
const all = starterCategories([], never);
const pick = (...keys: string[]) => all.filter((category) => keys.includes(category.tpl!));
const without = (...keys: string[]) => all.filter((category) => !keys.includes(category.tpl!));
const own = (id: string, order: number, data: Partial<CategoryRecord> = {}): CategoryRecord => ({
  id, type: 'category', updatedAt: 5, deleted: false, name: `Eigene ${id}`, order, ...data,
});
const sum = (numbers: Iterable<number>) => [...numbers].reduce((total, value) => total + value, 0);
const byKey = (amount: number, currency: Currency, categories = all): Record<string, number> =>
  Object.fromEntries(
    splitPlan(amount, currency, categories).map((part) => [categories.find((entry) => entry.id === part.categoryId)!.tpl, part.plan]),
  );

afterEach(() => applyLocale('de'));

describe('Kategorien mit Vorschlag', () => {
  it('haben für jede Kategorie der Vorlage einen Anteil, zusammen 100 Prozent', () => {
    expect(Object.keys(STARTER_SHARES).sort()).toEqual(TEMPLATE_CATEGORIES.map(({ key }) => key).sort());
    expect(sum(Object.values(STARTER_SHARES))).toBe(100);
  });

  it('sind ohne Vorlagen-Kategorien die der Vorlage, hinter den eigenen und mit deren Kennungen', () => {
    const offered = starterCategories([own('c1', 4)], never);
    expect(offered.map((category) => category.id)).toEqual(TEMPLATE_CATEGORIES.map(({ key }) => templateCategoryId(key)));
    expect(offered.map((category) => category.order)).toEqual(TEMPLATE_CATEGORIES.map(({ order }) => order + 4));
  });

  it('sind die vorhandenen, dazu an ihrem Platz jede der Vorlage, die es noch nie gab; eigene fehlen', () => {
    const [first, second, ...rest] = TEMPLATE_CATEGORIES;
    const present = own('eins', first!.order + 4, { tpl: first!.key, name: 'Umbenannt' });
    const offered = starterCategories([own('c1', 4), present], (id) => id === templateCategoryId(second!.key));
    expect(offered[0]).toEqual(present);
    expect(offered.slice(1).map(({ id, order }) => ({ id, order }))).toEqual(
      rest.map(({ key, order }) => ({ id: templateCategoryId(key), order: order + 4 })),
    );
  });

  it('sind bei geladener Vorlage genau deren Kategorien, in der Reihenfolge des Paars', () => {
    const loaded = TEMPLATE_CATEGORIES.map(({ key }, index) => own(templateCategoryId(key), 20 - index, { tpl: key }));
    const reversed = [...loaded].reverse();
    expect(starterCategories(reversed, never)).toEqual(reversed);
  });

  it('lassen gelöschte weg, denn sie kämen beim Anlegen nicht zurück', () => {
    const gone = templateCategoryId('venue');
    const offered = starterCategories([], (id) => id === gone);
    expect(offered).toHaveLength(TEMPLATE_CATEGORIES.length - 1);
    expect(offered.map((category) => category.id)).not.toContain(gone);
  });
});

describe('Anteile', () => {
  it('sind mit allen Kategorien die der Vorgabe', () => {
    const percents = starterPercents(all);
    for (const category of all) expect(percents.get(category.id)).toBe(STARTER_SHARES[category.tpl!]);
  });

  it('verteilen sich beim Weglassen neu auf genau 100 Prozent', () => {
    for (const category of all) expect(sum(starterPercents(without(category.tpl!)).values())).toBe(100);
    expect([...starterPercents(pick('invitations')).values()]).toEqual([100]);
    // Drei gleiche Anteile gehen nicht glatt auf.
    expect(sum(starterPercents(pick('venue', 'attire', 'catering')).values())).toBe(100);
    expect(starterPercents([]).size).toBe(0);
  });
});

describe('Aufteilung der Summe', () => {
  it('trifft bei runden Summen genau die Anteile', () => {
    expect(byKey(10_000_00, 'EUR')).toEqual(Object.fromEntries(Object.entries(STARTER_SHARES).map(([key, share]) => [key, share * 100_00])));
    expect(byKey(300_000_000, 'VND')).toMatchObject({ catering: 105_000_000, venue: 36_000_000, invitations: 6_000_000 });
  });

  it('ergibt immer genau die Summe, ohne leere oder negative Posten', () => {
    const amounts: Record<Currency, number[]> = {
      EUR: [1, 99, 10_00, 30_00, 57_31, 500_00, 4_999_99, 12_345_67, 1_000_000_00],
      VND: [1, 50_000, 700_000, 1_234_567, 99_999_999, 456_789_123, 12_000_000_000],
    };
    const choices = [all, without('venue'), without('catering'), without('catering', 'venue', 'attire'), pick('venue', 'attire'), pick('invitations')];
    for (const currency of ['EUR', 'VND'] as const) {
      for (const amount of [...amounts[currency], ...STARTER_AMOUNTS[currency]]) {
        for (const categories of choices) {
          const plans = splitPlan(amount, currency, categories).map((part) => part.plan);
          expect(sum(plans)).toBe(amount);
          expect(Math.min(...plans)).toBeGreaterThan(0);
        }
      }
    }
  });

  it('rundet alle Posten; das Krumme trägt die größte Kategorie', () => {
    const { catering, ...others } = byKey(12_345_67, 'EUR');
    expect(catering! % 50_00).toBe(12_345_67 % 50_00);
    for (const plan of Object.values(others)) expect(plan % 50_00).toBe(0);
    for (const [key, plan] of Object.entries(byKey(47_300_000, 'VND'))) expect(plan % 100_000, key).toBe(0);
    // Ohne „Essen und Getränke“ ist eine andere die größte.
    expect(byKey(12_345_67, 'EUR', without('catering')).venue! % 50_00).toBe(12_345_67 % 50_00);
  });

  it('bleibt nah an den Anteilen', () => {
    for (const [key, plan] of Object.entries(byKey(23_450_00, 'EUR', without('venue')))) {
      const exact = (23_450_00 * STARTER_SHARES[key]!) / (100 - STARTER_SHARES.venue!);
      expect(Math.abs(plan - exact), key).toBeLessThan(100_00);
    }
  });

  it('gibt eine sehr kleine Summe ganz der größten Kategorie', () => {
    expect(byKey(5_00, 'EUR')).toEqual({ catering: 5_00 });
  });

  it('hält die Reihenfolge der Kategorien und ist ohne Kategorie leer', () => {
    expect(splitPlan(10_000_00, 'EUR', all).map((part) => part.categoryId)).toEqual(all.map((category) => category.id));
    expect(splitPlan(10_000_00, 'EUR', [])).toEqual([]);
  });
});

describe('Runde Beträge als Text', () => {
  const flat = (text: string) => text.replace(/\s/g, ' ');

  it('lassen nur leere Nachkommastellen weg, nie Tausender', () => {
    for (const locale of ['de', 'vi'] as const) {
      applyLocale(locale);
      expect(flat(formatWholeMoney(10_000_00, 'EUR'))).toBe('10.000 €');
      expect(flat(formatWholeMoney(1_000_000_00, 'EUR'))).toBe('1.000.000 €');
      expect(flat(formatWholeMoney(12_345_67, 'EUR'))).toBe('12.345,67 €');
      expect(flat(formatWholeMoney(300_000_000, 'VND'))).toBe('300.000.000 ₫');
    }
  });
});
