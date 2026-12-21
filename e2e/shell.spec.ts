import { expect, test } from '@playwright/test';
import { openApp, readRecords, seed, setLanguage } from './helpers/app';
import { expectNothingCovered, expectScreenOk, shoot, simulateSafeArea } from './helpers/layout';

const TABS = ['overview', 'tasks', 'budget', 'vendors', 'guests'] as const;

test('fünf Tabs lassen sich per Tippen wechseln', async ({ page }) => {
  await openApp(page);
  const titles: string[] = [];
  for (const tab of TABS) {
    await page.locator(`[data-tab="${tab}"]`).tap();
    await expect(page.locator(`[data-tab="${tab}"]`)).toHaveAttribute('aria-current', 'page');
    titles.push((await page.getByRole('heading', { level: 1 }).textContent()) ?? '');
  }
  // Die Startseite trägt die Namen des Paars, ohne Angabe den der App.
  expect(titles).toEqual(['Double Joy', 'Aufgaben', 'Budget', 'Dienstleister', 'Gäste']);
});

test('Sprache wechselt ohne Neuladen und bleibt nach dem Neuladen', async ({ page }) => {
  await openApp(page);
  let loads = 0;
  page.on('load', () => (loads += 1));

  await page.getByRole('button', { name: 'Einstellungen öffnen' }).tap();
  await page.getByRole('radio', { name: 'Tiếng Việt' }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cài đặt');
  await expect(page.locator('[data-tab="guests"]')).toHaveText('Khách mời');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  expect(loads).toBe(0);

  await page.reload();
  await expect(page.locator('[data-tab="guests"]')).toHaveText('Khách mời');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
});

test('Daten überstehen ein Neuladen', async ({ page }) => {
  await openApp(page);
  await seed(page, [
    { id: 'g1', type: 'guest', updatedAt: 1000, deleted: false, name: 'Gast Ắng Ễ', side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false },
  ]);
  await page.reload();
  await expect(page.locator('[data-tab="overview"]')).toBeVisible();
  const records = await readRecords(page);
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({ id: 'g1', name: 'Gast Ắng Ễ' });
});

for (const locale of ['de', 'vi'] as const) {
  test(`Bildschirme im Hochformat ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    await openApp(page);
    await setLanguage(page, locale);
    for (const tab of TABS) {
      await page.locator(`[data-tab="${tab}"]`).tap();
      await simulateSafeArea(page, 'portrait');
      await expectScreenOk(page);
      // Eigener Name: Das Bildschirm-Register legt dieselben Tabs mit Daten ab.
      await shoot(page, `${locale}/empty-${tab}`);
    }
    await page.locator('[data-tab="overview"]').tap();
    await page.getByRole('button', { name: locale === 'de' ? 'Einstellungen öffnen' : 'Mở cài đặt', exact: true }).tap();
    await simulateSafeArea(page, 'portrait');
    await expectScreenOk(page);
    await shoot(page, `${locale}/empty-settings`);
  });
}

test('Querformat bricht nicht', async ({ page }) => {
  await page.setViewportSize({ width: 956, height: 440 });
  await openApp(page);
  for (const tab of TABS) {
    await page.locator(`[data-tab="${tab}"]`).tap();
    await simulateSafeArea(page, 'landscape');
    await expectScreenOk(page);
    await shoot(page, `landscape/empty-${tab}`);
  }
});

test('Gegenprobe: die Überdeckungsprüfung schlägt bei fehlender Safe Area an', async ({ page }) => {
  await openApp(page);
  await simulateSafeArea(page, 'portrait');
  // Ohne Abstand rutscht das Kopfband unter die Dynamic Island.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<style>:root{--safe-top:0px!important;--safe-bottom:0px!important;}</style>',
    );
  });
  await expect(expectNothingCovered(page)).rejects.toThrow();
});

test('Start-Rückfall: erscheint, wenn die App nicht rechtzeitig startet, und verschwindet, sobald sie läuft', async ({ page }) => {
  await page.clock.install();
  // Das Programm der App kommt erst an, wenn der Test es freigibt (sehr langsames Netz beim ersten Öffnen).
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/assets/index-*.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('./', { waitUntil: 'commit' });
  const fallback = page.locator('#boot-fallback');
  await expect(fallback).toBeHidden();
  // Erst wenn das Skript des Rückfalls seine Uhr gestellt hat, darf die Zeit springen.
  await expect.poll(() => page.locator('#boot-reload').evaluate((button: HTMLButtonElement) => button.onclick !== null)).toBe(true);
  await page.clock.fastForward(13_000);
  await expect(fallback).toBeVisible();
  await expect(fallback).toContainText('Double Joy konnte nicht starten.');

  release();
  await expect(page.locator('[data-tab="overview"]')).toBeVisible();
  // Die App läuft: Der Rückfall darf nicht deckend darüber liegen bleiben.
  await expect(fallback).toBeHidden();
  await page.locator('[data-tab="tasks"]').tap();
  await expect(page.locator('[data-tab="tasks"]')).toHaveAttribute('aria-current', 'page');
});
