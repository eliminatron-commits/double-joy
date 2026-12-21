// Ablauf Listen: Vorlage übernehmen, eigene Liste, Schnelleingabe, Abhaken, Umsortieren, Zurücksetzen und
// Löschen mit „Rückgängig“ – gegen die gespeicherten Datensätze; Layout in beiden Sprachen.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed, setLanguage, type SeedRecord } from './helpers/app';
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
  texts,
  type Texts,
} from './helpers/data';
import { LIST_TEMPLATES } from '../src/lib/template/list-templates';

const main = (page: Page): Locator => page.getByRole('main');
const button = (page: Page, name: string): Locator => page.getByRole('button', { name, exact: true });
const title = (page: Page): Locator => page.getByRole('heading', { level: 1 });

const list = (id: string, name: string, order: number, data: Record<string, unknown> = {}): SeedRecord =>
  rec('list', id, { name, order, ...data });
const item = (id: string, listId: string, text: string, order: number, done = false): SeedRecord =>
  rec('listItem', id, { listId, title: text, order, done });

const records = (): SeedRecord[] => [
  list('l1', 'Liste Eins', 1),
  item('i1', 'l1', 'Eintrag Eins', 1),
  item('i2', 'l1', 'Eintrag Zwei', 2),
  item('i3', 'l1', 'Eintrag Drei', 3, true),
];

async function openLists(page: Page, x: Texts): Promise<void> {
  await main(page).getByRole('button', { name: new RegExp(`^${x.t('lists.title')}`) }).tap();
  await expect(title(page)).toHaveText(x.t('lists.title'));
}

async function openList(page: Page, x: Texts, name: string): Promise<void> {
  await openLists(page, x);
  await rowOf(page, name).getByRole('button').tap();
  await expect(title(page)).toHaveText(name);
}

/** Die Laterne eines Eintrags; ihr Name beginnt mit dessen Text. */
const check = (page: Page, text: string): Locator => page.getByRole('button', { name: new RegExp(`^${text}: `) });
const rowTitles = (page: Page): Locator => main(page).locator('li .title');

test('Vorlage übernehmen: Liste mit allen Einträgen, das Angebot verschwindet', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  await openLists(page, x);
  const template = LIST_TEMPLATES.find((entry) => entry.key === 'suitcase')!;
  const name = x.t('lists.templates.suitcase.name');
  await button(page, `${x.t('lists.useTemplate')}: ${name}`).tap();
  await expect(button(page, `${x.t('lists.useTemplate')}: ${name}`)).toHaveCount(0);
  await expect(rowOf(page, name)).toContainText(x.t('lists.progress', { done: 0, total: template.items.length }));
  expect(await liveRecords(page, 'listItem')).toHaveLength(template.items.length);

  await rowOf(page, name).getByRole('button').tap();
  await expect(title(page)).toHaveText(name);
  await expect(main(page).getByText(x.t('lists.confirmDeleteTemplate'))).toBeVisible();
  await expect(rowTitles(page)).toHaveCount(template.items.length);
});

test('eigene Liste: Schnelleingabe behält den Fokus, mehrere Zeilen werden mehrere Einträge', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  await openLists(page, x);
  await button(page, x.t('lists.own')).tap();
  const form = sheet(page, x.t('lists.add'));
  await form.getByLabel(x.t('lists.name'), { exact: true }).fill('Liste Neu');
  await saveSheet(form, x);
  await expect(title(page)).toHaveText('Liste Neu');

  const field = page.getByLabel(x.t('lists.addItem'), { exact: true });
  await field.fill('Eintrag Eins');
  await field.press('Enter');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('');
  await field.fill('Eintrag Zwei');
  await button(page, x.t('common.add')).tap();
  await expect(field).toBeFocused();
  await expect(rowTitles(page)).toHaveText(['Eintrag Eins', 'Eintrag Zwei']);

  await field.evaluate((el) => {
    const data = new DataTransfer();
    data.setData('text/plain', '- Eintrag Drei\n- Eintrag Vier');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(rowTitles(page)).toHaveText(['Eintrag Eins', 'Eintrag Zwei', 'Eintrag Drei', 'Eintrag Vier']);
  await button(page, x.t('common.undo')).tap();
  await expect(rowTitles(page)).toHaveText(['Eintrag Eins', 'Eintrag Zwei']);
  await expect.poll(async () => (await liveRecords(page, 'listItem')).length).toBe(2);
});

test('die Schnelleingabe bleibt beim Scrollen unter dem Kopf stehen', async ({ page }) => {
  const x = texts('de');
  const many = Array.from({ length: 30 }, (_, index) => item(`m${index}`, 'l1', `Eintrag Nummer ${index + 1}`, index + 1));
  await openFixed(page, [list('l1', 'Liste Eins', 1), ...many]);
  await openList(page, x, 'Liste Eins');
  await main(page).evaluate((el) => el.scrollTo(0, el.scrollHeight / 2));
  const field = page.getByLabel(x.t('lists.addItem'), { exact: true });
  await expect(field).toBeInViewport();
  const top = (await main(page).boundingBox())!.y;
  await expect.poll(async () => (await field.boundingBox())!.y - top).toBeLessThan(40);
});

test('Abhaken, Umsortieren, Zurücksetzen und Löschen mit Rückgängig', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, records());
  await openList(page, x, 'Liste Eins');
  await expect(rowTitles(page)).toHaveText(['Eintrag Eins', 'Eintrag Zwei']);

  await rowOf(page, 'Eintrag Zwei').getByRole('button', { name: 'Eintrag Zwei', exact: true }).tap();
  const form = sheet(page, x.t('lists.editItem'));
  await form.getByRole('button', { name: x.t('lists.moveUp') }).tap();
  await expect(form.getByText(x.t('lists.position', { n: 1, total: 2 }))).toBeVisible();
  await form.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();
  await expect(form).toBeHidden();
  await expect(rowTitles(page)).toHaveText(['Eintrag Zwei', 'Eintrag Eins']);

  await check(page, 'Eintrag Zwei').tap();
  await expectRecord(page, 'i2', { done: true });
  await expect(rowTitles(page)).toHaveText(['Eintrag Eins']);
  await expect(main(page).getByText(x.t('lists.progress', { done: 2, total: 3 }), { exact: true })).toBeVisible();
  await button(page, x.tn('lists.showDone', 2)).tap();
  await expect(rowTitles(page)).toHaveCount(3);

  await button(page, x.t('lists.resetAll')).tap();
  await expectRecord(page, 'i3', { done: false });
  await button(page, x.t('common.undo')).tap();
  await expectRecord(page, 'i3', { done: true });
  await expectRecord(page, 'i1', { done: false });

  await button(page, x.t('lists.delete')).tap();
  await expect(title(page)).toHaveText(x.t('lists.title'));
  await expect.poll(async () => (await recordById(page, 'l1'))?.deleted).toBe(true);
  await button(page, x.t('common.undo')).tap();
  await expect(rowOf(page, 'Liste Eins')).toContainText(x.t('lists.progress', { done: 2, total: 3 }));
});

for (const locale of ['de', 'vi'] as const) {
  test(`Listen ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page);
    await setLanguage(page, locale);
    await openLists(page, x);
    await checkScreen(page, locale, 'lists-empty');
    for (const { key } of LIST_TEMPLATES.slice(0, 3)) {
      await button(page, `${x.t('lists.useTemplate')}: ${x.t(`lists.templates.${key}.name`)}`).tap();
    }
    await expect.poll(async () => (await liveRecords(page, 'list')).length).toBe(3);

    await seed(page, records());
    await openLists(page, x);
    await checkScreen(page, locale, 'lists');
    await button(page, x.t('lists.add')).tap();
    await checkScreen(page, locale, 'list-new');
    await sheet(page, x.t('lists.add')).getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await rowOf(page, x.t('lists.templates.documents.name')).getByRole('button').tap();
    await checkScreen(page, locale, 'list-template');
    await main(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await checkScreen(page, locale, 'list-template-end');
    await button(page, x.t('common.back')).tap();

    await rowOf(page, 'Liste Eins').getByRole('button').tap();
    await button(page, x.tn('lists.showDone', 1)).tap();
    await checkScreen(page, locale, 'list-own');
    await rowOf(page, 'Eintrag Eins').getByRole('button', { name: 'Eintrag Eins', exact: true }).tap();
    await checkScreen(page, locale, 'list-entry');
  });
}
