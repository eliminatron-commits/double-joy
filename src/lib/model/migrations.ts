// Migration bei jedem Schemawechsel. Je Versionsschritt eine reine Funktion pro Datensatz.
// Sie läuft beim Start über die lokale Datenbank, beim Import über die Sicherung und beim
// Abgleich über Datensätze, die ein Gerät mit älterem App-Stand geschrieben hat.

import { SCHEMA_VERSION, type AnyRecord } from './types';

/** Ein Datensatz in einer älteren (oder der aktuellen) Schema-Version. */
export type StoredRecord = { id: string; type: string; updatedAt: number; deleted: boolean } & Record<
  string,
  unknown
>;

/** Schritt `n` hebt einen Datensatz von Version n auf n + 1. */
export type MigrationStep = (record: StoredRecord) => StoredRecord;
export type MigrationSteps = Readonly<Record<number, MigrationStep>>;

/** Die Schritte dieser App. */
export const MIGRATIONS: MigrationSteps = {
  // Version 2: Das Paar plant alles gemeinsam – „zuständig“ (Aufgabe) und „bezahlt von“ (Zahlung)
  // fallen weg, Profile werden zur Löschmarke. Zeitstempel bleiben, wie bei jeder Migration.
  1: (record) => {
    if (record.type === 'task') {
      const { assignee: _assignee, ...rest } = record;
      return rest;
    }
    if (record.type === 'payment') {
      const { paidBy: _paidBy, ...rest } = record;
      return rest;
    }
    if (record.type === 'profile') {
      return { id: record.id, type: record.type, updatedAt: record.updatedAt, deleted: true };
    }
    return record;
  },
  // Version 3 bringt nur Neues (Programmpunkte, Listen, Planbeträge je Person oder Tisch); Vorhandenes bleibt, wie es ist.
  // Version 4 gibt einem leeren Titel am Budgetposten eine Bedeutung (heißt wie seine Kategorie, sinkt beim Buchen);
  // eine ältere App zeigte ihn namenlos. Vorhandene Posten haben alle einen Titel und bleiben gleich.
  // Version 5: Der Preis eines Angebots und eines Postens kann je Person oder Tisch mit Zuschlägen gelten, ein Posten
  // mehrere Raten haben, eine Aufgabe sich aus den Daten abhaken; Gästeschätzung und Rücklage sind neue Einzelstücke.
  // Vorhandenes bleibt, wie es ist; eine ältere App rechnete mit falschen Summen.
  // Version 6: Unterlagen fürs Standesamt sind ein neuer Typ, ihre Termine tragen Vorlagen-Schlüssel, die eine ältere
  // App nicht benennen kann. Vorhandenes bleibt, wie es ist.
};

export class NewerSchemaError extends Error {
  constructor(
    readonly found: number,
    readonly known: number,
  ) {
    super(`Schema-Version ${found} ist neuer als die bekannte Version ${known}`);
    this.name = 'NewerSchemaError';
  }
}

/**
 * Hebt einen Datensatz von `fromVersion` auf `toVersion`. Wirft NewerSchemaError, wenn der
 * Datensatz aus einer neueren App stammt – dann darf er nicht angewendet werden.
 */
export function migrateRecord(
  record: StoredRecord,
  fromVersion: number,
  toVersion: number = SCHEMA_VERSION,
  steps: MigrationSteps = MIGRATIONS,
): AnyRecord {
  if (fromVersion > toVersion) throw new NewerSchemaError(fromVersion, toVersion);
  let current = record;
  for (let version = fromVersion; version < toVersion; version += 1) {
    const step = steps[version];
    if (step) current = step(current);
  }
  return current as unknown as AnyRecord;
}
