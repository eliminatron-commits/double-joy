// Die Rosette: gekreuzte Linienzüge wie der Sicherheitsdruck auf Urkunden. Jeder erledigte Schritt färbt einen.

/** Mehr Züge wären nicht mehr zu unterscheiden; darüber steht ein Zug für mehrere Schritte. */
export const MAX_CURVES = 24;
/** So viele braucht das Muster, damit es geschlossen wirkt. */
const MIN_CURVES = 12;

export interface Curve {
  /** Drehung in Grad. */
  angle: number;
  inked: boolean;
}

/** Goldener Schnitt: Jeder weitere Punkt auf dem Kreis fällt in die größte Lücke. */
const GOLDEN = (Math.sqrt(5) - 1) / 2;

export function rosette(done: number, total: number): Curve[] {
  const count = Math.min(MAX_CURVES, Math.max(MIN_CURVES, total));
  // Ganz gefärbt nur, wenn wirklich alles erledigt ist.
  const inked = total === 0 ? 0 : done >= total ? count : Math.floor((done / total) * count);
  // In welcher Reihenfolge die Züge Farbe bekommen: über das Muster verteilt statt im Kreis herum.
  const turns = Array.from({ length: count }, (_, turn) => turn).sort((a, b) => ((a * GOLDEN) % 1) - ((b * GOLDEN) % 1));
  return turns
    .map((turn, index) => ({ angle: (index * 180) / count, inked: turn < inked }))
    // Gefärbte liegen oben.
    .sort((a, b) => Number(a.inked) - Number(b.inked));
}
