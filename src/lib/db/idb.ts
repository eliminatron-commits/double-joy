// IndexedDB-Zugang über idb. Eine Verbindung; geht sie verloren (iOS nach langer Zeit im
// Hintergrund), wird neu geöffnet und der Vorgang einmal wiederholt.

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { StoredRecord } from '../model/migrations';

export const DB_NAME = 'double-joy';
/** Version der Store-Struktur (nicht des Datensatz-Schemas). */
export const DB_VERSION = 1;

export interface OutboxEntry {
  id: string;
  queuedAt: number;
}

export interface DoubleJoyDb extends DBSchema {
  /** Alle Datensätze samt Löschmarken. */
  records: { key: string; value: StoredRecord; indexes: { type: string } };
  /** Warteschlange: je geändertem Datensatz höchstens ein Eintrag. */
  outbox: { key: string; value: OutboxEntry };
  /** Schlüssel–Wert, nur dieses Gerät. */
  meta: { key: string; value: unknown };
}

export type Db = IDBPDatabase<DoubleJoyDb>;

/** Nach dieser Zeit gilt ein Vorgang als hängengeblieben (iOS: Transaktion, die nie endet). */
export const WRITE_TIMEOUT_MS = 5000;

class StalledError extends Error {
  constructor() {
    super('IndexedDB antwortet nicht');
    this.name = 'StalledError';
  }
}

function isConnectionLost(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === 'InvalidStateError' ||
    error.name === 'UnknownError' ||
    error.name === 'StalledError' ||
    /connection.*(lost|clos)/i.test(error.message)
  );
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stalled = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new StalledError()), WRITE_TIMEOUT_MS);
  });
  return Promise.race([work, stalled]).finally(() => clearTimeout(timer));
}

export class Database {
  #db: Db | null = null;
  #opening: Promise<Db> | null = null;

  constructor(readonly name: string = DB_NAME) {}

  async #connection(): Promise<Db> {
    if (this.#db) return this.#db;
    this.#opening ??= openDB<DoubleJoyDb>(this.name, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const records = db.createObjectStore('records', { keyPath: 'id' });
          records.createIndex('type', 'type');
          db.createObjectStore('outbox', { keyPath: 'id' });
          db.createObjectStore('meta');
        }
      },
    }).then((db) => {
      // Ein anderes Fenster will die Struktur ändern: Verbindung freigeben.
      db.addEventListener('versionchange', () => this.close());
      db.addEventListener('close', () => {
        if (this.#db === db) this.#db = null;
      });
      this.#db = db;
      this.#opening = null;
      return db;
    });
    try {
      return await this.#opening;
    } catch (error) {
      this.#opening = null;
      throw error;
    }
  }

  /**
   * Führt `work` mit der Verbindung aus. Bei verlorener Verbindung oder einem Vorgang, der nicht
   * endet, wird neu geöffnet und einmal wiederholt; alle Schreibvorgänge der App sind dafür
   * wiederholbar (vollständige `put`). In `work` stehen nur IndexedDB-Anfragen, kein anderes `await`.
   */
  async run<T>(work: (db: Db) => Promise<T>): Promise<T> {
    try {
      return await withTimeout(this.#connection().then(work));
    } catch (error) {
      if (!isConnectionLost(error)) throw error;
      this.close();
      return await withTimeout(this.#connection().then(work));
    }
  }

  close(): void {
    this.#db?.close();
    this.#db = null;
  }
}
