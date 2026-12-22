// Aus einer Gesamtsumme wird ein erster Plan: grobe Anteile je Kategorie der Vorlage, runde Beträge,
// deren Summe immer genau die eingegebene ist.

import { templateCategoryId } from '../../lib/model/ids';
import type { CategoryRecord, Currency } from '../../lib/model/types';
import { TEMPLATE_CATEGORIES, templateOrderBase } from '../../lib/template/template';

/** Anteile je Vorlagen-Schlüssel in Prozent. */
export const STARTER_SHARES: Readonly<Record<string, number>> = {
  catering: 35,
  venue: 12,
  attire: 12,
  photoVideo: 10,
  decoration: 8,
  travel: 8,
  music: 5,
  traditions: 5,
  other: 3,
  invitations: 2,
};

/** Übliche Größenordnungen je Währung, in kleinster Einheit. */
export const STARTER_AMOUNTS: Readonly<Record<Currency, readonly number[]>> = {
  EUR: [10_000_00, 20_000_00, 30_000_00],
  VND: [300_000_000, 500_000_000, 800_000_000],
};

/** Große Summen in gröberen Schritten: 1.200 € liest sich als Schätzung, 1.170 € als Preis. */
const STEPS: Readonly<Record<Currency, { fine: number; coarse: number; coarseFrom: number }>> = {
  EUR: { fine: 10_00, coarse: 50_00, coarseFrom: 5_000_00 },
  VND: { fine: 100_000, coarse: 500_000, coarseFrom: 100_000_000 },
};

const shareOf = (category: CategoryRecord): number => STARTER_SHARES[category.tpl ?? ''] ?? 0;

/**
 * Kategorien mit Vorschlag: die vorhandenen der Vorlage und dazu jede, die es noch nie gab, mit der Kennung,
 * die sie beim Anlegen bekommt. Gelöschte fehlen, denn sie kämen beim Übernehmen nicht zurück.
 */
export function starterCategories(
  categories: readonly CategoryRecord[],
  isDeleted: (id: string) => boolean,
): CategoryRecord[] {
  const existing = categories.filter((category) => shareOf(category) > 0);
  const base = templateOrderBase(categories);
  const missing = TEMPLATE_CATEGORIES.filter(({ key }) => !existing.some((category) => category.tpl === key))
    .map(
      ({ key, order }): CategoryRecord => ({
        id: templateCategoryId(key),
        type: 'category',
        updatedAt: 1,
        deleted: false,
        name: '',
        tpl: key,
        order: base + order,
      }),
    )
    .filter((category) => !isDeleted(category.id));
  return [...existing, ...missing].sort((a, b) => a.order - b.order);
}

/** Verteilt `total` ganze Einheiten nach Gewicht; was beim Abrunden übrig bleibt, geht an die größten Reste. */
function apportion(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((all, weight) => all + weight, 0);
  const parts = weights.map((weight) => Math.floor((total * weight) / sum));
  const left = total - parts.reduce((all, part) => all + part, 0);
  const lack = (index: number): number => (total * weights[index]!) % sum;
  const byLack = weights.map((_, index) => index).sort((a, b) => lack(b) - lack(a) || weights[b]! - weights[a]!);
  for (const index of byLack.slice(0, left)) parts[index]! += 1;
  return parts;
}

/** Anteil je Kategorie in ganzen Prozent, zusammen immer 100. */
export function starterPercents(categories: readonly CategoryRecord[]): Map<string, number> {
  const percents = apportion(100, categories.map(shareOf));
  return new Map(categories.map((category, index) => [category.id, percents[index]!]));
}

export interface StarterPart {
  categoryId: string;
  /** In kleinster Einheit, immer größer als 0. */
  plan: number;
}

/** In Vietnam steckt der Saal oft im Tischpreis: Ist eine der beiden Kategorien ausgelassen, deckt die andere sie mit ab. */
const COMBINED = [templateCategoryId('venue'), templateCategoryId('catering')] as const;

/** Die ausgelassene Kategorie, die der Anteil von `categoryId` mit abdeckt. */
export function includedCategory(categoryId: string, parts: readonly StarterPart[]): string | undefined {
  const [venue, catering] = COMBINED;
  const partner = categoryId === venue ? catering : categoryId === catering ? venue : undefined;
  return parts.some((part) => part.categoryId === partner) ? undefined : partner;
}

/** Teilt die Summe in runde Beträge. Was sich nicht rund teilen lässt, trägt die größte Kategorie. */
export function splitPlan(amount: number, currency: Currency, categories: readonly CategoryRecord[]): StarterPart[] {
  if (categories.length === 0) return [];
  const { fine, coarse, coarseFrom } = STEPS[currency];
  const step = amount >= coarseFrom ? coarse : fine;
  const weights = categories.map(shareOf);
  const plans = apportion(Math.floor(amount / step), weights).map((units) => units * step);
  plans[weights.indexOf(Math.max(...weights))]! += amount % step;
  return categories
    .map((category, index) => ({ categoryId: category.id, plan: plans[index]! }))
    .filter((part) => part.plan > 0);
}
