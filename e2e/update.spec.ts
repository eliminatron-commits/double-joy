// Update-Ablauf und Offline-Start gegen einen Pages-ähnlichen Server mit zwei vorab gebauten Ständen.
// Nur diese Spec erlaubt den Service Worker (siehe CLAUDE.md, WebKit-Rezept).
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const PORT = 4174;
const ORIGIN = `http://localhost:${PORT}`;
const APP = `${ORIGIN}/double-joy/`;
const BUILDS = { a: { time: '2027-01-01T10:00:00.000Z', sha: 'aaaaaaa1111' }, b: { time: '2027-01-02T11:11:11.000Z', sha: 'bbbbbbb2222' } };

test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'allow', baseURL: APP });
test.setTimeout(90_000);

let server: ChildProcess;

async function control(path: string): Promise<void> {
  await fetch(`${ORIGIN}${path}`);
}

test.beforeAll(async () => {
  for (const [name, build] of Object.entries(BUILDS)) {
    execFileSync('npx', ['vite', 'build', '--outDir', `e2e/.builds/${name}`, '--logLevel', 'error'], {
      env: { ...process.env, BUILD_TIME: build.time, GITHUB_SHA: build.sha },
      stdio: 'pipe',
    });
  }
  server = spawn('node', ['e2e/pages-server.mjs'], { env: { ...process.env, PORT: String(PORT), ROOT: 'a' }, stdio: 'pipe' });
  await new Promise<void>((resolve, reject) => {
    server.stdout!.once('data', () => resolve());
    server.once('error', reject);
  });
});

test.afterAll(() => {
  server?.kill();
});

test.beforeEach(async () => {
  await control('/__down?on=0');
  await control('/__root?to=a');
});

async function openControlled(page: Page): Promise<void> {
  await page.goto(APP);
  await expect(page.locator('[data-tab="overview"]')).toBeVisible();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

async function openSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Einstellungen öffnen' }).tap();
  await expect(page.getByTestId('version-line')).toBeVisible();
}

const hint = (page: Page) => page.getByRole('button', { name: 'Aktualisieren' });
/** Bis der Hinweis erscheint, lädt der neue Service Worker den ganzen Precache – unter Last dauert das. */
const INSTALL_TIMEOUT = 20_000;

test('zweiter Deploy: Hinweis erscheint, Tippen aktualisiert genau einmal, Versionszeile zeigt den neuen Stand', async ({ page }) => {
  await openControlled(page);
  await expect(hint(page)).toHaveCount(0); // erste Installation: kein Hinweis
  await openSettings(page);
  await expect(page.getByTestId('version-line')).toContainText('aaaaaaa');
  await expect(page.getByTestId('version-line')).toContainText('01.01.2027');

  await page.getByRole('button', { name: 'Nach Updates suchen' }).tap();
  await expect(page.getByTestId('update-result')).toHaveText('Die App ist aktuell.');

  await control('/__root?to=b'); // neuer Deploy
  await page.getByRole('button', { name: 'Nach Updates suchen' }).tap();
  await expect(page.getByTestId('update-result')).toHaveText('Neue Version gefunden.');
  await expect(hint(page)).toBeVisible({ timeout: INSTALL_TIMEOUT });
  // Kein automatisches Neuladen: Es läuft weiter der alte Stand.
  await expect(page.getByTestId('version-line')).toContainText('aaaaaaa');

  let loads = 0;
  page.on('load', () => (loads += 1));
  await hint(page).tap();
  await expect(page.locator('[data-tab="overview"]')).toBeVisible();
  await expect.poll(() => loads).toBe(1);
  await openSettings(page);
  await expect(page.getByTestId('version-line')).toContainText('bbbbbbb');
  await expect(page.getByTestId('version-line')).toContainText('02.01.2027');
  await page.waitForTimeout(1500);
  expect(loads).toBe(1);
  await expect(hint(page)).toHaveCount(0);
});

test('Rückkehr in die App findet die neue Version', async ({ page }) => {
  await openControlled(page);
  await control('/__root?to=b');
  // iOS holt die App aus dem Hintergrund zurück, ohne neu zu laden: Die Suche hängt an visibilitychange.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(hint(page)).toBeVisible({ timeout: INSTALL_TIMEOUT });
  await expect(page.getByText('Neue Version')).toBeVisible();
});

test('Netz aus und neu laden: die App läuft samt Schrift und Bildern aus dem Precache', async ({ playwright }, testInfo) => {
  // Ein Profil auf der Platte wie auf dem iPhone: Im flüchtigen Profil verliert WebKit nach dem Neuladen
  // gelegentlich den ganzen Speicher der Seite, Datenbanken eingeschlossen.
  const context = await playwright.webkit.launchPersistentContext(testInfo.outputPath('profil'));
  const page = await context.newPage();
  await openControlled(page);
  await control('/__down?on=1');
  await page.reload();
  await expect(page.locator('[data-tab="overview"]')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Double Joy');
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([document.fonts.load('400 16px "Be Vietnam Pro"'), document.fonts.load('600 16px "Be Vietnam Pro"'), document.fonts.load('400 24px "Viaoda Libre"')]);
    return [...document.fonts].filter((face) => face.status === 'loaded').map((face) => `${face.family} ${face.weight}`).sort();
  });
  expect(fonts.map((name) => name.replace(/"/g, ''))).toEqual(['Be Vietnam Pro 400', 'Be Vietnam Pro 600', 'Viaoda Libre 400']);

  // Alle Ebenen des Lackbilds und jede im CSS genannte Textur kommen ohne Netz an.
  await expect.poll(() => page.evaluate(() => {
    const images = [...document.images];
    return images.length > 0 && images.every((image) => image.complete && image.naturalWidth > 0);
  })).toBe(true);
  const textures = await page.evaluate(async () => {
    const css = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => ({ text: rule.cssText, base: sheet.href ?? location.href })));
    const urls = new Set(css.flatMap(({ text, base }) => [...text.matchAll(/url\("?([^")]+)"?\)/g)].map(([, url]) => new URL(url!, base).href)));
    const files = [...urls].filter((url) => url.startsWith(location.origin));
    return Promise.all(files.map(async (url) => ({ url, ok: await fetch(url).then((response) => response.ok, () => false) })));
  });
  expect(textures.length).toBeGreaterThan(0);
  expect(textures.filter(({ ok }) => !ok)).toEqual([]);

  await openSettings(page);
  await page.getByRole('button', { name: 'Nach Updates suchen' }).tap();
  // Ohne Antwort des Browsers gibt die Suche nach zehn Sekunden auf.
  await expect(page.getByTestId('update-result')).toHaveText('Prüfung nicht möglich. Besteht eine Verbindung?', { timeout: 15_000 });

  // Auch die nachgeladenen Teile liegen im Precache: Das PDF entsteht ohne Netz.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Übersicht als PDF' }).tap();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^double-joy-uebersicht-\d{4}-\d{2}-\d{2}\.pdf$/);
  expect(readFileSync((await file.path())!).subarray(0, 4).toString('latin1')).toBe('%PDF');
  await context.close();
});

test('zwei offene Fenster übernehmen die neue Version gemeinsam', async ({ page, context }) => {
  await openControlled(page);
  const second = await context.newPage();
  await openControlled(second);
  await control('/__root?to=b');
  await openSettings(page);
  await page.getByRole('button', { name: 'Nach Updates suchen' }).tap();
  await expect(hint(page)).toBeVisible({ timeout: INSTALL_TIMEOUT });
  await expect(hint(second)).toBeVisible({ timeout: INSTALL_TIMEOUT });

  await hint(page).tap();
  for (const window of [page, second]) {
    await expect(window.locator('[data-tab="overview"]')).toBeVisible();
    await window.getByRole('button', { name: 'Einstellungen öffnen' }).tap();
    await expect(window.getByTestId('version-line')).toContainText('bbbbbbb');
  }
});
