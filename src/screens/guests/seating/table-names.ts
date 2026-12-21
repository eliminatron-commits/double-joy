/**
 * Die nächsten `count` freien Tischnamen („Tisch 4“, „Tisch 5“ …). Nie der Name eines vorhandenen Tisches:
 * Nach dem Löschen eines Tisches wäre „Anzahl + 1“ schon vergeben.
 */
export function nextTableNames(existing: readonly string[], count: number, nameOf: (n: number) => string): string[] {
  const used = new Set(existing);
  const names: string[] = [];
  for (let n = existing.length + 1; names.length < count; n += 1) {
    const name = nameOf(n);
    if (!used.has(name)) names.push(name);
  }
  return names;
}
