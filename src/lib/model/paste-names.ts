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
/** Wort hinter einer Zahl, das sie zur Personenzahl macht. */
const PERSONS = /(?:người|personen|person|pers\.?)/.source;
/** Was nach „+“ als Begleitung gilt: eine Zahl („+2“, „+2 người“) oder die Partnerin, der Partner. */
const ADDED = `\\+\\s*(?:(\\d{1,3})(?:\\s*${PERSONS})?|vợ|chồng|frau|mann)`;
/** Zusätzlich zur genannten Person: „+2“ oder „(+ chồng)“ am Ende. */
const COMPANIONS = new RegExp(`\\s*(?:${ADDED}|\\(\\s*${ADDED}\\s*\\))$`, 'i');
/** Alle zusammen: „(4)“, „(4 người)“ oder „4 Personen“ am Ende. Ohne Klammer und Wort ist eine Zahl Teil des Namens. */
const TOTAL = new RegExp(
  `(?:\\s*\\(\\s*(\\d{1,3})(?:\\s*${PERSONS})?\\s*\\)|(?:^|[\\s,:])(\\d{1,3})\\s*${PERSONS})$`,
  'i',
);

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

interface Counted {
  rest: string;
  companions?: number;
  /** Die Angabe war eine Gesamtzahl wie „(4)“. */
  total?: boolean;
}

/** Trennt eine Personenangabe am Ende ab; ohne Angabe bleibt `companions` offen. */
function splitCount(part: string): Counted {
  const text = part.trim();
  const added = COMPANIONS.exec(text);
  const match = added ?? TOTAL.exec(text);
  const plain = { rest: text.replace(/\s+/g, ' ') };
  if (!match) return plain;
  // Eine Gesamtzahl zählt die genannte Person mit. „+ chồng“ trägt keine Ziffer und ist eine Person.
  const count = Number(match[1] ?? match[2] ?? 1) - (added ? 0 : 1);
  const before = text.slice(0, match.index);
  // „Nhà gái (30 người)“ ist eine Zwischensumme, „4 - 5 người“ eine Spanne: Beides sagt nichts über eine Einladung.
  if (!added && (count > MAX_COMPANIONS || /\d\s*[–—-]$/.test(before))) return plain;
  const rest = before
    // Der Trenner vor der Angabe gehört nicht zum Namen.
    .replace(/\s*[,:–—-]$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { rest, companions: Math.min(MAX_COMPANIONS, Math.max(0, count)), total: !added };
}

export function parseGuestLines(text: string, knownNames: readonly string[] = []): ParsedGuest[] {
  const known = new Set(knownNames.map(spellingKey));
  const found: ParsedGuest[] = [];
  /** Je Name die Gäste und die Personenangabe ihrer Zeile. */
  const byName = new Map<string, { guest: ParsedGuest; count: number | undefined }[]>();

  for (const line of text.normalize('NFC').split(/\r\n|[\r\n\u2028\u2029]/)) {
    // Nur vorn kürzen: Der Tabulator hinter einer Nummer ohne Namen muss für MARKER stehen bleiben.
    const entryLine = line.trimStart().replace(MARKER, '');
    // „Bên nội:“ gliedert die Liste und ist niemand.
    if (entryLine.trimEnd().endsWith(':')) continue;
    const [first = '', ...columns] = entryLine.split(/[\t;]/);
    const person = splitCount(first);
    const name = clip(person.rest, MAX_LENGTH.name);
    let count = person.companions;
    let household = '';
    for (const column of columns) {
      const cell = splitCount(column);
      // Nach dem Haushalt zählen nur noch reine Personenspalten, alles Weitere sind fremde Spalten.
      if (household !== '' && cell.rest !== '') continue;
      // „Familie Zwei (3)“ zählt den Haushalt: Sonst bekäme jedes Mitglied zwei Begleitpersonen.
      const wholeHousehold = cell.total && cell.rest !== '';
      if (!wholeHousehold) count = cell.companions ?? count;
      if (cell.rest !== '') household = clip(wholeHousehold ? column.trim().replace(/\s+/g, ' ') : cell.rest, MAX_LENGTH.name);
    }
    if (name === '') continue;

    const key = spellingKey(name);
    const namesakes = byName.get(key) ?? [];
    // Verschiedene Haushalte heißt verschiedene Personen. Fehlt einer, trennen verschiedene Personenzahlen:
    // „Familie Gast (4)“ und „Familie Gast (3)“ sind zwei Familien. Ohne Angabe ist es dieselbe Person.
    const same = namesakes.find(({ guest, count: other }) =>
      household && guest.household
        ? spellingKey(guest.household) === spellingKey(household)
        : count === undefined || other === undefined || count === other,
    );
    if (same) {
      if (count !== undefined) same.count = Math.max(same.count ?? 0, count);
      same.guest.companions = same.count ?? 0;
      if (!same.guest.household && household) same.guest.household = household;
      continue;
    }
    const guest = { name, companions: count ?? 0, ...(household && { household }), exists: known.has(key) };
    found.push(guest);
    byName.set(key, [...namesakes, { guest, count }]);
  }
  return found;
}
