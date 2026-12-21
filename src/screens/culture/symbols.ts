// Eine kleine Zeichnung je Brauch im Strichstil von `Icon.svelte` (24er Raster). Was es im Festprogramm
// schon gibt (Gabentablett, Hochzeitsauto, Ahnenaltar …), hat hier dasselbe Bild.

import type { CustomKey } from '../../lib/template/culture';
import { SYMBOLS } from '../program/symbols';

export const CUSTOM_SYMBOLS: Record<CustomKey, string> = {
  songHy: SYMBOLS.candles,
  // Kalenderblatt mit Mondsichel
  lunarCalendar:
    'M4.5 5.5h15v15h-15v-15ZM4.5 9.3h15M8.7 3.5v3.8M15.3 3.5v3.8M14.9 16.9a3.4 3.4 0 1 1-2.7-5 2.9 2.9 0 0 0 2.7 5Z',
  // Betelblatt mit Arekanüssen
  damNgo:
    'M9.3 21C4.3 17.8 2.5 14 3.1 9.9c2.4-1.2 4.9-.7 6.2 1.1 1.3-1.8 3.8-2.3 6.2-1.1.6 4.1-1.2 7.9-6.2 11.1ZM9.3 11v6.5M9.3 11c0-3 1.2-5.3 3.8-6.9M13.1 4.1c1.3-.9 2.6-1.2 4-1M17.9 7.3a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2ZM19.3 12.4a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2Z',
  anHoi: SYMBOLS.tray,
  ruocDau: SYMBOLS.car,
  giaTien: SYMBOLS.altar,
  // Teeschale auf ihrem Teller
  teaCeremony:
    'M4.8 10.3h14.4c0 4-2.2 7-5 7.7H9.8c-2.8-.7-5-3.7-5-7.7ZM9.5 18v1.3h5V18M3.8 21.2h16.4M9.3 7.6c-1.3-1.4 1.3-2.2 0-3.8M14.7 7.6c-1.3-1.4 1.3-2.2 0-3.8',
  aoDai: SYMBOLS.aoDai,
  // Kleiderbügel
  colors:
    'M12 9.2V8c1.5-.3 2.4-1.2 2.4-2.4a2.4 2.4 0 0 0-4.8 0M12 9.2l8.7 6.1c1 .8.5 2.4-.8 2.4H4.1c-1.3 0-1.8-1.6-.8-2.4L12 9.2Z',
  // Zwei, die miteinander sprechen
  address:
    'M3.5 4.5H15v8H9.3L6.3 15.3v-2.8H3.5v-8ZM18 8.5h2.5v8.3h-2.3v2.9l-3-2.9h-5v-1.5M7 8.5h4.5',
  phongBi: SYMBOLS.envelope,
  // Päckchen mit Schleife
  gifts:
    'M4.8 11h14.4v9.5H4.8V11ZM3.5 7.5h17V11h-17V7.5ZM12 7.5v13M12 7.5C10.7 4 7.2 3.3 7.4 5.4c.1 1.5 2.5 2.1 4.6 2.1ZM12 7.5c1.3-3.5 4.8-4.2 4.6-2.1-.1 1.5-2.5 2.1-4.6 2.1Z',
  banquet: SYMBOLS.glasses,
  // Elternhaus
  laiMat:
    'M3.2 11.8 12 4l8.8 7.8M5.7 9.7v10.8h12.6V9.7M12 17.7c-2.2-1.4-3.4-2.6-3.4-4a1.8 1.8 0 0 1 3.4-.9 1.8 1.8 0 0 1 3.4.9c0 1.4-1.2 2.6-3.4 4Z',
  // Zersprungener Teller
  polterabend:
    'M10.3 4a8.3 8.3 0 0 0-2.2 15.7l1.7-3.9-2-2.7 2.9-2.7-1.5-3.2 1.1-3.2ZM14.2 3.8a8.3 8.3 0 0 1 4.9 13.2l-3.9-1.9 1.1-3-2.9-2.3 1.9-2.9-1.1-3.1ZM13 17l3.9 2.5-4.3 1.4L13 17Z',
  // Zweimannsäge über dem Stamm
  logSawing:
    'M3 3v5M21 3v5M3 4.8c5.5-1.5 12.5-1.5 18 0M3 7.3l1.8 1.9 1.8-1.9 1.8 1.9 1.8-1.9L12 9.2l1.8-1.9 1.8 1.9 1.8-1.9 1.8 1.9L21 7.3M5.7 18.2a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM5.7 12.2h12.6a3 3 0 0 1 0 6H5.7M5.7 15.2h.01M8.5 18.2 7 21M15.5 18.2 17 21M11.5 15.2h4',
  bouquet:
    'M12 9.3a2.9 2.9 0 1 0 0-5.8 2.9 2.9 0 0 0 0 5.8ZM12 6.4h.01M6.7 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6.7 9.5h.01M17.3 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM17.3 9.5h.01M7.3 12l4.2 6.5M16.7 12l-4.2 6.5M12 9.3v9.2M9.2 21l2.8-2.5 2.8 2.5M10 16.2h4',
  firstDance: SYMBOLS.dance,
};

/** Die Tonzeichen der Aussprachehilfe: fallend, steigend, fallend und steigend, mit Knacken. */
export const TONES_SYMBOL =
  'M4 5l5 5M15 10l5-5M4 15l2.6 3.8L9.2 15M14.3 18.3c1-2.9 2.3-2.9 3-1.5s1.9 1.4 3-1.5';
