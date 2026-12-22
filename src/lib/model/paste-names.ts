// Viele Gäste auf einmal: eingefügter Text aus Notizen, Chat oder Tabelle, eine Person je Zeile.

import { MAX_LENGTH } from './types';

export interface ParsedGuest {
  name: string;
  companions: number;
  household?: string;
  phone?: string;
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
const KIDS = /(?:kindern?|kind|trẻ em|em bé|bé|con|cháu)/.source;
/** Wer ohne Zahl hinter einem „+“ steht, ist eine Person. */
const SOMEONE = `(?:${/vợ|chồng|frau|mann|partnerin|partner/.source}|${KIDS})`;
/** Was nach „+“ als Begleitung gilt: eine Zahl („+2“, „+2 người“, „+ 2 Kinder“) oder jemand („+ chồng“). */
const ADDED = `\\+\\s*(?:(\\d{1,3})(?:\\s*(?:${PERSONS}|${KIDS}))?|${SOMEONE})`;
/** Kinder hängen auch an anderen Wörtern: „und 2 Kinder“, „mit 2 Kindern“, „và 2 con“, „, 2 bé“. */
const WITH_KIDS = `(?:,|\\s(?:und|mit|và|với|&))\\s*(\\d{1,2})\\s*${KIDS}`;
/** Zusätzlich zur genannten Person: „+2“ oder „(+ chồng)“ am Ende. */
const COMPANIONS = new RegExp(`(?:\\s*(?:${ADDED}|\\(\\s*${ADDED}\\s*\\))|${WITH_KIDS})$`, 'i');
/** Alle zusammen: „(4)“, „(4 người)“ oder „4 Personen“ am Ende. Ohne Klammer und Wort ist eine Zahl Teil des Namens. */
const TOTAL = new RegExp(
  `(?:\\s*\\(\\s*(\\d{1,3})(?:\\s*${PERSONS})?\\s*\\)|(?:^|[\\s,:])(\\d{1,3})\\s*${PERSONS})$`,
  'i',
);

/** „Tel.“ oder „SĐT“ vor einer Nummer. */
const PHONE_LABEL = `(?:${/(?:telefon|tel|handy|mobil|sđt|đt|điện thoại|zalo)\.?:?\s*/.source})?`;
/** Eine Zelle, in der nur eine Telefonnummer steht. Ein Datum hat höchstens acht Ziffern. */
const PHONE_CELL = new RegExp(`^${PHONE_LABEL}(\\+?[\\d\\s./()-]*[\\d)])[.,;]?$`, 'i');
/** Eine Nummer hinter dem Namen. Sie beginnt mit 0 oder der Landesvorwahl. */
const PHONE_AT_END = new RegExp(
  `[\\s,:;(–—-]*${PHONE_LABEL}\\(?((?:\\+\\d{2}|(?<!\\d)0)[\\d\\s./()-]*\\d)\\)?[.,;]?$`,
  'i',
);

function isPhone(text: string): boolean {
  const digits = text.replace(/\D/g, '').length;
  return digits >= 9 && digits <= 15;
}

/** Trennt eine Telefonnummer am Ende ab. */
function splitPhone(part: string): { rest: string; phone?: string } {
  const text = part.trimEnd();
  const match = PHONE_AT_END.exec(text);
  if (!match || !isPhone(match[1]!)) return { rest: part };
  const phone = match[1]!.trim();
  // „(0900) 000 000“: Die erste Klammer gehört zur Nummer.
  const opened = phone.includes(')') && !phone.includes('(');
  return { rest: text.slice(0, match.index), phone: opened ? `(${phone}` : phone };
}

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

/** Trennt Personenangaben am Ende ab, auch mehrere („+ vợ + 2 con“); ohne Angabe bleibt `companions` offen. */
function splitCount(part: string): Counted {
  let text = part.trim();
  let added = 0;
  let found = false;
  for (let match = COMPANIONS.exec(text); match; match = COMPANIONS.exec(text)) {
    // „+ chồng“ trägt keine Ziffer und ist eine Person.
    added += Number(match[1] ?? match[2] ?? match[3] ?? 1);
    found = true;
    text = text.slice(0, match.index).trimEnd();
  }
  // Der Trenner vor der Angabe gehört nicht zum Namen.
  const tidy = (rest: string): string => rest.replace(/\s*[,:–—-]$/, '').replace(/\s+/g, ' ').trim();
  const alone: Counted = found
    ? { rest: tidy(text), companions: Math.min(MAX_COMPANIONS, added), total: false }
    : { rest: text.replace(/\s+/g, ' ') };

  const match = TOTAL.exec(text);
  if (!match) return alone;
  // Eine Gesamtzahl zählt die genannte Person mit.
  const count = Number(match[1] ?? match[2]) - 1;
  const before = text.slice(0, match.index);
  // „Nhà gái (30 người)“ ist eine Zwischensumme, „4 - 5 người“ eine Spanne: Beides sagt nichts über eine Einladung.
  if (count > MAX_COMPANIONS || /\d\s*[–—-]$/.test(before)) return alone;
  return { rest: tidy(before), companions: Math.min(MAX_COMPANIONS, Math.max(0, count) + added), total: !found };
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
    const cells = entryLine.split(/[\t;]/);
    // Eine Telefonspalte ist kein Haushalt, gleich an welcher Stelle sie steht.
    const phoneIn = (cell: string): string | undefined => (isPhone(cell) ? PHONE_CELL.exec(cell.trim())?.[1] : undefined);
    const [first = '', ...columns] = cells.filter((cell) => phoneIn(cell) === undefined);
    // Hinter der Nummer kann noch die Begleitung stehen: „Gast 0900 000 000 +2“.
    const counted = splitCount(first);
    const called = splitPhone(counted.rest);
    const inner = called.phone === undefined ? undefined : splitCount(called.rest);
    const person: Counted = inner ? { ...inner, companions: counted.companions ?? inner.companions } : counted;
    const phone = clip(called.phone ?? cells.map(phoneIn).find(Boolean) ?? '', MAX_LENGTH.short);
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
      if (!same.guest.phone && phone) same.guest.phone = phone;
      continue;
    }
    const guest: ParsedGuest = {
      name,
      companions: count ?? 0,
      ...(household && { household }),
      ...(phone && { phone }),
      exists: known.has(key),
    };
    found.push(guest);
    byName.set(key, [...namesakes, { guest, count }]);
  }
  return found;
}
