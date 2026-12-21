// Sprachgerüst: typisierte Sprachdateien, Umschaltung ohne Neuladen.

import { de, type Dict } from './de';
import { vi } from './vi';

export type Locale = 'de' | 'vi';
export const LOCALES: readonly Locale[] = ['de', 'vi'];

export const dictionaries: Record<Locale, Dict> = { de, vi };

/** BCP-47-Kennung für Intl. */
export const INTL_LOCALE: Record<Locale, string> = { de: 'de-DE', vi: 'vi-VN' };

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

/** Alle Schlüssel der Sprachdateien in Punktschreibweise, z. B. `common.save`. */
export type TextKey = Leaves<Dict>;

/** Schlüssel, unter denen die Formen `one` und `other` liegen. */
export type PluralKey = TextKey extends infer K
  ? K extends `${infer Base}.other`
    ? Base
    : never
  : never;

export const i18n = $state({ locale: 'de' as Locale });

/** Nur während `inLocale` gesetzt. */
let forced: Locale | undefined;

/** Die Sprache, in der Texte und Formate gerade entstehen. */
export function currentLocale(): Locale {
  return forced ?? i18n.locale;
}

/**
 * Führt `make` in einer festen Sprache aus, unabhängig von der Oberfläche: Eine Einladungskarte für
 * einen Gast in Vietnam ist vietnamesisch, auch wenn das Gerät deutsch eingestellt ist. Nur synchron.
 */
export function inLocale<T>(locale: Locale, make: () => T): T {
  const before = forced;
  forced = locale;
  try {
    return make();
  } finally {
    forced = before;
  }
}

export function detectLocale(languages: readonly string[] = navigator.languages ?? [navigator.language]): Locale {
  for (const language of languages) {
    if (language.toLowerCase().startsWith('vi')) return 'vi';
    if (language.toLowerCase().startsWith('de')) return 'de';
  }
  return 'de';
}

export function applyLocale(locale: Locale): void {
  i18n.locale = locale;
  if (typeof document !== 'undefined') document.documentElement.lang = locale;
}

function lookup(dict: Dict, key: string): string {
  let node: unknown = dict;
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return key;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : key;
}

/** Text in der aktuellen Sprache; `{name}` wird durch `params.name` ersetzt. */
export function t(key: TextKey, params?: Record<string, string | number>): string {
  const text = lookup(dictionaries[currentLocale()], key);
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

const pluralRules = new Map<Locale, Intl.PluralRules>();

/** Text mit Einzahl/Mehrzahl; `{n}` steht für die Zahl. */
export function tn(key: PluralKey, n: number, params?: Record<string, string | number>): string {
  const locale = currentLocale();
  let rules = pluralRules.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(INTL_LOCALE[locale]);
    pluralRules.set(locale, rules);
  }
  const form = rules.select(n) === 'one' ? 'one' : 'other';
  return t(`${key}.${form}` as TextKey, { n, ...params });
}
