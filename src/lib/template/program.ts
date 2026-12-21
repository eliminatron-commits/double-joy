// Vorlage für die Festtage einer deutsch-vietnamesischen Hochzeit in Vietnam. Die Reihenfolge folgt
// dem verbreiteten Ablauf: morgens die Zeremonien in den Familien, abends das Bankett. Die Uhrzeiten
// sind Vorschläge; viele Familien lassen die Stunde der Zeremonien eigens bestimmen.
//
// Die Texte stehen in den Sprachdateien unter `program.events.<key>` und `program.dress.<key>`.

import { store } from '../db/store.svelte';
import type { program as texts } from '../i18n/de/program';
import { templateEventId } from '../model/ids';
import type { Time } from '../model/types';
import type { IconName } from '../ui/Icon.svelte';
import type { CustomKey } from './culture';

export type ProgramKey = keyof typeof texts.events;

export interface ProgramTemplateEntry {
  key: ProgramKey;
  /** Abstand zum Hochzeitstag in Tagen (0 = Hochzeitstag). */
  offsetDays: number;
  start: Time;
  end: Time;
  icon: IconName;
  /** Brauch, der den Programmpunkt ausführlich erklärt. */
  custom?: CustomKey;
}

export const PROGRAM_TEMPLATE: readonly ProgramTemplateEntry[] = [
  { key: 'familyDinner', offsetDays: -4, start: '18:30', end: '21:00', icon: 'catering', custom: 'address' },
  // Oft liegt die Verlobung Wochen früher; so kurz davor können angereiste Gäste dabei sein.
  { key: 'betrothal', offsetDays: -2, start: '09:00', end: '11:00', icon: 'gift', custom: 'anHoi' },
  { key: 'betrothalMeal', offsetDays: -2, start: '11:00', end: '13:30', icon: 'catering' },
  { key: 'rehearsal', offsetDays: -1, start: '10:00', end: '11:30', icon: 'lists' },
  { key: 'familyEve', offsetDays: -1, start: '17:30', end: '20:30', icon: 'guests' },
  { key: 'makeup', offsetDays: 0, start: '05:00', end: '07:30', icon: 'attire', custom: 'aoDai' },
  { key: 'groomDeparture', offsetDays: 0, start: '07:30', end: '08:15', icon: 'map', custom: 'ruocDau' },
  { key: 'vuQuy', offsetDays: 0, start: '08:15', end: '08:45', icon: 'venue' },
  { key: 'ancestors', offsetDays: 0, start: '08:45', end: '09:05', icon: 'decoration', custom: 'giaTien' },
  { key: 'tea', offsetDays: 0, start: '09:05', end: '09:45', icon: 'traditions', custom: 'teaCeremony' },
  { key: 'bridalJourney', offsetDays: 0, start: '09:45', end: '10:30', icon: 'map', custom: 'ruocDau' },
  { key: 'thanhHon', offsetDays: 0, start: '10:30', end: '11:30', icon: 'venue', custom: 'giaTien' },
  { key: 'familyLunch', offsetDays: 0, start: '11:30', end: '13:00', icon: 'catering' },
  { key: 'photos', offsetDays: 0, start: '15:00', end: '16:45', icon: 'photoVideo' },
  { key: 'guestWelcome', offsetDays: 0, start: '17:30', end: '18:30', icon: 'envelope', custom: 'phongBi' },
  { key: 'entrance', offsetDays: 0, start: '18:30', end: '18:50', icon: 'heart' },
  { key: 'cakeChampagne', offsetDays: 0, start: '18:50', end: '19:10', icon: 'star' },
  { key: 'banquet', offsetDays: 0, start: '19:10', end: '19:40', icon: 'catering', custom: 'banquet' },
  { key: 'toasts', offsetDays: 0, start: '19:40', end: '20:40', icon: 'guests', custom: 'banquet' },
  { key: 'firstDance', offsetDays: 0, start: '20:40', end: '21:00', icon: 'music', custom: 'firstDance' },
  { key: 'afterParty', offsetDays: 0, start: '21:00', end: '23:30', icon: 'moon' },
  { key: 'guestBreakfast', offsetDays: 1, start: '09:30', end: '11:00', icon: 'catering' },
  { key: 'laiMat', offsetDays: 1, start: '11:30', end: '14:00', icon: 'gift', custom: 'laiMat' },
];

/**
 * Legt die Programmpunkte der Vorlage an und gibt ihre Zahl zurück. Wie bei den Aufgaben entsteht
 * nichts doppelt, Gelöschtes bleibt gelöscht, und jedes Gerät zeigt den Titel in seiner Sprache.
 */
export async function applyProgramTemplate(): Promise<number> {
  return store.createIfAbsent(
    PROGRAM_TEMPLATE.map(({ key, offsetDays, start, end }) => ({
      id: templateEventId(key),
      type: 'event' as const,
      data: { title: '', tpl: key, on: { offsetDays }, start, end, place: '', dress: '', note: '' },
    })),
  );
}

/** Ob es Punkte der Vorlage gibt oder gab: Gelöschtes zählt mit, damit sie sich nicht erneut anbietet. */
export function programTemplateUsed(): boolean {
  const known = new Set(store.everything().map((record) => record.id));
  return PROGRAM_TEMPLATE.some(({ key }) => known.has(templateEventId(key)));
}
