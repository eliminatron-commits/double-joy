import { addDays } from '../../lib/model/dates';
import type { Day } from '../../lib/model/types';

/** Derselbe Tag im nächsten Monat; fehlt er dort, der letzte des Monats. */
export function sameDayNextMonth(day: Day): Day {
  const nextMonth = (of: Day): string => addDays(`${of.slice(0, 7)}-01`, 31).slice(0, 7);
  const month = nextMonth(day);
  const same = `${month}-${day.slice(8)}`;
  const last = addDays(`${nextMonth(`${month}-01`)}-01`, -1);
  return same < last ? same : last;
}
