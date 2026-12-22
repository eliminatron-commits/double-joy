// Zahlen aus Textfeldern: undefined = leer, null = unlesbar.

/** Eine ganze Zahl; Tausenderpunkte und Leerzeichen zählen nicht. */
export function parseCount(text: string): number | undefined | null {
  const digits = text.replace(/[\s.,]/g, '');
  if (digits === '') return undefined;
  return /^\d{1,6}$/.test(digits) ? Number(digits) : null;
}

/** Ein Anteil von 0 bis 100, mit Komma oder Punkt. */
export function parsePercent(text: string): number | undefined | null {
  const trimmed = text.replace(/[\s%]/g, '').replace(',', '.');
  if (trimmed === '') return undefined;
  const value = /^\d{1,3}(\.\d{1,2})?$/.test(trimmed) ? Number(trimmed) : NaN;
  return value >= 0 && value <= 100 ? value : null;
}
