// Formulare arbeiten auf dem Stand, der beim Öffnen galt. Gespeichert werden nur die Felder, die
// im Formular geändert wurden: Was das andere Gerät inzwischen an anderen Feldern desselben
// Datensatzes geändert hat, bleibt so erhalten.

/** Die Felder aus `next`, deren Wert sich gegenüber `initial` unterscheidet. */
export function changedFields<T extends object>(initial: object, next: T): Partial<T> {
  const before = initial as Record<string, unknown>;
  const patch: Partial<T> = {};
  for (const key of Object.keys(next) as (keyof T & string)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(next[key])) patch[key] = next[key];
  }
  return patch;
}
