// Auswertungen der Dienstleister, die nur dieses Modul braucht: der Weg zur Buchung, die Bereiche,
// das günstigste Angebot und Vorschläge für Vergleichswerte. Reine Funktionen.

import { categoryOf, foldText, inBoth, sortCategories, statusOf } from '../../lib/model/selectors';
import type { CategoryRecord, OfferRecord, VendorRecord, VendorStatus } from '../../lib/model/types';

/** Die Stationen auf dem Weg zur Buchung; „abgesagt“ liegt daneben. */
export const PATH = ['idea', 'requested', 'offer', 'booked'] as const satisfies readonly VendorStatus[];
export type Station = (typeof PATH)[number];

export function pathCounts(
  vendors: readonly VendorRecord[],
  offers: readonly OfferRecord[],
): Record<Station, number> {
  const counts: Record<Station, number> = { idea: 0, requested: 0, offer: 0, booked: 0 };
  for (const vendor of vendors) {
    const status = statusOf(vendor, offers);
    if (status !== 'cancelled') counts[status] += 1;
  }
  return counts;
}

/**
 * Vorlagen-Kategorien, für die ein Paar üblicherweise jemanden bucht. Es fehlen „Reise und Unterkunft“
 * (das buchen Gäste und Paar meist selbst) und „Sonstiges“.
 */
const BOOKABLE: ReadonlySet<string> = new Set([
  'venue',
  'catering',
  'attire',
  'photoVideo',
  'music',
  'decoration',
  'traditions',
  'invitations',
]);

export interface Area {
  category: CategoryRecord;
  /** Jemand in diesem Bereich steht im Rennen (nicht abgesagt). */
  started: boolean;
  booked: boolean;
}

/**
 * Die Bereiche, in denen gebucht wird: vorhandene Vorlagen-Kategorien aus `BOOKABLE` und dazu jede
 * andere Kategorie, sobald dort ein nicht abgesagter Dienstleister steht. Einer eigenen Kategorie ist
 * vorher nicht anzusehen, ob sie einen Dienstleister braucht („Papiere“). „Ohne Kategorie“ ist kein Bereich.
 */
export function bookingAreas(categories: readonly CategoryRecord[], vendors: readonly VendorRecord[]): Area[] {
  return sortCategories(categories)
    .map((category) => {
      const own = vendors.filter((vendor) => vendor.categoryId === category.id && vendor.status !== 'cancelled');
      return { category, started: own.length > 0, booked: own.some((vendor) => vendor.status === 'booked') };
    })
    .filter((area) => area.started || BOOKABLE.has(area.category.tpl ?? ''));
}

export type Standing = { kind: 'booked' | 'requested' | 'idea' } | { kind: 'offers'; count: number };

/** Der Stand eines Bereichs: das Weiteste, was einer seiner Dienstleister erreicht hat. */
export function standing(vendors: readonly VendorRecord[], offers: readonly OfferRecord[]): Standing {
  const active = vendors.filter((vendor) => vendor.status !== 'cancelled');
  if (active.some((vendor) => vendor.status === 'booked')) return { kind: 'booked' };
  // Wer auf „Angebot“ steht, hat eines, auch wenn es hier noch nicht eingetragen ist.
  const count = active.reduce(
    (sum, vendor) =>
      sum + Math.max(offers.filter((offer) => offer.vendorId === vendor.id).length, vendor.status === 'offer' ? 1 : 0),
    0,
  );
  if (count > 0) return { kind: 'offers', count };
  return { kind: active.some((vendor) => vendor.status === 'requested') ? 'requested' : 'idea' };
}

/** Ein Vergleich lohnt ab zwei Dienstleistern mit Angebot. */
export function comparable(vendors: readonly VendorRecord[], offers: readonly OfferRecord[]): boolean {
  return vendors.filter((vendor) => offers.some((offer) => offer.vendorId === vendor.id)).length >= 2;
}

/**
 * Die günstigsten Angebote (bei gleichem Preis mehrere). Leer, wenn sich die Preise nicht vergleichen
 * lassen: verschiedene Währungen ohne Kurs.
 */
export function cheapest(offers: readonly OfferRecord[], rate: number | undefined): OfferRecord[] {
  const oneCurrency = offers.every((offer) => offer.currency === offers[0]!.currency);
  // Verglichen wird in Đồng, der feineren Einheit; in einer einzigen Währung ganz ohne Umrechnung.
  const prices = offers.map((offer) => (oneCurrency ? offer.price : inBoth(offer.price, offer.currency, rate)?.VND));
  if (prices.includes(undefined)) return [];
  const lowest = Math.min(...(prices as number[]));
  return offers.filter((_, index) => prices[index] === lowest);
}

/** Vorschläge für Vergleichswerte je Vorlagen-Kategorie; die Texte stehen unter `vendors.suggest`. */
const SUGGESTIONS = {
  venue: ['perTable', 'minGuests', 'capacity', 'hours', 'included'],
  catering: ['perTable', 'minGuests', 'courses', 'drinks', 'included'],
  attire: ['fittings', 'rental', 'included', 'delivery'],
  photoVideo: ['hours', 'pictures', 'team', 'delivery', 'included'],
  music: ['hours', 'team', 'equipment', 'included'],
  decoration: ['flowers', 'setup', 'included'],
  traditions: ['trays', 'team', 'hours', 'included'],
  invitations: ['pieces', 'delivery', 'included'],
} as const;
const GENERAL = ['included', 'hours', 'deposit'] as const;

export type SuggestionKey = (typeof SUGGESTIONS)[keyof typeof SUGGESTIONS][number] | (typeof GENERAL)[number];

/**
 * Bezeichnungen, die das Formular anbietet: zuerst die schon in der Kategorie benutzten – nur gleich
 * Benanntes steht im Vergleich in einer Zeile –, dann die Vorschläge. Ein Vorschlag entfällt, wenn er
 * in irgendeiner Sprache schon dasteht: Die beiden Telefone können verschieden eingestellt sein.
 * `wordings` liefert den Text in der eigenen Sprache zuerst.
 */
export function offerSuggestions(
  category: CategoryRecord | undefined,
  known: readonly string[],
  used: readonly string[],
  wordings: (key: SuggestionKey) => string[],
): string[] {
  const taken = new Set(used.map(foldText));
  const mine = known.filter((label) => !taken.has(foldText(label)));
  for (const label of known) taken.add(foldText(label));
  const keys: readonly SuggestionKey[] = SUGGESTIONS[category?.tpl as keyof typeof SUGGESTIONS] ?? GENERAL;
  const fresh = keys.map(wordings).filter((texts) => !texts.some((text) => taken.has(foldText(text))));
  return [...mine, ...fresh.map((texts) => texts[0]!)];
}

/** Alle Angebote einer Kategorie; „ohne Kategorie“ zählt wie in der Liste als eigene Gruppe. */
export function offersInCategory(
  categoryId: string | undefined,
  offers: readonly OfferRecord[],
  vendors: readonly VendorRecord[],
  categories: readonly CategoryRecord[],
): OfferRecord[] {
  const own = categoryOf(categoryId, categories)?.id;
  const ids = new Set(
    vendors.filter((vendor) => categoryOf(vendor.categoryId, categories)?.id === own).map((vendor) => vendor.id),
  );
  return offers.filter((offer) => ids.has(offer.vendorId));
}
