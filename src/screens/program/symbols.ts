// Gezeichnete Symbole der Programmpunkte im Strichstil von `Icon.svelte` (24er Raster).

import type { ProgramKey } from '../../lib/template/program';

export const SYMBOLS = {
  // Reisschale mit Stäbchen
  meal: 'M3.8 12.2h16.4a8.2 8.2 0 0 1-4.9 7.1v1.4H8.7v-1.4a8.2 8.2 0 0 1-4.9-7.1ZM6.4 12.2c.3-2.6 2.6-4.3 5.6-4.3 1.5 0 2.8.4 3.8 1.1M13.6 8 18.8 2.9M16.6 9.6l4.6-3.8',
  // Rote Lackdose mit Schleife (mâm quả)
  tray: 'M3.8 11.5h16.4v3.8H3.8v-3.8ZM5.3 11.5a6.8 5 0 0 1 13.4 0M7.2 15.3l-1.4 5.2h12.4l-1.4-5.2M12 6.8C10.8 3.6 7.6 3.4 7.8 5.1c.1 1.3 2.3 1.7 4.2 1.7ZM12 6.8c1.2-3.2 4.4-3.4 4.2-1.7-.1 1.3-2.3 1.7-4.2 1.7Z',
  microphone: 'M12 14.4a3.3 3.3 0 0 0 3.3-3.3V6.3a3.3 3.3 0 0 0-6.6 0v4.8a3.3 3.3 0 0 0 3.3 3.3ZM5.9 11a6.1 6.1 0 0 0 12.2 0M12 17.1v3.6M8.4 20.7h7.2M8.7 7.2h2.1M8.7 10.2h2.1',
  aoDai: 'M10.2 3h3.6v1.8l3.1 1.5 2.9 6.6-2.3 1-2-3.8-.4 2.6 2.6 8.3h-4.6L12 14.8 10.9 21H6.3l2.6-8.3-.4-2.6-2 3.8-2.3-1 2.9-6.6 3.1-1.5V3ZM11 5.2c.4 1.9 1.9 2.9 4.4 3.1',
  // Geschmückter Wagen
  car: 'M5.4 17.4H3.2v-3.7l2.3-1 2.2-4h7.4l3.1 4 2.6.7v4h-2.1M9.2 17.4h5.7M5.5 12.7h12.7M11.4 8.7v4M7.3 19.3a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8ZM16.8 19.3a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8ZM11.4 6.1C9.8 5 9.2 4.3 9.2 3.5a1.15 1.15 0 0 1 2.2-.5 1.15 1.15 0 0 1 2.2.5c0 .8-.6 1.5-2.2 2.6Z',
  // Zwei Kerzen, wie sie bei der Zeremonie vor dem Altar entzündet werden
  candles: 'M5.6 10.8h4v8.4h-4v-8.4ZM14.4 10.8h4v8.4h-4v-8.4ZM7.6 8.4c-1.8-.1-2-2.1 0-5 2 2.9 1.8 4.9 0 5ZM16.4 8.4c-1.8-.1-2-2.1 0-5 2 2.9 1.8 4.9 0 5ZM7.6 8.4v2.4M16.4 8.4v2.4M3.2 19.2h17.6M5.2 21.4h13.6',
  // Ahnenaltar mit Räucherstäbchen
  altar: 'M12 10.7V7M9.4 10.7 8.5 7.4M14.6 10.7l.9-3.3M7 10.7h10v1.1a4 4 0 0 1-4 3.9h-2a4 4 0 0 1-4-3.9v-1.1ZM10.2 15.7v2.3M13.8 15.7v2.3M3 18h18M5.3 18v3M18.7 18v3M12 4.8c-1.5-1.2 1.5-2.1 0-3.3',
  teapot: 'M8 9.4h8c1.7 1.3 2.5 3 2.5 4.9 0 2.2-1.1 4-2.8 5.3H8.3c-1.7-1.3-2.8-3.1-2.8-5.3 0-1.9.8-3.6 2.5-4.9ZM9 9.4a3 2.5 0 0 1 6 0M12 6.9V5.4M5.7 15.9C3.5 15.3 4.2 11.7 2 10.9M17.9 11.7c2.4-1.2 4.2 0 4 2.1-.2 2-1.9 3.3-4 3.2',
  camera: 'M4 7.8h3.3l1.7-2.5h6l1.7 2.5H20a1 1 0 0 1 1 1v9.7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.8a1 1 0 0 1 1-1ZM12 17.1a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4ZM17.8 10.7h.01',
  // Umschlag mit Geldschein (phong bì)
  envelope: 'M5.5 7.8h13v13h-13v-13ZM5.5 10.3c3.7 2.9 9.3 2.9 13 0M12 18.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8.2 7.8V3.3h7.6v4.5M12 5.5h.01',
  // Blumenbogen mit Teppich
  arch: 'M5 19.5v-7.2M5.7 9.9 6.4 8.5M8.4 6.2l1.4-.9M14.2 5.3l1.4.9M17.6 8.5l.7 1.4M19 12.3v7.2M5 12.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6ZM7.3 8.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6ZM12 6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM16.7 8.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6ZM19 12.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6ZM11 11.5 8.3 20.7h7.4L13 11.5',
  cake: 'M3.8 20.7h16.4M5.7 20.7v-4.9h12.6v4.9M7.9 15.8v-4.3h8.2v4.3M10 11.5V8.2h4v3.3M5.7 17.7c1 1.1 2.1 1.1 3.15 0s2.1-1.1 3.15 0 2.1 1.1 3.15 0 2.1-1.1 3.15 0M12 6.1C10.4 5 9.8 4.3 9.8 3.5a1.15 1.15 0 0 1 2.2-.5 1.15 1.15 0 0 1 2.2.5c0 .8-.6 1.5-2.2 2.6Z',
  glasses: 'M7 5.6c-1.3 3.2-1.7 6.3 0 6.9 1.9.6 3.6-2 4.3-5.4L7 5.6ZM7 12.5l-2 6.2M2.8 18l4.4 1.4M6 9.2l4.4 1.4M17 5.6c1.3 3.2 1.7 6.3 0 6.9-1.9.6-3.6-2-4.3-5.4L17 5.6ZM17 12.5l2 6.2M21.2 18l-4.4 1.4M18 9.2l-4.4 1.4M12 4.2V2M9.6 3.6 8.7 2.2M14.4 3.6l.9-1.4',
  dance: 'M8.7 6.3a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4ZM15.6 5.7a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4ZM8.7 8.4c-.9 0-1.3.9-1.1 1.9l.4 2.2c-1.4 2.7-3.2 5-5 6.7 3.3 1.8 7.1 1.9 10.3.3-1.6-2-2.5-4.5-2.9-7M8.7 8.4c1.2 0 1.9 1.6 3.3 2.3l2.7-2.5M10.4 12.5l-.2-2M15.6 7.8c1.6.2 1.9 1.3 1.8 3l-.3 3 .9 7.2M14.7 8.2l-.5 5.6.4 3.5-.6 3.7M14.2 13.8h2.9',
  moon: 'M18.7 15.3A8 8 0 1 1 10 4.2a6.4 6.4 0 0 0 8.7 11.1ZM17 3.3l.8 2.3 2.3.8-2.3.8-.8 2.3-.8-2.3-2.3-.8 2.3-.8.8-2.3ZM21 11.5h.01',
  sunrise: 'M2.8 16.8h18.4M6.5 16.8a5.5 5.5 0 0 1 11 0M12 8.3V5.2M5.7 10.8 3.6 9M18.3 10.8 20.4 9M8.3 7.6 7.2 5.3M15.7 7.6l1.1-2.3M6.5 20.2h11',
} as const;

export type SymbolName = keyof typeof SYMBOLS;

export const SYMBOL_OF: Record<ProgramKey, SymbolName> = {
  familyDinner: 'meal',
  betrothal: 'tray',
  betrothalMeal: 'meal',
  rehearsal: 'microphone',
  familyEve: 'altar',
  makeup: 'aoDai',
  groomDeparture: 'car',
  vuQuy: 'candles',
  ancestors: 'altar',
  tea: 'teapot',
  bridalJourney: 'car',
  thanhHon: 'candles',
  familyLunch: 'meal',
  photos: 'camera',
  guestWelcome: 'envelope',
  entrance: 'arch',
  cakeChampagne: 'cake',
  banquet: 'meal',
  toasts: 'glasses',
  firstDance: 'dance',
  afterParty: 'moon',
  guestBreakfast: 'sunrise',
  laiMat: 'tray',
};
