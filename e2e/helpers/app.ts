import { expect, type Page } from '@playwright/test';

/** Öffnet die App und wartet, bis die Tab-Leiste da ist. */
export async function openApp(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.locator('[data-tab="overview"]')).toBeVisible();
}

export interface SeedRecord {
  id: string;
  type: string;
  updatedAt: number;
  deleted: boolean;
  [key: string]: unknown;
}

/**
 * Legt Datensätze und Meta-Werte direkt in die IndexedDB der App und lädt neu.
 * Vorher muss die App einmal geöffnet worden sein (die Datenbank existiert dann).
 */
export async function seed(page: Page, records: SeedRecord[], meta: Record<string, unknown> = {}): Promise<void> {
  await page.evaluate(
    async ({ records, meta }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('double-joy');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['records', 'meta'], 'readwrite');
        for (const record of records) tx.objectStore('records').put(record);
        for (const [key, value] of Object.entries(meta)) tx.objectStore('meta').put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { records, meta },
  );
  await page.reload();
  await expect(page.locator('[data-tab="overview"]')).toBeVisible();
}

/** Liest alle Datensätze aus der IndexedDB der App. */
export async function readRecords(page: Page): Promise<SeedRecord[]> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('double-joy');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const records = await new Promise<unknown[]>((resolve, reject) => {
      const request = db.transaction('records').objectStore('records').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return records as never;
  });
}

export async function setLanguage(page: Page, locale: 'de' | 'vi'): Promise<void> {
  await seed(page, [], { locale });
}
