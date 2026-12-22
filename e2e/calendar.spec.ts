// Ablauf Kalender: Monatsblatt mit Mondtagen, Blättern und Wischen, Tagesprüfung, gute Tage finden und als
// Hochzeitsdatum übernehmen, Termine als Kalenderdatei teilen; Layout in beiden Sprachen.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed, setLanguage, type SeedRecord } from './helpers/app';
import {
  budgetItem,
  checkScreen,
  dayPlus,
  expectRecord,
  guest,
  openFixed,
  rec,
  sheet,
  task,
  texts,
  TODAY,
  VI_NAMES,
  WEDDING,
  type Texts,
} from './helpers/data';
import { sharedFiles, stubShare } from './helpers/share';
import { center, synthTouch } from './helpers/touch';

const main = (page: Page): Locator => page.getByRole('main');
const cell = (page: Page, x: Texts, day: string): Locator =>
  main(page).getByRole('group').getByRole('button', { name: x.day(day, 'full') });
const button = (page: Page, name: string): Locator => page.getByRole('button', { name, exact: true });

/** Der Monat, wie ihn die Überschrift nennt. */
function monthName(x: Texts, day: string): string {
  const [y, m] = day.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat(x.locale === 'de' ? 'de-DE' : 'vi-VN', { month: 'long', year: 'numeric' }).format(
    new Date(y, m - 1, 1, 12),
  );
}
const heading = (page: Page, x: Texts, day: string): Locator =>
  main(page).getByRole('heading', { level: 2, name: monthName(x, day), exact: true });

const records = (): SeedRecord[] => [
  rec('wedding', 'setting:wedding', { date: WEDDING, birthA: '1998-05-12' }),
  rec('event', 'e1', { title: 'Feier Eins', on: { offsetDays: 0 }, start: '17:00', place: 'Saal Süd', dress: '', note: '' }),
  task('t1', 'Aufgabe Eins', { due: { offsetDays: 0 } }),
  task('t2', 'Aufgabe Zwei', { due: { date: dayPlus(TODAY, 3) } }),
  budgetItem('i1', 'Posten Eins', 150_000, 'EUR', { dueDate: WEDDING }),
  guest('g1', VI_NAMES.one, { fromGermany: true, arrival: WEDDING }),
];

async function openCalendar(page: Page, x: Texts): Promise<void> {
  await button(page, x.t('overview.toCalendar')).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('calendar.title'));
}

test('Monatsblatt: Blättern mit Knopf und Wischen, Sprünge, Einträge des gewählten Tages', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, records());
  await openCalendar(page, x);
  await expect(heading(page, x, TODAY)).toBeVisible();
  await expect(cell(page, x, TODAY)).toHaveAttribute('aria-pressed', 'true');

  await button(page, x.t('calendar.next')).tap();
  await expect(heading(page, x, '2027-07-01')).toBeVisible();

  const synth = await synthTouch(page);
  const from = await center(cell(page, x, '2027-07-16'));
  await synth.drag(from, { x: from.x - 140, y: from.y + 6 });
  await expect(heading(page, x, '2027-08-01')).toBeVisible();
  const back = await center(cell(page, x, '2027-08-10'));
  await synth.drag(back, { x: back.x + 140, y: back.y });
  await expect(heading(page, x, '2027-07-01')).toBeVisible();

  await button(page, x.t('calendar.wedding')).tap();
  await expect(cell(page, x, WEDDING)).toHaveAttribute('aria-pressed', 'true');
  await expect(cell(page, x, WEDDING)).toHaveAccessibleName(new RegExp(x.tn('calendar.entries', 5)));
  for (const title of ['Feier Eins', 'Aufgabe Eins', 'Posten Eins']) {
    await expect(main(page).getByRole('listitem').filter({ hasText: title })).toBeVisible();
  }
});

test('nur Überfälliges hebt sich am Kalenderblatt farblich ab', async ({ page }) => {
  await openFixed(page, records());
  const text = await page.locator('body').evaluate((el) => getComputedStyle(el).color);
  const leaf = page.getByRole('listitem').filter({ hasText: 'Aufgabe Zwei' }).locator('.leaf');
  await expect(leaf).toHaveCSS('color', text);
});

test('guter Tag wird gefunden, nach Rückfrage übernommen und rückgängig gemacht', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, records());
  await openCalendar(page, x);
  await button(page, x.t('calendar.wedding')).tap();
  await main(page).getByRole('button', { name: x.t('calendar.find.title') }).tap();
  const find = sheet(page, x.t('calendar.find.title'));
  await find.getByRole('switch', { name: x.t('calendar.find.weekend') }).tap();
  // Erster Vorschlag ab dem gezeigten Monat, der nicht schon der Hochzeitstag ist: ein Wochenendtag.
  const row = find.getByRole('listitem').filter({ hasNotText: x.day(WEDDING, 'full') }).first();
  await expect(row).toContainText(/Samstag|Sonntag/);
  await row.getByRole('button').tap();
  await expect(find).toBeHidden();

  await button(page, x.t('calendar.adopt.action')).tap();
  const confirm = sheet(page, x.t('calendar.adopt.title'));
  await expect(confirm.getByText(x.tn('calendar.adopt.moves', 2))).toBeVisible();
  await expectRecord(page, 'setting:wedding', { date: WEDDING });
  await confirm.getByRole('button', { name: x.t('calendar.adopt.primary'), exact: true }).tap();
  await expect(confirm).toBeHidden();
  await expect(page.getByTestId('day-panel').getByText(x.t('calendar.yourDay'))).toBeVisible();

  await button(page, x.t('common.undo')).tap();
  await expectRecord(page, 'setting:wedding', { date: WEDDING });
});

test('Termine gehen als Kalenderdatei an das Teilen-Menü', async ({ page }) => {
  await stubShare(page);
  const x = texts('de');
  await openFixed(page, records());
  await openCalendar(page, x);
  await button(page, x.t('calendar.ics.open')).tap();
  await button(page, x.t('calendar.ics.share')).tap();
  await expect.poll(async () => (await sharedFiles(page)).length).toBe(1);
  const [file] = await sharedFiles(page);
  expect(file!.name).toMatch(/\.ics$/);
  // Vier Termine und der Hochzeitstag selbst.
  expect(file!.text.match(/BEGIN:VEVENT/g)).toHaveLength(5);
  expect(file!.text).toContain(`SUMMARY:${x.t('calendar.kinds.wedding')}`);
  expect(file!.text).toContain('SUMMARY:Feier Eins');
});

for (const locale of ['de', 'vi'] as const) {
  test(`Kalender ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page);
    await setLanguage(page, locale);
    await openCalendar(page, x);
    await checkScreen(page, locale, 'calendar-empty');

    await seed(page, records());
    await openCalendar(page, x);
    await checkScreen(page, locale, 'calendar');
    await button(page, x.t('calendar.wedding')).tap();
    await checkScreen(page, locale, 'calendar-wedding');
    await main(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await checkScreen(page, locale, 'calendar-day');
    await button(page, x.t('calendar.addAppointment')).tap();
    const appointment = sheet(page, x.t('program.appointment.newTitle'));
    await checkScreen(page, locale, 'calendar-appointment');
    await appointment.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();
    await expect(appointment).toBeHidden();

    await main(page).getByRole('button', { name: x.t('calendar.find.title') }).tap();
    const find = sheet(page, x.t('calendar.find.title'));
    await checkScreen(page, locale, 'calendar-find');
    await find.getByRole('listitem').filter({ hasNotText: x.day(WEDDING, 'full') }).first().getByRole('button').tap();
    await expect(find).toBeHidden();

    await button(page, x.t('calendar.adopt.action')).tap();
    await checkScreen(page, locale, 'calendar-adopt');
    await sheet(page, x.t('calendar.adopt.title')).getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();
    await expect(sheet(page, x.t('calendar.adopt.title'))).toBeHidden();

    await button(page, x.t('calendar.ics.open')).tap();
    await checkScreen(page, locale, 'calendar-share');
  });
}
