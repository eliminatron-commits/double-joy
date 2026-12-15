// Der Paar-Code: 22 zufällige Zeichen (110 Bit) und 2 Prüfzeichen im Crockford-Base32-Alphabet.
// Aus ihm leiten sich Raum und Schlüssel ab; er verlässt das Gerät nie.

/** Crockford Base32: ohne I, L, O und U, damit sich Zeichen beim Abtippen nicht verwechseln lassen. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const RANDOM_LENGTH = 22;
export const CODE_LENGTH = 24;
/** Größte Primzahl unter 32², damit die Prüfsumme in zwei Zeichen passt. */
const MODULUS = 1021;

export type CodeProblem = 'length' | 'characters' | 'checksum';

function values(text: string): number[] {
  return [...text].map((char) => ALPHABET.indexOf(char));
}

/**
 * Gewichtete Summe modulo einer Primzahl (Gewichte 2^(i+1)): Jede einzelne Verwechslung und jeder
 * Tausch zweier Nachbarn ändert die Summe.
 */
function checkSymbols(random: string): string {
  let sum = 0;
  let weight = 1;
  for (const value of values(random)) {
    weight = (weight * 2) % MODULUS;
    sum = (sum + value * weight) % MODULUS;
  }
  return ALPHABET[sum >> 5]! + ALPHABET[sum & 31]!;
}

/** Erzeugt einen neuen Code (24 Zeichen ohne Trennzeichen). */
export function generateCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(RANDOM_LENGTH));
  // 256 ist ein Vielfaches von 32: Die unteren fünf Bit jedes Bytes sind gleichverteilt.
  const random = [...bytes].map((byte) => ALPHABET[byte & 31]!).join('');
  return random + checkSymbols(random);
}

/**
 * Bringt eine Eingabe in die feste Form: Groß/Klein, Leerzeichen und Trennstriche sind egal,
 * O gilt als 0, I und L gelten als 1. Tippfehler fängt die Prüfsumme – ohne Anfrage an den Server.
 */
export function parseCode(input: string): { code: string } | { problem: CodeProblem } {
  const cleaned = input
    .toUpperCase()
    .replace(/[\s\-–—_.·]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (cleaned.length !== CODE_LENGTH) return { problem: 'length' };
  if (values(cleaned).includes(-1)) return { problem: 'characters' };
  const random = cleaned.slice(0, RANDOM_LENGTH);
  if (checkSymbols(random) !== cleaned.slice(RANDOM_LENGTH)) return { problem: 'checksum' };
  return { code: cleaned };
}

/** Die 22 Zufallszeichen: nur sie gehen in die Schlüsselableitung ein. */
export function secretPart(code: string): string {
  return code.slice(0, RANDOM_LENGTH);
}

/** Anzeige in Vierergruppen. */
export function formatCode(code: string): string {
  return code.match(/.{1,4}/g)?.join('-') ?? code;
}
