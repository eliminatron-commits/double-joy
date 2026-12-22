// Bildschirm-Register: jeder Bildschirm und jedes Formular mit festem, erfundenem Datenbestand
// und fester Uhr, in beiden Sprachen. Geprüft werden je Station das Layout (expectScreenOk) und
// die Barrierefreiheit (axe-core, WCAG 2.1 AA); die Bildschirmfotos unter test-results/screens
// dienen der Sichtprüfung.
import { expect, test, type Page } from '@playwright/test';
import { de } from '../src/lib/i18n/de';
import { vi } from '../src/lib/i18n/vi';
import { openApp, seed } from './helpers/app';
import { dataset, datasetMeta, FIXED_NOW } from './helpers/dataset';
import { expectNothingCovered, expectScreenOk, shoot, simulateSafeArea } from './helpers/layout';
import { settled } from './helpers/settled';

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

    const tool = (page: Page, title: string) => page.locator('main .tool').filter({ hasText: title }).tap();
    const back = (page: Page) => button(page, t('common.back')).tap();
    const heading = (page: Page) => page.getByRole('heading', { level: 1 });

    test('Übersicht und Aufgaben', async ({ page }) => {
      await station(page, locale, 'overview');
      await page.locator('main .tool').last().scrollIntoViewIfNeeded();
      await station(page, locale, 'overview-end');
      await button(page, t('overview.quickAdd')).tap();
      await station(page, locale, 'quick-add');
      await closeSheet(page);

      await tab(page, 'tasks');
      await expect(row(page, 'Saal besichtigen')).toContainText(t('tasks.overdue'));
      await station(page, locale, 'tasks');
      await button(page, t('tasks.add')).tap();
      await station(page, locale, 'task-new');
      await closeSheet(page);
      await row(page, 'Menü probieren').getByRole('button').first().tap();
      await station(page, locale, 'task-edit');
    });

    test('Papierkram', async ({ page }) => {
      await tab(page, 'tasks');
      await page.locator('main button:has(.stage)').tap();
      await expect(heading(page)).toHaveText(t('papers.title'));
      await settled(page);
      await station(page, locale, 'papers');
      await row(page, t('papers.items.birthVietnam.title')).getByRole('button').first().tap();
      await station(page, locale, 'paper');
      await button(page, t('common.done')).tap();
      await page.getByRole('main').evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await station(page, locale, 'papers-end');
    });

    test('Kalender, Festprogramm und Listen', async ({ page }) => {
      await tool(page, t('calendar.title'));
      await expect(heading(page)).toHaveText(t('calendar.title'));
      await station(page, locale, 'calendar');
      await button(page, t('calendar.wedding')).tap();
      await station(page, locale, 'calendar-wedding');
      await back(page);

      await tool(page, t('program.title'));
      await expect(heading(page)).toHaveText(t('program.title'));
      await station(page, locale, 'program');
      await button(page, t('program.add')).tap();
      await station(page, locale, 'program-new');
      await closeSheet(page);
      await back(page);

      await tool(page, t('lists.title'));
      await expect(heading(page)).toHaveText(t('lists.title'));
      await station(page, locale, 'lists');
      await row(page, 'Koffer').getByRole('button').tap();
      await expect(heading(page)).toHaveText('Koffer');
      await station(page, locale, 'list');
    });

    test('Bräuche, Sätze und Suche', async ({ page }) => {
      await tool(page, t('culture.title'));
      await expect(heading(page)).toHaveText(t('culture.title'));
      await station(page, locale, 'customs');
      await page.getByRole('radio', { name: t('culture.tabs.phrases'), exact: true }).tap();
      await station(page, locale, 'phrases');
      await back(page);

      await button(page, t('search.title')).tap();
      await expect(heading(page)).toHaveText(t('search.title'));
      const field = page.getByRole('searchbox');
      await field.fill('saal');
      await field.blur();
      await expect(page.locator('[data-tab="overview"]')).toBeVisible();
      await station(page, locale, 'search');
    });

    test('Budget', async ({ page }) => {
      await tab(page, 'budget');
      await station(page, locale, 'budget');
      await button(page, t('budget.addItem')).tap();
      await station(page, locale, 'budget-item-new');
      await closeSheet(page);
      await button(page, 'Essen und Getränke').tap();
      await station(page, locale, 'budget-open');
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
      await back(page);
      await row(page, 'Saal Süd').getByRole('button').first().tap();
      await station(page, locale, 'vendor');
      await button(page, t('vendors.addOffer')).tap();
      await station(page, locale, 'offer-new');
      await closeSheet(page);
      await button(page, t('common.edit')).tap();
      await station(page, locale, 'vendor-edit');
    });

    test('Gäste, Anreise, Geschenke und Tischplan', async ({ page }) => {
      await tab(page, 'guests');
      await station(page, locale, 'guests');
      await button(page, t('guests.add')).tap();
      await station(page, locale, 'guest-new');
      await button(page, t('common.done')).tap();
      await row(page, 'Gast Eins').getByRole('button').first().tap();
      await station(page, locale, 'guest-edit');
      await closeSheet(page);

      await button(page, t('guests.views.travel')).tap();
      await expect(heading(page)).toHaveText(t('travel.title'));
      await station(page, locale, 'travel');
      await back(page);

      await button(page, t('guests.views.gifts')).tap();
      await expect(heading(page)).toHaveText(t('guests.views.gifts'));
      await station(page, locale, 'gifts');
      await button(page, t('gifts.add')).tap();
      await station(page, locale, 'gift-new');
      await closeSheet(page);
      await back(page);

      await button(page, t('guests.views.seating')).tap();
      await expect(heading(page)).toHaveText(t('seating.title'));
      await station(page, locale, 'seating');
      await button(page, t('seating.suggest.open')).tap();
      await station(page, locale, 'seating-suggest');
    });

    test('Einstellungen und Kategorien', async ({ page }) => {
      await button(page, t('settings.open')).tap();
      await station(page, locale, 'settings');
      await button(page, t('settings.wedding.edit')).tap();
      await station(page, locale, 'settings-wedding');
      await closeSheet(page);
      // Auch das Ende der Seite: Der letzte Abschnitt liegt frei über dem Home-Indikator.
      await page.getByRole('main').evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await station(page, locale, 'settings-end');
      await button(page, t('settings.categories.manage')).tap();
      await station(page, locale, 'categories');
      await button(page, t('settings.categories.add')).tap();
      await station(page, locale, 'category-new');
    });

    test('Querformat: die Bereiche und Unterseiten bleiben bedienbar', async ({ page }) => {
      await page.setViewportSize({ width: 956, height: 440 });
      const check = async (name: string): Promise<void> => {
        // Während des Seitenwechsels liegt die neue Seite noch versetzt.
        await settled(page);
        await simulateSafeArea(page, 'landscape');
        await expectNothingCovered(page);
        await shoot(page, `${locale}/landscape-${name}`);
      };
      for (const id of ['tasks', 'budget', 'vendors', 'guests', 'overview']) {
        await tab(page, id);
        await check(id);
      }
      for (const title of ['calendar.title', 'program.title', 'seating.title', 'culture.title'] as const) {
        await tool(page, t(title));
        await expect(heading(page)).toHaveText(t(title));
        await check(title.split('.')[0]!);
        await back(page);
      }
    });
  });
}
