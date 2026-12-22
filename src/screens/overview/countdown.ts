// Der Countdown in drei Zählweisen. Monate sind Kalendermonate, nicht Pakete von 30 Tagen.

import { addDays, addMonths, diffDays } from '../../lib/model/dates';
import type { Day } from '../../lib/model/types';

export type CountUnit = 'unitDays' | 'unitWeeks' | 'unitMonths';

export interface CountPart {
  unit: CountUnit;
  value: number;
}

/** Abstand von `days` Tagen zum Tag `target`; negative Abstände zählen ab dem Tag vorwärts. */
export function splitDays(days: number, target: Day, mode: 'days' | 'weeks' | 'months'): CountPart[] {
  const size = Math.abs(days);
  const parts: CountPart[] = [];
  if (mode === 'weeks' && size >= 7) {
    parts.push({ unit: 'unitWeeks', value: Math.floor(size / 7) });
    if (size % 7 > 0) parts.push({ unit: 'unitDays', value: size % 7 });
  } else if (mode === 'months') {
    const [from, to] = days >= 0 ? [addDays(target, -size), target] : [target, addDays(target, size)];
    let months = 0;
    while (addMonths(from, months + 1) <= to) months += 1;
    const rest = diffDays(addMonths(from, months), to);
    if (months > 0) parts.push({ unit: 'unitMonths', value: months });
    if (rest > 0 || months === 0) parts.push({ unit: 'unitDays', value: rest });
  } else {
    parts.push({ unit: 'unitDays', value: size });
  }
  return parts;
}
