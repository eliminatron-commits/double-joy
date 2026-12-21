// Farbe und Symbol einer Kategorie. Vorlagen-Kategorien haben feste Paare; eigene Kategorien bekommen
// eines aus derselben Reihe, abgeleitet aus der Kennung – also auf beiden Geräten dasselbe.

import { TEMPLATE_CATEGORIES } from '../template/template';
import type { CategoryRecord } from '../model/types';
import type { IconName } from './Icon.svelte';

const KEYS = TEMPLATE_CATEGORIES.map((category) => category.key);

function keyOf(category: CategoryRecord | undefined): string {
  if (!category) return 'other';
  if (category.tpl && KEYS.includes(category.tpl)) return category.tpl;
  let sum = 0;
  for (const char of category.id) sum = (sum * 31 + char.charCodeAt(0)) >>> 0;
  return KEYS[sum % KEYS.length]!;
}

export function categoryColor(category: CategoryRecord | undefined): string {
  return `var(--k-${keyOf(category)})`;
}

/** Eigene Kategorien tragen das neutrale Symbol: Ein fremdes (etwa die Kamera) wäre eine falsche Aussage. */
export function categoryIcon(category: CategoryRecord | undefined): IconName {
  return category?.tpl && KEYS.includes(category.tpl) ? (category.tpl as IconName) : 'other';
}
