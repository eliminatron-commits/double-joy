// Suche über alle Module. Reine Funktionen: Die Titel von Vorlagen-Einträgen kommen von außen, weil
// sie von der Sprache abhängen.

import { categoryOf, foldText, matchesSearch, titleCategory } from './selectors';
import type {
  BudgetItemRecord,
  CategoryRecord,
  EventRecord,
  GiftRecord,
  GuestRecord,
  ListItemRecord,
  ListRecord,
  OfferRecord,
  TableRecord,
  TaskRecord,
  VendorRecord,
} from './types';

/** Arten in der Reihenfolge, in der ihre Gruppen erscheinen. */
export const SEARCH_KINDS = [
  'task',
  'guest',
  'gift',
  'vendor',
  'offer',
  'budgetItem',
  'event',
  'list',
  'listItem',
  'table',
  'paper',
  'custom',
  'phrase',
] as const;

export type SearchKind = (typeof SEARCH_KINDS)[number];

export const SEARCH_LIMIT = 8;

/** Ein mitgelieferter Text (Unterlage, Brauch oder Satz) in der Sprache der App. */
export interface GuideEntry {
  id: string;
  title: string;
  texts: readonly (string | undefined)[];
  /** Nur bei Unterlagen: wann das Paar sie zuletzt geändert hat. */
  updatedAt?: number;
}

/** Nur nicht gelöschte Datensätze, wie `store.list` sie liefert. */
export interface SearchData {
  tasks: readonly TaskRecord[];
  guests: readonly GuestRecord[];
  gifts: readonly GiftRecord[];
  vendors: readonly VendorRecord[];
  offers: readonly OfferRecord[];
  items: readonly BudgetItemRecord[];
  events: readonly EventRecord[];
  lists: readonly ListRecord[];
  listItems: readonly ListItemRecord[];
  tables: readonly TableRecord[];
  categories: readonly CategoryRecord[];
  papers: readonly GuideEntry[];
  customs: readonly GuideEntry[];
  phrases: readonly GuideEntry[];
}

export interface SearchLabels {
  taskTitle: (task: TaskRecord) => string;
  eventTitle: (event: EventRecord) => string;
  listName: (list: ListRecord) => string;
  listItemTitle: (item: ListItemRecord) => string;
  /** Ohne Kategorie der Text dafür. */
  categoryName: (category: CategoryRecord | undefined) => string;
  /** Ernährung in der Sprache der App: Der Wortlaut stammt von dem Gerät, das ihn eingetragen hat. */
  dietText?: (diet: string) => string;
  /** Für die Sortierung wie in den Listen. */
  locale?: string;
}

/** 0: Titel beginnt damit, 1: ein Wort im Titel beginnt damit, 2: Titel enthält es, 3: Nebenfeld. */
export type SearchRank = 0 | 1 | 2 | 3;

export interface SearchHit {
  kind: SearchKind;
  id: string;
  title: string;
  rank: SearchRank;
  /** Die Eingabe hat Tonzeichen, und genau so steht es hier: Der Treffer kommt vor allen anderen. */
  toned?: true;
  /** Angebot: Dienstleister; Listeneintrag: Liste; Geschenk: Gast. */
  parentId?: string;
  parentTitle?: string;
  /** Nur bei Rang 3: das Nebenfeld, in dem die Suche fündig wurde. */
  detail?: string;
}

export interface SearchGroup {
  kind: SearchKind;
  /** Höchstens `SEARCH_LIMIT` Treffer, beste zuerst. */
  hits: SearchHit[];
  /** Alle Treffer dieser Art. */
  total: number;
}

export interface SearchResults {
  /** Nur Arten mit Treffern. */
  groups: SearchGroup[];
  total: number;
}

/** Ein Budgetposten ohne eigenen Titel heißt wie seine Kategorie. */
export function budgetItemTitle(item: BudgetItemRecord, data: SearchData, labels: SearchLabels): string {
  return item.title.trim() !== '' ? item.title : labels.categoryName(titleCategory(item, data.categories));
}

const collapse = (text: string): string => text.replace(/\s+/g, ' ');
const foldQuery = (query: string): string => collapse(foldText(query));
const lowered = (text: string): string => text.normalize('NFC').toLowerCase();

/** Die Wörter der Eingabe, in denen Tonzeichen oder Umlaute stehen: Wer sie tippt, meint genau dieses Wort. */
const tonedWords = (query: string): string[] =>
  lowered(query)
    .split(/\s+/)
    .filter((word) => word !== '' && foldText(word) !== word);

/** Erste Fundstelle am Wortanfang oder -1. */
function wordStartIndex(haystack: string, needle: string): number {
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]$/u.test(haystack.slice(0, at))) return at;
  }
  return -1;
}

interface Candidate {
  kind: SearchKind;
  id: string;
  title: string;
  /** Nebenfelder in der Reihenfolge, in der sie als Fundstelle genannt werden. */
  extra: (string | undefined)[];
  parentId?: string;
  parentTitle?: string;
}

// Ziffern samt Trennzeichen; eingefügte Nummern bringen auch unsichtbare Richtungszeichen mit.
const NUMBER_RUN = /[\d\s.+()/\p{Pd}\p{Cf}]+/gu;
const NUMBER_ONLY = new RegExp(`^${NUMBER_RUN.source}$`, 'u');
/** +84/+49 (auch als 00…, mit „(0)“), ein nacktes 84 vor einer vollen Nummer, sonst die Null im Inland. */
const DIAL_PREFIX = /^\D*?(?:(?:\+|00)\s*(?:84|49)(?:\D*\(0\))?|84(?=(?:\D*\d){8})|0)/;
const MIN_DIGITS = 3;

const digits = (text: string): string => text.replace(/\D/g, '');
const withoutPrefix = (number: string): string => digits(number.replace(DIAL_PREFIX, ''));

/** Von wo bis wo die gesuchte Nummer in den Ziffern von `text` steht, auch bei anderer Vorwahlform. */
function findNumber(text: string, query: string): [from: number, to: number] | undefined {
  if (!NUMBER_ONLY.test(query)) return undefined;
  const wanted = digits(query);
  if (wanted.length < MIN_DIGITS) return undefined;
  const all = digits(text);
  const at = all.indexOf(wanted);
  if (at >= 0) return [at, at + wanted.length];

  // Eine Vorwahl steht für den Anfang der Nummer: nur dort vergleichen, sonst träfe „0222“ jede „222“.
  if (!DIAL_PREFIX.test(query)) return undefined;
  const core = withoutPrefix(query);
  const own = withoutPrefix(text);
  if (core.length < MIN_DIGITS || !own.startsWith(core)) return undefined;
  const from = all.length - own.length;
  return [from, from + core.length];
}

/** Hat die Eingabe Tonzeichen, und stehen sie genau so im Text? Am Wortanfang statt als ganzes Wort: Sonst
 *  spränge die Reihenfolge, während man „nguyễ“ zu Ende tippt. */
function hasTones(text: string, query: string): boolean {
  const wanted = tonedWords(query);
  return wanted.length > 0 && wanted.every((word) => wordStartIndex(lowered(text), word) >= 0);
}

function match(candidate: Candidate, query: string, needle: string, phones: string[]): SearchHit | undefined {
  const { extra, ...plain } = candidate;
  const fields = extra.filter((field): field is string => !!field?.trim());
  const number = phones.find((phone) => findNumber(phone, query));
  if (number === undefined && !matchesSearch([plain.title, ...fields, ...phones.map(digits)], query)) return undefined;

  const inTitle = hasTones(plain.title, query);
  const inField = inTitle ? undefined : fields.find((field) => hasTones(field, query));
  // Steht das Wort nur im Nebenfeld, zeigt die Zeile dieses Feld – sonst bliebe unklar, warum sie oben steht.
  if (inField !== undefined) return { ...plain, rank: 3, toned: true, detail: inField };
  const rest = inTitle ? { ...plain, toned: true as const } : plain;

  const title = foldQuery(rest.title);
  if (title.startsWith(needle)) return { ...rest, rank: 0 };
  // Je Wort: Bei Namen fällt oft der Mittelname weg oder die Reihenfolge ist vertauscht.
  if (needle.split(' ').every((word) => wordStartIndex(title, word) >= 0)) return { ...rest, rank: 1 };
  if (matchesSearch([rest.title], query)) return { ...rest, rank: 2 };

  const missing = needle.split(' ').filter((word) => !title.includes(word));
  const detail = number ?? fields.find((field) => {
    const folded = foldText(field);
    return missing.some((word) => folded.includes(word) || (phones.includes(field) && digits(field).includes(word)));
  });
  return { ...rest, rank: 3, ...(detail !== undefined && { detail }) };
}

export function searchAll(data: SearchData, query: string, labels: SearchLabels): SearchResults {
  const needle = foldQuery(query);
  // Eine leere Suche träfe sonst den ganzen Bestand.
  if (needle === '') return { groups: [], total: 0 };

  const categoryLabel = (categoryId: string | undefined): string | undefined => {
    const category = categoryOf(categoryId, data.categories);
    return category && labels.categoryName(category);
  };
  const vendorNames = new Map(data.vendors.map((vendor) => [vendor.id, vendor.name]));
  const listNames = new Map(data.lists.map((list) => [list.id, labels.listName(list)]));

  const found: Record<SearchKind, SearchHit[]> = {
    task: [],
    guest: [],
    gift: [],
    vendor: [],
    offer: [],
    budgetItem: [],
    event: [],
    list: [],
    listItem: [],
    table: [],
    paper: [],
    custom: [],
    phrase: [],
  };
  const add = (candidate: Candidate, phones: (string | undefined)[] = []): void => {
    const numbers = phones.filter((phone): phone is string => !!phone);
    const hit = match({ ...candidate, extra: [...candidate.extra, ...numbers] }, query, needle, numbers);
    if (hit) found[hit.kind].push(hit);
  };

  for (const task of data.tasks) {
    add({ kind: 'task', id: task.id, title: labels.taskTitle(task), extra: [task.note, categoryLabel(task.categoryId)] });
  }
  for (const guest of data.guests) {
    const diet = guest.diet && labels.dietText?.(guest.diet);
    add(
      { kind: 'guest', id: guest.id, title: guest.name, extra: [guest.household, guest.note, guest.lodging, diet, guest.diet] },
      [guest.phone],
    );
  }
  // Ein Geschenk heißt wie sein Gast; gefunden wird es nur über die Notiz, sonst stünde jeder Gast doppelt da.
  for (const gift of data.gifts) {
    const guest = data.guests.find((entry) => entry.id === gift.guestId);
    if (!guest || !matchesSearch([gift.note], query)) continue;
    found.gift.push({ kind: 'gift', id: gift.id, title: guest.name, parentId: guest.id, rank: 3, ...(hasTones(gift.note, query) && { toned: true }), detail: gift.note });
  }
  for (const vendor of data.vendors) {
    add(
      {
        kind: 'vendor',
        id: vendor.id,
        title: vendor.name,
        extra: [categoryLabel(vendor.categoryId), vendor.notes, vendor.address],
      },
      [vendor.phone, vendor.zalo],
    );
  }
  for (const offer of data.offers) {
    const vendorName = vendorNames.get(offer.vendorId);
    if (vendorName === undefined) continue;
    add({
      kind: 'offer',
      id: offer.id,
      title: offer.title,
      parentId: offer.vendorId,
      parentTitle: vendorName,
      extra: [offer.note],
    });
  }
  for (const item of data.items) {
    add({ kind: 'budgetItem', id: item.id, title: budgetItemTitle(item, data, labels), extra: [categoryLabel(item.categoryId), item.note] });
  }
  for (const event of data.events) {
    add({ kind: 'event', id: event.id, title: labels.eventTitle(event), extra: [event.place, event.dress, event.note] });
  }
  for (const list of data.lists) {
    add({ kind: 'list', id: list.id, title: listNames.get(list.id)!, extra: [] });
  }
  for (const item of data.listItems) {
    const listName = listNames.get(item.listId);
    if (listName === undefined) continue;
    add({
      kind: 'listItem',
      id: item.id,
      title: labels.listItemTitle(item),
      parentId: item.listId,
      parentTitle: listName,
      extra: [],
    });
  }
  for (const table of data.tables) {
    add({ kind: 'table', id: table.id, title: table.name, extra: [] });
  }
  for (const { id, title, texts } of data.papers) add({ kind: 'paper', id, title, extra: [...texts] });
  for (const { id, title, texts } of data.customs) add({ kind: 'custom', id, title, extra: [...texts] });
  for (const { id, title, texts } of data.phrases) add({ kind: 'phrase', id, title, extra: [...texts] });

  const collator = new Intl.Collator(labels.locale, { sensitivity: 'base', numeric: true });
  const groups: SearchGroup[] = [];
  let total = 0;
  for (const kind of SEARCH_KINDS) {
    const hits = found[kind];
    if (hits.length === 0) continue;
    hits.sort((a, b) => Number(!!b.toned) - Number(!!a.toned) || a.rank - b.rank || collator.compare(a.title, b.title) || a.id.localeCompare(b.id));
    groups.push({ kind, hits: hits.slice(0, SEARCH_LIMIT), total: hits.length });
    total += hits.length;
  }
  return { groups, total };
}

/** Bereich im Originaltext, für `text.slice(start, end)`. */
export interface MatchRange {
  start: number;
  end: number;
}

function numberRange(text: string, query: string): MatchRange | undefined {
  // Je zusammenhängender Nummer: Über Wörter hinweg würden fremde Zahlen verbunden.
  for (const run of text.matchAll(NUMBER_RUN)) {
    const found = findNumber(run[0], query);
    if (!found) continue;
    const at = [...run[0].matchAll(/\d/g)].map((digit) => run.index + digit.index);
    return { start: at[found[0]]!, end: at[found[1] - 1]! + 1 };
  }
  return undefined;
}

/**
 * Wo die Suche im Text steht: die ganze Eingabe, sonst die Nummer in anderer Schreibweise, sonst das
 * erste vorkommende Wort, jeweils mit denselben Tonzeichen, dann am Wortanfang bevorzugt. Ohne Tonzeichen ändert sich die Länge (zerlegte Zeichen, ß), deshalb merkt
 * sich jede Stelle des Vergleichstexts ihre Herkunft.
 */
export function matchRange(text: string, query: string): MatchRange | undefined {
  const needle = foldQuery(query);
  if (needle === '') return undefined;

  const words = tonedWords(query);
  const typed = new Set(words.length > 0 ? [collapse(lowered(query)).trim(), ...words] : []);

  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let offset = 0;
  for (const char of text) {
    const next = offset + char.length;
    // foldText schneidet Leerraum weg; hier muss er als Wortgrenze stehen bleiben.
    const part = /\s/.test(char) ? ' ' : foldText(char);
    // Ein einzeln stehendes Tonzeichen (zerlegte Schreibweise) gehört zum Buchstaben davor.
    if (part === '' && ends.length > 0) ends[ends.length - 1] = next;
    for (let i = 0; i < part.length; i += 1) {
      starts.push(offset);
      ends.push(next);
    }
    folded += part;
    offset = next;
  }

  const rangeOf = (term: string): MatchRange | undefined => {
    const at = (index: number): MatchRange => ({ start: starts[index]!, end: ends[index + term.length - 1]! });
    // „trà“ meint in „trang trí bàn trà“ das letzte Wort.
    for (let i = folded.indexOf(term); i >= 0; i = folded.indexOf(term, i + 1)) {
      const { start, end } = at(i);
      if (typed.has(lowered(text.slice(start, end)))) return { start, end };
    }
    const atWord = wordStartIndex(folded, term);
    const first = atWord >= 0 ? atWord : folded.indexOf(term);
    return first >= 0 ? at(first) : undefined;
  };
  // Die Nummer als Ganzes geht einzelnen Wörtern vor, sonst wären nur die ersten Ziffern markiert.
  let range = rangeOf(needle) ?? numberRange(text, query);
  for (const word of needle.split(' ')) range ??= rangeOf(word);
  return range;
}
