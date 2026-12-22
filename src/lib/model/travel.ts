// Anreise, Unterkunft und Ernährung der Gäste. Reine Auswertungen wie in selectors.ts.
// Reisende sind Gäste aus Deutschland, die nicht abgesagt haben – nur bei ihnen erfasst das
// Gästeformular Anreise, Abreise und Unterkunft.

import { diffDays } from './dates';
import { spellingKey } from './paste-names';
import { foldText, partySize, sortGuests } from './selectors';
import type { Day, GuestRecord, WeddingRecord } from './types';

export interface TravelEntry {
  guest: GuestRecord;
  persons: number;
  lodging?: string;
}

export interface TravelDay {
  day: Day;
  arrivals: TravelEntry[];
  departures: TravelEntry[];
  arrivingPersons: number;
  departingPersons: number;
}

export interface Lodging {
  name: string;
  guests: GuestRecord[];
  persons: number;
  /** Früheste Ankunft und späteste Abreise, soweit erfasst und stimmig. */
  from?: Day;
  to?: Day;
}

export interface TravelBoard {
  /** Nur Tage mit An- oder Abreise, aufsteigend. */
  days: TravelDay[];
  missing: {
    arrival: GuestRecord[];
    /** Ohne Abreise oder mit einer Abreise vor der Ankunft. */
    departure: GuestRecord[];
    lodging: GuestRecord[];
  };
  lodgings: Lodging[];
  /** Personen vor Ort am Hochzeitstag; ohne Hochzeitsdatum offen. */
  atWedding?: number;
  /**
   * Personen vor Ort an diesem Tag, An- und Abreisetag zählen mit. Ohne Ankunft zählt niemand,
   * ohne stimmige Abreise gilt der Gast ab der Ankunft als da.
   */
  present(day: Day): number;
  /** Nächte; offen, wenn ein Tag fehlt oder die Abreise vor der Ankunft liegt. */
  stay(guest: Pick<GuestRecord, 'arrival' | 'departure'>): number | undefined;
}

function stayNights(guest: Pick<GuestRecord, 'arrival' | 'departure'>): number | undefined {
  if (!guest.arrival || !guest.departure) return undefined;
  const nights = diffDays(guest.arrival, guest.departure);
  return nights < 0 ? undefined : nights;
}

/** Eine Abreise vor der Ankunft ist vertippt und gilt wie eine fehlende. */
function departureOf(guest: Pick<GuestRecord, 'arrival' | 'departure'>): Day | undefined {
  return guest.arrival && guest.departure && guest.departure < guest.arrival ? undefined : guest.departure;
}

function lodgingOf(guest: GuestRecord): string {
  return (guest.lodging ?? '').trim().normalize('NFC');
}

/** Angaben mit gleichem Schlüssel zusammenfassen; die erste Schreibweise benennt die Gruppe. */
function groupByText(
  guests: readonly GuestRecord[],
  textOf: (guest: GuestRecord) => string,
  keyOf: (text: string) => string,
  personsOf: (guest: GuestRecord) => number = partySize,
): { label: string; guests: GuestRecord[]; persons: number }[] {
  const groups = new Map<string, { label: string; guests: GuestRecord[]; persons: number }>();
  for (const guest of guests) {
    const label = textOf(guest);
    const key = keyOf(label);
    if (key === '') continue;
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { label, guests: [], persons: 0 }));
    group.guests.push(guest);
    group.persons += personsOf(guest);
  }
  return [...groups.values()];
}

export function travelBoard(
  guests: readonly GuestRecord[],
  wedding: Pick<WeddingRecord, 'date'> | undefined,
  locale?: string,
): TravelBoard {
  const travellers = sortGuests(guests, locale).filter((guest) => guest.fromGermany && guest.status !== 'no');

  const days = new Map<Day, TravelDay>();
  const dayOf = (day: Day): TravelDay => {
    let entry = days.get(day);
    if (!entry) {
      days.set(day, (entry = { day, arrivals: [], departures: [], arrivingPersons: 0, departingPersons: 0 }));
    }
    return entry;
  };
  for (const guest of travellers) {
    const persons = partySize(guest);
    const entry: TravelEntry = { guest, persons, lodging: lodgingOf(guest) || undefined };
    if (guest.arrival) {
      const day = dayOf(guest.arrival);
      day.arrivals.push(entry);
      day.arrivingPersons += persons;
    }
    const departure = departureOf(guest);
    if (departure) {
      const day = dayOf(departure);
      day.departures.push(entry);
      day.departingPersons += persons;
    }
  }

  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  const lodgings = groupByText(travellers, lodgingOf, foldText)
    .map((group): Lodging => {
      const arrivals = group.guests.flatMap((guest) => guest.arrival ?? []).sort();
      const departures = group.guests.flatMap((guest) => departureOf(guest) ?? []).sort();
      const from = arrivals[0];
      const to = departures[departures.length - 1];
      return {
        name: group.label,
        guests: group.guests,
        persons: group.persons,
        from,
        // Bei lückenhaften Angaben mehrerer Gäste kann die letzte Abreise vor der ersten Ankunft liegen.
        to: from && to && to < from ? undefined : to,
      };
    })
    .sort((a, b) => collator.compare(a.name, b.name));

  const present = (day: Day): number =>
    travellers.reduce((sum, guest) => {
      const departure = departureOf(guest);
      return guest.arrival && guest.arrival <= day && (!departure || day <= departure) ? sum + partySize(guest) : sum;
    }, 0);

  return {
    days: [...days.values()].sort((a, b) => (a.day < b.day ? -1 : 1)),
    missing: {
      arrival: travellers.filter((guest) => !guest.arrival),
      departure: travellers.filter((guest) => !departureOf(guest)),
      lodging: travellers.filter((guest) => lodgingOf(guest) === ''),
    },
    lodgings,
    atWedding: wedding?.date ? present(wedding.date) : undefined,
    present,
    stay: stayNights,
  };
}

export interface DietGroup {
  label: string;
  guests: GuestRecord[];
  /** Personen, für die die Angabe gilt: je Eintrag eine, wenn nichts anderes vermerkt ist. */
  persons: number;
}

/** Für wie viele Personen des Eintrags die Ernährungsangabe gilt. */
export function dietPersons(guest: Pick<GuestRecord, 'companions' | 'dietCount'>): number {
  return Math.min(partySize(guest), Math.max(1, guest.dietCount ?? 1));
}

/** Ernährungsangaben aller nicht abgesagten Gäste, die häufigste zuerst. */
export function dietSummary(guests: readonly GuestRecord[], locale?: string): DietGroup[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  const coming = sortGuests(guests, locale).filter((guest) => guest.status !== 'no');
  return groupByText(coming, (guest) => (guest.diet ?? '').trim().normalize('NFC'), spellingKey, dietPersons).sort(
    (a, b) => b.persons - a.persons || collator.compare(a.label, b.label),
  );
}
