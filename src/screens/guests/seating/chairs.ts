// Stühle um einen runden Tisch: Lage und Besetzung für das Saalbild. Reine Rechnung in den Einheiten der
// Zeichnung (Mitte 0/0, Rand 100).

import { partySize, type SeatingPlan, type TableSeating } from '../../../lib/model/selectors';
import type { Side } from '../../../lib/model/types';

/** Abstand der Stühle von der Tischmitte. */
const RING = 84;
const MAX_RADIUS = 15;
/** Darunter wären Initialen nicht mehr lesbar. */
const MIN_RADIUS_FOR_INITIALS = 12;

export interface Chair {
  x: number;
  y: number;
  /** Drehung in Grad; 0 ist oben, im Uhrzeigersinn. */
  angle: number;
  /** Seite der Person, die hier sitzt; ohne Angabe ist der Stuhl frei. */
  side?: Side;
  /** Nur beim Gast selbst: Begleitpersonen haben keinen Namen. */
  initials: string;
  /** Mehr Personen als Plätze: Dieser Stuhl gehört nicht zum Tisch. */
  extra: boolean;
}

export interface ChairRing {
  chairs: Chair[];
  /** Halbmesser eines Stuhls; schrumpft mit der Zahl der Stühle, damit sich keine zwei berühren. */
  radius: number;
  initials: boolean;
}

/** Erster und letzter Namensteil: Bei vietnamesischen Namen steht der Rufname am Ende. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = [...(parts[0] ?? '')][0] ?? '';
  const last = parts.length > 1 ? [...parts.at(-1)!][0]! : '';
  return (first + last).toLocaleUpperCase();
}

export function chairRing(seating: TableSeating): ChairRing {
  const persons = seating.guests.flatMap((guest) =>
    Array.from({ length: partySize(guest) }, (_, index) => ({
      side: guest.side,
      initials: index === 0 ? initialsOf(guest.name) : '',
    })),
  );
  const count = Math.max(seating.table.seats, persons.length);
  // Halbe Strecke zwischen zwei Nachbarn, mit etwas Luft.
  const radius = Math.min(MAX_RADIUS, RING * Math.sin(Math.PI / Math.max(2, count)) * 0.86);
  const chairs = Array.from({ length: count }, (_, index): Chair => {
    const angle = (index * 360) / count;
    const turn = (angle * Math.PI) / 180;
    return {
      x: RING * Math.sin(turn),
      y: -RING * Math.cos(turn),
      angle,
      side: persons[index]?.side,
      initials: persons[index]?.initials ?? '',
      extra: index >= seating.table.seats,
    };
  });
  return { chairs, radius, initials: radius >= MIN_RADIUS_FOR_INITIALS };
}

/** Freie Plätze im Saal. Ein überbelegter Tisch nimmt den anderen keine Plätze weg. */
export function freeSeats(plan: SeatingPlan): number {
  return plan.tables.reduce((sum, { table, occupied }) => sum + Math.max(0, table.seats - occupied), 0);
}
