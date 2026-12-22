// Ablauf Festprogramm: Vorlage laden, Tage wechseln, Programmpunkte anlegen, ändern und löschen,
// der Festtag selbst (Live-Ansicht) und das Teilen – gegen die gespeicherten Datensätze.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed, setLanguage, type SeedRecord } from './helpers/app';
import {
  checkScreen,
  dayPlus,
  liveRecords,
  openFixed,
  rec,
  recordById,
  saveSheet,
  sheet,
  texts,
  vendor,
  wedding,
  WEDDING,
  type Locale,
  type Texts,
} from './helpers/data';
import { sharedFiles, stubShare } from './helpers/share';
import { de } from '../src/lib/i18n/de';

const event = (id: string, title: string, data: Record<string, unknown> = {}): SeedRecord =>
  rec('event', id, { title, on: { offsetDays: 0 }, place: '', dress: '', note: '', ...data });

/** Zahl der Vorlagenpunkte: Jeder hat seinen Text in der Sprachdatei. */
const TEMPLATE_SIZE = Object.keys(de.program.events).length;

async function openProgram(page: Page, x: Texts): Promise<void> {
  await page.getByRole('main').getByRole('button', { name: new RegExp(`^${x.t('program.title')}`) }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('program.title'));
}

const leaves = (page: Page, x: Texts): Locator => page.getByRole('group', { name: x.t('program.days') }).getByRole('button');
const points = (page: Page): Locator => page.locator('li.event');

/** Lädt die Vorlage über die Oberfläche und gibt die Zahl der Punkte je Abstand zur Hochzeit zurück. */
async function loadTemplate(page: Page, x: Texts): Promise<(offset: number) => number> {
  await page.getByRole('button', { name: x.t('program.loadTemplate') }).tap();
  await expect(leaves(page, x)).toHaveCount(5);
  const events = await liveRecords(page, 'event');
  expect(events).toHaveLength(TEMPLATE_SIZE);
  return (offset) => events.filter((record) => (record.on as { offsetDays: number }).offsetDays === offset).length;
}

test('Vorlage laden, Tage wechseln, den Brauch nachlesen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, [wedding(WEDDING)]);
  await openProgram(page, x);
  await expect(page.getByRole('heading', { name: x.t('program.emptyTitle') })).toBeVisible();
  const countOn = await loadTemplate(page, x);
  await expect(points(page)).toHaveCount(countOn(0));
  // Der Ablauf steht in der Reihenfolge der Uhrzeiten.
  const starts = await page.locator('li.event .start').allInnerTexts();
  expect(starts).toEqual([...starts].sort());

  await leaves(page, x).last().tap();
  await expect(leaves(page, x).last()).toHaveAttribute('aria-pressed', 'true');
  await expect(points(page)).toHaveCount(countOn(1));

  await page.getByRole('button', { name: new RegExp(`^${x.t('program.aboutCustom')}`) }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('culture.title'));
});

test('Programmpunkt anlegen, ändern, löschen und zurückholen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, [wedding(WEDDING), event('e1', 'Trauung Eins', { start: '09:00', end: '10:00' })]);
  await openProgram(page, x);

  await page.getByRole('button', { name: x.t('program.add') }).tap();
  const form = sheet(page, x.t('program.newTitle'));
  await form.getByLabel(x.t('common.title'), { exact: true }).fill('Karaoke mit Freunden');
  await form.getByLabel(x.t('program.form.start'), { exact: true }).fill('21:00');
  await form.getByLabel(x.t('program.form.end'), { exact: true }).fill('01:30');
  await expect(form.getByText(x.t('program.form.endsNextDay', { time: '01:30' }))).toBeVisible();
  await form.getByLabel(x.t('program.form.place'), { exact: true }).fill('Saal Eins');
  await saveSheet(form, x);
  await expect(points(page).last()).toContainText('Karaoke mit Freunden');
  await expect(page.locator('li.gap')).toHaveCount(1);
  const created = (await liveRecords(page, 'event')).find((record) => record.title === 'Karaoke mit Freunden')!;
  expect(created).toMatchObject({ on: { offsetDays: 0 }, start: '21:00', end: '01:30', place: 'Saal Eins' });

  // Einen Tag vorziehen: Die Seite zeigt den neuen Tag.
  await page.getByRole('button', { name: /Karaoke mit Freunden/ }).tap();
  const edit = sheet(page, x.t('program.editTitle'));
  await edit.getByRole('button', { name: x.t('program.form.dayEarlier') }).tap();
  await saveSheet(edit, x);
  await expect(leaves(page, x)).toHaveCount(2);
  await expect(leaves(page, x).first()).toHaveAttribute('aria-pressed', 'true');
  expect(await recordById(page, created.id)).toMatchObject({ on: { offsetDays: -1 }, start: '21:00' });

  await page.getByRole('button', { name: /Karaoke mit Freunden/ }).tap();
  await edit.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
  await expect(edit).toBeHidden();
  await expect(leaves(page, x)).toHaveCount(1);
  await page.getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
  await expect(leaves(page, x)).toHaveCount(2);
  await expect.poll(async () => (await recordById(page, created.id))?.title).toBe('Karaoke mit Freunden');
});

test('das Programm als Kalenderdatei teilen', async ({ page }) => {
  const x = texts('de');
  await stubShare(page);
  await openFixed(page, [wedding(WEDDING)]);
  await openProgram(page, x);
  await loadTemplate(page, x);
  await page.getByRole('button', { name: x.t('program.share.title') }).tap();
  const form = sheet(page, x.t('program.share.title'));
  await form.getByRole('radio', { name: x.t('program.share.allDays') }).tap();
  await form.getByRole('button', { name: x.t('program.share.asCalendar') }).tap();
  await expect.poll(async () => (await sharedFiles(page)).length).toBe(1);
  const [file] = await sharedFiles(page);
  expect(file!.name).toMatch(/\.ics$/);
  expect(file!.text.match(/BEGIN:VEVENT/g)).toHaveLength(TEMPLATE_SIZE);
});

for (const locale of ['de', 'vi'] as Locale[]) {
  test(`Bildschirme und Formulare halten das Layout (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await stubShare(page);
    await openFixed(page);
    await setLanguage(page, locale);
    await openProgram(page, x);
    await checkScreen(page, locale, 'program-empty');
    await loadTemplate(page, x);
    await checkScreen(page, locale, 'program-no-date');

    const tea = (await recordById(page, 'tpl:event:tea'))!;
    // Der Ort heißt wie ein Dienstleister: Das Formular zeigt dann auch Anruf, Zalo und Karte.
    const place = 'Haus der Familie Mẫu Ắng, Hội trường lớn';
    const host = vendor('v1', place, { phone: '+84 000 0000001', zalo: '0000000001', address: 'Beispielstraße 1' });
    await seed(page, [wedding(WEDDING), { ...tea, place, dress: 'Áo dài' }, host]);
    await openProgram(page, x);
    await checkScreen(page, locale, 'program-day');
    // Die Mondzeile steht allein und beginnt groß, auch „mùng …“.
    expect(await page.locator('.lunar').evaluate((line) => getComputedStyle(line, '::first-letter').textTransform)).toBe('uppercase');
    // Auch das Ende des Fadens samt Hinweis.
    await page.getByRole('main').evaluate((main) => main.scrollTo(0, main.scrollHeight));
    await checkScreen(page, locale, 'program-day-end');

    await page.getByRole('button', { name: x.t('program.add') }).tap();
    await expect(sheet(page, x.t('program.newTitle'))).toBeVisible();
    await checkScreen(page, locale, 'program-new');
    await page.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await page.getByRole('button', { name: x.t('program.share.title') }).tap();
    await expect(sheet(page, x.t('program.share.title'))).toBeVisible();
    await checkScreen(page, locale, 'program-share');
    await page.getByRole('button', { name: x.t('common.done'), exact: true }).tap();

    // Tippen auf den Punkt, nicht auf den gleichnamigen Zugang zum Brauch.
    await points(page).filter({ hasText: x.t('program.events.tea.title') }).locator('.open').tap();
    await expect(sheet(page, x.t('program.editTitle'))).toBeVisible();
    await checkScreen(page, locale, 'program-edit');

    // Ein Termin steht nicht im Programm; sein Formular erreicht man hier über die Suche.
    await seed(page, [
      event('termin', 'Saal ansehen', { on: { date: dayPlus(WEDDING, -60) }, start: '11:00', place, appointment: true }),
    ]);
    await page.getByRole('button', { name: x.t('search.title'), exact: true }).tap();
    await page.getByRole('searchbox').fill('Saal ansehen');
    await page.getByRole('main').locator('li').getByRole('button', { name: /Saal ansehen/ }).tap();
    await expect(sheet(page, x.t('program.appointment.editTitle'))).toBeVisible();
    await checkScreen(page, locale, 'program-appointment');
  });

  test(`am Festtag: was läuft, was gleich kommt, wo der Tag steht (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page, [wedding(WEDDING)], { locale });
    await openProgram(page, x);
    await loadTemplate(page, x);
    const running = (await recordById(page, 'tpl:event:tea'))!;
    await seed(page, [
      { ...running, place: 'Saal Süd' },
      vendor('v1', 'Saal Süd', { phone: '+84 000 0000001', zalo: '0000000001', address: 'Beispielstraße 1' }),
    ]);
    await page.clock.setFixedTime(new Date(`${WEDDING}T09:10:00`));
    await page.reload();
    // Auf der Startseite stehen unter dem Ablauf die Kontakte zum laufenden Ort.
    const links = page.getByTestId('fest-day').getByRole('link');
    await expect(links).toHaveCount(3);
    await links.last().scrollIntoViewIfNeeded();
    await checkScreen(page, locale, 'program-fest-day-links');
    await openProgram(page, x);
    await expect(page.getByRole('heading', { name: x.t('program.live.now', { title: x.t('program.events.tea.title') }) })).toBeVisible();
    await expect(page.getByText(x.t('program.live.until', { time: '09:45' }), { exact: true }).first()).toBeVisible();
    await expect(
      page.getByText(
        x.t('program.live.next', { title: x.t('program.events.bridalJourney.title'), time: x.t('program.live.minutes', { n: 35 }) }),
      ),
    ).toBeVisible();
    await expect(page.locator('li[aria-current="time"]')).toContainText(x.t('program.events.tea.title'));
    await checkScreen(page, locale, 'program-live');

    // In der freien Zeit am Nachmittag steht die Linie in der leeren Strecke.
    await page.clock.setFixedTime(new Date(`${WEDDING}T14:00:00`));
    await page.reload();
    await openProgram(page, x);
    await expect(page.locator('li.gap .line')).toHaveCount(1);
    await page.locator('li.gap').scrollIntoViewIfNeeded();
    await checkScreen(page, locale, 'program-live-gap');

    // Nach den Festtagen ist der Hochzeitstag wieder ohne Jetzt-Linie zu sehen.
    await page.clock.setFixedTime(new Date(`${dayPlus(WEDDING, 5)}T12:00:00`));
    await page.reload();
    await openProgram(page, x);
    await expect(page.locator('.line')).toHaveCount(0);
  });
}
