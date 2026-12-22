// Auswertungen der Dienstleister, die nur dieses Modul braucht: der Weg zur Buchung, die Bereiche,
// das günstigste Angebot, der genannte Preis als Text und Vorschläge für Vergleichswerte.

import { formatMoney, formatNumber } from '../../lib/i18n/format';
import { t } from '../../lib/i18n/index.svelte';
import type { Headcount } from '../../lib/model/headcount';
import { categoryOf, foldText, inBoth, offerTotal, sortCategories, statusOf } from '../../lib/model/selectors';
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

/** Ein Vergleich lohnt ab zwei Dienstleistern mit Angebot. */
export function comparable(vendors: readonly VendorRecord[], offers: readonly OfferRecord[]): boolean {
  return vendors.filter((vendor) => offers.some((offer) => offer.vendorId === vendor.id)).length >= 2;
}

/** Der Preis, wie er auf dem Angebot steht: „4.500.000 ₫ je Tisch“, mit Service und Steuer, wenn sie dazukommen. */
export function listPrice({ price, currency, per, extra, service, tax }: OfferRecord): string {
  const parts = [
    per
      ? t('vendors.listPrice', { price: formatMoney(price, currency), basis: t(`budget.basis.${per}`) })
      : formatMoney(price, currency),
    extra && formatMoney(extra, currency),
    service && t('budget.pricing.lineService', { percent: formatNumber(service, 2) }),
    tax && t('budget.pricing.lineTax', { percent: formatNumber(tax, 2) }),
  ];
  return parts.filter(Boolean).join(' + ');
}

/**
 * Die günstigsten Angebote nach Endpreis (bei gleichem Preis mehrere). Leer, wenn sich die Preise nicht vergleichen
 * lassen: verschiedene Währungen ohne Kurs oder ein Preis je Tisch ohne Gästezahl.
 */
export function cheapest(offers: readonly OfferRecord[], head: Headcount, rate: number | undefined): OfferRecord[] {
  const oneCurrency = offers.every((offer) => offer.currency === offers[0]!.currency);
  // Verglichen wird in Đồng, der feineren Einheit; in einer einzigen Währung ganz ohne Umrechnung.
  const prices = offers.map((offer) => {
    const total = offerTotal(offer, head);
    return oneCurrency || total === undefined ? total : inBoth(total, offer.currency, rate)?.VND;
  });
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
