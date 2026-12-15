// JSON-Sicherung des gesamten Stands. Die Datei enthält alle Datensätze samt Löschmarken, die
// Schema-Version und das Datum – nie Werte, die nur dieses Gerät betreffen (Paar-Code, Schlüssel, Marke).

import { today } from '../model/dates';
import { MIGRATIONS, migrateRecord, type MigrationSteps, type StoredRecord } from '../model/migrations';
import { SCHEMA_VERSION, type AnyRecord } from '../model/types';
import { isValidRecord } from '../model/validate';

export const BACKUP_FORMAT = 'double-joy-backup';

export interface Backup {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  records: AnyRecord[];
}

export function createBackup(records: readonly AnyRecord[], schemaVersion: number = SCHEMA_VERSION): Backup {
  return {
    format: BACKUP_FORMAT,
    schemaVersion,
    exportedAt: new Date().toISOString(),
    records: [...records].sort((a, b) => a.id.localeCompare(b.id)),
  };
}

export function backupFile(backup: Backup): File {
  const text = JSON.stringify(backup, null, 1);
  return new File([text], `double-joy-${today()}.json`, { type: 'application/json' });
}

export type BackupProblem = 'not-json' | 'wrong-format' | 'newer' | 'invalid-record';

export class BackupError extends Error {
  constructor(readonly problem: BackupProblem) {
    super(`Sicherung nicht lesbar: ${problem}`);
    this.name = 'BackupError';
  }
}

/**
 * Liest eine Sicherung, hebt sie bei Bedarf auf die aktuelle Schema-Version und prüft jeden
 * Datensatz. Wirft BackupError, wenn die Datei nicht passt – dann bleibt der Stand unberührt.
 */
export function parseBackup(
  text: string,
  knownVersion: number = SCHEMA_VERSION,
  steps: MigrationSteps = MIGRATIONS,
): AnyRecord[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('not-json');
  }
  const backup = data as Partial<Backup> | null;
  if (
    !backup ||
    backup.format !== BACKUP_FORMAT ||
    typeof backup.schemaVersion !== 'number' ||
    !Array.isArray(backup.records)
  ) {
    throw new BackupError('wrong-format');
  }
  if (backup.schemaVersion > knownVersion) throw new BackupError('newer');

  const seen = new Set<string>();
  const records: AnyRecord[] = [];
  for (const raw of backup.records as unknown[]) {
    if (raw === null || typeof raw !== 'object') throw new BackupError('invalid-record');
    const migrated = migrateRecord(raw as StoredRecord, backup.schemaVersion, knownVersion, steps);
    if (!isValidRecord(migrated) || seen.has(migrated.id)) throw new BackupError('invalid-record');
    seen.add(migrated.id);
    records.push(migrated);
  }
  return records;
}
