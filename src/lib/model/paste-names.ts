// Viele Gäste auf einmal: eingefügter Text aus Notizen, Chat oder Tabelle, eine Person je Zeile.

import { MAX_LENGTH } from './types';

export interface ParsedGuest {
  name: string;
  companions: number;
  household?: string;
  /** Steht schon in der Gästeliste. */
  exists: boolean;
}

/** Höchstwert des Begleitungs-Zählers im Gästeformular. */
const MAX_COMPANIONS = 20;

/**
 * Aufzählungszeichen oder Nummer („1.“, „2)“, Nummernspalte vor einem Tabulator) am Zeilenanfang,
 * danach gegebenenfalls ein Kästchen „[ ]“ oder „[x]“.
 */
const MARKER = /^(?:(?:[-–—*•·‣◦▪●○⁃■☐☑✓✔]|\(?\d{1,3}[.)]|\d{1,3}(?=\t))\s*)?(?:\[[ xX]?\]\s*)?/;
/** „+2“ oder „(+2)“ am Ende. */
const COMPANIONS = /\s*(?:\+\s*(\d{1,3})|\(\s*\+\s*(\d{1,3})\s*\))$/;

/**
 * Vergleichsschlüssel für Namen und Angaben: Groß/Klein und mehrfacher Leerraum sind egal,
 * Tonzeichen nicht. „Hà“ und „Hạ“ sind zwei Menschen, „bơ“ und „bò“ zwei Allergien.
 */
export function spellingKey(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
}

function clip(text: string, max: number): string {
  // Kein halbes Zeichenpaar am Ende stehen lassen.
  return text.slice(0, max).replace(/[\uD800-\uDBFF]$/, '').trim();
}

export function parseGuestLines(text: string, knownNames: readonly string[] = []): ParsedGuest[] {
  const known = new Set(knownNames.map(spellingKey));
  const found: ParsedGuest[] = [];
  const byName = new Map<string, ParsedGuest[]>();

  for (const line of text.normalize('NFC').split(/\r\n|[\r\n\u2028\u2029]/)) {
    let companions = 0;
    const takeCompanions = (part: string): string =>
      part
        .trim()
        .replace(COMPANIONS, (_, plain?: string, bracketed?: string) => {
          companions = Math.min(MAX_COMPANIONS, Number(plain ?? bracketed));
          return '';
        })
        .replace(/\s+/g, ' ')
        .trim();

    // Nur vorn kürzen: Der Tabulator hinter einer Nummer ohne Namen muss für MARKER stehen bleiben.
    const [first = '', ...columns] = line.trimStart().replace(MARKER, '').split(/[\t;]/);
    const name = clip(takeCompanions(first), MAX_LENGTH.name);
    let household = '';
    for (const column of columns) {
      // Nach dem Haushalt zählen nur noch reine „+N“-Spalten, alles Weitere sind fremde Spalten.
      if (household !== '' && column.trim().replace(COMPANIONS, '') !== '') continue;
      const rest = takeCompanions(column);
      if (rest !== '') household = clip(rest, MAX_LENGTH.name);
    }
    if (name === '') continue;

    const key = spellingKey(name);
    const namesakes = byName.get(key) ?? [];
    // Verschiedene Haushalte heißt verschiedene Personen; ohne Angabe ist es dieselbe.
    const same = namesakes.find(
      (other) => !household || !other.household || spellingKey(other.household) === spellingKey(household),
    );
    if (same) {
      same.companions = Math.max(same.companions, companions);
      if (!same.household && household) same.household = household;
      continue;
    }
    const parsed = { name, companions, ...(household && { household }), exists: known.has(key) };
    found.push(parsed);
    byName.set(key, [...namesakes, parsed]);
  }
  return found;
}
