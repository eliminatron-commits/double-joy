// Papierkram fürs Standesamt: von der leeren Liste bis nach der Trauung, in beiden Sprachen, mit
// Layout-Prüfung an jeder Station.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { setLanguage } from './helpers/app';
import {
  checkScreen,
  expectRecord,
  liveRecords,
  openFixed,
  rec,
  recordById,
  rowOf,
  saveSheet,
  sheet,
  tab,
  task,
  texts,
  weddingWith,
  type TextKey,
} from './helpers/data';
import { closePhones, createCode, joinWithCode, newPhone, syncNow } from './helpers/sync';
import { PAPERS } from '../src/lib/template/papers';

test.afterEach(closePhones);

const DOCUMENTS = PAPERS.filter(({ group }) => group !== 'office');
const heading = (page: Page): Locator => page.getByRole('heading', { level: 1 });
const hero = (page: Page): Locator => page.locator('main .sheet .title');
const card = (page: Page): Locator => page.locator('main button:has(.stage)');
const paper = (key: string, steps: readonly string[], data: Record<string, unknown> = {}) =>
  rec('paper', `paper:${key}`, { tpl: key, title: '', steps: [...steps], note: '', ...data });

for (const locale of ['de', 'vi'] as const) {
  const x = texts(locale);
  const item = (key: string): string => x.t(`papers.items.${key}.title` as TextKey);
  const row = (page: Page, title: string): Locator =>
    page.getByRole('listitem').filter({ has: page.locator('.title').getByText(title, { exact: true }) });
  const doStep = (page: Page, key: string, step: string): Locator =>
    page.getByRole('button', { name: `${item(key)}: ${x.t('papers.doStep', { step: x.t(`papers.steps.${step}` as TextKey) })}`, exact: true });

  test(`Papierkram: von „Aufgaben“ aus Unterlagen abhaken, weglassen und ergänzen (${locale})`, async ({ page }) => {
    await openFixed(page, [weddingWith(), task('t1', 'Saal besichtigen')]);
    await setLanguage(page, locale);
    await tab(page, 'tasks');
    await expect(card(page)).toContainText(x.t('papers.stage.start.title'));
    await checkScreen(page, locale, 'papers-card');
    await card(page).tap();
    await expect(heading(page)).toHaveText(x.t('papers.title'));
    await checkScreen(page, locale, 'papers-start');

    // Vier Tipps auf denselben Haken: Die Zeile nennt jedes Mal, was als Nächstes kommt.
    for (const step of ['obtained', 'precertified', 'legalised', 'translated']) await doStep(page, 'single', step).tap();
    await expect(row(page, item('single'))).toContainText(x.t('papers.complete'));
    await expect(hero(page)).toHaveText(x.tn('papers.stage.collect.title', DOCUMENTS.length - 1));
    await page.getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
    await expectRecord(page, 'paper:single', { steps: ['obtained', 'precertified', 'legalised'] });

    await row(page, item('single')).getByRole('button').first().tap();
    const form = sheet(page, item('single'));
    await expect(form.getByRole('link')).toHaveAttribute('href', /^https:\/\/vietnam\.diplo\.de\//);
    await checkScreen(page, locale, 'paper-single');
    await form.getByLabel(x.t('common.note'), { exact: true }).fill('Mẫu Ắng fragen');
    await form.getByRole('button', { name: x.t('common.done'), exact: true }).tap();
    await expectRecord(page, 'paper:single', { note: 'Mẫu Ắng fragen'.normalize('NFC'), steps: ['obtained', 'precertified', 'legalised'] });

    await row(page, item('residence')).getByRole('button').first().tap();
    await sheet(page, item('residence')).getByRole('button', { name: x.t('papers.skip'), exact: true }).tap();
    await expect(row(page, item('residence'))).toHaveCount(0);
    await expect(hero(page)).toHaveText(x.tn('papers.stage.collect.title', DOCUMENTS.length - 1));
    await page.getByRole('button', { name: x.tn('papers.showSkipped', 1), exact: true }).tap();
    await expect(row(page, item('residence'))).toBeVisible();
    await checkScreen(page, locale, 'papers-skipped');
    await page.getByRole('button', { name: `${x.t('papers.unskip')}: ${item('residence')}`, exact: true }).tap();
    await expect(hero(page)).toHaveText(x.tn('papers.stage.collect.title', DOCUMENTS.length));

    await page.getByRole('button', { name: x.t('papers.add'), exact: true }).tap();
    const fresh = sheet(page, x.t('papers.newTitle'));
    await checkScreen(page, locale, 'paper-new');
    await fresh.getByLabel(x.t('papers.name'), { exact: true }).fill('Meldebescheinigung');
    await saveSheet(fresh, x);
    await expect(row(page, 'Meldebescheinigung')).toContainText(x.t('papers.open'));
    await row(page, 'Meldebescheinigung').getByRole('button').first().tap();
    await checkScreen(page, locale, 'paper-own');
    await sheet(page, 'Meldebescheinigung').getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
    await expect(row(page, 'Meldebescheinigung')).toHaveCount(0);
    expect((await liveRecords(page, 'paper')).map(({ id }) => id).sort()).toEqual(['paper:residence', 'paper:single']);
  });

  test(`Papierkram: Termin, Frist und Trauung (${locale})`, async ({ page }) => {
    await openFixed(page, [
      weddingWith(),
      task('t1', 'Saal besichtigen'),
      ...DOCUMENTS.map(({ key, steps }) => paper(key, steps)),
    ]);
    await setLanguage(page, locale);
    // Von der Startseite aus: Alles liegt bereit.
    await expect(card(page)).toContainText(x.t('papers.stage.handIn.title'));
    await card(page).tap();

    await row(page, x.t('papers.office.title')).getByRole('button').tap();
    const office = sheet(page, x.t('papers.office.title'));
    await checkScreen(page, locale, 'papers-office');
    await office.getByLabel(x.t('papers.office.name'), { exact: true }).fill('Standesamt Musterstadt');
    await saveSheet(office, x);
    await doStep(page, 'handIn', 'handedIn').tap();
    await expect(hero(page)).toHaveText(x.t('papers.stage.waiting.title'));

    // Nach dem Haken fragt die App gleich nach dem Datum.
    await doStep(page, 'exemption', 'granted').tap();
    const exemption = sheet(page, item('exemption'));
    await exemption.getByLabel(x.t('papers.issued.exemption'), { exact: true }).fill('2027-06-10');
    await expect(exemption).toContainText(x.t('papers.validUntil', { date: x.day('2027-12-10', 'long') }));
    await checkScreen(page, locale, 'paper-exemption');
    await exemption.getByRole('button', { name: x.t('common.done'), exact: true }).tap();
    await expect(page.locator('main .deadline')).toContainText(x.day('2027-12-10', 'long'));

    await row(page, item('ceremony')).getByRole('button').first().tap();
    const ceremony = sheet(page, item('ceremony'));
    await ceremony.getByRole('button', { name: x.t('papers.addEvent'), exact: true }).tap();
    const event = sheet(page, x.t('program.appointment.newTitle'));
    await event.getByLabel(x.t('common.date'), { exact: true }).fill('2027-12-20');
    await checkScreen(page, locale, 'papers-event');
    await saveSheet(event, x);
    await expectRecord(page, 'paper:event:ceremony', { on: { date: '2027-12-20' }, place: 'Standesamt Musterstadt', title: '' });
    await checkScreen(page, locale, 'paper-ceremony');
    await ceremony.getByRole('button', { name: x.t('common.done'), exact: true }).tap();

    // Der Termin liegt nach der Frist: Das steht auf der Seite und auf der Startseite.
    await expect(page.locator('main .deadline.problem')).toContainText(x.day('2027-12-20'));
    await checkScreen(page, locale, 'papers-late');
    await tab(page, 'overview');
    const [start] = x.t('overview.focus.deadline.late').split('{');
    await expect(rowOf(page, start!)).toBeVisible();
    await expect(page.locator('.focus .mood')).toContainText(x.t('overview.focus.mood.office'));
    await checkScreen(page, locale, 'papers-overview');
    await rowOf(page, start!).getByRole('button').tap();
    await expect(heading(page)).toHaveText(x.t('papers.title'));

    await doStep(page, 'ceremony', 'married').tap();
    await expect(hero(page)).toHaveText(x.t('papers.stage.married.title'));
    await expect(page.locator('main .deadline')).toHaveCount(0);
    await checkScreen(page, locale, 'papers-married');
  });
}

test('Papierkram auf zwei iPhones: Haken an verschiedenen Unterlagen bleiben beide', async ({ browser }) => {
  test.setTimeout(90_000);
  const a = await newPhone(browser);
  const b = await newPhone(browser);
  await joinWithCode(b.page, await createCode(a.page));
  const x = texts('de');
  const check = async (page: Page, key: string, step: string): Promise<void> => {
    await tab(page, 'tasks');
    await card(page).tap();
    await page
      .getByRole('button', { name: `${x.t(`papers.items.${key}.title` as TextKey)}: ${x.t('papers.doStep', { step: x.t(`papers.steps.${step}` as TextKey) })}` })
      .tap();
  };
  await check(a.page, 'passport', 'copied');
  await check(b.page, 'idCard', 'copied');
  await syncNow(a.page);
  await syncNow(b.page);
  await syncNow(a.page);
  for (const { page } of [a, b]) {
    await expectRecord(page, 'paper:passport', { steps: ['copied'] });
    await expectRecord(page, 'paper:idCard', { steps: ['copied'] });
    expect(await recordById(page, 'paper:single')).toBeUndefined();
    await tab(page, 'tasks');
    await expect(hero(page)).toHaveText(x.tn('papers.stage.collect.title', DOCUMENTS.length - 2));
  }
});
