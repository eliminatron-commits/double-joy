// Reine Logik der Gästeliste: Statuswechsel, Punktreihe im Kopf, Gruppierung und Ernährungs-Vorschläge.

import { inLocale, LOCALES, t } from '../../lib/i18n/index.svelte';
import { spellingKey } from '../../lib/model/paste-names';
import { partySize, sortGuests, type GuestCounts } from '../../lib/model/selectors';
import type { GuestRecord, GuestStatus } from '../../lib/model/types';

/** Ein Tippen schaltet weiter: offen, zugesagt, abgesagt und wieder offen. */
export function nextStatus(status: GuestStatus): GuestStatus {
  if (status === 'open') return 'yes';
  return status === 'yes' ? 'no' : 'open';
}

/** Ein Punkt je Person: erst Zusagen, dann Offene, dann Absagen. */
export function replyDots(counts: Pick<GuestCounts, 'confirmed' | 'open' | 'declined'>): GuestStatus[] {
  return [
    ...Array<GuestStatus>(counts.confirmed).fill('yes'),
    ...Array<GuestStatus>(counts.open).fill('open'),
    ...Array<GuestStatus>(counts.declined).fill('no'),
  ];
}

/** Durchmesser eines Punkts in px: Auch eine große Feier füllt nur wenige Reihen. */
export function dotSize(persons: number): number {
  if (persons <= 40) return 14;
  return persons <= 120 ? 10 : 6;
}

export type Grouping = 'household' | 'alphabet';

export interface GuestGroup {
  key: string;
  /** Haushalt oder Buchstabe; leer bei Gästen ohne Haushalt. */
  label: string;
  guests: GuestRecord[];
  persons: number;
}

/** Tonzeichen (nicht Hut, Horn und Bogen): „Ắ“ steht unter „Ă“. */
const TONES = /[\u0300\u0301\u0303\u0309\u0323]/g;

/**
 * Buchstabe über einem Namen, passend zur Sortierung der Sprache: Im Vietnamesischen sind Ă, Â und Đ
 * eigene Buchstaben, im Deutschen steht alles beim Grundbuchstaben.
 */
function initialOf(name: string, vietnamese: boolean): string {
  const parts = name.trim().normalize('NFD');
  const plain = vietnamese
    ? parts.replace(TONES, '').normalize('NFC')
    : parts.replace(/\p{M}+/gu, '').replace(/^[đĐ]/, 'D');
  const first = [...plain][0] ?? '';
  return /\p{L}/u.test(first) ? first.toUpperCase() : '#';
}

/** Gruppen in Anzeigereihenfolge; Gäste ohne Haushalt stehen zuletzt. */
export function groupGuests(guests: readonly GuestRecord[], grouping: Grouping, locale: string): GuestGroup[] {
  const groups = new Map<string, GuestGroup>();
  for (const guest of sortGuests(guests, locale)) {
    const label =
      grouping === 'household' ? guest.household.trim() : initialOf(guest.name, locale.startsWith('vi'));
    const key = spellingKey(label);
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { key, label, guests: [], persons: 0 }));
    group.guests.push(guest);
    group.persons += partySize(guest);
  }
  const list = [...groups.values()];
  if (grouping === 'alphabet') return list;
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  return list.sort((a, b) => Number(a.key === '') - Number(b.key === '') || collator.compare(a.label, b.label));
}

/** Die einzelnen Angaben eines Ernährungstexts, z. B. „vegan, Allergie gegen Nüsse“. */
function dietParts(text: string): string[] {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

/**
 * Die Vorschläge sind Texte der App, gespeichert wird aber der Wortlaut in der Sprache der Tippenden.
 * Ein Teil, der einem Vorschlag gleicht, erscheint deshalb in der aktuellen Sprache; eine Allergie ist
 * nur der Anfang einer Angabe, das Wogegen bleibt wie getippt.
 */
function localDietPart(part: string): string {
  const key = spellingKey(part);
  for (const locale of LOCALES) {
    for (const choice of ['guests.dietChoices.vegetarian', 'guests.dietChoices.vegan'] as const) {
      if (key === spellingKey(inLocale(locale, () => t(choice)))) return t(choice);
    }
    const prefix = spellingKey(inLocale(locale, () => t('guests.dietChoices.allergyText')));
    if (key === prefix || key.startsWith(`${prefix} `)) {
      const rest = part.normalize('NFC').replace(/\s+/g, ' ').slice(prefix.length);
      return `${t('guests.dietChoices.allergyText')}${rest}`;
    }
  }
  return part;
}

/**
 * Ein Ernährungstext für die Anzeige; ohne Vorschlag aus einer anderen Sprache und ohne Doppelte bleibt
 * er, wie er ist. Dieselbe Angabe in beiden Sprachen („ăn chay, vegetarisch“) wird zu einer, sonst
 * bildete sie in der Übersicht fürs Restaurant eine eigene Gruppe.
 */
export function dietText(text: string): string {
  const parts = dietParts(text);
  const local = parts
    .map(localDietPart)
    .filter((part, index, all) => all.findIndex((other) => spellingKey(other) === spellingKey(part)) === index);
  const same = local.length === parts.length && local.every((part, index) => part === parts[index]);
  return same ? text : local.join(', ');
}

export function hasDiet(text: string, choice: string): boolean {
  return dietParts(text).some((part) => spellingKey(part) === spellingKey(choice));
}

/** Setzt einen Vorschlag oder nimmt ihn wieder heraus. Von `choices` gilt nur einer, Getipptes bleibt stehen. */
export function toggleDiet(text: string, choice: string, choices: readonly string[]): string {
  const rest = dietParts(text).filter((part) => !choices.some((other) => hasDiet(part, other)));
  return (hasDiet(text, choice) ? rest : [choice, ...rest]).join(', ');
}

/** Hängt den Anfang einer Allergie-Angabe an; das Wogegen tippt der Mensch. */
export function startAllergy(text: string, prefix: string): string {
  if (spellingKey(text).includes(spellingKey(prefix))) return text;
  return [...dietParts(text), `${prefix} `].join(', ');
}
