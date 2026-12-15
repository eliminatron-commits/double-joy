// Der heutige Kalendertag, reaktiv: Er wird bei der Rückkehr in die App und um Mitternacht erneuert,
// damit „überfällig“ und der Countdown stimmen, auch wenn die App tagelang offen bleibt.

import { today } from './model/dates';

export const clock = $state({ today: today() });

let timer: ReturnType<typeof setTimeout> | undefined;

function refresh(): void {
  const now = today();
  if (clock.today !== now) clock.today = now;
  clearTimeout(timer);
  const midnight = new Date();
  midnight.setHours(24, 0, 1, 0);
  timer = setTimeout(refresh, midnight.getTime() - Date.now());
}

export function startClock(): void {
  refresh();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refresh();
  });
}
