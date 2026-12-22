// Ein Ort ist freier Text. Trägt ein Dienstleister denselben Namen, gehören seine Kontakte dazu –
// ohne eigene Verknüpfung im Datenmodell.

import { foldText, mapLink, phoneLink, zaloLink } from './selectors';
import type { VendorRecord } from './types';

/** Gleicher Ort ohne Groß/Klein, Tonzeichen und Leerraum am Rand; ein leerer Ort trifft nie. */
export function samePlace(a: string, b: string): boolean {
  const key = foldText(a);
  return key !== '' && key === foldText(b);
}

const spelling = (text: string): string => text.normalize('NFC').trim().toLowerCase();

/**
 * Der nicht abgesagte Dienstleister, nach dem der Ort benannt ist. Bei mehreren zählt zuerst die
 * Schreibweise (Hà und Hạ sind verschiedene Namen), dann ein vorhandener Kontakt, dann die Buchung:
 * Ein Eintrag ohne Nummer darf den mit Nummer nicht verdecken, auch nicht als gebuchter.
 */
export function vendorAt(place: string, vendors: VendorRecord[]): VendorRecord | undefined {
  const rank = (vendor: VendorRecord): number =>
    (spelling(vendor.name) === spelling(place) ? 4 : 0) +
    (phoneLink(vendor.phone) || zaloLink(vendor.zalo) || mapLink(vendor) ? 2 : 0) +
    (vendor.status === 'booked' ? 1 : 0);
  // Die Sortierung ist stabil: Bei Gleichstand bleibt es bei der bisherigen Reihenfolge.
  return vendors
    .filter((vendor) => vendor.status !== 'cancelled' && samePlace(vendor.name, place))
    .sort((a, b) => rank(b) - rank(a))[0];
}
