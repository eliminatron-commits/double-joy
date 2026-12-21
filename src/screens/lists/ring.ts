// Der Rand des Korbs: ein Abschnitt je Eintrag, erledigte golden.

/** Darüber wären einzelne Abschnitte nicht mehr zu erkennen; der Ring ist dann geschlossen. */
export const MAX_SEGMENTS = 24;

/** Bogen als Anteil des Kreises, ab zwölf Uhr im Uhrzeigersinn. */
export interface Arc {
  from: number;
  length: number;
  done: boolean;
}

export function ringArcs(done: number, total: number): Arc[] {
  if (total === 0) return [];
  if (total > MAX_SEGMENTS) {
    const track = { from: 0, length: 1, done: false };
    return done > 0 ? [track, { from: 0, length: done / total, done: true }] : [track];
  }
  const gap = total === 1 ? 0 : Math.min(0.022, 0.4 / total);
  return Array.from({ length: total }, (_, index) => ({
    from: index / total + gap / 2,
    length: 1 / total - gap,
    done: index < done,
  }));
}
