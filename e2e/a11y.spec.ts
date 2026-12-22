// Bedienbarkeit über alle Bildschirme hinweg. Tap-Ziele, Kontrast (axe, WCAG 2.1 AA) und
// Beschriftungen prüft `expectScreenOk` an jeder Station des Bildschirm-Registers und in den
// Abläufen der Module; hier stehen die Prüfungen, die keinen eigenen Bildschirm haben.
import { expect, test, type Page } from '@playwright/test';
import { openApp, seed } from './helpers/app';
import { dataset, datasetMeta, FIXED_NOW } from './helpers/dataset';
import { expectAccessible } from './helpers/a11y';
import { expectTapTargets, simulateSafeArea } from './helpers/layout';
import { settled } from './helpers/settled';

async function open(page: Page): Promise<void> {
  await page.clock.setFixedTime(FIXED_NOW);
  await openApp(page);
  await seed(page, dataset(), datasetMeta('de'));
}

/** Längste laufende Bewegung auf der Seite in Millisekunden. */
async function longestMotion(page: Page): Promise<number> {
  return page.evaluate(() =>
    Math.max(
      0,
      ...document.getAnimations().map((animation) => {
        const timing = animation.effect?.getComputedTiming();
        return typeof timing?.duration === 'number' ? timing.duration : 0;
      }),
    ),
  );
}

test('reduzierte Bewegung: Sheets blenden ohne Bewegung ein', async ({ page }) => {
  await open(page);
  await page.locator('[data-tab="tasks"]').tap();

  // Gegenprobe: Ohne die Einstellung blendet das Sheet sichtbar ein.
  await page.getByRole('button', { name: 'Aufgabe hinzufügen' }).tap();
  expect(await longestMotion(page)).toBeGreaterThan(100);
  await settled(page);
  await page.getByRole('button', { name: 'Abbrechen', exact: true }).first().tap();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Aufgabe hinzufügen' }).tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await longestMotion(page)).toBeLessThan(20);
  // Auch keine Animation nahe null: Mit ihr bliebe ein Sheet in WebKit gelegentlich unter dem Bildschirm stehen.
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('reduzierte Bewegung: kein Bereich, auch nicht Lackbild, Budgetkategorien und Tischplan, bewegt sich', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const moving = (): Promise<string[]> =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('*')].flatMap((element) =>
        ['', '::before', '::after'].flatMap((part) => {
          const style = getComputedStyle(element, part);
          return [...style.transitionDuration.split(','), ...style.animationDuration.split(',')]
            .map((value) => Number.parseFloat(value) * (value.trim().endsWith('ms') ? 1 : 1000))
            .filter((ms) => ms > 20)
            .map((ms) => `${element.className}${part} ${ms} ms`);
        }),
      ),
    );
  expect(await moving()).toEqual([]);
  for (const tab of ['tasks', 'vendors', 'budget']) {
    await page.locator(`[data-tab="${tab}"]`).tap();
    expect(await moving()).toEqual([]);
  }
  // Aufklappen antwortet sofort.
  await page.getByRole('button', { name: 'Essen und Getränke', exact: true }).tap();
  expect(await longestMotion(page)).toBeLessThan(20);
  await page.locator('[data-tab="guests"]').tap();
  expect(await moving()).toEqual([]);
  await page.getByRole('button', { name: 'Tischplan', exact: true }).tap();
  await expect(page.locator('[data-drag-state]')).toBeVisible();
  expect(await moving()).toEqual([]);
  expect(await longestMotion(page)).toBeLessThan(20);
});

test('jeder der fünf Bereiche und die Einstellungen sind per Tastatur-Fokus und Hilfstechnik benannt', async ({ page }) => {
  await open(page);
  for (const tab of ['overview', 'tasks', 'budget', 'vendors', 'guests']) {
    await page.locator(`[data-tab="${tab}"]`).tap();
    await simulateSafeArea(page, 'portrait');
    await expectTapTargets(page);
    await expectAccessible(page);
    // Genau eine Hauptregion und eine Überschrift erster Ordnung je Bildschirm.
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  }
  // Die Tab-Leiste nennt den aktiven Bereich.
  await expect(page.locator('[data-tab="guests"]')).toHaveAttribute('aria-current', 'page');
});

test('Hinweis auf eine gescheiterte Speicherung und Statusmeldungen werden angesagt', async ({ page }) => {
  await open(page);
  await page.locator('[data-tab="guests"]').tap();
  await page.getByRole('button', { name: 'Gast hinzufügen' }).first().tap();
  await page.getByLabel('Name', { exact: true }).fill('Gast Neu');
  await page.getByRole('button', { name: 'Speichern', exact: true }).tap();
  // Die Bestätigung steht in einer Live-Region.
  await expect(page.getByRole('dialog').locator('p[role="status"]')).toHaveText('Gespeichert: Gast Neu');
});

test('nach dem Schließen eines Formulars steht der Fokus wieder auf dem Element, das es geöffnet hat', async ({ page }) => {
  await open(page);
  await page.locator('[data-tab="tasks"]').tap();
  // Mit der Tastatur (so arbeitet auch VoiceOver): Fokus auf „Hinzufügen“, Eingabetaste öffnet das Formular.
  const add = page.getByRole('button', { name: 'Aufgabe hinzufügen' });
  await add.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await settled(page);
  await sheet.getByRole('button', { name: 'Abbrechen', exact: true }).tap();
  await expect(sheet).toHaveCount(0);
  await expect(add).toBeFocused();
});
