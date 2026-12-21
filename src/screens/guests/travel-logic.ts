// Reine Logik der Seite „Anreise und Essen“: Tage der Zeitachse und fehlende Reisedaten.

import { addDays } from '../../lib/model/dates';
import type { TravelBoard } from '../../lib/model/travel';
import type { Day, GuestRecord } from '../../lib/model/types';

/** So weit reicht die Zeitachse um die Hochzeit herum; ein vertipptes Jahr ergäbe sonst hunderte Balken. */
const REACH = 14;
/** Die Festwoche: drei Tage vor bis drei Tage nach der Hochzeit sind immer zu sehen. */
const AROUND = 3;

const earlier = (a: Day, b: Day): Day => (a < b ? a : b);
const later = (a: Day, b: Day): Day => (a > b ? a : b);

/** Alle Tage der Zeitachse; `days` sind die Reisetage, aufsteigend. Ohne Reisetage gibt es keine Achse. */
export function timelineDays(days: readonly Day[], wedding: Day | undefined): Day[] {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return [];
  let from = first;
  let to = later(last, addDays(first, 2 * AROUND));
  if (wedding) {
    from = later(earlier(first, addDays(wedding, -AROUND)), addDays(wedding, -REACH));
    to = earlier(later(last, addDays(wedding, AROUND)), addDays(wedding, REACH));
  } else {
    to = earlier(to, addDays(first, 2 * REACH));
  }
  const out: Day[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) out.push(day);
  return out;
}

export type TravelField = keyof TravelBoard['missing'];
const FIELDS: readonly TravelField[] = ['arrival', 'departure', 'lodging'];

export interface MissingTravel {
  guest: GuestRecord;
  fields: TravelField[];
}

/** Reisende mit Lücken, je Gast eine Zeile; wem am meisten fehlt, steht oben. */
export function missingTravel(missing: TravelBoard['missing']): MissingTravel[] {
  const byId = new Map<string, MissingTravel>();
  for (const field of FIELDS) {
    for (const guest of missing[field]) {
      const entry = byId.get(guest.id);
      if (entry) entry.fields.push(field);
      else byId.set(guest.id, { guest, fields: [field] });
    }
  }
  return [...byId.values()].sort((a, b) => b.fields.length - a.fields.length);
}
