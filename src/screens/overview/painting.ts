// Aus Zahlen werden Bildteile: Abstand der Boote und Plätze der Laternen.

/** Ab hier beginnt die Annäherung; vorher liegen die Boote am Bildrand. */
const START_DAYS = 540;

/** 0 = am Rand, 1 = Bug an Bug. Ohne Datum liegen die Boote am Rand. */
export function boatProgress(days: number | undefined): number {
  if (days === undefined) return 0;
  return Math.min(1, Math.max(0, 1 - days / START_DAYS));
}

export interface LanternSpot {
  id: number;
  /** Mitte in Hundertsteln der Bildbreite. */
  x: number;
  y: number;
  size: number;
}

/** Mehr Laternen als diese verdecken das Wasser. */
const MAX_LANTERNS = 48;
const GROUPS = 3;

/** Das Wasser der Laternen: hinten unterhalb der Bootsrümpfe, vorn bis zum unteren Rand. */
const FAR = 98;
const NEAR = 119;

/**
 * Plätze in drei Gruppen, die sich gegeneinander bewegen. Der goldene Schnitt verteilt sie gleichmäßig,
 * ohne dass Reihen entstehen; jede neue Laterne lässt die vorhandenen an ihrem Platz. Weiter hinten
 * schwimmen sie kleiner.
 */
export function lanternSpots(count: number): LanternSpot[][] {
  const groups: LanternSpot[][] = Array.from({ length: GROUPS }, () => []);
  for (let id = 0; id < Math.min(count, MAX_LANTERNS); id++) {
    const x = 5 + ((id * 0.6180339887 + 0.31) % 1) * 90;
    const depth = (id * 0.7548776662 + 0.42) % 1;
    groups[id % GROUPS]!.push({ id, x, y: FAR + depth * (NEAR - FAR), size: 3.6 + depth * 6.4 });
  }
  // Hinten zuerst zeichnen, damit nahe Laternen davor liegen.
  return groups.map((group) => group.sort((a, b) => a.y - b.y));
}
