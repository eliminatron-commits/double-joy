// Das Bild in der Mitte des Korbs, je Vorlage eines; Strichstil wie `Icon.svelte` (24er Raster).

import type { ListTemplateKey } from '../../lib/template/list-templates';
import { SYMBOLS } from '../program/symbols';

const LIST_SYMBOLS: Record<ListTemplateKey, string> = {
  betrothalGifts: SYMBOLS.tray,
  suitcase:
    'M4.5 8.2h15v11h-15v-11ZM9 8.2V5h6v3.2M8.3 8.2v11M15.7 8.2v11M7.3 19.2V21M16.7 19.2V21',
  // Reisepass
  documents:
    'M5.5 3.5h13v17h-13v-17ZM12 14a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM8.5 10.5h7M12 7c-1.7 2.2-1.7 4.8 0 7 1.7-2.2 1.7-4.8 0-7ZM9.5 17.3h5',
  photos: SYMBOLS.camera,
  music:
    'M9 17.5V6l10-2.2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 15.3a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM9 9.5l10-2.2',
  emergencyBag:
    'M4 8.5h16v11.2H4V8.5ZM8.8 8.5V5.2h6.4v3.3M12 11.2v5.8M9.1 14.1h5.8',
  // Tragetasche mit Herz
  welcomeBag:
    'M5.3 8.5h13.4l1 12H4.3l1-12ZM8.8 11V6.9a3.2 3.2 0 0 1 6.4 0V11M12 18.3c-1.9-1.2-2.9-2.2-2.9-3.4a1.5 1.5 0 0 1 2.9-.8 1.5 1.5 0 0 1 2.9.8c0 1.2-1 2.2-2.9 3.4Z',
};

/** Eigene Listen: ein schlichter Zettel. */
const OWN = 'M6 3.8h12v16.5H6V3.8ZM9 8.3h6M9 12h6M9 15.7h3.5';

export function listSymbol(tpl: string | undefined): string {
  return LIST_SYMBOLS[tpl as ListTemplateKey] ?? OWN;
}
