import { expect, test } from '@playwright/test';
import { expectScreenOk, shoot, simulateSafeArea } from './helpers/layout';

test.describe('Safari-Tab auf dem iPhone', () => {
  test.beforeEach(async ({ page }) => {
    // Nur Safari auf iOS kennt navigator.standalone; `false` heißt: nicht vom Home-Bildschirm gestartet.
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: false }));
  });

  for (const locale of ['de', 'vi'] as const) {
    test(`zeigt zuerst die Installationsanleitung (${locale})`, async ({ page }) => {
      await page.addInitScript((value) => {
        Object.defineProperty(navigator, 'languages', { value: [value] });
      }, locale);
      await page.goto('./');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        locale === 'de' ? 'Auf den Home-Bildschirm legen' : 'Thêm vào Màn hình chính',
      );
      await expect(page.locator('[data-tab]')).toHaveCount(0);
      await expect(page.getByRole('listitem')).toHaveCount(3);
      await simulateSafeArea(page);
      await expectScreenOk(page);
      await shoot(page, `${locale}/install`);
    });
  }

  test('die Sprache lässt sich schon hier umschalten', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('radio', { name: 'Tiếng Việt' }).tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thêm vào Màn hình chính');
  });

  test('„Im Browser fortfahren“ öffnet die App mit dauerhaftem Hinweis', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Trotzdem im Browser fortfahren' }).tap();
    await expect(page.locator('[data-tab="overview"]')).toBeVisible();
    await expect(page.getByText(/^Browser-Ansicht:/)).toBeVisible();
    await page.locator('[data-tab="guests"]').tap();
    await expect(page.getByText(/^Browser-Ansicht:/)).toBeVisible();
  });
});

test('in der installierten App erscheint die Anleitung nicht', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.goto('./');
  await expect(page.locator('[data-tab="overview"]')).toBeVisible();
  await expect(page.getByText(/^Browser-Ansicht:/)).toHaveCount(0);
});
