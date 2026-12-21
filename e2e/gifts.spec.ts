// Ablauf Geschenke: Umschläge nacheinander zählen, Summen im Kopf und je Seite, Gäste ohne Geschenk, Ändern
// und Löschen mit „Rückgängig“; dazu alle Ansichten in beiden Sprachen.
import { expect, test, type Page } from '@playwright/test';
import { cachedRate, seed, setLanguage } from './helpers/app';
import {
  checkScreen,
  gift,
  guest,
  liveRecords,
  openFixed,
  RATE,
  rowOf,
  saveSheet,
  seq,
  sheet,
  tab,
  texts,
  TODAY,
  vndToEur,
  eurToVnd,
  VI_NAMES,
  type Texts,
} from './helpers/data';
import { settled } from './helpers/settled';

const GUESTS = [
  guest('g1', 'Gast Eins', { side: 'bride' }),
  guest('g2', 'Gast Zwei', { side: 'groom', household: 'Haus Eins' }),
  guest('g3', VI_NAMES.one, { side: 'bride' }),
  guest('g4', 'Gast Vier'),
];

/** Über die Übersicht: Der zweite Tipp auf den Tab führt von einer Unterseite zurück zu ihr. */
async function openGifts(page: Page, x: Texts): Promise<void> {
  await tab(page, 'overview');
  await tab(page, 'overview');
  await page.getByRole('main').getByRole('button', { name: new RegExp(`^${x.t('gifts.title')}`) }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('gifts.title'));
  await settled(page);
}

test('Umschläge nacheinander zählen: suchen, Betrag antippen, speichern, nächster', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, GUESTS, cachedRate(RATE, TODAY));
  await openGifts(page, x);
  await expect(page.getByRole('heading', { name: x.t('gifts.emptyTitle') })).toBeVisible();

  await page.getByRole('button', { name: x.t('gifts.add'), exact: true }).tap();
  const form = sheet(page, x.t('gifts.newTitle'));
  const picker = form.getByRole('group', { name: x.t('gifts.guest'), exact: true });
  const usual = form.getByRole('group', { name: x.t('gifts.usual') });
  const next = form.getByRole('button', { name: x.t('gifts.saveNext') });
  await expect(next).toBeDisabled();

  // Ohne Tonzeichen gesucht.
  await picker.getByRole('searchbox').fill('mau nguyen');
  await expect(picker.getByRole('listitem')).toHaveCount(1);
  await picker.getByRole('button', { name: new RegExp(`^${VI_NAMES.one}`) }).tap();
  await usual.getByRole('button', { name: /^2\.000\.000/ }).tap();
  await expect(form.getByLabel(x.t('common.amount'), { exact: true })).toHaveValue('2.000.000');
  await next.tap();
  await expect(form.getByRole('status')).toHaveText(x.t('gifts.saved', { name: VI_NAMES.one, amount: x.money(2_000_000, 'VND') }));

  // Das Formular ist leer, die Währung bleibt.
  await expect(next).toBeDisabled();
  await expect(form.getByRole('radio', { name: 'VND', exact: true })).toHaveAttribute('aria-checked', 'true');
  await picker.getByRole('button', { name: /^Gast Zwei/ }).tap();
  await usual.getByRole('button', { name: /^100/ }).tap();
  await saveSheet(form, x);

  const stored = await liveRecords(page, 'gift');
  expect(stored).toHaveLength(2);
  expect(stored).toContainEqual(expect.objectContaining({ guestId: 'g3', amount: 2_000_000, currency: 'VND' }));
  expect(stored).toContainEqual(expect.objectContaining({ guestId: 'g2', amount: 10_000, currency: 'EUR' }));

  // Der Kopf rechnet um, die Tabelle nicht.
  const hero = page.locator('.hero');
  await expect(hero).toContainText(x.money(10_000 + vndToEur(2_000_000, RATE), 'EUR'));
  await expect(hero).toContainText(x.money(2_000_000 + eurToVnd(10_000, RATE), 'VND'));
  await expect(hero).toContainText(x.tn('gifts.envelopes', 2));
  const total = page.getByRole('table').getByRole('row').filter({ has: page.getByRole('rowheader', { name: x.t('gifts.total') }) });
  await expect(total).toHaveText(seq(x.t('gifts.total'), x.money(10_000, 'EUR'), x.money(2_000_000, 'VND')));
});

test('Gäste ohne Geschenk ergänzen; Löschen geschieht sofort und lässt sich zurücknehmen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, [...GUESTS, gift('k1', 'g1', 5_000, 'EUR', 'Umschlag Eins')]);
  await openGifts(page, x);

  const without = page.getByRole('button', { name: x.tn('gifts.without', 3) });
  await without.tap();
  await expect(without).toHaveAttribute('aria-expanded', 'true');
  await rowOf(page, 'Gast Vier').getByRole('button').tap();
  const form = sheet(page, x.t('gifts.newTitle'));
  await expect(form.getByRole('group', { name: x.t('gifts.guest'), exact: true })).toContainText('Gast Vier');
  await form.getByRole('group', { name: x.t('gifts.usual') }).getByRole('button', { name: /^50\s/ }).tap();
  await saveSheet(form, x);
  await expect(page.getByRole('button', { name: x.tn('gifts.without', 2) })).toBeVisible();

  await rowOf(page, 'Umschlag Eins').getByRole('button').tap();
  const editing = sheet(page, x.t('gifts.editTitle'));
  await editing.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
  await expect(editing).toBeHidden();
  await expect(rowOf(page, 'Umschlag Eins')).toHaveCount(0);
  expect(await liveRecords(page, 'gift')).toHaveLength(1);

  await page.getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
  await expect(rowOf(page, 'Umschlag Eins')).toHaveCount(1);
  await expect.poll(async () => (await liveRecords(page, 'gift')).find((record) => record.id === 'k1')).toMatchObject({
    guestId: 'g1',
    amount: 5_000,
    currency: 'EUR',
    note: 'Umschlag Eins',
  });
});

for (const locale of ['de', 'vi'] as const) {
  test(`Geschenke ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page);
    await setLanguage(page, locale);
    await openGifts(page, x);
    await checkScreen(page, locale, 'gifts-no-guests');

    await seed(page, GUESTS);
    await openGifts(page, x);
    await checkScreen(page, locale, 'gifts-empty');

    await seed(
      page,
      [
        gift('k1', 'g1', 12_345_00, 'EUR', 'Umschlag mit einer langen Notiz, die in der Zeile umbrechen muss'),
        gift('k2', 'g2', 123_456_000, 'VND'),
        gift('k3', 'g3', 2_000_000, 'VND'),
      ],
      cachedRate(RATE, TODAY),
    );
    await openGifts(page, x);
    await page.getByRole('button', { name: x.tn('gifts.without', 1) }).tap();
    await checkScreen(page, locale, 'gifts-full');

    await page.getByRole('button', { name: x.t('gifts.add'), exact: true }).tap();
    const form = sheet(page, x.t('gifts.newTitle'));
    await expect(form).toBeVisible();
    await checkScreen(page, locale, 'gift-new-guest');
    await form.getByRole('button', { name: /^Gast Vier/ }).tap();
    await form.getByRole('button', { name: /^500\.000/ }).tap();
    await form.getByRole('button', { name: x.t('gifts.saveNext') }).tap();
    await expect(form.getByRole('status')).not.toBeEmpty();
    await checkScreen(page, locale, 'gift-new-saved');
    await form.getByRole('button', { name: x.t('common.done'), exact: true }).tap();
    await expect(form).toBeHidden();

    await rowOf(page, 'Gast Zwei').getByRole('button').tap();
    await expect(sheet(page, x.t('gifts.editTitle'))).toBeVisible();
    await checkScreen(page, locale, 'gift-edit-new');
  });
}
