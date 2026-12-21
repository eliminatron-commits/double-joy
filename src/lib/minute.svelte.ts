// Die laufende Minute, reaktiv: für die Jetzt-Linie im Festprogramm. Nur in Komponenten verwenden,
// der Zeitgeber endet mit ihnen.

import { today } from './model/dates';
import type { Day, Time } from './model/types';

export interface Minute {
  readonly day: Day;
  readonly time: Time;
}

/** Tests geben eine eigene Uhr vor. */
export function useMinute(now: () => Date = () => new Date()): Minute {
  let at = $state.raw(now());

  // Zur vollen Minute und bei der Rückkehr in die App: Im Hintergrund hält iOS Zeitgeber an.
  $effect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = (): void => {
      // `at` hier nicht lesen: Der Effekt hinge sonst von dem ab, was er selbst setzt.
      const current = now();
      at = current;
      clearTimeout(timer);
      timer = setTimeout(tick, 60_000 - (current.getTime() % 60_000));
    };
    const onvisible = (): void => {
      if (document.visibilityState === 'visible') tick();
    };
    tick();
    document.addEventListener('visibilitychange', onvisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onvisible);
    };
  });

  const day = $derived(today(at));
  const time = $derived<Time>(`${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`);
  return {
    get day() {
      return day;
    },
    get time() {
      return time;
    },
  };
}
