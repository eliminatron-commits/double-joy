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

/** Die Schritte dieser App. Version 1 ist die erste; noch gibt es nichts zu migrieren. */
export const MIGRATIONS: MigrationSteps = {};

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
