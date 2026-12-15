import { expect, test } from '@playwright/test';
import { openApp, readRecords, seed, type SeedRecord } from './helpers/app';
import { sharedFiles, stubShare } from './helpers/share';

const RECORDS: SeedRecord[] = [
  { id: 'g1', type: 'guest', updatedAt: 1000, deleted: false, name: 'Mẫu Ắng', side: 'bride', household: 'Haus Eins', status: 'yes', companions: 2, note: 'Notiz ễ', fromGermany: false },
  { id: 'g2', type: 'guest', updatedAt: 1500, deleted: true },
  { id: 't1', type: 'task', updatedAt: 2000, deleted: false, title: 'Aufgabe Eins', due: { offsetDays: -90 }, assignee: 'both', done: false, note: '' },
  { id: 'setting:wedding', type: 'wedding', updatedAt: 2500, deleted: false, date: '2028-02-05' },
];

const sorted = (records: SeedRecord[]) => [...records].sort((a, b) => a.id.localeCompare(b.id));

async function openSettings(page: import('@playwright/test').Page): Promise<void> {
  await page.getByRole('button', { name: 'Einstellungen öffnen' }).tap();
}

async function clearData(page: import('@playwright/test').Page): Promise<void> {
  // „Daten leeren“ ist ein Testschritt (wie eine Neuinstallation), kein Knopf der App.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase('double-joy');
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
        request.onblocked = () => resolve();
      }),
  );
  await page.reload();
  await expect(page.locator('[data-tab="overview"]')).toBeVisible();
  expect(await readRecords(page)).toEqual([]);
}

test('Export über das Teilen-Menü → Daten leeren → Import ergibt den identischen Stand', async ({ page }) => {
  await stubShare(page);
  await openApp(page);
  await seed(page, RECORDS);
  await openSettings(page);
  await expect(page.getByText('Noch keine Sicherung exportiert.')).toBeVisible();
  await page.getByRole('button', { name: 'Sicherung exportieren' }).tap();
  await expect(page.getByText(/^Letzte Sicherung:/)).toBeVisible();

  const [file] = await sharedFiles(page);
  expect(file!.name).toMatch(/^double-joy-\d{4}-\d{2}-\d{2}\.json$/);
  expect(file!.type).toBe('application/json');
  const backup = JSON.parse(file!.text) as { format: string; schemaVersion: number; records: SeedRecord[] };
  expect(backup.format).toBe('double-joy-backup');
  expect(sorted(backup.records)).toEqual(sorted(RECORDS));

  await clearData(page);
  await openSettings(page);
  page.once('dialog', (dialog) => {
    expect(dialog.message()).toContain('3 Einträge');
    void dialog.accept();
  });
  await page.locator('input[type="file"]').setInputFiles({ name: file!.name, mimeType: 'application/json', buffer: Buffer.from(file!.text) });
  await expect(page.getByText('Die Sicherung wurde eingespielt.')).toBeVisible();
  expect(sorted(await readRecords(page))).toEqual(sorted(RECORDS));

  // Der Stand übersteht auch das Neuladen.
  await page.reload();
  await expect(page.locator('[data-tab="overview"]')).toBeVisible();
  expect(sorted(await readRecords(page))).toEqual(sorted(RECORDS));
});

test('ohne Teilen-Menü wird die Sicherung heruntergeladen', async ({ page }) => {
  await openApp(page);
  await seed(page, RECORDS);
  await openSettings(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Sicherung exportieren' }).tap();
  expect((await download).suggestedFilename()).toMatch(/^double-joy-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(page.getByText('Die Datei wurde heruntergeladen.')).toBeVisible();
});

test('Abbruch des Teilen-Menüs ist kein Fehler und lädt nichts herunter', async ({ page }) => {
  await stubShare(page, 'cancel');
  await openApp(page);
  await openSettings(page);
  let downloads = 0;
  page.on('download', () => (downloads += 1));
  await page.getByRole('button', { name: 'Sicherung exportieren' }).tap();
  await expect(page.getByRole('button', { name: 'Sicherung exportieren' })).toBeEnabled();
  await expect(page.getByText('Noch keine Sicherung exportiert.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(downloads).toBe(0);
});

test('abgelaufene Nutzergeste: ein zweiter Tipp teilt die fertige Datei', async ({ page }) => {
  await stubShare(page, 'expired');
  await openApp(page);
  await openSettings(page);
  await page.getByRole('button', { name: 'Sicherung exportieren' }).tap();
  await expect(page.getByRole('button', { name: 'Jetzt teilen' })).toBeVisible();
});

test('scheitert das Teilen, wird der Download angeboten statt ausgelöst', async ({ page }) => {
  await stubShare(page, 'fail');
  await openApp(page);
  await openSettings(page);
  let downloads = 0;
  page.on('download', () => (downloads += 1));
  await page.getByRole('button', { name: 'Sicherung exportieren' }).tap();
  await expect(page.getByText('Teilen hat nicht geklappt.')).toBeVisible();
  expect(downloads).toBe(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Herunterladen' }).tap();
  await download;
});

test('eine fremde Datei wird abgelehnt und ändert nichts', async ({ page }) => {
  await openApp(page);
  await seed(page, RECORDS);
  await openSettings(page);
  await page.locator('input[type="file"]').setInputFiles({ name: 'falsch.json', mimeType: 'application/json', buffer: Buffer.from('{"hallo":1}') });
  await expect(page.getByRole('alert')).toHaveText('Die Datei ist keine Sicherung von Double Joy.');
  expect(sorted(await readRecords(page))).toEqual(sorted(RECORDS));
});
