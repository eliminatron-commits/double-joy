import { store } from '../../../lib/db/store.svelte';
import { seatId } from '../../../lib/model/ids';
import { tableOfGuest } from '../../../lib/model/selectors';

/** Kennung des Ablageziels „Ohne Tisch“ (Tischkennungen sind zufällige UUIDs). */
export const NO_TABLE = 'none';

/**
 * Setzt einen Gast an einen Tisch; undefined = ohne Tisch. Geschrieben wird immer der Sitzplatz
 * mit der festen Kennung: So gibt es je Gast höchstens einen, auch wenn beide Geräte ihn umsetzen.
 */
export function seatGuest(guestId: string, tableId: string | undefined): void {
  // Beim Ziehen zeigt die Ansicht den eingefrorenen Stand (V24): Hat das andere Gerät den Tisch
  // oder den Gast inzwischen gelöscht, wirkt das Ablegen wie ein Abbruch.
  if (!store.get('guest', guestId)) return;
  if (tableId !== undefined && !store.get('table', tableId)) return;
  if (tableOfGuest(guestId, store.list('seat'), store.list('table'))?.id === tableId) return;
  const id = seatId(guestId);
  // Ein vorhandener Sitzplatz wird nur im Tisch geändert, damit unbekannte Felder (neuere App-Version
  // auf dem anderen Gerät) erhalten bleiben; `tableId: undefined` leert das Feld.
  if (store.get('seat', id)) void store.update('seat', id, { tableId });
  else void store.create('seat', { guestId, tableId }, id);
}
