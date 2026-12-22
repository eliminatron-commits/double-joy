// Wann die Vorschläge der Vorlage dran sind. Die Vorlage rechnet mit anderthalb Jahren Vorlauf. Wer später anfängt,
// hätte sonst am ersten Tag lauter Rückstände: Deshalb verteilen sich die Abstände auf die Zeit, die es wirklich
// gibt. Gespeichert bleibt der Abstand, ausgerechnet wird der Tag.

import { addDays, diffDays } from './dates';
import type { Day } from './types';

/** So lange vor dem Fest beginnt die Vorlage; ab dieser Zeit gelten ihre Abstände unverändert. */
export const FULL_PLAN_DAYS = 548;
/**
 * Die letzten Wochen hängen am Fest und nicht am Planen: Diese Abstände bleiben, wie sie sind. Bei weniger als einem
 * halben Jahr Vorlauf gilt das nur für die zweite Hälfte der Zeit, sonst drängte sich alles davor in wenige Tage.
 */
const FIXED_DAYS = 90;
/** So viel Luft bleibt bis zum ersten Vorschlag. */
const LEAD_DAYS = 14;

/** Der Tag eines Vorschlags mit `offsetDays` zum Fest, wenn seit `planFrom` geplant wird. */
export function suggestedDay(offsetDays: number, weddingDate: Day, planFrom: Day | undefined): Day {
  const before = -offsetDays;
  const span = planFrom ? diffDays(planFrom, weddingDate) : FULL_PLAN_DAYS;
  if (span >= FULL_PLAN_DAYS || span <= 0) return addDays(weddingDate, offsetDays);
  const fixed = Math.min(FIXED_DAYS, Math.floor(span / 2));
  if (before <= fixed) return addDays(weddingDate, offsetDays);
  const first = span - Math.min(LEAD_DAYS, Math.floor(span / 10));
  const share = Math.min(1, (before - fixed) / (FULL_PLAN_DAYS - fixed));
  return addDays(weddingDate, -Math.floor(fixed + share * (first - fixed)));
}
