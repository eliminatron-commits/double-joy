// Budget-Start: aus einer Summe wird in Sekunden ein Plan – Schnellwahl, Weglassen, Übernehmen,
// Rückgängig, in beiden Sprachen; dazu das Buchen eines Dienstleisters in einer so geplanten Kategorie.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { cachedRate, seed, setLanguage } from './helpers/app';
import {
  budgetItem,
  checkScreen,
  expectRecord,
  guest,
  liveRecords,
  norm,
  offer,
  openFixed,
  payment,
  RATE,
  rec,
  recordById,
  rowOf,
  saveSheet,
  sheet,
  tab,
  texts,
  TODAY,
  vendor,
  type Texts,
} from './helpers/data';

const CATEGORY_COUNT = 10;
const VENUE = 'tpl:cat:venue';
const mainOf = (page: Page): Locator => page.getByRole('main');
const switchOf = (page: Page, name: string): Locator => page.getByRole('switch', { name, exact: true });
/** Betrag ohne leere Nachkommastellen, wie ihn Schnellwahl und Liste zeigen. */
const whole = (x: Texts, minor: number, currency: 'EUR' | 'VND'): string => x.money(minor, currency).replace(/,00(?=\D*$)/, '');
const planned = async (page: Page): Promise<number> =>
  (await liveRecords(page, 'budgetItem')).reduce((sum, record) => sum + Number(record.plan), 0);

for (const locale of ['de', 'vi'] as const) {
  test(`Budget-Start ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page, [guest('g1', 'Gast Eins', { status: 'yes', companions: 49 })], cachedRate(RATE, TODAY));
    await setLanguage(page, locale);
    await tab(page, 'budget');
    await expect(page.getByRole('heading', { name: x.t('budget.starter.title'), exact: true })).toBeVisible();
    await expect(page.locator('.slice')).toHaveCount(CATEGORY_COUNT);
    await expect(page.getByRole('button', { name: x.t('budget.starter.adopt'), exact: true })).toBeDisabled();
    await checkScreen(page, locale, 'budget-start');

    // Milliarden in Đồng sind der breiteste Fall: im Tablett, im Feld und in den Zeilen.
    await page.getByRole('radio', { name: 'VND', exact: true }).tap();
    await page.getByLabel(x.t('budget.starter.amount'), { exact: true }).fill('12.500.000.000');
    await switchOf(page, x.t('template.categories.venue')).tap();
    await expect(page.locator('.slice')).toHaveCount(CATEGORY_COUNT - 1);
    await expect(rowOf(page, x.t('template.categories.venue'))).toContainText(x.t('budget.starter.off'));
    const total = page.locator('.tray .total');
    await expect(total).toHaveText(x.money(12_500_000_000, 'VND'));
    // Der Betrag bleibt innerhalb der Mitte des Tabletts.
    const inside = await total.evaluate((element) => {
      const text = element.getBoundingClientRect();
      const center = element.parentElement!.getBoundingClientRect();
      return text.left >= center.left && text.right <= center.right;
    });
    expect(inside).toBe(true);
    await expect(mainOf(page)).toContainText(x.tn('budget.perPerson', 50, { amount: x.money(250_000_000, 'VND') }));
    await checkScreen(page, locale, 'budget-start-vnd');

    await page.getByRole('button', { name: x.t('budget.starter.adopt'), exact: true }).tap();
    await expect(page.getByRole('status')).toContainText(x.tn('budget.starter.created', CATEGORY_COUNT - 1));
    await expect(page.getByRole('group', { name: x.t('budget.summary'), exact: true })).toContainText(x.money(12_500_000_000, 'VND'));
    await checkScreen(page, locale, 'budget-start-done');

    // Der genannte Rahmen bleibt stehen und lässt sich antippen.
    const total12 = x.money(12_500_000_000, 'VND');
    await page.getByRole('button', { name: x.t('budget.frame.within', { frame: total12 }), exact: true }).tap();
    const form = sheet(page, x.t('budget.starter.frame'));
    await checkScreen(page, locale, 'budget-frame');
    await form.getByLabel(x.t('budget.starter.amount'), { exact: true }).fill('10.000.000.000');
    await saveSheet(form, x);
    const over = x.t('budget.frame.over', { amount: x.money(2_500_000_000, 'VND'), frame: x.money(10_000_000_000, 'VND') });
    await expect(page.getByRole('button', { name: over, exact: true })).toBeVisible();
    await checkScreen(page, locale, 'budget-frame-over');
  });

  test(`Budget-Start mit Anzeigezoom: Beträge und Namen bleiben ganz (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await page.setViewportSize({ width: 320, height: 693 });
    await openFixed(page, [], cachedRate(RATE, TODAY));
    await setLanguage(page, locale);
    await tab(page, 'budget');
    await page.getByRole('radio', { name: 'VND', exact: true }).tap();
    await page.getByRole('button', { name: x.money(500_000_000, 'VND'), exact: true }).tap();
    await checkScreen(page, locale, 'budget-start-zoom');
    // Kein Wort wird in der Mitte umbrochen, kein Betrag ragt aus seiner Pille.
    const cut = await mainOf(page).evaluate((main) => {
      const range = document.createRange();
      const broken: string[] = [];
      for (const title of main.querySelectorAll('.parts .title')) {
        const text = title.firstChild as Text;
        for (const word of text.data.matchAll(/\S+/g)) {
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          if (range.getClientRects().length > 1) broken.push(word[0]);
        }
      }
      for (const face of main.querySelectorAll('.quick .face')) if (face.scrollWidth > face.clientWidth) broken.push(face.textContent!);
      return broken;
    });
    expect(cut).toEqual([]);
  });
}

test('Schnellwahl, übernehmen und zurücknehmen: Die Posten ergeben genau die Summe und tragen keinen Titel', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, [], cachedRate(RATE, TODAY));
  await tab(page, 'budget');
  await page.getByRole('button', { name: whole(x, 20_000_00, 'EUR'), exact: true }).tap();
  await expect(page.locator('.tray .total')).toHaveText(whole(x, 20_000_00, 'EUR'));
  await expect(rowOf(page, x.t('template.categories.catering'))).toContainText(whole(x, 7_000_00, 'EUR'));

  const adopt = page.getByRole('button', { name: x.t('budget.starter.adopt'), exact: true });
  await adopt.tap();
  await expect.poll(async () => (await liveRecords(page, 'budgetItem')).length).toBe(CATEGORY_COUNT);
  expect(await planned(page)).toBe(20_000_00);
  for (const item of await liveRecords(page, 'budgetItem')) expect(item.title).toBe('');
  // Nach dem Übernehmen steht man oben beim Tablett, nicht am Ende der Liste.
  await expect(page.locator('.tray')).toBeInViewport();

  await page.getByRole('status').getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
  await expect(page.getByRole('heading', { name: x.t('budget.starter.title'), exact: true })).toBeVisible();
  await expect.poll(async () => (await liveRecords(page, 'budgetItem')).length).toBe(0);
  // Die Eingaben stehen noch da.
  await expect(page.getByLabel(x.t('budget.starter.amount'), { exact: true })).toHaveValue('20.000,00');
});

test('ein Posten ohne Titel heißt in jeder Sprache wie seine Kategorie, auch nach dem Bearbeiten', async ({ page }) => {
  const [de, vi] = [texts('de'), texts('vi')];
  await openFixed(page, [
    rec('category', VENUE, { name: '', tpl: 'venue', order: 1 }),
    budgetItem('i1', '', 1_200_00, 'EUR', { categoryId: VENUE }),
  ]);
  await tab(page, 'budget');
  const open = async (x: Texts): Promise<void> => {
    await page.getByRole('heading', { name: x.t('template.categories.venue'), exact: true, level: 3 }).getByRole('button').tap();
    await rowOf(page, x.t('template.categories.venue')).getByRole('button').tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('template.categories.venue'));
  };
  await open(de);
  await page.getByRole('button', { name: de.t('common.edit'), exact: true }).tap();
  const form = sheet(page, de.t('budget.item.editTitle'));
  await expect(form.getByLabel(de.t('common.title'), { exact: true })).toHaveValue(de.t('template.categories.venue'));
  await form.getByLabel(de.t('budget.item.plan'), { exact: true }).fill('1.500');
  await saveSheet(form, de);
  await expectRecord(page, 'i1', { title: '', plan: 1_500_00 });

  await setLanguage(page, 'vi');
  await tab(page, 'budget');
  await open(vi);
});

test('Buchen zieht den Preis vom Planwert der Kategorie ab, derselbe Saal zählt nicht doppelt', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  await seed(
    page,
    [
      rec('category', VENUE, { name: '', tpl: 'venue', order: 1 }),
      budgetItem('i1', '', 1_200_00, 'EUR', { categoryId: VENUE }),
      vendor('v1', 'Saal Eins', { status: 'booked', categoryId: VENUE }),
      offer('o1', 'v1', 'Paket Eins', 27_000_000, 'VND'),
    ],
    cachedRate(RATE, TODAY),
  );
  await tab(page, 'vendors');
  await rowOf(page, 'Saal Eins').getByRole('button').first().tap();
  await page.getByRole('button', { name: x.t('vendors.budget.create'), exact: true }).tap();
  await sheet(page, x.t('vendors.budget.create')).getByText('Paket Eins').tap();
  await expect(page.getByRole('status')).toContainText(
    norm(x.t('vendors.budget.createdAdjusted', { category: x.t('template.categories.venue') })),
  );
  // 27.000.000 ₫ zu 27.000 sind 1.000 €.
  await expectRecord(page, 'budget:v1', { title: 'Saal Eins', plan: 27_000_000, currency: 'VND' });
  await tab(page, 'budget');
  await page.getByRole('button', { name: x.t('template.categories.venue'), exact: true }).tap();
  await expect(rowOf(page, 'Saal Eins')).toContainText(norm(x.money(1000_00, 'EUR')));
  const rest = page.getByRole('listitem').filter({ hasText: x.t('budget.unallocated') });
  await expect(rest).toContainText(norm(x.money(200_00, 'EUR')));
});

test('Eine Anzahlung auf den Anteil zieht beim Buchen auf Wunsch zum Dienstleister um', async ({ page }) => {
  const de = texts('de');
  await openFixed(page);
  await seed(
    page,
    [
      rec('category', VENUE, { name: '', tpl: 'venue', order: 1 }),
      budgetItem('i1', '', 1_200_00, 'EUR', { categoryId: VENUE, dueDate: '2027-06-01' }),
      payment('p1', 'i1', 300_00, 'EUR'),
      vendor('v1', 'Saal Eins', { status: 'booked', categoryId: VENUE }),
      offer('o1', 'v1', 'Paket Eins', 27_000_000, 'VND'),
    ],
    cachedRate(RATE, TODAY),
  );

  const open = async (x: Texts): Promise<Locator> => {
    await tab(page, 'vendors');
    await rowOf(page, 'Saal Eins').getByRole('button').first().tap();
    await page.getByRole('button', { name: x.t('vendors.budget.create'), exact: true }).tap();
    const picker = sheet(page, x.t('vendors.budget.create'));
    await expect(picker.getByText(x.t('vendors.budget.asPlanned'))).toBeVisible();
    return picker;
  };
  for (const locale of ['de', 'vi'] as const) {
    const x = texts(locale);
    await setLanguage(page, locale);
    const picker = await open(x);
    await checkScreen(page, locale, 'budgetposten-uebernehmen');
    await picker.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();
  }

  await setLanguage(page, 'de');
  await (await open(de)).getByText('Paket Eins').tap();
  await expect(page.getByRole('status')).toContainText(norm(de.t('vendors.budget.createdPaid')));
  await expectRecord(page, 'p1', { budgetItemId: 'budget:v1' });
  await tab(page, 'budget');
  await page.getByRole('button', { name: de.t('template.categories.venue'), exact: true }).tap();
  // Oben unter den fälligen Zahlungen, unten in der Kategorie.
  await expect(rowOf(page, 'Saal Eins')).toHaveCount(2);
  await expect(rowOf(page, 'Saal Eins').last()).toContainText(norm(de.money(300_00, 'EUR')));
  await expect(page.getByRole('listitem').filter({ hasText: de.t('budget.unallocated') })).toContainText(
    norm(de.money(200_00, 'EUR')),
  );

  // Der gebuchte Posten steht mit der Frist seines Anteils da; das Formular sagt, woher sie kommt.
  for (const locale of ['de', 'vi'] as const) {
    const x = texts(locale);
    await setLanguage(page, locale);
    await tab(page, 'budget');
    await page.getByRole('button', { name: x.t('template.categories.venue'), exact: true }).tap();
    await rowOf(page, 'Saal Eins').last().getByRole('button').first().tap();
    await page.getByRole('button', { name: x.t('common.edit'), exact: true }).tap();
    const form = sheet(page, x.t('budget.item.editTitle'));
    await expect(form.getByText(x.t('budget.item.dueShared', { title: x.t('template.categories.venue') }))).toBeVisible();
    await expect(form.getByLabel(x.t('budget.item.dueDate'))).toHaveValue('2027-06-01');
    await checkScreen(page, locale, 'posten-mit-frist-des-anteils');
    await form.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();
  }
});
