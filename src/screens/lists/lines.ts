// Mehrere Zeilen aus Notizen oder Chat: je Zeile ein Eintrag.

import { MAX_LENGTH } from '../../lib/model/types';

/** Aufzählungszeichen, Nummer („1.“, „2)“) und Kästchen („[ ]“) am Zeilenanfang. */
const MARKER = /^(?:(?:[-–—]\s|[*•·‣◦▪●○⁃■☐☑✓✔]|\d{1,3}[.)]\s)\s*)?(?:\[[ xX]?\]\s*)?/;

export function parseLines(text: string): string[] {
  return text
    .split(/\r\n|[\r\n\u2028\u2029]/)
    .map((line) =>
      line
        .trim()
        .replace(MARKER, '')
        .replace(/\s+/g, ' ')
        .slice(0, MAX_LENGTH.title)
        .trim(),
    )
    .filter((line) => line !== '');
}
