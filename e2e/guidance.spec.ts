// Die App führt: Gästezahl schätzen, Lagebild der Startseite, Aufgaben, die sich selbst abhaken, und der
// aufgefrischte Plan – in beiden Sprachen, mit Layout-Prüfung an jeder Station.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { cachedRate, seed, setLanguage } from './helpers/app';
import {
  budgetItem,
  checkScreen,
  dayPlus,
  expectRecord,
  FIXED_NOW,
  guest,
  liveRecords,
  offer,
  openFixed,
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
  WEDDING,
} from './helpers/data';

const mainOf = (page: Page): Locator => page.getByRole('main');
const lead = (page: Page): Locator => page.locator('.focus .mood');
const toast = (page: Page): Locator => page.locator('[role="status"].host');
const weddingWith = (data: Record<string, unknown>) => rec('wedding', 'setting:wedding', { date: WEDDING, planFrom: TODAY, ...data });

for (const locale of ['de', 'vi'] as const) {
  test(`Gästezahl schätzen: von der Frage bis zu Budget und Tischen (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page, [weddingWith({})], cachedRate(RATE, TODAY));
    await setLanguage(page, locale);
    await expect(lead(page)).toContainText(x.t('overview.focus.mood.start'));
    await checkScreen(page, locale, 'focus-start');

    await rowOf(page, x.t('overview.focus.askGuests')).getByRole('button').tap();
    const form = sheet(page, x.t('guests.estimate.title'));
    await checkScreen(page, locale, 'estimate');
    await form.getByRole('button', { name: '150', exact: true }).tap();
    await expect(form).toContainText(x.tn('guests.estimate.tables', 15));

    // Aufgeteilt bleibt die Summe; jede Seite lässt sich einzeln ändern.
    await form.getByRole('switch', { name: x.t('guests.estimate.split'), exact: true }).tap();
    await expect(form.getByLabel(x.t('guests.estimate.sides.bride'), { exact: true })).toHaveValue('75');
    await form.getByLabel(x.t('guests.estimate.sides.bride'), { exact: true }).fill('90');
    await form.getByLabel(x.t('guests.estimate.sides.both'), { exact: true }).fill('20');
    await expect(form).toContainText(x.tn('guests.estimate.sum', 185));
    await checkScreen(page, locale, 'estimate-split');
    await saveSheet(form, x);
    await expectRecord(page, 'setting:wedding', { estimate: { total: 185, split: { bride: 90, groom: 75, both: 20 } } });
    await expect(mainOf(page)).not.toContainText(x.t('overview.focus.askGuests'));

    // Budget-Start rechnet damit, die Gästeseite nennt beide Zahlen.
    await tab(page, 'budget');
    const amount = page.getByLabel(x.t('budget.starter.amount'), { exact: true });
    await amount.fill('37.000');
    await amount.blur();
    await expect(mainOf(page)).toContainText(x.tn('budget.perPerson', 185, { amount: x.money(20_000, 'EUR') }));
    await checkScreen(page, locale, 'budget-start-estimate');
    await tab(page, 'guests');
    await expect(mainOf(page)).toContainText(x.t('guests.estimate.listed', { n: 0, of: 185 }));
    await checkScreen(page, locale, 'guests-empty-estimate');

    await seed(page, [guest('g1', 'Gast Eins', { status: 'yes', companions: 63 }), guest('g2', 'Gast Zwei', { status: 'no', companions: 5 })]);
    await tab(page, 'guests');
    // Absagen gehören zu den Eingetragenen, erwartet werden sie nicht mehr.
    await expect(mainOf(page).locator('.expected .number')).toHaveText('179');
    await mainOf(page).getByRole('button', { name: x.t('guests.estimate.listed', { n: 70, of: 185 }) }).tap();
    await checkScreen(page, locale, 'estimate-listed');
    await sheet(page, x.t('guests.estimate.title')).getByRole('switch', { name: x.t('guests.estimate.close') }).tap();
    await saveSheet(sheet(page, x.t('guests.estimate.title')), x);
    await expect(mainOf(page).locator('.expected .number')).toHaveText('64');
    await expect(mainOf(page)).toContainText(x.t('guests.estimate.closed'));
  });

  test(`Lagebild: was dran ist, was klemmt, was danach kommt (${locale})`, async ({ page }) => {
    const x = texts(locale);
    const inTwoDays = dayPlus(TODAY, 2);
    await openFixed(
      page,
      [
        weddingWith({
          estimate: { total: 120 },
          budget: { amount: 2_000_000, currency: 'EUR' },
          savings: { saved: 100_000, monthly: 10_000, currency: 'EUR', asOf: TODAY, at: 1 },
        }),
        rec('category', 'tpl:cat:venue', { name: '', tpl: 'venue', order: 1 }),
        rec('category', 'tpl:cat:photoVideo', { name: '', tpl: 'photoVideo', order: 2 }),
        vendor('v1', 'Studio Ảnh Mẫu', { categoryId: 'tpl:cat:photoVideo', status: 'booked' }),
        vendor('v2', 'Saal Süd', { categoryId: 'tpl:cat:venue' }),
        offer('o2', 'v2', 'Paket', 900_000, 'EUR'),
        budgetItem('b1', 'Ringe', 80_000, 'EUR', { dueDate: inTwoDays }),
        budgetItem('b2', 'Posten Saal', 900_000, 'EUR', { dueDate: dayPlus(TODAY, 60) }),
        rec('task', 'tpl:task:venue', { title: '', tpl: 'venue', due: { offsetDays: -260 }, categoryId: 'tpl:cat:venue', done: false, note: '' }),
        rec('task', 'tpl:task:rings', { title: '', tpl: 'rings', due: { offsetDays: -150 }, done: false, note: '' }),
      ],
      cachedRate(RATE, TODAY),
    );
    await setLanguage(page, locale);
    await expect(lead(page)).toContainText(x.t('overview.focus.mood.money'));
    await expect(mainOf(page)).toContainText(x.t('overview.focus.noAmount', { name: 'Studio Ảnh Mẫu' }));
    await checkScreen(page, locale, 'focus-money');

    // Die Zahlung lässt sich auf der Startseite mit einem Tippen eintragen und zurücknehmen.
    const row = page.locator('.focus').getByRole('listitem').filter({ hasText: x.money(80_000, 'EUR') });
    await row.getByRole('button', { name: x.t('budget.due.payItem', { title: 'Ringe' }), exact: true }).tap();
    await expect(toast(page)).toContainText(x.t('budget.due.paid', { amount: x.money(80_000, 'EUR') }));
    await expect(row).toHaveCount(0);
    expect(await liveRecords(page, 'payment')).toMatchObject([{ budgetItemId: 'b1', amount: 80_000, date: TODAY }]);
    await toast(page).getByRole('button', { name: x.t('common.undo') }).tap();
    await expect(row).toHaveCount(1);
    expect(await liveRecords(page, 'payment')).toEqual([]);

    // Der Engpass führt zur Erklärung Monat für Monat.
    await rowOf(page, x.t('overview.focus.shortHint')).getByRole('button').tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('budget.forecast.page'));
  });

  test(`Aufgaben haken sich ab, sobald die Daten es zeigen, und bleiben von Hand offen (${locale})`, async ({ page }) => {
    const x = texts(locale);
    const venueTask = 'tpl:task:venue';
    await openFixed(page, [
      weddingWith({}),
      rec('category', 'tpl:cat:venue', { name: '', tpl: 'venue', order: 1 }),
      rec('task', venueTask, { title: '', tpl: 'venue', due: { offsetDays: -200 }, categoryId: 'tpl:cat:venue', done: false, note: '' }),
      rec('task', 'eigene', { title: 'Eigene Aufgabe', due: { date: dayPlus(TODAY, 20) }, done: false, note: '' }),
      vendor('v1', 'Saal Süd', { categoryId: 'tpl:cat:venue', status: 'requested' }),
    ]);
    await setLanguage(page, locale);
    await tab(page, 'tasks');
    await expect(rowOf(page, x.t('template.tasks.venue'))).toContainText(x.t('tasks.standing.requested'));

    await seed(page, [vendor('v1', 'Saal Süd', { categoryId: 'tpl:cat:venue', status: 'booked' })]);
    await tab(page, 'tasks');
    await expect(mainOf(page)).toContainText(x.t('tasks.progress', { done: 1, all: 2 }));
    await page.getByRole('button', { name: x.tn('tasks.showDone', 1) }).tap();
    await expect(rowOf(page, x.t('template.tasks.venue'))).toContainText(x.t('tasks.standing.booked', { name: 'Saal Süd' }));
    // Abgeleitet heißt: Gespeichert ist nichts.
    expect(await recordById(page, venueTask)).toMatchObject({ done: false });
    await checkScreen(page, locale, 'tasks-standing');

    await rowOf(page, x.t('template.tasks.venue')).getByText(x.t('template.tasks.venue')).tap();
    const form = sheet(page, x.t('tasks.editTitle'));
    await expect(form).toContainText(x.t('tasks.standing.booked', { name: 'Saal Süd' }));
    await checkScreen(page, locale, 'task-standing');
    await form.getByRole('switch', { name: x.t('tasks.done'), exact: true }).tap();
    await saveSheet(form, x);
    await expectRecord(page, venueTask, { done: false, own: true });
    await expect(mainOf(page)).toContainText(x.t('tasks.progress', { done: 0, all: 2 }));
  });

  test(`Plan auffrischen verteilt Liegengebliebenes neu und lässt sich zurücknehmen (${locale})`, async ({ page }) => {
    const x = texts(locale);
    const old = dayPlus(TODAY, -200);
    const keys = ['venue', 'guestListDraft', 'photoVideo', 'catering', 'musicMc', 'saveTheDate'] as const;
    await openFixed(page, [
      weddingWith({ planFrom: old }),
      ...keys.map((tpl, index) =>
        rec('task', `tpl:task:${tpl}`, { title: '', tpl, due: { offsetDays: -500 + index }, done: false, note: '' }),
      ),
      rec('task', 'eigene', { title: 'Eigene Aufgabe', due: { date: dayPlus(TODAY, -3) }, done: false, note: '' }),
    ]);
    await setLanguage(page, locale);
    await tab(page, 'tasks');
    const refresh = page.getByRole('button', { name: x.t('tasks.refresh.action'), exact: true });
    await expect(mainOf(page)).toContainText(x.tn('tasks.refresh.title', keys.length));
    await checkScreen(page, locale, 'tasks-refresh');
    await refresh.tap();
    await expectRecord(page, 'setting:wedding', { planFrom: TODAY });
    await expect(refresh).toHaveCount(0);
    // Die eigene Frist bleibt, wo sie war, und heißt weiter überfällig.
    await expect(rowOf(page, 'Eigene Aufgabe')).toBeVisible();
    expect(await recordById(page, 'eigene')).toMatchObject({ due: { date: dayPlus(TODAY, -3) } });
    await toast(page).getByRole('button', { name: x.t('common.undo') }).tap();
    await expectRecord(page, 'setting:wedding', { planFrom: old });
    await expect(refresh).toBeVisible();
  });
}

test('Startseite am Hochzeitstag und danach', async ({ page }) => {
  const x = texts('de');
  await page.clock.setFixedTime(new Date(`${WEDDING}T10:00:00`));
  await page.goto('./');
  await seed(page, [weddingWith({}), budgetItem('b1', 'Ringe', 80_000, 'EUR', { dueDate: dayPlus(WEDDING, 1) })], cachedRate(RATE, WEDDING));
  await expect(lead(page)).toContainText(x.t('overview.focus.mood.today'));
  // Am Festtag fragt niemand mehr nach Schätzung und Rahmen.
  await expect(mainOf(page)).not.toContainText(x.t('overview.focus.askGuests'));
  await expect(mainOf(page)).not.toContainText(x.t('overview.focus.askBudget'));
  await checkScreen(page, 'de', 'focus-today');
  await page.clock.setFixedTime(new Date(FIXED_NOW.getTime() + 400 * 86_400_000));
  await page.reload();
  await expect(lead(page)).toContainText(x.t('overview.focus.mood.after'));
});
