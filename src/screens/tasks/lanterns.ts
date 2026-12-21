// Die Lichterkette im Kopf: drei durchhängende Bögen mit je vier Laternen. Waagerecht in Hundertsteln der
// Breite, senkrecht in Pixeln – so bleiben die Laternen auf jedem Gerät gleich groß.

const ANCHORS = [
  { x: 0, y: 4 },
  { x: 33.3, y: 12 },
  { x: 66.7, y: 7 },
  { x: 100, y: 14 },
] as const;
const SAG = 24;
const PER_ARC = 4;
/** Länge der Fäden in Pixeln; ungleich, damit die Kette nicht wie abgezirkelt hängt. */
const CORDS = [3, 9, 5, 2, 8, 3, 7, 4, 2, 8, 4, 6] as const;

export const LANTERNS = CORDS.length;

const ARCS = ANCHORS.slice(1).map((to, index) => ({ from: ANCHORS[index]!, to }));

/** Der Bogen als quadratische Kurve: Der Steuerpunkt liegt doppelt so tief wie der Durchhang. */
export const STRING_PATH = ARCS.map(
  ({ from, to }) => `M${from.x} ${from.y}Q${(from.x + to.x) / 2} ${(from.y + to.y) / 2 + 2 * SAG} ${to.x} ${to.y}`,
).join('');

export const LANTERN_SPOTS = CORDS.map((cord, index) => {
  const { from, to } = ARCS[Math.floor(index / PER_ARC)]!;
  const p = ((index % PER_ARC) + 0.5) / PER_ARC;
  return {
    x: from.x + (to.x - from.x) * p,
    y: from.y + (to.y - from.y) * p + 4 * SAG * p * (1 - p),
    cord,
  };
});

/** Wie viele Laternen brennen: ab der ersten erledigten Aufgabe mindestens eine, alle erst am Ziel. */
export function litLanterns(done: number, total: number): number {
  if (done === 0) return 0;
  if (done === total) return LANTERNS;
  return Math.min(LANTERNS - 1, Math.max(1, Math.round((done / total) * LANTERNS)));
}
