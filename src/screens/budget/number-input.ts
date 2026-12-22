// Zahlen aus Textfeldern: undefined = leer, null = unlesbar.

/** Eine ganze Zahl, auch in Dreiergruppen („1.500“). „12,5“ ist keine und darf nicht als 125 gelten. */
export function parseCount(text: string): number | undefined | null {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  if (!/^(\d{1,6}|\d{1,3}[\s.]\d{3})$/.test(trimmed)) return null;
  return Number(trimmed.replace(/\D/g, ''));
}

/** Ein Anteil von 0 bis 100, mit Komma oder Punkt. */
export function parsePercent(text: string): number | undefined | null {
  const trimmed = text.replace(/[\s%]/g, '').replace(',', '.');
  if (trimmed === '') return undefined;
  const value = /^\d{1,3}(\.\d{1,2})?$/.test(trimmed) ? Number(trimmed) : NaN;
  return value >= 0 && value <= 100 ? value : null;
}
