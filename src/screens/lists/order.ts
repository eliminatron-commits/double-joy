// Umsortieren: Ein Eintrag tauscht den Platz mit dem nächsten sichtbaren.

import type { ListItemRecord } from '../../lib/model/types';

/** Offene und erledigte Einträge stehen getrennt; verschoben wird nur innerhalb der eigenen Gruppe. */
export function peersOf(items: readonly ListItemRecord[], id: string): ListItemRecord[] {
  const done = items.find((item) => item.id === id)?.done;
  return items.filter((item) => item.done === done);
}

/** Die geänderten Plätze; `items` ist die sortierte Liste. Am Rand ändert sich nichts. */
export function moveItem(
  items: readonly ListItemRecord[],
  id: string,
  delta: 1 | -1,
): Pick<ListItemRecord, 'id' | 'order'>[] {
  const peers = peersOf(items, id);
  const index = peers.findIndex((item) => item.id === id);
  const item = peers[index];
  const neighbour = peers[index + delta];
  if (!item || !neighbour) return [];

  const next = items.filter((entry) => entry !== item);
  next.splice(next.indexOf(neighbour) + (delta === 1 ? 1 : 0), 0, item);

  // Die Plätze bleiben, nur ihre Belegung wechselt. Gleiche Plätze (beide Geräte haben gleichzeitig
  // angelegt) rücken dabei auseinander, sonst bliebe der Tausch ohne Wirkung.
  let last = -Infinity;
  return next.flatMap((entry, at) => {
    const slot = items[at]!.order;
    last = slot > last ? slot : last + 1;
    return entry.order === last ? [] : [{ id: entry.id, order: last }];
  });
}
