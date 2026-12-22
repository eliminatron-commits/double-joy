// Ein Ort ist freier Text. Trägt ein Dienstleister denselben Namen, gehören seine Kontakte dazu –
// ohne eigene Verknüpfung im Datenmodell.

import { foldText } from './selectors';
import type { VendorRecord } from './types';

/** Gleicher Ort ohne Groß/Klein, Tonzeichen und Leerraum am Rand; ein leerer Ort trifft nie. */
export function samePlace(a: string, b: string): boolean {
  const key = foldText(a);
  return key !== '' && key === foldText(b);
}

/** Der nicht abgesagte Dienstleister, nach dem der Ort benannt ist. */
export function vendorAt(place: string, vendors: VendorRecord[]): VendorRecord | undefined {
  return vendors.find((vendor) => vendor.status !== 'cancelled' && samePlace(vendor.name, place));
}
