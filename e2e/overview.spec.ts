// Ablauf Übersicht und Vorlage (P4-A5, P4-A9): Die Zahlen der Übersicht sind die der Bildschirme,
// Countdown unter fester Uhr, Karten wechseln den Tab; die Vorlage wird angeboten, geladen, folgt dem
// Hochzeitsdatum, lässt sich ändern und löschen und kommt beim erneuten Laden nicht doppelt oder zurück.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { cachedRate, readRecords, seed, setLanguage, type SeedRecord } from './helpers/app';
import {
  answerConfirms,
  budgetItem,
  category,
  checkScreen,
  dayPlus,
  daysBetween,
  expectRecord,
  guest,
  liveRecords,
  nfc,
  norm,
  numberPattern,
  openFixed,
  openSettings,
  payment,
  profile,
  RATE,
  recordById,
  rowOf,
  saveSheet,
  sheet,
  tab,
  task,
  TODAY,
  texts,
  vndToEur,
  VI_NAMES,
  wedding,
  WEDDING,
  type Texts,
} from './helpers/data';
import { TEMPLATE_CATEGORIES, TEMPLATE_TASKS } from '../src/lib/template/template';

const squash = (text: string): string => text.replace(/\s+/g, '');

/** Die Zahl aus einem Text der Sprachdatei mit {n}, wie sie auf dem Bildschirm steht. */
async function readNumber(locator: Locator, template: string): Promise<number> {
  const text = norm((await locator.textContent()) ?? '');
  const match = numberPattern(template).exec(text);
  if (!match) throw new Error(`„${text}“ passt nicht zu „${template}“`);
  return Number(match[1]);
}

/** Alle Zahlen eines Textes mit mehreren Platzhaltern, in der Reihenfolge des Textes. */
function numbersIn(template: string, text: string): number[] {
  const pattern = new RegExp(`^${norm(template).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\w+\\\}/g, '(\\d+)')}$`);
  const match = pattern.exec(norm(text));
  if (!match) throw new Error(`„${text}“ passt nicht zu „${template}“`);
  return match.slice(1).map(Number);
}

interface TaskSpec {
  id: string;
  title: string;
  due?: { date: string } | { offsetDays: number };
  done?: boolean;
}

const TASK_SPECS: TaskSpec[] = [
  { id: 't1', title: 'Aufgabe Eins', due: { date: dayPlus(TODAY, -14) } },
  { id: 't2', title: 'Aufgabe Zwei', due: { date: dayPlus(TODAY, -5) } },
  { id: 't3', title: 'Aufgabe Drei', due: { date: TODAY } },
  { id: 't4', title: 'Aufgabe Vier', due: { date: dayPlus(TODAY, 30) } },
  { id: 't5', title: 'Aufgabe Fünf', due: { offsetDays: -100 } },
  { id: 't6', title: 'Aufgabe Sechs' },
  { id: 't7', title: 'Aufgabe Sieben', due: { date: dayPlus(TODAY, -30) }, done: true },
  { id: 't8', title: 'Aufgabe Acht', due: { date: dayPlus(TODAY, 60) } },
  { id: 't9', title: 'Aufgabe Neun', due: { date: dayPlus(TODAY, 90) } },
];

/** Der Tag einer Frist; relative Fristen hängen am Hochzeitsdatum. */
const dayOf = (spec: TaskSpec): string | undefined =>
  spec.due ? ('date' in spec.due ? spec.due.date : dayPlus(WEDDING, spec.due.offsetDays)) : undefined;

const openTasks = TASK_SPECS.filter((spec) => !spec.done);
const OVERVIEW_DATA = {
  tasks: TASK_SPECS.map((spec) => task(spec.id, spec.title, { due: spec.due, done: spec.done ?? false })),
  /** Offene Aufgaben mit Frist, nach Tag: Die Übersicht zeigt die ersten fünf. */
  upcoming: openTasks
    .filter((spec) => dayOf(spec) !== undefined)
    .sort((a, b) => (dayOf(a)! < dayOf(b)! ? -1 : dayOf(a)! > dayOf(b)! ? 1 : 0))
    .slice(0, 5)
    .map((spec) => spec.title),
  openCount: openTasks.length,
  overdueCount: openTasks.filter((spec) => (dayOf(spec) ?? TODAY) < TODAY).length,
  guests: [
    guest('g1', 'Gast Eins', { side: 'bride', status: 'yes', companions: 2 }),
    guest('g2', 'Gast Zwei', { side: 'groom', status: 'open', companions: 0 }),
    guest('g3', 'Gast Drei', { side: 'both', status: 'no', companions: 1 }),
    guest('g4', VI_NAMES.one, { side: 'bride', status: 'yes', companions: 1 }),
    guest('g5', VI_NAMES.two, { side: 'groom', status: 'open', companions: 3 }),
  ],
};

const overviewRecords = (): SeedRecord[] => [
  profile('a', 'Profil Eins'),
  profile('b', nfc('Hồ sơ Hai')),
  wedding(WEDDING),
  category('c1', 'Kategorie Eins', 1),
  category('c2', 'Kategorie Zwei', 2),
  ...OVERVIEW_DATA.tasks,
  budgetItem('i1', 'Posten Eins', 150_000, 'EUR', { categoryId: 'c1' }),
  budgetItem('i2', 'Posten Zwei', 30_000_000, 'VND', { categoryId: 'c2' }),
  payment('p1', 'i1', 50_000, 'EUR', { fixedRate: 26_500, date: dayPlus(TODAY, -20) }),
  payment('p2', 'i2', 10_000_000, 'VND', { date: dayPlus(TODAY, -10) }),
  ...OVERVIEW_DATA.guests,
];

const mainOf = (page: Page): Locator => page.getByRole('main');
const budgetCard = (page: Page, x: Texts): Locator => mainOf(page).getByRole('button').filter({ hasText: x.t('budget.plan') });
const guestsCard = (page: Page, x: Texts): Locator => mainOf(page).getByRole('button').filter({ hasText: x.t('guests.status.yes') });

test('die Zahlen der Übersicht sind die Zahlen der Bildschirme für Aufgaben, Budget und Gäste', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, overviewRecords(), cachedRate(RATE, TODAY));

  // Übersicht lesen.
  const openOnOverview = await readNumber(mainOf(page).getByText(numberPattern(x.raw('overview.tasks.open'))), x.raw('overview.tasks.open'));
  const overdueOnOverview = await readNumber(mainOf(page).getByText(numberPattern(x.raw('overview.tasks.overdue'))), x.raw('overview.tasks.overdue'));
  const budgetOnOverview = (await budgetCard(page, x).locator('.total').allInnerTexts()).map(squash);
  const statsOnOverview = (await mainOf(page).locator('.stat .number').allInnerTexts()).map(Number);
  const entriesText = await guestsCard(page, x).getByText(/\d+/).last().textContent();
  await expect(mainOf(page).getByRole('listitem')).toContainText(OVERVIEW_DATA.upcoming);

  // Aufgaben: gleiche Zählung auf dem Bildschirm.
  await tab(page, 'tasks');
  const rows = page.getByRole('listitem');
  const doneHeading = page.getByRole('heading', { level: 2 });
  const done = (await doneHeading.count()) > 0 ? await readNumber(doneHeading, x.raw('tasks.doneHeading')) : 0;
  expect((await rows.count()) - done).toBe(openOnOverview);
  expect(await rows.filter({ hasText: x.t('tasks.overdue') }).count()).toBe(overdueOnOverview);
  expect(openOnOverview).toBe(OVERVIEW_DATA.openCount);
  expect(overdueOnOverview).toBe(OVERVIEW_DATA.overdueCount);

  // Budget: dieselben Texte für Soll und Ist.
  await tab(page, 'budget');
  const budgetOnScreen = (await page.getByRole('group', { name: x.t('budget.summary'), exact: true }).locator('.total').allInnerTexts()).map(squash);
  expect(budgetOnScreen).toEqual(budgetOnOverview);
  expect(budgetOnScreen).toHaveLength(2);
  // Und es ist die Rechnung mit dem Kurs: Soll = Summe je Währung, dann umgerechnet.
  const planEur = 150_000 + vndToEur(30_000_000, RATE);
  expect(budgetOnScreen[0]).toContain(squash(x.money(planEur, 'EUR')));

  // Gäste: Zusagen, Offene und Abgesagte einschließlich Begleitung, Einträge einzeln.
  await tab(page, 'guests');
  const counterText = (await page.getByText(/^Zusagen:/).textContent()) ?? '';
  const [confirmed, open, declined, entries] = numbersIn(x.raw('guests.counters'), counterText) as [number, number, number, number];
  expect(statsOnOverview).toEqual([confirmed, open, declined]);
  expect(Number(/\d+/.exec(entriesText ?? '')?.[0])).toBe(entries);
  const persons = (status: string) =>
    OVERVIEW_DATA.guests
      .filter((entry) => entry.status === status)
      .reduce((total, entry) => total + 1 + Number(entry.companions), 0);
  expect([confirmed, open, declined]).toEqual([persons('yes'), persons('open'), persons('no')]);
  expect(entries).toBe(OVERVIEW_DATA.guests.length);
  await expect(page.getByRole('listitem')).toHaveCount(entries);
});

test('Countdown unter fester Uhr: noch, heute, vor; ohne Datum führt die Zeile in die Einstellungen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  await expect(mainOf(page).getByRole('button', { name: x.t('overview.setDate') })).toBeVisible();

  // Das Datum setzen: Die Übersicht zählt die Tage bis dahin.
  await mainOf(page).getByRole('button', { name: x.t('overview.setDate') }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('settings.title'));
  await page.getByLabel(x.t('settings.wedding.date'), { exact: true }).fill(WEDDING);
  await page.getByRole('button', { name: x.t('common.back'), exact: true }).tap();
  const days = daysBetween(TODAY, WEDDING);
  await expect(mainOf(page).getByText(x.tn('overview.countdown.until', days), { exact: true })).toBeVisible();
  await expect(mainOf(page).getByText(x.day(WEDDING, 'long'), { exact: true })).toBeVisible();
  await expectRecord(page, 'setting:wedding', { date: WEDDING });

  for (const offset of [1, 0, -1, -10]) {
    const date = dayPlus(TODAY, offset);
    await seed(page, [wedding(date)]);
    const expected =
      offset > 0 ? x.tn('overview.countdown.until', offset) : offset === 0 ? x.t('overview.countdown.today') : x.tn('overview.countdown.since', -offset);
    await expect(mainOf(page).getByText(expected, { exact: true })).toBeVisible();
    await expect(mainOf(page).getByText(x.day(date, 'long'), { exact: true })).toBeVisible();
  }
});

test('Tippen auf die Karten und Zeilen der Übersicht wechselt den Tab', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, overviewRecords(), cachedRate(RATE, TODAY));
  const expectTab = async (id: string, title: string): Promise<void> => {
    await expect(page.locator(`[data-tab="${id}"]`)).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  };

  await mainOf(page).getByRole('button', { name: x.t('common.tabs.tasks'), exact: true }).tap();
  await expectTab('tasks', x.t('common.tabs.tasks'));
  await tab(page, 'overview');
  await budgetCard(page, x).tap();
  await expectTab('budget', x.t('common.tabs.budget'));
  await tab(page, 'overview');
  await guestsCard(page, x).tap();
  await expectTab('guests', x.t('common.tabs.guests'));
  await tab(page, 'overview');
  await mainOf(page).getByRole('listitem').first().getByRole('button').tap();
  await expectTab('tasks', x.t('common.tabs.tasks'));

  await tab(page, 'overview');
  await page.getByRole('button', { name: x.t('settings.open'), exact: true }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('settings.title'));
});

test('ohne Vorlage beginnen: nichts wird angelegt und das Angebot kommt nicht wieder', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  const offer = page.getByRole('region', { name: x.t('template.offer.title'), exact: true });
  await offer.getByRole('button', { name: x.t('template.offer.skip'), exact: true }).tap();
  await expect(offer).toHaveCount(0);
  expect((await readRecords(page)).filter((record) => !record.deleted)).toHaveLength(0);
  await page.reload();
  await expect(offer).toHaveCount(0);
  await tab(page, 'tasks');
  await expect(page.getByRole('region', { name: x.t('template.offer.title'), exact: true })).toHaveCount(0);
});

test('Vorlage: angeboten, geladen, Fristen folgen dem Hochzeitsdatum, bearbeiten, löschen, erneut laden ohne Doppelte', async ({ page }) => {
  const x = texts('de');
  const vi = texts('vi');
  answerConfirms(page, true);
  await openFixed(page);

  const offer = page.getByRole('region', { name: x.t('template.offer.title'), exact: true });
  await expect(offer).toBeVisible();
  await offer.getByRole('button', { name: x.t('template.offer.load'), exact: true }).tap();
  await expect(offer).toHaveCount(0);

  const templateIds = async (prefix: string): Promise<SeedRecord[]> =>
    (await readRecords(page)).filter((record) => String(record.id).startsWith(prefix));
  const storedTasks = (await templateIds('tpl:task:')).filter((record) => !record.deleted);
  const storedCategories = (await templateIds('tpl:cat:')).filter((record) => !record.deleted);
  expect(storedTasks.length).toBeGreaterThan(0);
  expect(storedCategories.length).toBeGreaterThan(0);
  // Titel und Namen bleiben leer: Jedes Gerät zeigt den Text der Sprachdatei in seiner Sprache.
  expect(storedTasks.every((record) => record.title === '' && typeof record.tpl === 'string')).toBe(true);
  expect(storedCategories.every((record) => record.name === '' && typeof record.tpl === 'string')).toBe(true);

  // Die Zahlen auf den Bildschirmen sind die der gespeicherten Vorlagen-Datensätze.
  await expect(mainOf(page).getByText(numberPattern(x.raw('overview.tasks.open')))).toHaveText(
    x.t('overview.tasks.open', { n: storedTasks.length }),
  );
  await tab(page, 'tasks');
  await expect(page.getByRole('listitem')).toHaveCount(storedTasks.length);

  // Ohne Hochzeitsdatum steht die Frist als Abstand dabei.
  const venue = TEMPLATE_TASKS.find((entry) => entry.key === 'venue')!;
  const venueRow = rowOf(page, x.t('template.tasks.venue'));
  const venueOffset = x.tn('common.offset.monthsBefore', Math.round(Math.abs(venue.offsetDays!) / 30));
  await expect(venueRow).toContainText(`${venueOffset} · ${x.t('template.categories.venue')} · ${x.t('common.profiles.both')}`);
  // Eine Aufgabe ohne Frist zeigt nur Kategorie und Zuständigkeit.
  await expect(rowOf(page, x.t('template.tasks.weddingDate'))).toContainText(
    `${x.t('template.categories.other')} · ${x.t('common.profiles.both')}`,
  );

  // Die Kategorien stehen in den Einstellungen.
  await openSettings(page, x);
  await page.getByRole('button', { name: x.t('settings.categories.manage'), exact: true }).tap();
  await expect(page.getByRole('listitem')).toHaveCount(storedCategories.length);
  for (const entry of TEMPLATE_CATEGORIES) await expect(rowOf(page, x.t(`template.categories.${entry.key}` as never))).toHaveCount(1);
  await page.getByRole('button', { name: x.t('common.back'), exact: true }).tap();

  // Das Hochzeitsdatum setzen: Die Fristen folgen ihm.
  await page.getByLabel(x.t('settings.wedding.date'), { exact: true }).fill(WEDDING);
  await tab(page, 'tasks');
  const venueDay = dayPlus(WEDDING, venue.offsetDays!);
  await expect(venueRow).toContainText(`${x.day(venueDay)} · ${x.t('template.categories.venue')}`);
  const overdue = TEMPLATE_TASKS.filter((entry) => entry.offsetDays !== undefined && dayPlus(WEDDING, entry.offsetDays) < TODAY).length;
  await expect(page.getByRole('listitem').filter({ hasText: x.t('tasks.overdue') })).toHaveCount(overdue);

  // Eine Vorlagen-Aufgabe ändern: eigener Titel, relative Frist bleibt.
  await venueRow.getByRole('button', { name: x.t('template.tasks.venue') }).tap();
  const form = sheet(page, x.t('tasks.editTitle'));
  await expect(form.getByLabel(x.t('common.title'), { exact: true })).toHaveValue(x.t('template.tasks.venue'));
  await expect(form.getByText(x.t('tasks.fromTemplate', { offset: venueOffset }))).toBeVisible();
  await form.getByLabel(x.t('common.title'), { exact: true }).fill('Saal besichtigen (angepasst)');
  await saveSheet(form, x);
  expect(await recordById(page, 'tpl:task:venue')).toMatchObject({
    title: 'Saal besichtigen (angepasst)',
    tpl: 'venue',
    due: { offsetDays: venue.offsetDays },
  });

  // Nur die Notiz ändern: Der Titel bleibt leer und folgt weiter der Sprache.
  await rowOf(page, x.t('template.tasks.rings')).getByRole('button', { name: x.t('template.tasks.rings') }).tap();
  await form.getByLabel(x.t('common.note'), { exact: true }).fill('Nur die Notiz');
  await saveSheet(form, x);
  expect(await recordById(page, 'tpl:task:rings')).toMatchObject({ title: '', note: 'Nur die Notiz' });

  // Eine andere löschen.
  await rowOf(page, x.t('template.tasks.catering')).getByRole('button', { name: x.t('template.tasks.catering') }).tap();
  await form.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
  await expect(form).toBeHidden();
  await expect(rowOf(page, x.t('template.tasks.catering'))).toHaveCount(0);
  expect(await recordById(page, 'tpl:task:catering')).toMatchObject({ deleted: true });

  // Erneut laden: nichts kommt doppelt, nichts Gelöschtes kommt zurück, Änderungen bleiben.
  const before = (await templateIds('tpl:')).map((record) => `${record.id}:${record.deleted}`).sort();
  await openSettings(page, x);
  await page.getByRole('button', { name: x.t('settings.template.load'), exact: true }).tap();
  await expect(page.getByText(x.t('settings.template.nothing'))).toBeVisible();
  const after = (await templateIds('tpl:')).map((record) => `${record.id}:${record.deleted}`).sort();
  expect(after).toEqual(before);
  expect(await recordById(page, 'tpl:task:venue')).toMatchObject({ title: 'Saal besichtigen (angepasst)' });
  expect(await recordById(page, 'tpl:task:catering')).toMatchObject({ deleted: true });
  expect((await liveRecords(page, 'task')).length).toBe(storedTasks.length - 1);

  // Auf Vietnamesisch zeigen unveränderte Vorlagen-Aufgaben ihre vietnamesischen Titel.
  await page.getByRole('radio', { name: vi.t('settings.languageNames.vi'), exact: true }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(vi.t('settings.title'));
  await tab(page, 'tasks');
  const giftBox = TEMPLATE_TASKS.find((entry) => entry.key === 'giftBox')!;
  const giftRow = rowOf(page, vi.t('template.tasks.giftBox'));
  await expect(giftRow).toHaveCount(1);
  await expect(giftRow).toContainText(`${vi.day(dayPlus(WEDDING, giftBox.offsetDays!))} · ${vi.t('template.categories.traditions')}`);
  await expect(rowOf(page, vi.t('template.tasks.rings'))).toHaveCount(1);
  await expect(rowOf(page, vi.t('template.tasks.catering'))).toHaveCount(0);
  // Der eigene Titel bleibt, wie er ist.
  await expect(rowOf(page, 'Saal besichtigen (angepasst)')).toHaveCount(1);
  await expect(rowOf(page, x.t('template.tasks.giftBox'))).toHaveCount(0);
});

for (const locale of ['de', 'vi'] as const) {
  test(`Übersicht ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    await openFixed(page);
    await setLanguage(page, locale);
    await checkScreen(page, locale, 'overview-first-start');

    await seed(page, overviewRecords(), cachedRate(RATE, TODAY));
    await expect(mainOf(page).getByRole('listitem').first()).toBeVisible();
    await checkScreen(page, locale, 'overview');
  });
}
