// Ablauf Einstellungen (P4-A10 auf Ablaufebene): Hochzeitsdatum, manueller Kurs,
// Kategorien, CSV-Export über das Teilen-Menü und als Download. Das Koppeln gehört zu sync.spec.ts.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { seed, setLanguage, type SeedRecord } from './helpers/app';
import {
  budgetItem,
  category,
  checkScreen,
  dayPlus,
  expectNoField,
  expectRecord,
  gift,
  guest,
  liveRecords,
  nfc,
  offer,
  openFixed,
  openSettings,
  payment,
  recordById,
  rowOf,
  saveSheet,
  sheet,
  tab,
  task,
  TODAY,
  texts,
  vendor,
  VI_NAMES,
  WEDDING,
  eurToVnd,
  type TextKey,
  type Texts,
} from './helpers/data';
import { sharedFiles, stubShare } from './helpers/share';
import { RATE_RANGE } from '../src/lib/rates/sources';

const sectionOf = (page: Page, heading: string) =>
  page.locator('section.group', { has: page.getByRole('heading', { name: heading, exact: true, level: 2 }) });

/** Öffnet die Angaben zur Hochzeit über „Bearbeiten“ im Kopf. */
async function openWedding(page: Page, x: Texts) {
  await page.getByRole('button', { name: x.t('settings.wedding.edit'), exact: true }).tap();
  return sheet(page, x.t('settings.wedding.title'));
}

test('Hochzeitsdatum setzen, anzeigen und wieder leeren', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  await openSettings(page, x);

  await expect(page.getByText(x.t('settings.wedding.empty'), { exact: true })).toBeVisible();
  const form = await openWedding(page, x);
  const field = form.getByLabel(x.t('settings.wedding.date'), { exact: true });
  await field.fill(WEDDING);
  await expect(form.getByText(x.day(WEDDING, 'long'), { exact: true })).toBeVisible();
  // Bis zum Speichern gibt es den Datensatz nicht.
  expect(await recordById(page, 'setting:wedding')).toBeUndefined();
  await form.getByLabel(x.t('settings.wedding.nameA'), { exact: true }).fill(VI_NAMES.one);
  await saveSheet(form, x);
  await expectRecord(page, 'setting:wedding', { date: WEDDING, nameA: VI_NAMES.one, deleted: false });
  await expect(page.getByRole('main').getByText(x.day(WEDDING, 'long'))).toBeVisible();
  await expect(page.getByText(VI_NAMES.one, { exact: true })).toBeVisible();

  await page.reload();
  await openSettings(page, x);
  await openWedding(page, x);
  await expect(field).toHaveValue(WEDDING);
  await form.getByRole('button', { name: x.t('common.clear'), exact: true }).first().tap();
  await saveSheet(form, x);
  await expect(page.getByText(x.t('common.noDate'), { exact: true })).toBeVisible();
  await expectNoField(page, 'setting:wedding', 'date');

  await tab(page, 'overview');
  await tab(page, 'overview');
  await expect(page.getByRole('button', { name: x.t('overview.setDate') })).toBeVisible();
});

test('„Nach Updates suchen“ ist ohne Scrollen zu sehen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  await openSettings(page, x);
  await expect(page.getByRole('button', { name: x.t('update.check'), exact: true })).toBeInViewport({ ratio: 1 });
});

test('manueller Kurs: gültig, ungültig mit Fehler, geleert – und die Wirkung auf die Kurszeile im Budget', async ({ page }) => {
  const x = texts('de');
  const manual = 27_000;
  await openFixed(page, [budgetItem('i1', 'Posten Eins', 10_000, 'EUR')]);

  const budgetRateLine = async (): Promise<void> => {
    await tab(page, 'budget');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('common.tabs.budget'));
  };
  await budgetRateLine();
  const summary = page.getByRole('group', { name: x.t('budget.summary'), exact: true });
  await expect(summary).toContainText(x.t('budget.rate.missing'));
  // Nur beim Soll: Ohne Zahlungen ist das Ist null, und null braucht keinen Kurs.
  await expect(summary.getByText(x.t('common.rateMissing'), { exact: true })).toHaveCount(1);

  await openSettings(page, x);
  const section = sectionOf(page, x.t('settings.rate.heading'));
  const field = page.getByLabel(x.t('settings.rate.manual'), { exact: true });
  // In den Einstellungen selbst verweist der Hinweis nicht auf die Einstellungen.
  await expect(section).toContainText(x.t('settings.rate.missing'));

  // Ein Tippfehler außerhalb des plausiblen Bereichs wird nicht gespeichert.
  const message = x.t('settings.rate.invalid', { min: x.number(RATE_RANGE.min), max: x.number(RATE_RANGE.max) });
  for (const typed of ['27', 'abc', String(RATE_RANGE.max + 1)]) {
    await field.fill(typed);
    await field.blur();
    await expect(section.getByRole('alert')).toHaveText(message);
    expect(await recordById(page, 'setting:rate')).toBeUndefined();
  }
  await budgetRateLine();
  await expect(summary).toContainText(x.t('budget.rate.missing'));

  // Weitertippen nimmt den Fehler zurück; ein gültiger Kurs wird beim Verlassen des Feldes gespeichert.
  await openSettings(page, x);
  await field.fill('27');
  await field.blur();
  await expect(section.getByRole('alert')).toHaveCount(1);
  await field.fill(x.number(manual));
  await expect(section.getByRole('alert')).toHaveCount(0);
  await field.blur();
  await expect(section.getByRole('alert')).toHaveCount(0);
  await expectRecord(page, 'setting:rate', { manual });
  await expect(section).toContainText(x.t('budget.rate.manual', { rate: x.rate(manual) }));
  await expect(field).toHaveValue(x.number(manual));

  // Das Budget rechnet mit dem manuellen Kurs und nennt ihn.
  await budgetRateLine();
  await expect(summary).toContainText(x.t('budget.rate.manual', { rate: x.rate(manual) }));
  await expect(summary).toContainText(x.money(10_000, 'EUR'));
  await expect(summary).toContainText(x.money(eurToVnd(10_000, manual), 'VND'));

  // Ein Dezimalkomma geht auch: 26.500,5 → 26500,5.
  await openSettings(page, x);
  await field.fill('26.500,5');
  await field.blur();
  await expectRecord(page, 'setting:rate', { manual: 26_500.5 });

  // Geleert: wieder „Kurs fehlt“.
  await field.fill('');
  await field.blur();
  await expectNoField(page, 'setting:rate', 'manual');
  await expect(section).toContainText(x.t('settings.rate.missing'));
  await budgetRateLine();
  await expect(summary).toContainText(x.t('budget.rate.missing'));
  // Nur beim Soll: Ohne Zahlungen ist das Ist null, und null braucht keinen Kurs.
  await expect(summary.getByText(x.t('common.rateMissing'), { exact: true })).toHaveCount(1);
});

test('Kategorien hinzufügen, umbenennen, ordnen, löschen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, [
    category('c1', 'Kategorie Eins', 1),
    category('c2', 'Kategorie Zwei', 2),
    budgetItem('i1', 'Posten Eins', 10_000, 'EUR', { categoryId: 'c1' }),
    task('t1', 'Aufgabe Eins', { categoryId: 'c1' }),
  ]);
  await openSettings(page, x);
  await page.getByRole('button', { name: x.t('settings.categories.manage'), exact: true }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('settings.categories.heading'));
  await expect(page.getByRole('listitem')).toContainText(['Kategorie Eins', 'Kategorie Zwei']);

  // Hinzufügen: Die neue Kategorie kommt ans Ende.
  await page.getByRole('button', { name: x.t('settings.categories.add'), exact: true }).tap();
  const form = sheet(page, x.t('settings.categories.newTitle'));
  await expect(form.getByRole('button', { name: x.t('common.save'), exact: true })).toBeDisabled();
  await form.getByLabel(x.t('common.name'), { exact: true }).fill('Kategorie Drei');
  await saveSheet(form, x);
  await expect(page.getByRole('listitem')).toContainText(['Kategorie Eins', 'Kategorie Zwei', 'Kategorie Drei']);
  const created = (await liveRecords(page, 'category')).find((record) => record.name === 'Kategorie Drei');
  expect(created).toBeDefined();
  expect(Number(created!.order)).toBeGreaterThan(2);

  // Umbenennen.
  await rowOf(page, 'Kategorie Zwei').getByRole('button').tap();
  const editing = sheet(page, x.t('settings.categories.editTitle'));
  await expect(editing.getByLabel(x.t('common.name'), { exact: true })).toHaveValue('Kategorie Zwei');
  await editing.getByLabel(x.t('common.name'), { exact: true }).fill('Kategorie Zwei (umbenannt)');
  await saveSheet(editing, x);
  await expect(page.getByRole('listitem')).toContainText(['Kategorie Eins', 'Kategorie Zwei (umbenannt)', 'Kategorie Drei']);
  expect(await recordById(page, 'c2')).toMatchObject({ name: 'Kategorie Zwei (umbenannt)' });

  // Reihenfolge ändern: Nur die beiden getauschten Kategorien ändern sich.
  await page.getByRole('button', { name: x.t('settings.categories.reorder'), exact: true }).tap();
  await page.getByRole('button', { name: x.t('settings.categories.moveUp', { name: 'Kategorie Drei' }), exact: true }).tap();
  await expect(page.getByRole('listitem')).toContainText(['Kategorie Eins', 'Kategorie Drei', 'Kategorie Zwei (umbenannt)']);
  await page.getByRole('button', { name: x.t('common.done'), exact: true }).tap();

  // Löschen geschieht sofort; „Rückgängig“ holt die Kategorie mit Namen und Platz zurück.
  await rowOf(page, 'Kategorie Eins').getByRole('button').tap();
  await editing.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
  await expect(editing).toBeHidden();
  await expect(rowOf(page, 'Kategorie Eins')).toHaveCount(0);
  await page.getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
  await expect(page.getByRole('listitem')).toContainText(['Kategorie Eins', 'Kategorie Drei', 'Kategorie Zwei (umbenannt)']);

  // Löschen: Einträge der Kategorie erscheinen unter „Ohne Kategorie“, nichts wird mitgelöscht.
  await rowOf(page, 'Kategorie Eins').getByRole('button').tap();
  await expect(editing.getByText(x.t('settings.categories.deleteHint'))).toBeVisible();
  await editing.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
  await expect(editing).toBeHidden();
  await expect(rowOf(page, 'Kategorie Eins')).toHaveCount(0);
  expect(await recordById(page, 'c1')).toMatchObject({ id: 'c1', deleted: true });
  expect((await recordById(page, 'c1'))?.name).toBeUndefined();

  await tab(page, 'budget');
  await expect(page.getByRole('heading', { name: x.t('common.noCategory'), level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Kategorie Eins', level: 2 })).toHaveCount(0);
  await expect(rowOf(page, 'Posten Eins')).toBeVisible();
  expect(await recordById(page, 'i1')).toMatchObject({ deleted: false, categoryId: 'c1' });
  await tab(page, 'tasks');
  await expect(rowOf(page, 'Aufgabe Eins')).not.toContainText('Kategorie Eins');

  // Alle löschen: Es bleibt der Hinweis.
  await openSettings(page, x);
  await page.getByRole('button', { name: x.t('settings.categories.manage'), exact: true }).tap();
  for (const name of ['Kategorie Zwei (umbenannt)', 'Kategorie Drei']) {
    await rowOf(page, name).getByRole('button').tap();
    await editing.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
    await expect(editing).toBeHidden();
  }
  await expect(page.getByText(x.t('settings.categories.empty'))).toBeVisible();
  expect(await liveRecords(page, 'category')).toHaveLength(0);
});

// ───────────────────────────── CSV-Export ─────────────────────────────

const EXPORT_RECORDS = (): SeedRecord[] => [
  category('c1', 'Kategorie Eins', 1),
  budgetItem('i1', 'Posten Eins', 150_000, 'EUR', { categoryId: 'c1' }),
  budgetItem('i2', 'Hoa tươi Mẫu Ắng', 5_000_000, 'VND', { categoryId: 'c1' }),
  payment('p1', 'i1', 50_000, 'EUR', { fixedRate: 26_500, date: dayPlus(TODAY, -10) }),
  guest('g1', VI_NAMES.one, { side: 'bride', status: 'yes', companions: 1, household: nfc('Haushalt Hà Nội') }),
  guest('g2', 'Gast Eins', { side: 'groom', status: 'open' }),
  gift('gf1', 'g1', 2_000_000, 'VND', 'Umschlag'),
  vendor('v1', nfc('Studio Ảnh Mẫu'), { categoryId: 'c1', status: 'offer', phone: '000 0000001', notes: nfc('Notiz: Mẫu Ắng') }),
  offer('o1', 'v1', 'Paket Eins', 200_000, 'EUR', [{ label: 'Kapazität', value: '30 Tische' }]),
];

interface ExportCase {
  button: (x: Texts) => string;
  file: string;
  columns: string[];
  /** Zeilen, die die Datei enthalten muss, aus den Beispieldaten berechnet. */
  lines: (x: Texts) => string[];
  names: string[];
}

const column = (x: Texts, key: string): string => x.t(`exports.csv.columns.${key}` as TextKey);

const decimal = (minor: number): string => (minor / 100).toFixed(2).replace('.', ',');

const EXPORTS: ExportCase[] = [
  {
    button: (x) => x.t('exports.csv.budget'),
    file: 'budget',
    columns: ['category', 'title', 'currency', 'planned', 'paid', 'paidEur', 'paidVnd', 'paymentCount', 'vendor', 'note'],
    lines: (x) => [
      // Soll und Bezahlt als Dezimalzahl mit Komma, ohne Tausenderpunkt; VND ohne Nachkommastellen.
      `Kategorie Eins;Posten Eins;EUR;${decimal(150_000)};${decimal(50_000)};${decimal(50_000)};0;1;;`,
      `Kategorie Eins;Hoa tươi Mẫu Ắng;VND;5000000;0;${decimal(0)};0;0;;`,
      `Posten Eins;${dayPlus(TODAY, -10)};${x.t('budget.kind.deposit')};${decimal(50_000)};EUR;26500`,
    ],
    names: ['Hoa tươi Mẫu Ắng'],
  },
  {
    button: (x) => x.t('exports.csv.guests'),
    file: 'gaeste',
    columns: ['name', 'side', 'household', 'status', 'companions', 'persons', 'fromGermany', 'arrival', 'departure', 'lodging', 'table', 'giftsEur', 'giftsVnd', 'note'],
    lines: (x) => [
      `${VI_NAMES.one};${x.t('common.sides.bride')};Haushalt Hà Nội;${x.t('guests.status.yes')};1;2;${x.t('common.no')};;;;;${decimal(0)};2000000;`,
    ],
    names: [VI_NAMES.one, 'Gast Eins'],
  },
  {
    button: (x) => x.t('exports.csv.vendors'),
    file: 'dienstleister',
    columns: ['category', 'name', 'status', 'rating', 'phone', 'zalo', 'email', 'address', 'mapLink', 'notes', 'offerCount', 'budgetItem'],
    lines: (x) => [`Kategorie Eins;Studio Ảnh Mẫu;${x.t('vendors.status.offer')};;000 0000001;`],
    names: ['Studio Ảnh Mẫu', 'Notiz: Mẫu Ắng'],
  },
];

for (const entry of EXPORTS) {
  test(`CSV ${entry.file}: über das Teilen-Menü eine Datei mit BOM, Semikolon und unveränderten Tonzeichen`, async ({ page }) => {
    const x = texts('de');
    await stubShare(page, 'ok');
    await openFixed(page, EXPORT_RECORDS());
    let downloads = 0;
    page.on('download', () => (downloads += 1));
    await openSettings(page, x);

    await page.getByRole('button', { name: entry.button(x), exact: true }).tap();
    await expect.poll(async () => (await sharedFiles(page)).length).toBe(1);
    const [file] = await sharedFiles(page);
    expect(file!.name).toBe(`double-joy-${entry.file}-${TODAY}.csv`);
    expect(file!.type).toBe('text/csv');
    // UTF-8 mit Byte-Order-Mark, damit Excel und Numbers die Tonzeichen richtig lesen.
    expect(file!.bytes.slice(0, 3)).toEqual([0xef, 0xbb, 0xbf]);
    // TextDecoder entfernt das BOM; die Kopfzeile steht ganz vorn, Zeilen enden mit CRLF.
    expect(file!.text.startsWith(entry.columns.map((key) => column(x, key)).join(';') + '\r\n')).toBe(true);
    for (const name of entry.names) expect(file!.text).toContain(nfc(name));
    for (const line of entry.lines(x)) expect(file!.text).toContain(nfc(line));
    expect(file!.text.replace(/\r\n/g, '').includes('\n')).toBe(false);
    expect(downloads).toBe(0);
  });

  test(`CSV ${entry.file}: ohne Teilen-Menü wird heruntergeladen`, async ({ page }) => {
    const x = texts('de');
    await openFixed(page, EXPORT_RECORDS());
    await openSettings(page, x);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: entry.button(x), exact: true }).tap();
    const received = await download;
    expect(received.suggestedFilename()).toBe(`double-joy-${entry.file}-${TODAY}.csv`);
    await expect(page.getByText(x.t('exports.downloaded'))).toBeVisible();

    const bytes = readFileSync((await received.path()) as string);
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes);
    for (const name of entry.names) expect(text).toContain(nfc(name));
    for (const line of entry.lines(x)) expect(text).toContain(nfc(line));
  });
}

test('jeder der drei CSV-Knöpfe teilt genau eine Datei mit dem richtigen Namen', async ({ page }) => {
  const x = texts('de');
  await stubShare(page, 'ok');
  await openFixed(page, EXPORT_RECORDS());
  await openSettings(page, x);
  for (const [index, entry] of EXPORTS.entries()) {
    await page.getByRole('button', { name: entry.button(x), exact: true }).tap();
    await expect.poll(async () => (await sharedFiles(page)).length).toBe(index + 1);
  }
  expect((await sharedFiles(page)).map((file) => file.name)).toEqual(EXPORTS.map((entry) => `double-joy-${entry.file}-${TODAY}.csv`));
});

for (const locale of ['de', 'vi'] as const) {
  test(`Einstellungs-Bildschirme ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page);
    await setLanguage(page, locale);
    await seed(page, [
      category('c1', 'Kategorie Eins', 1),
      category('c2', 'Kategorie Zwei', 2),
    ]);
    await openSettings(page, x);
    await checkScreen(page, locale, 'settings-empty');
    const wedding = await openWedding(page, x);
    await wedding.getByLabel(x.t('settings.wedding.date'), { exact: true }).fill(WEDDING);
    await wedding.getByLabel(x.t('settings.wedding.nameA'), { exact: true }).fill(VI_NAMES.one);
    await wedding.getByLabel(x.t('settings.wedding.nameB'), { exact: true }).fill('Gast Eins');
    await checkScreen(page, locale, 'settings-wedding');
    await saveSheet(wedding, x);
    await checkScreen(page, locale, 'settings');

    await page.getByRole('button', { name: x.t('install.guide'), exact: true }).tap();
    const guide = sheet(page, x.t('install.guide'));
    await expect(guide).toBeVisible();
    await checkScreen(page, locale, 'settings-install');
    await guide.getByRole('button', { name: x.t('common.done'), exact: true }).tap();
    await expect(guide).toBeHidden();

    const field = page.getByLabel(x.t('settings.rate.manual'), { exact: true });
    await field.fill('27');
    await field.blur();
    await expect(sectionOf(page, x.t('settings.rate.heading')).getByRole('alert')).toBeVisible();
    await checkScreen(page, locale, 'settings-rate-invalid');

    await page.getByRole('button', { name: x.t('settings.categories.manage'), exact: true }).tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('settings.categories.heading'));
    await checkScreen(page, locale, 'categories');
    await page.getByRole('button', { name: x.t('settings.categories.reorder'), exact: true }).tap();
    await checkScreen(page, locale, 'categories-reorder');
    await page.getByRole('button', { name: x.t('common.done'), exact: true }).tap();

    await page.getByRole('button', { name: x.t('settings.categories.add'), exact: true }).tap();
    await expect(sheet(page, x.t('settings.categories.newTitle'))).toBeVisible();
    await checkScreen(page, locale, 'category-new');
    await sheet(page, x.t('settings.categories.newTitle')).getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await rowOf(page, 'Kategorie Eins').getByRole('button').tap();
    await expect(sheet(page, x.t('settings.categories.editTitle'))).toBeVisible();
    await checkScreen(page, locale, 'category-edit');
    await sheet(page, x.t('settings.categories.editTitle')).getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    // Nach dem Export steht die Rückmeldung unter dem Knopf.
    await page.getByRole('button', { name: x.t('common.back'), exact: true }).tap();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: x.t('exports.csv.guests'), exact: true }).tap();
    await download;
    await expect(page.getByText(x.t('exports.downloaded'))).toBeVisible();
    await checkScreen(page, locale, 'settings-exported');
  });
}
