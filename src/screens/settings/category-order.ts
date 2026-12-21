// Reihenfolge der Kategorien: Verschieben ändert so wenige Datensätze wie möglich, damit beim Abgleich
// keine gleichzeitige Umbenennung auf dem anderen Gerät überschrieben wird.

interface Ordered {
  id: string;
  order: number;
}

/**
 * Verschiebt den Eintrag `id` in der sortierten Liste um eine Stelle und liefert die geänderten
 * Reihenfolge-Werte. Die vorhandenen Werte bleiben auf ihren Plätzen; nur wo zwei gleich sind (beide
 * Geräte haben offline etwas angelegt), rücken die folgenden auf.
 */
export function moveCategory(sorted: readonly Ordered[], id: string, step: -1 | 1): Ordered[] {
  const from = sorted.findIndex((entry) => entry.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= sorted.length) return [];
  const next = [...sorted];
  [next[from], next[to]] = [next[to]!, next[from]!];
  let last = -Infinity;
  return next.flatMap((entry, index) => {
    last = Math.max(sorted[index]!.order, last + 1);
    return entry.order === last ? [] : [{ id: entry.id, order: last }];
  });
}
