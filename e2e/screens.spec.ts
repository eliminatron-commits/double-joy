// Bildschirm-Register: jeder Bildschirm und jedes Formular mit festem, erfundenem Datenbestand
// und fester Uhr, in beiden Sprachen. Geprüft werden je Station das Layout (expectScreenOk) und
// die Barrierefreiheit (axe-core, WCAG 2.1 AA); die Bildschirmfotos unter test-results/screens
// dienen der Sichtprüfung.
import { expect, test, type Page } from '@playwright/test';
import { de } from '../src/lib/i18n/de';
import { vi } from '../src/lib/i18n/vi';
import { expectAccessible } from './helpers/a11y';
import { openApp, seed } from './helpers/app';
import { dataset, datasetMeta, FIXED_NOW } from './helpers/dataset';
import { expectNothingCovered, expectScreenOk, shoot, simulateSafeArea } from './helpers/layout';

const dictionaries = { de, vi } as const;
type Locale = keyof typeof dictionaries;

/** Text aus den Sprachdateien der App, damit das Register nicht an Formulierungen hängt. */
function text(locale: Locale, key: string, params: Record<string, string | number> = {}): string {
  let node: unknown = dictionaries[locale];
  for (const part of key.split('.')) node = (node as Record<string, unknown>)[part];
  if (typeof node !== 'string') throw new Error(`kein Text für ${key}`);
  return node.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

async function station(page: Page, locale: Locale, name: string): Promise<void> {
  await simulateSafeArea(page, 'portrait');
  // Erst das Foto: Scheitert die Prüfung, zeigt es den Zustand.
  await shoot(page, `${locale}/${name}`);
  await expectScreenOk(page);
  await expectAccessible(page);
}

for (const locale of ['de', 'vi'] as const) {
  const t = (key: string, params?: Record<string, string | number>): string => text(locale, key, params);

  test.describe(`Bildschirm-Register (${locale})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(FIXED_NOW);
      await openApp(page);
      await seed(page, dataset(), datasetMeta(locale));
    });

    const tab = (page: Page, id: string) => page.locator(`[data-tab="${id}"]`).tap();
    const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
    const row = (page: Page, title: string) => page.getByRole('listitem').filter({ hasText: title }).first();
    const closeSheet = (page: Page) => button(page, t('common.cancel')).tap();

    test('Übersicht und Aufgaben', async ({ page }) => {
      await station(page, locale, 'overview');

      await tab(page, 'tasks');
      await expect(row(page, 'Saal besichtigen')).toContainText(t('tasks.overdue'));
      await station(page, locale, 'tasks');
      await button(page, t('tasks.add')).tap();
      await station(page, locale, 'task-new');
      await closeSheet(page);
      await row(page, 'Menü probieren').getByRole('button').last().tap();
      await station(page, locale, 'task-edit');
    });

    test('Budget', async ({ page }) => {
      await tab(page, 'budget');
      await station(page, locale, 'budget');
      await button(page, t('budget.addItem')).tap();
      await station(page, locale, 'budget-item-new');
      await closeSheet(page);
      await row(page, 'Bankettmenü').getByRole('button').tap();
      await station(page, locale, 'budget-item');
      await button(page, t('budget.addPayment')).tap();
      await station(page, locale, 'payment-new');
      await closeSheet(page);
      await button(page, t('common.edit')).tap();
      await station(page, locale, 'budget-item-edit');
    });

    test('Dienstleister', async ({ page }) => {
      await tab(page, 'vendors');
      await station(page, locale, 'vendors');
      await button(page, t('vendors.add')).tap();
      await station(page, locale, 'vendor-new');
      await closeSheet(page);
      await button(page, t('vendors.compare')).first().tap();
      await expect(page.getByRole('region', { name: t('vendors.compareView.table') })).toBeVisible();
      await station(page, locale, 'vendor-compare');
      await button(page, t('common.back')).tap();
      await row(page, 'Saal Süd').getByRole('button').tap();
      await station(page, locale, 'vendor');
      await button(page, t('vendors.addOffer')).tap();
      await station(page, locale, 'offer-new');
      await closeSheet(page);
      await button(page, t('common.edit')).tap();
      await station(page, locale, 'vendor-edit');
    });

    test('Gäste, Geschenke und Tischplan', async ({ page }) => {
      await tab(page, 'guests');
      await station(page, locale, 'guests');
      await button(page, t('guests.add')).tap();
      await station(page, locale, 'guest-new');
      await button(page, t('common.done')).tap();
      await row(page, 'Gast Eins').getByRole('button').tap();
      await station(page, locale, 'guest-edit');
      await closeSheet(page);

      await page.getByRole('radio', { name: t('guests.views.gifts') }).tap();
      await station(page, locale, 'gifts');
      await button(page, t('gifts.add')).tap();
      await station(page, locale, 'gift-new');
      await closeSheet(page);

      await page.getByRole('radio', { name: t('guests.views.seating') }).tap();
      await station(page, locale, 'seating');
    });

    test('Einstellungen und Kategorien', async ({ page }) => {
      await button(page, t('settings.open')).tap();
      await station(page, locale, 'settings');
      // Auch das Ende der Seite: Der letzte Abschnitt liegt frei über dem Home-Indikator.
      await page.getByTestId('version-line').scrollIntoViewIfNeeded();
      await station(page, locale, 'settings-end');
      await button(page, t('settings.categories.manage')).tap();
      await station(page, locale, 'categories');
      await button(page, t('settings.categories.add')).tap();
      await station(page, locale, 'category-new');
    });

    test('Querformat: die fünf Bereiche bleiben bedienbar', async ({ page }) => {
      await page.setViewportSize({ width: 956, height: 440 });
      for (const id of ['overview', 'tasks', 'budget', 'vendors', 'guests']) {
        await tab(page, id);
        await simulateSafeArea(page, 'landscape');
        await expectNothingCovered(page);
        await shoot(page, `${locale}/landscape-${id}`);
      }
    });
  });
}
