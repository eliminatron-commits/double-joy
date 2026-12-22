// Anfrage an einen Dienstleister: Nachricht in der anderen Sprache, Fragen je Bereich, Kopieren, E-Mail, „angefragt“.
import { expect, test, type Locator } from '@playwright/test';
import { setLanguage } from './helpers/app';
import {
  checkScreen,
  expectRecord,
  guest,
  openFixed,
  rec,
  recordById,
  rowOf,
  sheet,
  tab,
  texts,
  vendor,
  WEDDING,
  type Locale,
} from './helpers/data';
import { stubShare } from './helpers/share';

const EMAIL = 'anbieter@example.invalid';
const RECORDS = [
  rec('wedding', 'setting:wedding', { date: WEDDING, nameA: 'Mẫu Ắng', nameB: 'Gast Eins', place: 'Musterstadt' }),
  rec('category', 'tpl:cat:venue', { name: '', tpl: 'venue', order: 1 }),
  rec('category', 'tpl:cat:decoration', { name: '', tpl: 'decoration', order: 6 }),
  guest('g1', 'Mẫu Trần Văn Đức', { companions: 11 }),
  vendor('v1', 'Anbieter Eins', { categoryId: 'tpl:cat:venue', zalo: '+84 000 0000002', email: EMAIL }),
  // Dieser Bereich hat die längsten Beschriftungen.
  vendor('v2', 'Anbieter Zwei', { categoryId: 'tpl:cat:decoration' }),
];

const preview = (form: Locator): Locator => form.locator('.preview .text');

test('Anfrage auf Vietnamesisch und Deutsch verfassen, kopieren und als angefragt markieren', async ({ page }) => {
  // Zwischenablage ersetzen: WebKit gibt sie im Test nicht frei.
  await page.addInitScript(() => {
    const copied: string[] = [];
    Object.defineProperty(window, '__copied', { value: copied });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => void copied.push(text) },
      configurable: true,
    });
  });
  const x = texts('de');
  const vi = texts('vi');
  await openFixed(page, RECORDS);
  await tab(page, 'vendors');
  await rowOf(page, 'Anbieter Eins').getByRole('button').tap();
  await page.getByRole('button', { name: x.t('vendors.inquiry.write'), exact: true }).tap();
  const form = sheet(page, x.t('vendors.inquiry.write'));

  await expect(preview(form)).toContainText(vi.t('vendors.inquiry.message.greeting'));
  await expect(preview(form)).toContainText(vi.t('vendors.inquiry.questions.tables.ask'));
  await expect(preview(form)).toContainText(vi.day(WEDDING, 'full'));
  await form.getByRole('radio', { name: 'Deutsch', exact: true }).tap();
  await expect(preview(form)).toContainText(x.t('vendors.inquiry.message.greeting'));
  await expect(preview(form)).toContainText('12 Gästen, das sind 2 Tische');

  const visit = x.t('vendors.inquiry.questions.visit.ask');
  await expect(preview(form)).toContainText(visit);
  await form.getByRole('button', { name: x.t('vendors.inquiry.questions.visit.label'), exact: true }).tap();
  await expect(preview(form)).not.toContainText(visit);

  await expect(form.getByRole('link', { name: x.t('vendors.inquiry.openZalo') })).toHaveAttribute('href', 'https://zalo.me/840000000002');
  const href = await form.getByRole('link', { name: x.t('vendors.inquiry.asEmail') }).getAttribute('href');
  const text = await preview(form).evaluate((node) => node.textContent!);
  expect(href).toContain(`mailto:${EMAIL}?subject=`);
  expect(decodeURIComponent(href!.split('&body=')[1]!)).toBe(text.replace(/\n/g, '\r\n'));

  await form.getByRole('button', { name: x.t('common.copy'), exact: true }).tap();
  await expect(form.getByRole('button', { name: x.t('common.copied'), exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __copied: string[] }).__copied)).toEqual([text]);

  // Von allein ändert sich der Stand nicht.
  const mark = form.getByRole('button', { name: x.t('vendors.inquiry.markRequested'), exact: true });
  await expect(mark).toBeVisible();
  expect(await recordById(page, 'v1')).toMatchObject({ status: 'idea' });
  await mark.tap();
  await expect(form.getByText(x.t('vendors.inquiry.marked'))).toBeVisible();
  await expectRecord(page, 'v1', { status: 'requested' });
});

for (const locale of ['de', 'vi'] as Locale[]) {
  test(`Die Anfrage hält das Layout (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await stubShare(page);
    await openFixed(page, RECORDS);
    await setLanguage(page, locale);
    await tab(page, 'vendors');
    for (const [name, shot] of [['Anbieter Eins', 'inquiry'], ['Anbieter Zwei', 'inquiry-long']] as const) {
      await rowOf(page, name).getByRole('button').tap();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
      await checkScreen(page, locale, `${shot}-vendor`);
      await page.getByRole('button', { name: x.t('vendors.inquiry.write'), exact: true }).tap();
      const form = sheet(page, x.t('vendors.inquiry.write'));
      await expect(form).toBeVisible();
      await checkScreen(page, locale, shot);
      // Auch das Ende mit Aktionen, Markieren und Vorschau.
      await form.getByRole('button', { name: x.t('vendors.inquiry.share'), exact: true }).tap();
      await expect(form.getByRole('button', { name: x.t('vendors.inquiry.markRequested'), exact: true })).toBeVisible();
      await form.locator('[data-scroll]').evaluate((body) => body.scrollTo(0, body.scrollHeight));
      await checkScreen(page, locale, `${shot}-end`);
      await form.getByRole('button', { name: x.t('common.done'), exact: true }).tap();
      await expect(form).toBeHidden();
      await page.getByRole('button', { name: x.t('common.back'), exact: true }).tap();
    }
  });
}
