import type { BudgetSummary, Totals } from '../../lib/model/selectors';
import type { CategoryRecord } from '../../lib/model/types';
import { categoryColor, categoryIcon } from '../../lib/ui/category-style';
import { starterPercents } from './starter';
import type { TraySlice } from './tray';

/**
 * Fächer des Lacktabletts aus der Budget-Auswertung. Gemischte Währungen lassen sich nur mit Kurs
 * vergleichen; ohne ihn gibt es kein Bild (leere Liste), die Beträge stehen weiter in der Liste.
 */
export function traySlices(summary: BudgetSummary): TraySlice[] {
  const all = [summary.plan, summary.actual];
  const single = all.every((totals) => totals.native.VND === 0)
    ? 'EUR'
    : all.every((totals) => totals.native.EUR === 0)
      ? 'VND'
      : undefined;
  if (!single && all.some((totals) => !totals.total)) return [];
  const value = (totals: Totals) => (single ? totals.native[single] : totals.total!.EUR);
  return summary.groups.map((group) => ({
    key: group.category?.id ?? '',
    color: categoryColor(group.category),
    icon: categoryIcon(group.category),
    plan: value(group.plan),
    paid: value(group.actual),
  }));
}

/** Fächer des Vorschlags, mit dem ein leeres Budget beginnt. */
export function starterSlices(categories: readonly CategoryRecord[]): TraySlice[] {
  const percents = starterPercents(categories);
  return categories.map((category) => ({
    key: category.id,
    color: categoryColor(category),
    icon: categoryIcon(category),
    plan: percents.get(category.id)!,
    paid: 0,
  }));
}
