// Saal und Geld: Angebot bis zum Endpreis, Raten, „Reicht das Geld?“ Monat für Monat und der Gästeregler –
// in beiden Sprachen, mit Layout-Prüfung an jeder Station.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { cachedRate, setLanguage } from './helpers/app';
import {
  budgetItem,
  checkScreen,
  dayPlus,
  estimate,
  expectNoField,
  expectRecord,
  liveRecords,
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
  unfoldCategory,
  vendor,
  vndToEur,
  weddingWith,
  type Texts,
} from './helpers/data';

const mainOf = (page: Page): Locator => page.getByRole('main');
const toast = (page: Page): Locator => page.locator('[role="status"].host');
const VENUE = 'tpl:cat:venue';
const venue = rec('category', VENUE, { name: '', tpl: 'venue', order: 1 });
/** Ausgerechnete Beträge ohne Nachkommastellen. */
const rough = (x: Texts, cents: number): string => x.money(Math.round(cents / 100) * 100, 'EUR').replace(/,00(?=\D*$)/, '');

for (const locale of ['de', 'vi'] as const) {
  test(`Angebot je Tisch mit Service und Steuer: Endpreis, Vergleich, Buchen (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(
      page,
      [
        weddingWith(),
        estimate(183),
        venue,
        vendor('v1', 'Saal Süd', { categoryId: VENUE }),
        vendor('v2', 'Saal Nord', { categoryId: VENUE }),
        offer('o2', 'v2', 'Komplett', 500_000, 'EUR'),
      ],
      cachedRate(RATE, TODAY),
    );
    await setLanguage(page, locale);
    await tab(page, 'vendors');
    await page.getByText('Saal Süd').tap();
    await page.getByRole('button', { name: x.t('vendors.addOffer'), exact: true }).tap();
    const form = sheet(page, x.t('vendors.offer.newTitle'));
    await form.getByLabel(x.t('common.title'), { exact: true }).fill('Paket Gold');
    await form.getByRole('radio', { name: 'VND', exact: true }).tap();
    await form.getByLabel(x.t('vendors.offer.price'), { exact: true }).fill('5.500.000');
    await form.getByRole('radio', { name: x.t('budget.basis.table'), exact: true }).tap();
    await form.getByRole('button', { name: x.t('budget.pricing.more'), exact: true }).tap();
    await form.getByLabel(x.t('budget.pricing.minTable'), { exact: true }).fill('20');
    await form.getByLabel(x.t('budget.pricing.extra', { currency: 'VND' }), { exact: true }).fill('15.000.000');
    await form.getByLabel(x.t('budget.pricing.service'), { exact: true }).fill('5');
    await form.getByLabel(x.t('budget.pricing.tax'), { exact: true }).fill('zehn');
    await expect(form.getByText(x.t('budget.pricing.percentInvalid'))).toBeVisible();
    await expect(form.getByRole('button', { name: x.t('common.save'), exact: true })).toBeDisabled();
    await form.getByLabel(x.t('budget.pricing.tax'), { exact: true }).fill('8');
    // 183 Gäste brauchen 19 Tische, berechnet werden mindestens 20:
    // (20 × 5.500.000 + 15.000.000) × 1,05 × 1,08 = 141.750.000.
    const total = 141_750_000;
    await expect(form).toContainText(x.money(total, 'VND'));
    await expect(form).toContainText(x.t('budget.pricing.minUsed'));
    await checkScreen(page, locale, 'offer-pricing');
    await saveSheet(form, x);
    const [stored] = (await liveRecords(page, 'offer')).filter(({ vendorId }) => vendorId === 'v1');
    expect(stored).toMatchObject({ price: 5_500_000, currency: 'VND', per: 'table', min: 20, extra: 15_000_000, service: 5, tax: 8 });
    await expect(mainOf(page)).toContainText(x.money(total, 'VND'));
    await checkScreen(page, locale, 'vendor-end-price');

    // Der Vergleich nimmt den Endpreis: 5.000 € sind weniger als 5.250 €.
    await tab(page, 'vendors');
    await page.getByRole('button', { name: x.t('vendors.compare') }).first().tap();
    await expect(page.locator('td.best')).toHaveCount(1);
    await expect(page.locator('td.best')).toContainText(x.money(500_000, 'EUR'));
    await expect(mainOf(page)).toContainText(x.money(vndToEur(total, RATE), 'EUR'));
    await checkScreen(page, locale, 'vendor-compare-end-price');

    // Buchen übernimmt die Preisform; mit mehr Gästen wächst der Posten.
    await page
      .getByRole('button', { name: x.t('vendors.compareView.bookNamed', { vendor: 'Saal Süd', offer: 'Paket Gold' }), exact: true })
      .tap();
    await toast(page).getByRole('button', { name: x.t('vendors.budget.create'), exact: true }).tap();
    await expectRecord(page, 'budget:v1', { plan: 5_500_000, currency: 'VND', per: 'table', min: 20, extra: 15_000_000, service: 5, tax: 8 });
    await tab(page, 'budget');
    await expect(page.getByRole('group', { name: x.t('budget.summary'), exact: true })).toContainText(x.money(total, 'VND'));
    await page.getByRole('button', { name: new RegExp(x.t('budget.whatIf.open').replace('?', '\\?')) }).tap();
    const whatIf = sheet(page, x.t('budget.whatIf.title'));
    await checkScreen(page, locale, 'what-if');
    const more = whatIf.getByRole('button', { name: x.t('budget.whatIf.more'), exact: true });
    for (let step = 0; step < 4; step += 1) await more.tap();
    // 220 Gäste, 22 Tische: zwei mehr als die Mindestzahl.
    await expect(whatIf).toContainText(x.tn('budget.whatIf.persons', 220));
    await expect(whatIf).toContainText(x.t('budget.whatIf.costs', { amount: rough(x, vndToEur(2 * 5_500_000 * 1.05 * 1.08, RATE)) }));
    await checkScreen(page, locale, 'what-if-more');
    expect(await recordById(page, 'setting:estimate')).toMatchObject({ total: 183 });
    await whatIf.getByRole('button', { name: x.t('budget.whatIf.adopt'), exact: true }).tap();
    await expectRecord(page, 'setting:estimate', { total: 220 });
    await toast(page).getByRole('button', { name: x.t('common.undo') }).tap();
    await expectRecord(page, 'setting:estimate', { total: 183 });
  });

  test(`Raten vereinbaren, einzeln bezahlen, zurücknehmen (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page, [weddingWith(), budgetItem('b1', 'Posten Saal', 1_000_001, 'EUR')], cachedRate(RATE, TODAY));
    await setLanguage(page, locale);
    await tab(page, 'budget');
    await unfoldCategory(page, x.t('common.noCategory'));
    await rowOf(page, 'Posten Saal').last().getByRole('button').first().tap();
    await page.getByRole('button', { name: x.t('budget.instalments.title'), exact: true }).tap();
    const form = sheet(page, x.t('budget.instalments.title'));
    await checkScreen(page, locale, 'instalments-single');
    await form.getByRole('button', { name: x.t('budget.instalments.quickParts.three'), exact: true }).tap();
    // 30 % und 50 % gerundet, der Rest trägt den Cent.
    await expect(form).toContainText(x.money(300_000, 'EUR'));
    await expect(form).toContainText(x.money(500_001, 'EUR'));
    await expect(form).toContainText(x.money(200_000, 'EUR'));
    await checkScreen(page, locale, 'instalments');
    await saveSheet(form, x);
    const parts = (await recordById(page, 'b1'))!.instalments as { percent?: number }[];
    expect(parts.map(({ percent }) => percent)).toEqual([30, 50, undefined]);

    const first = `${x.money(300_000, 'EUR')}, ${x.t('budget.due.part', { index: 1, count: 3 })}`;
    const pay = page.getByRole('button', { name: x.t('budget.due.payItem', { title: first }), exact: true });
    await expect(pay).toBeVisible();
    await checkScreen(page, locale, 'item-instalments');
    await pay.tap();
    await expect(toast(page)).toContainText(x.t('budget.due.paid', { amount: x.money(300_000, 'EUR') }));
    await expect(mainOf(page)).toContainText(x.t('budget.due.part', { index: 2, count: 3 }));
    await expect(mainOf(page)).not.toContainText(x.t('budget.due.part', { index: 1, count: 3 }));
    expect(await liveRecords(page, 'payment')).toMatchObject([
      { budgetItemId: 'b1', amount: 300_000, date: TODAY, parts: [{ id: expect.any(String), amount: 300_000 }] },
    ]);
    await toast(page).getByRole('button', { name: x.t('common.undo') }).tap();
    await expect(mainOf(page)).toContainText(x.t('budget.due.part', { index: 1, count: 3 }));
    expect(await liveRecords(page, 'payment')).toEqual([]);

    await page.getByRole('button', { name: x.t('budget.instalments.title'), exact: true }).tap();
    await form.getByRole('button', { name: x.t('budget.instalments.remove'), exact: true }).tap();
    await expectNoField(page, 'b1', 'instalments');
    await toast(page).getByRole('button', { name: x.t('common.undo') }).tap();
    await expect(mainOf(page)).toContainText(x.t('budget.due.part', { index: 1, count: 3 }));
  });

  test(`Reicht das Geld? Monat für Monat mit Rücklage (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(
      page,
      [
        weddingWith(),
        budgetItem('b1', 'Posten Saal', 900_000, 'EUR', {
          instalments: [{ id: 'i1', percent: 50, due: { date: dayPlus(TODAY, 90) } }, { id: 'i2', due: { offsetDays: -7 } }],
        }),
        budgetItem('b2', 'Ringe', 100_000, 'EUR'),
        payment('p1', 'b2', 20_000, 'EUR', { date: dayPlus(TODAY, -30) }),
      ],
      cachedRate(RATE, TODAY),
    );
    await setLanguage(page, locale);
    await tab(page, 'budget');
    await rowOf(page, x.t('budget.forecast.setUp')).getByRole('button').tap();
    const form = sheet(page, x.t('budget.savings.title'));
    await form.getByLabel(x.t('budget.savings.saved'), { exact: true }).fill('4.000');
    await form.getByLabel(x.t('budget.savings.monthly', { currency: 'EUR' }), { exact: true }).fill('500');
    await checkScreen(page, locale, 'savings');
    await saveSheet(form, x);
    // `counted` nennt nur Zahlungen vom Tag des Eintrags; ältere fehlen im Topf ohnehin.
    await expectRecord(page, 'setting:savings', { saved: 400_000, monthly: 50_000, currency: 'EUR', asOf: TODAY, counted: [] });

    // Juni 4.000; im September sind es 5.500, davon gehen 4.500 ab. Im Februar 3.500 und 4.500 zu zahlen: 1.000 fehlen.
    // Im März kommen 500 dazu, die Ringe ohne Termin (800) stehen im Monat der Hochzeit: Dann fehlen 1.300.
    const short = x.t('budget.forecast.short', { month: x.month('2028-02'), amount: rough(x, 100_000) });
    await rowOf(page, short).getByRole('button').tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('budget.forecast.page'));
    await expect(mainOf(page)).toContainText(x.t('budget.forecast.most', { month: x.month('2028-03'), amount: rough(x, 130_000) }));
    await expect(mainOf(page)).toContainText(x.tn('budget.forecast.undated', 1, { amount: rough(x, 80_000) }));
    await checkScreen(page, locale, 'forecast-short');

    // Ein Finger auf den Balken liest den Monat vor.
    const plot = (await page.locator('.plot').boundingBox())!;
    await page.touchscreen.tap(plot.x + 4, plot.y + plot.height / 2);
    await expect(page.locator('.reading')).toContainText(x.month(TODAY));
    await expect(page.locator('.reading')).toContainText(x.t('budget.forecast.monthNothing'));

    await page.getByRole('button', { name: x.t('budget.forecast.edit'), exact: true }).tap();
    await form.getByLabel(x.t('budget.savings.monthly', { currency: 'EUR' }), { exact: true }).fill('800');
    await saveSheet(form, x);
    await expect(mainOf(page)).toContainText(x.t('budget.forecast.enough'));
    await checkScreen(page, locale, 'forecast-enough');
  });
}
