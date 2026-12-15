// Ablauf Dienstleister (P4-A4): Kontaktdaten und Links, Angebote mit Vergleichswerten, Vergleichsseite,
// „gebucht“ → Budgetposten mit fester Kennung (auch bei doppeltem Tippen), Zahlung im Budget-Tab.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { cachedRate, seed, setLanguage } from './helpers/app';
import {
  category,
  checkScreen,
  eurToVnd,
  liveRecords,
  nfc,
  offer,
  openFixed,
  RATE,
  recordById,
  rowOf,
  saveSheet,
  seq,
  sheet,
  tab,
  TODAY,
  texts,
  vendor,
  vndToEur,
  type Texts,
} from './helpers/data';

const CAT_ONE = category('c1', 'Kategorie Eins', 1);
const CAT_TWO = category('c2', 'Kategorie Zwei', 2);

const PHONE = '+49 000 0000001';
const ZALO = '+84 000 0000002';
const EMAIL = 'anbieter@example.invalid';
const ADDRESS = 'Beispielgasse 1, Musterstadt';
const NOTES = nfc('Notiz mit Tonzeichen: Mẫu Ắng');

const groupOf = (page: Page, name: string): Locator =>
  page.locator('section.group', { has: page.getByRole('heading', { name, exact: true, level: 2 }) });

const backButton = (page: Page, x: Texts): Locator => page.getByRole('button', { name: x.t('common.back'), exact: true });

test('Dienstleister mit Kontaktdaten anlegen: Links öffnen außerhalb der App', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, [CAT_ONE], cachedRate(RATE, TODAY));
  await tab(page, 'vendors');
  await expect(page.getByRole('heading', { name: x.t('vendors.emptyTitle') })).toBeVisible();

  await page.getByRole('button', { name: x.t('vendors.add'), exact: true }).tap();
  const form = sheet(page, x.t('vendors.newTitle'));
  await form.getByLabel(x.t('common.name'), { exact: true }).fill('Anbieter Eins');
  await form.getByLabel(x.t('common.category'), { exact: true }).selectOption({ label: 'Kategorie Eins' });
  await form.getByLabel(x.t('vendors.statusLabel'), { exact: true }).selectOption({ label: x.t('vendors.status.requested') });
  await form.getByRole('radio', { name: x.t('vendors.rating.set', { n: 4 }) }).tap();
  await expect(form.getByRole('radio', { name: x.t('vendors.rating.set', { n: 4 }) })).toBeChecked();
  await form.getByLabel(x.t('vendors.phone'), { exact: true }).fill(PHONE);
  await form.getByLabel(x.t('vendors.zalo'), { exact: true }).fill(ZALO);
  await form.getByLabel(x.t('vendors.email'), { exact: true }).fill(EMAIL);
  await form.getByLabel(x.t('vendors.address'), { exact: true }).fill(ADDRESS);
  await form.getByLabel(x.t('vendors.notes'), { exact: true }).fill(NOTES);
  await saveSheet(form, x);

  const list = groupOf(page, 'Kategorie Eins');
  const row = rowOf(page, 'Anbieter Eins');
  await expect(list).toBeVisible();
  await expect(row).toContainText(x.t('vendors.status.requested'));
  await expect(row.getByRole('img', { name: x.t('vendors.rating.aria', { n: 4 }) })).toBeVisible();

  const stored = await liveRecords(page, 'vendor');
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({
    name: 'Anbieter Eins',
    categoryId: 'c1',
    status: 'requested',
    rating: 4,
    phone: PHONE,
    zalo: ZALO,
    email: EMAIL,
    address: ADDRESS,
    notes: NOTES,
  });
  expect(stored[0]?.mapUrl).toBeUndefined();

  await row.getByRole('button').tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Anbieter Eins');
  await expect(page.getByText(NOTES)).toBeVisible();

  // Jeder Kontakt ist ein Link, der außerhalb der App öffnet: neuer Tab, kein Zugriff auf die App.
  const expectedHrefs = [
    { match: PHONE, href: `tel:${PHONE.replace(/[^\d+]/g, '')}` },
    { match: ZALO, href: `https://zalo.me/${ZALO.replace(/\D/g, '')}` },
    { match: EMAIL, href: `mailto:${EMAIL}` },
    { match: ADDRESS, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ADDRESS)}` },
  ];
  for (const { match, href } of expectedHrefs) {
    const link = page.getByRole('link').filter({ hasText: match });
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
  }
  await expect(page.getByRole('link')).toHaveCount(expectedHrefs.length);

  // Ein eigener Kartenlink ersetzt die Adresssuche; ohne Schema ergänzt die App „https://“.
  await page.getByRole('button', { name: x.t('common.edit'), exact: true }).tap();
  const editing = sheet(page, x.t('vendors.editTitle'));
  await editing.getByLabel(x.t('vendors.mapUrl'), { exact: true }).fill('maps.example.invalid/ort');
  await saveSheet(editing, x);
  const mapLink = page.getByRole('link').filter({ hasText: ADDRESS });
  await expect(mapLink).toHaveAttribute('href', 'https://maps.example.invalid/ort');
  await expect(mapLink).toHaveAttribute('target', '_blank');
  expect(await recordById(page, stored[0]!.id)).toMatchObject({ mapUrl: 'https://maps.example.invalid/ort' });
});

test('Angebote mit Vergleichswerten anlegen und auf der Vergleichsseite nebeneinander sehen', async ({ page }) => {
  const x = texts('de');
  await openFixed(
    page,
    [
      CAT_ONE,
      vendor('v1', 'Anbieter Eins', { categoryId: 'c1', status: 'requested' }),
      vendor('v2', 'Anbieter Zwei', { categoryId: 'c1', status: 'requested' }),
      vendor('v3', 'Anbieter Drei', { categoryId: 'c1', status: 'idea' }),
      // Abgesagte Dienstleister fehlen im Vergleich.
      vendor('v4', 'Anbieter Vier', { categoryId: 'c1', status: 'cancelled' }),
      offer('o4', 'v4', 'Paket Vier', 100_000, 'EUR', [{ label: 'Kapazität', value: '10 Tische' }]),
    ],
    cachedRate(RATE, TODAY),
  );
  await tab(page, 'vendors');

  const addOffer = async (
    vendorName: string,
    title: string,
    currency: 'EUR' | 'VND',
    priceText: string,
    values: { label: string; value: string }[],
  ): Promise<void> => {
    await rowOf(page, vendorName).getByRole('button').tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(vendorName);
    await page.getByRole('button', { name: x.t('vendors.addOffer'), exact: true }).tap();
    const form = sheet(page, x.t('vendors.offer.newTitle'));
    await form.getByLabel(x.t('common.title'), { exact: true }).fill(title);
    await form.getByRole('radiogroup', { name: x.t('common.currency') }).getByRole('radio', { name: currency, exact: true }).tap();
    await form.getByLabel(x.t('vendors.offer.price'), { exact: true }).fill(priceText);
    for (const [index, entry] of values.entries()) {
      await form.getByRole('button', { name: x.t('vendors.offer.addValue'), exact: true }).tap();
      await form.getByLabel(x.t('vendors.offer.valueLabel'), { exact: true }).nth(index).fill(entry.label);
      await form.getByLabel(x.t('vendors.offer.valueValue'), { exact: true }).nth(index).fill(entry.value);
    }
    await saveSheet(form, x);
    await backButton(page, x).tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('common.tabs.vendors'));
  };

  // Dasselbe Vergleichswert ohne Umlaut und mit anderer Schreibweise landet in derselben Zeile.
  await addOffer('Anbieter Eins', 'Paket Eins', 'EUR', '2.000,00', [
    { label: 'Preis pro Tisch', value: '120 €' },
    { label: 'Kapazität', value: '30 Tische' },
  ]);
  await addOffer('Anbieter Zwei', 'Paket Zwei', 'VND', '60.000.000', [
    { label: 'kapazitat', value: '25 Tische' },
    { label: 'Parkplätze', value: '40' },
  ]);

  const offers = await liveRecords(page, 'offer');
  expect(offers.filter((record) => record.vendorId !== 'v4')).toHaveLength(2);
  expect(offers.find((record) => record.title === 'Paket Eins')).toMatchObject({
    vendorId: 'v1',
    price: 200_000,
    currency: 'EUR',
    values: [
      { label: 'Preis pro Tisch', value: '120 €' },
      { label: 'Kapazität', value: '30 Tische' },
    ],
  });
  expect(offers.find((record) => record.title === 'Paket Zwei')).toMatchObject({ vendorId: 'v2', price: 60_000_000, currency: 'VND' });

  // Auf der Seite des Dienstleisters stehen die Werte und der Preis in beiden Währungen.
  await rowOf(page, 'Anbieter Zwei').getByRole('button').tap();
  const offerRow = rowOf(page, 'Paket Zwei');
  await expect(offerRow).toContainText('kapazitat: 25 Tische · Parkplätze: 40');
  await expect(offerRow).toContainText(seq(x.money(vndToEur(60_000_000, RATE), 'EUR'), x.money(60_000_000, 'VND')));
  await backButton(page, x).tap();

  // Vergleich der Kategorie.
  await groupOf(page, 'Kategorie Eins').getByRole('button', { name: x.t('vendors.compare'), exact: true }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('vendors.compareView.title', { category: 'Kategorie Eins' }));
  const scroller = page.getByRole('region', { name: x.t('vendors.compareView.table') });
  const table = scroller.getByRole('table');

  const headers = table.getByRole('columnheader');
  await expect(headers).toHaveCount(2);
  await expect(headers).toContainText(['Anbieter Eins', 'Anbieter Zwei']);
  await expect(headers.nth(0)).toContainText('Paket Eins');
  await expect(headers.nth(1)).toContainText('Paket Zwei');
  await expect(table).not.toContainText('Paket Vier');
  await expect(table.getByRole('rowheader')).toHaveText([
    x.t('vendors.compareView.priceEur'),
    x.t('vendors.compareView.priceVnd'),
    'Preis pro Tisch',
    'Kapazität',
    'Parkplätze',
  ]);

  const dash = '–';
  const rows: [string, string[]][] = [
    [x.t('vendors.compareView.priceEur'), [x.money(200_000, 'EUR'), x.money(vndToEur(60_000_000, RATE), 'EUR')]],
    [x.t('vendors.compareView.priceVnd'), [x.money(eurToVnd(200_000, RATE), 'VND'), x.money(60_000_000, 'VND')]],
    ['Preis pro Tisch', ['120 €', dash]],
    ['Kapazität', ['30 Tische', '25 Tische']],
    ['Parkplätze', [dash, '40']],
  ];
  for (const [label, cells] of rows) {
    const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) });
    await expect(row.getByRole('cell')).toHaveText(cells);
  }
  // Dienstleister ohne Angebot stehen darunter.
  await expect(groupOf(page, x.t('vendors.compareView.withoutOffer'))).toContainText('Anbieter Drei');

  // Die Werte stehen untereinander: gleiche Spalte = gleiche Breite und Lage, gleiche Zeile = gleiche Höhe.
  const geometry = await table.evaluate((el) => {
    const box = (node: Element) => {
      const r = node.getBoundingClientRect();
      return { left: r.left, width: r.width, top: r.top };
    };
    return {
      heads: [...el.querySelectorAll('thead th[scope="col"]')].map(box),
      rows: [...el.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map(box)),
    };
  });
  expect(geometry.rows).toHaveLength(rows.length);
  for (const cells of geometry.rows) {
    expect(cells).toHaveLength(geometry.heads.length);
    cells.forEach((cell, column) => {
      expect(Math.abs(cell.left - geometry.heads[column]!.left)).toBeLessThanOrEqual(1);
      expect(Math.abs(cell.width - geometry.heads[column]!.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(cell.top - cells[0]!.top)).toBeLessThanOrEqual(1);
    });
  }
  const widths = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, window: window.innerWidth }));
  expect(widths.page).toBeLessThanOrEqual(widths.window);
});

test('Vergleich mit drei Angeboten scrollt im eigenen Bereich und verbreitert die Seite nicht', async ({ page }) => {
  const x = texts('de');
  await openFixed(
    page,
    [
      CAT_ONE,
      vendor('v1', 'Anbieter Eins', { categoryId: 'c1' }),
      vendor('v2', 'Anbieter Zwei', { categoryId: 'c1' }),
      vendor('v3', 'Anbieter Drei', { categoryId: 'c1' }),
      offer('o1', 'v1', 'Paket Eins', 200_000, 'EUR', [{ label: 'Kapazität', value: '30 Tische' }]),
      offer('o2', 'v2', 'Paket Zwei', 60_000_000, 'VND', [{ label: 'Kapazität', value: '25 Tische' }]),
      offer('o3', 'v3', 'Paket Drei', 250_000, 'EUR', [{ label: 'Kapazität', value: '40 Tische' }]),
    ],
    cachedRate(RATE, TODAY),
  );
  await tab(page, 'vendors');
  await groupOf(page, 'Kategorie Eins').getByRole('button', { name: x.t('vendors.compare'), exact: true }).tap();
  const scroller = page.getByRole('region', { name: x.t('vendors.compareView.table') });
  await expect(scroller.getByRole('columnheader')).toHaveCount(3);

  const measure = () =>
    scroller.evaluate((el) => ({
      scroll: el.scrollWidth,
      client: el.clientWidth,
      page: document.documentElement.scrollWidth,
      window: window.innerWidth,
    }));
  const before = await measure();
  expect(before.scroll).toBeGreaterThan(before.client);
  expect(before.page).toBeLessThanOrEqual(before.window);

  // Ganz nach rechts: Die Zeilenbeschriftung bleibt links stehen, die Seite wird nicht breiter.
  await scroller.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
  });
  const after = await measure();
  expect(after.page).toBeLessThanOrEqual(after.window);
  const box = await scroller.boundingBox();
  const header = await scroller.getByRole('rowheader').first().boundingBox();
  expect(Math.abs(header!.x - box!.x)).toBeLessThanOrEqual(2);
  const last = await scroller.getByRole('columnheader').last().boundingBox();
  expect(last!.x + last!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
});

test('gebucht → Budgetposten anlegen: genau ein Posten mit fester Kennung, auch bei doppeltem Tippen; Zahlung erscheint beim Dienstleister', async ({ page }) => {
  const x = texts('de');
  await openFixed(
    page,
    [
      CAT_ONE,
      vendor('v1', 'Anbieter Eins', { categoryId: 'c1', status: 'offer' }),
      offer('o1', 'v1', 'Paket Eins', 200_000, 'EUR', [{ label: 'Kapazität', value: '30 Tische' }]),
      offer('o2', 'v1', 'Paket Zwei', 60_000_000, 'VND'),
      vendor('v2', 'Anbieter Zwei', { categoryId: 'c1', status: 'booked' }),
    ],
    cachedRate(RATE, TODAY),
  );
  await tab(page, 'vendors');
  await rowOf(page, 'Anbieter Eins').getByRole('button').tap();
  const budgetSection = page.getByRole('region', { name: x.t('vendors.budget.heading'), exact: true });
  // Nur gebuchte Dienstleister bieten den Budgetposten an.
  await expect(budgetSection).toHaveCount(0);

  await page.getByRole('button', { name: x.t('common.edit'), exact: true }).tap();
  const editing = sheet(page, x.t('vendors.editTitle'));
  await editing.getByLabel(x.t('vendors.statusLabel'), { exact: true }).selectOption({ label: x.t('vendors.status.booked') });
  await saveSheet(editing, x);
  await expect(budgetSection.getByRole('button', { name: x.t('vendors.budget.create'), exact: true })).toBeVisible();

  // Mit Angeboten fragt die App, welcher Preis als Soll gilt.
  await budgetSection.getByRole('button', { name: x.t('vendors.budget.create'), exact: true }).tap();
  const picker = sheet(page, x.t('vendors.budget.pickTitle'));
  await expect(picker.getByText(x.t('vendors.budget.pickText'))).toBeVisible();
  for (const choice of ['Paket Eins', 'Paket Zwei', x.t('vendors.budget.noAmount')]) {
    await expect(picker.getByRole('button', { name: choice })).toBeVisible();
  }
  const pick = picker.getByRole('button', { name: 'Paket Zwei' });
  // Zwei Tipper unmittelbar hintereinander, bevor die Oberfläche reagiert.
  await pick.evaluate((element) => {
    (element as HTMLElement).click();
    (element as HTMLElement).click();
  });
  await expect(picker).toBeHidden();
  await expect(budgetSection.getByText(x.t('vendors.budget.linked', { title: 'Anbieter Eins' }))).toBeVisible();
  await expect(budgetSection.getByText(x.t('vendors.budget.noPayments'))).toBeVisible();

  let items = await liveRecords(page, 'budgetItem');
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({
    id: 'budget:v1',
    title: 'Anbieter Eins',
    plan: 60_000_000,
    currency: 'VND',
    vendorId: 'v1',
    categoryId: 'c1',
  });

  // Ohne Angebote entsteht der Posten sofort, ohne Betrag; auch hier zweimal schnell.
  await backButton(page, x).tap();
  await rowOf(page, 'Anbieter Zwei').getByRole('button').tap();
  const create = budgetSection.getByRole('button', { name: x.t('vendors.budget.create'), exact: true });
  await create.evaluate((element) => {
    (element as HTMLElement).click();
    (element as HTMLElement).click();
  });
  await expect(budgetSection.getByText(x.t('vendors.budget.linked', { title: 'Anbieter Zwei' }))).toBeVisible();
  items = await liveRecords(page, 'budgetItem');
  expect(items.map((record) => record.id).sort()).toEqual(['budget:v1', 'budget:v2']);
  expect(items.find((record) => record.id === 'budget:v2')).toMatchObject({ plan: 0, currency: 'EUR', vendorId: 'v2', categoryId: 'c1' });

  // Zurück zum ersten Dienstleister: Der Tab merkt sich die offene Seite, hier soll später seine stehen.
  await backButton(page, x).tap();
  await rowOf(page, 'Anbieter Eins').getByRole('button').tap();

  // Zahlung im Budget-Tab.
  await tab(page, 'budget');
  await rowOf(page, 'Anbieter Eins').getByRole('button').tap();
  await page.getByRole('button', { name: x.t('budget.addPayment'), exact: true }).tap();
  const form = sheet(page, x.t('budget.payment.newTitle'));
  // Die Währung des Postens ist vorgewählt.
  await expect(form.getByRole('radiogroup', { name: x.t('common.currency') }).getByRole('radio', { name: 'VND', exact: true })).toBeChecked();
  await form.getByLabel(x.t('common.amount'), { exact: true }).fill('5.000.000');
  await saveSheet(form, x);

  // Zurück beim Dienstleister: Die Zahlung steht dort, samt Summe in beiden Währungen.
  await tab(page, 'vendors');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Anbieter Eins');
  const payments = page.getByRole('region', { name: x.t('vendors.budget.heading'), exact: true });
  await expect(payments.getByRole('listitem')).toHaveCount(1);
  await expect(payments.getByRole('listitem')).toContainText(x.money(5_000_000, 'VND'));
  await expect(payments.getByRole('listitem')).toContainText(`${x.day(TODAY)} · ${x.t('budget.kind.deposit')}`);
  await expect(payments).toContainText(seq(x.t('vendors.budget.sum'), x.money(vndToEur(5_000_000, RATE), 'EUR'), x.money(5_000_000, 'VND')));
  const stored = await liveRecords(page, 'payment');
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({ budgetItemId: 'budget:v1', amount: 5_000_000, currency: 'VND', date: TODAY });
});

for (const locale of ['de', 'vi'] as const) {
  test(`Dienstleister-Bildschirme ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page);
    await setLanguage(page, locale);
    await tab(page, 'vendors');
    await checkScreen(page, locale, 'vendors-empty');

    await seed(
      page,
      [
        CAT_ONE,
        CAT_TWO,
        vendor('v1', nfc('Studio Ảnh Mẫu'), {
          categoryId: 'c1',
          status: 'booked',
          rating: 4,
          phone: PHONE,
          zalo: ZALO,
          email: EMAIL,
          address: ADDRESS,
          notes: NOTES,
        }),
        vendor('v2', 'Anbieter Zwei', { categoryId: 'c1', status: 'offer', rating: 3 }),
        vendor('v3', 'Anbieter Drei', { categoryId: 'c2', status: 'idea' }),
        offer('o1', 'v1', 'Paket Eins', 200_000, 'EUR', [
          { label: 'Preis pro Tisch', value: '120 €' },
          { label: 'Kapazität', value: '30 Tische' },
        ]),
        offer('o2', 'v2', 'Paket Zwei', 60_000_000, 'VND', [{ label: 'Kapazität', value: '25 Tische' }]),
      ],
      cachedRate(RATE, TODAY),
    );
    await tab(page, 'vendors');
    await expect(rowOf(page, 'Anbieter Zwei')).toBeVisible();
    await checkScreen(page, locale, 'vendors');

    await page.getByRole('button', { name: x.t('vendors.add'), exact: true }).tap();
    await expect(sheet(page, x.t('vendors.newTitle'))).toBeVisible();
    await checkScreen(page, locale, 'vendor-new');
    await sheet(page, x.t('vendors.newTitle')).getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await rowOf(page, 'Mẫu').getByRole('button').tap();
    await expect(page.getByRole('link').first()).toBeVisible();
    await checkScreen(page, locale, 'vendor');

    await page.getByRole('button', { name: x.t('common.edit'), exact: true }).tap();
    await expect(sheet(page, x.t('vendors.editTitle'))).toBeVisible();
    await checkScreen(page, locale, 'vendor-edit');
    await sheet(page, x.t('vendors.editTitle')).getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await page.getByRole('button', { name: x.t('vendors.addOffer'), exact: true }).tap();
    const offerForm = sheet(page, x.t('vendors.offer.newTitle'));
    await offerForm.getByRole('button', { name: x.t('vendors.offer.addValue'), exact: true }).tap();
    await expect(offerForm.getByLabel(x.t('vendors.offer.valueLabel'), { exact: true })).toBeVisible();
    await checkScreen(page, locale, 'offer-new');
    await offerForm.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await page.getByRole('button', { name: x.t('vendors.budget.create'), exact: true }).tap();
    await expect(sheet(page, x.t('vendors.budget.pickTitle'))).toBeVisible();
    await checkScreen(page, locale, 'vendor-budget-pick');
    await sheet(page, x.t('vendors.budget.pickTitle')).getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await backButton(page, x).tap();
    await groupOf(page, 'Kategorie Eins').getByRole('button', { name: x.t('vendors.compare'), exact: true }).tap();
    await expect(page.getByRole('table')).toBeVisible();
    await checkScreen(page, locale, 'vendor-compare');
  });
}
