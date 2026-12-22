// Ablauf Suche: Fokus, zuletzt geänderte Einträge, Treffer ohne Tonzeichen, jeder Treffer öffnet sein Ziel,
// die Eingabe übersteht den Weg dorthin und zurück; Layout in beiden Sprachen.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { setLanguage, type SeedRecord } from './helpers/app';
import {
  budgetItem,
  category,
  checkScreen,
  guest,
  offer,
  openFixed,
  rec,
  rowOf,
  sheet,
  task,
  texts,
  vendor,
  VI_NAMES,
  wedding,
  WEDDING,
  type Texts,
} from './helpers/data';

const main = (page: Page): Locator => page.getByRole('main');
const title = (page: Page): Locator => page.getByRole('heading', { level: 1 });

const records = (): SeedRecord[] => [
  wedding(WEDDING),
  category('c1', 'Kategorie Eins', 1),
  task('t1', 'Muster Aufgabe', { categoryId: 'c1', due: { offsetDays: -30 } }),
  guest('g1', VI_NAMES.one, { household: 'Haus Eins', note: 'Bringt das Muster für die Tischkarten mit' }),
  vendor('v1', 'Muster Studio', { categoryId: 'c1', phone: '0900 000 001' }),
  offer('o1', 'v1', 'Muster Angebot', 90_000, 'EUR'),
  budgetItem('i1', 'Muster Posten', 150_000, 'EUR', { categoryId: 'c1' }),
  rec('event', 'e1', { title: 'Muster Punkt', on: { offsetDays: 0 }, start: '17:00', place: 'Saal Süd', dress: '', note: '' }),
  rec('list', 'l1', { name: 'Muster Liste', order: 1 }),
  rec('listItem', 'li1', { listId: 'l1', title: 'Muster Eintrag', order: 1, done: true }),
  rec('table', 'ta1', { name: 'Muster Tisch', seats: 10, order: 1 }),
];

async function openSearch(page: Page, x: Texts): Promise<Locator> {
  await page.getByRole('button', { name: x.t('search.title'), exact: true }).tap();
  await expect(title(page)).toHaveText(x.t('search.title'));
  return page.getByRole('searchbox');
}

const hit = (page: Page, text: string): Locator =>
  main(page).locator('li').filter({ has: page.locator('.title', { hasText: text }) }).getByRole('button');

test('findet ohne Tonzeichen und hebt die Stelle hervor', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, records());
  const field = await openSearch(page, x);
  await expect(field).toBeFocused();
  await expect(page.getByRole('heading', { name: x.t('search.recent') })).toBeVisible();
  await expect(main(page).getByRole('listitem')).toHaveCount(6);

  await field.fill('nguyen');
  await expect(main(page).getByRole('listitem')).toHaveCount(1);
  await expect(page.locator('mark')).toHaveText('Nguyễn');
  await hit(page, VI_NAMES.one).tap();
  await expect(page.getByRole('dialog').getByLabel(x.t('common.name'), { exact: true })).toHaveValue(VI_NAMES.one);
});

test('jeder Treffer öffnet genau sein Ziel, die Eingabe bleibt', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, records());
  const field = await openSearch(page, x);
  await field.fill('muster');

  for (const [text, form] of [
    ['Muster Aufgabe', x.t('tasks.editTitle')],
    ['Muster Punkt', x.t('program.editTitle')],
  ] as const) {
    await hit(page, text).tap();
    const dialog = sheet(page, form);
    await expect(dialog.getByLabel(x.t('common.title'), { exact: true })).toHaveValue(text);
    await dialog.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();
    await expect(dialog).toBeHidden();
  }

  // Ein erledigter Eintrag: Seine Liste klappt den Abschnitt auf und zeigt ihn.
  await hit(page, 'Muster Eintrag').tap();
  await expect(title(page)).toHaveText('Muster Liste');
  await expect(rowOf(page, 'Muster Eintrag')).toBeInViewport();
  await page.getByRole('button', { name: x.t('common.back'), exact: true }).tap();
  await expect(field).toHaveValue('muster');

  for (const [text, heading, tabId] of [
    ['Muster Posten', 'Muster Posten', 'budget'],
    ['Muster Angebot', 'Muster Studio', 'vendors'],
  ] as const) {
    await hit(page, text).tap();
    await expect(title(page)).toHaveText(heading);
    await expect(page.locator(`[data-tab="${tabId}"]`)).toHaveAttribute('aria-current', 'page');
    await page.locator('[data-tab="overview"]').tap();
    await expect(field).toHaveValue('muster');
  }

  // Der Tisch steht gleich offen da; nach dem Schließen bleibt der Saal.
  await hit(page, 'Muster Tisch').tap();
  await expect(sheet(page, 'Muster Tisch')).toBeVisible();
  await sheet(page, 'Muster Tisch').getByRole('button', { name: x.t('common.done'), exact: true }).tap();
  await expect(title(page)).toHaveText(x.t('seating.title'));
  await page.locator('[data-tab="overview"]').tap();

  await field.fill('vielen dank');
  await hit(page, 'Cảm ơn nhiều').tap();
  await expect(page.getByRole('dialog').getByText('Cảm ơn nhiều')).toBeVisible();
});

for (const locale of ['de', 'vi'] as const) {
  test(`Suche ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page, records());
    await setLanguage(page, locale);
    const field = await openSearch(page, x);
    await checkScreen(page, locale, 'search');
    await field.fill('muster');
    // Ohne Tastatur: Sonst liegt sie über dem unteren Rand, den die Prüfung ansieht.
    await field.blur();
    await expect(page.locator('[data-tab="overview"]')).toBeVisible();
    await checkScreen(page, locale, 'search-results');
    await main(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await checkScreen(page, locale, 'search-results-end');
    await main(page).evaluate((el) => el.scrollTo(0, 0));
    await field.fill('gibtesnichtgibtesnichtgibtesnichtgibtesnicht');
    await expect(page.getByText(x.t('search.noResultsHint'))).toBeVisible();
    await checkScreen(page, locale, 'search-none');
  });
}
