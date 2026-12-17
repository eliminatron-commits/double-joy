// Verbindung zwischen einem Sheet und den Feldern darin: Ein Feld kann etwas anmelden, das
// unmittelbar vor der Hauptaktion des Sheets („Speichern“) geschieht – und nur dann.

export const SHEET = Symbol('sheet');

export interface SheetContext {
  /** Meldet einen Schritt an, der vor der Hauptaktion läuft; liefert die Abmeldung. */
  beforePrimary(step: () => void): () => void;
}
