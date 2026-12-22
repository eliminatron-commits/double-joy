// Ablauf Übersicht und Vorlage (P4-A5, P4-A9): Die Zahlen der Übersicht sind die der Bildschirme,
// Countdown unter fester Uhr, Karten wechseln den Tab, die Zugänge führen in ihre Bereiche; die Vorlage wird angeboten, geladen, folgt dem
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
  norm,
  openFixed,
  openSettings,
  payment,
  RATE,
  rec,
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
import { suggestedDay } from '../src/lib/model/plan-days';
import { TEMPLATE_CATEGORIES, TEMPLATE_TASKS } from '../src/lib/template/template';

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
  /** Offene Aufgaben mit Frist in den nächsten 120 Tagen, Überfälliges zuerst. */
  upcoming: openTasks
    .filter((spec) => dayOf(spec) !== undefined && dayOf(spec)! <= dayPlus(TODAY, 120))
    .sort((a, b) => (dayOf(a)! < dayOf(b)! ? -1 : dayOf(a)! > dayOf(b)! ? 1 : 0))
    .slice(0, 6)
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
const budgetCard = (page: Page, x: Texts): Locator => mainOf(page).locator('.glance').filter({ hasText: x.t('common.tabs.budget') });
const guestsCard = (page: Page, x: Texts): Locator => mainOf(page).locator('.glance').filter({ hasText: x.t('common.tabs.guests') });
const titlesOf = async (rows: Locator): Promise<string[]> => (await rows.locator('.title').allInnerTexts()).map(norm);

test('die Zahlen der Übersicht sind die Zahlen der Bildschirme für Aufgaben, Budget und Gäste', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, overviewRecords(), cachedRate(RATE, TODAY));

  // Startseite: Laternen, „Als Nächstes“, Budget und Gäste – gerechnet aus den eingespielten Daten.
  const doneCount = TASK_SPECS.length - OVERVIEW_DATA.openCount;
  await expect(mainOf(page).getByText(x.tn('overview.lanterns', doneCount), { exact: true })).toBeVisible();
  const next = mainOf(page).getByRole('listitem');
  expect(await titlesOf(next)).toEqual(OVERVIEW_DATA.upcoming);
  await expect(next.filter({ hasText: x.t('tasks.overdue') })).toHaveCount(OVERVIEW_DATA.overdueCount);

  // Plan = Summe je Währung, dann umgerechnet; Bezahltes rechnet mit dem fixierten Kurs der Zahlung.
  const plan = x.money(150_000 + vndToEur(30_000_000, RATE), 'EUR');
  const paid = x.money(50_000 + vndToEur(10_000_000, RATE), 'EUR');
  await expect(budgetCard(page, x)).toContainText(paid);
  await expect(budgetCard(page, x)).toContainText(x.t('overview.budgetPaid', { plan }));
  const persons = (status: string) =>
    OVERVIEW_DATA.guests
      .filter((entry) => entry.status === status)
      .reduce((total, entry) => total + 1 + Number(entry.companions), 0);
  const [yes, open, no] = [persons('yes'), persons('open'), persons('no')];
  await expect(guestsCard(page, x)).toContainText(x.t('overview.guestsYes', { n: yes }));
  await expect(guestsCard(page, x)).toContainText(x.t('overview.guestsOpen', { n: open }));
  await expect(guestsCard(page, x)).toContainText(x.t('overview.guestsNo', { n: no }));

  // Dieselben Zahlen auf den Bildschirmen.
  await tab(page, 'tasks');
  await expect(mainOf(page).getByText(x.t('tasks.progress', { done: doneCount, all: TASK_SPECS.length }), { exact: true })).toBeVisible();
  await expect(mainOf(page).getByText(x.tn('tasks.overdueCount', OVERVIEW_DATA.overdueCount), { exact: true })).toBeVisible();
  await expect(mainOf(page).getByRole('listitem')).toHaveCount(OVERVIEW_DATA.openCount);

  await tab(page, 'budget');
  const figures = page.getByRole('group', { name: x.t('budget.summary'), exact: true }).locator('.figure');
  await expect(figures.nth(0)).toContainText(plan);
  await expect(figures.nth(1)).toContainText(paid);

  await tab(page, 'guests');
  await expect(mainOf(page).getByText(x.t('guests.replies.yes', { n: yes }), { exact: true })).toBeVisible();
  await expect(mainOf(page).getByText(x.t('guests.replies.open', { n: open }), { exact: true })).toBeVisible();
  await expect(mainOf(page).getByText(x.t('guests.replies.no', { n: no }), { exact: true })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(OVERVIEW_DATA.guests.length);
});

test('Countdown unter fester Uhr: noch, heute, vor; ohne Datum fragt die Startseite danach', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  await expect(mainOf(page).getByText(x.t('overview.noDate'), { exact: true })).toBeVisible();

  // Das Datum gleich auf der Startseite setzen: Sie zählt die Tage bis dahin.
  await mainOf(page).getByRole('button', { name: x.t('overview.setDate') }).tap();
  const form = sheet(page, x.t('settings.wedding.title'));
  await form.getByLabel(x.t('settings.wedding.date'), { exact: true }).fill(WEDDING);
  await saveSheet(form, x);
  const countdown = page.getByTestId('countdown');
  await expect(countdown).toHaveText(x.tn('overview.countdown.until', daysBetween(TODAY, WEDDING)));
  await expect(mainOf(page).getByText(x.day(WEDDING, 'full')).first()).toBeVisible();
  await expectRecord(page, 'setting:wedding', { date: WEDDING });

  for (const offset of [1, 0, -1, -10]) {
    const date = dayPlus(TODAY, offset);
    await seed(page, [wedding(date)]);
    const expected =
      offset > 0 ? x.tn('overview.countdown.until', offset) : offset === 0 ? x.t('overview.countdown.today') : x.tn('overview.countdown.since', -offset);
    await expect(countdown).toHaveText(expected);
    await expect(mainOf(page).getByText(x.day(date, 'full')).first()).toBeVisible();
  }
});

test('Karten und Zeilen der Startseite führen in ihren Bereich, die Zugänge auf ihre Seite', async ({ page }) => {
  // Rundgang über elf Bildschirme; jeder Wechsel gleitet wirklich.
  test.slow();
  const x = texts('de');
  await openFixed(page, overviewRecords(), cachedRate(RATE, TODAY));
  const heading = page.getByRole('heading', { level: 1 });
  const expectTab = async (id: string, title: string): Promise<void> => {
    await expect(page.locator(`[data-tab="${id}"]`)).toHaveAttribute('aria-current', 'page');
    await expect(heading).toHaveText(title);
  };

  await mainOf(page).getByRole('button', { name: x.t('overview.allTasks'), exact: true }).tap();
  await expectTab('tasks', x.t('common.tabs.tasks'));
  await tab(page, 'overview');
  await budgetCard(page, x).tap();
  await expectTab('budget', x.t('common.tabs.budget'));
  await tab(page, 'overview');
  await guestsCard(page, x).tap();
  await expectTab('guests', x.t('common.tabs.guests'));
  await tab(page, 'overview');

  // Eine Aufgabe öffnet gleich ihr Formular; die Laterne hakt sie ab, „Rückgängig“ nimmt das zurück.
  const first = mainOf(page).getByRole('listitem').first();
  await first.getByRole('button').first().tap();
  const form = sheet(page, x.t('tasks.editTitle'));
  await expect(form.getByLabel(x.t('common.title'), { exact: true })).toHaveValue(OVERVIEW_DATA.upcoming[0]!);
  await form.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();
  await first.getByRole('button').last().tap();
  await expectRecord(page, 't1', { done: true });
  await page.getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
  await expectRecord(page, 't1', { done: false });

  for (const title of ['program.title', 'calendar.title', 'lists.title', 'guests.views.seating', 'travel.title', 'guests.views.gifts', 'culture.title'] as const) {
    await mainOf(page).locator('.tool').filter({ hasText: x.t(title) }).tap();
    await expect(heading).toHaveText(x.t(title));
    await page.getByRole('button', { name: x.t('common.back'), exact: true }).tap();
    await expect(page.getByTestId('countdown')).toHaveCount(1);
  }
  await page.getByRole('button', { name: x.t('settings.open'), exact: true }).tap();
  await expect(heading).toHaveText(x.t('settings.title'));
});

test('Schnell hinzufügen legt eine Aufgabe an, ohne die Startseite zu verlassen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, overviewRecords(), cachedRate(RATE, TODAY));
  await page.getByRole('button', { name: x.t('overview.quickAdd'), exact: true }).tap();
  await sheet(page, x.t('overview.quickAdd')).getByRole('button', { name: x.t('overview.quick.task') }).tap();
  const form = sheet(page, x.t('tasks.newTitle'));
  await form.getByLabel(x.t('common.title'), { exact: true }).fill('Schnell notiert');
  await form.getByRole('button', { name: x.t('tasks.dueToday'), exact: true }).tap();
  await saveSheet(form, x);
  await expect(rowOf(page, 'Schnell notiert')).toHaveCount(1);
  await expect(page.getByTestId('countdown')).toHaveCount(1);
});

test('am Festtag steht der laufende Programmpunkt auf der Startseite', async ({ page }) => {
  const x = texts('de');
  const event = (id: string, title: string, start: string, end: string): SeedRecord =>
    rec('event', id, { title, on: { offsetDays: 0 }, start, end, place: '', dress: '', note: '' });
  // Die feste Uhr steht auf 10:00.
  await openFixed(page, [
    wedding(TODAY),
    event('e1', 'Teezeremonie Eins', '08:00', '09:00'),
    event('e2', 'Zeremonie Zwei', '09:30', '10:30'),
    event('e3', 'Festessen Drei', '18:00', '20:00'),
  ]);
  const block = page.getByTestId('fest-day');
  expect(await titlesOf(block.getByRole('listitem'))).toEqual(['Zeremonie Zwei', 'Festessen Drei']);
  await expect(block.locator('[aria-current="time"]')).toContainText('Zeremonie Zwei');
  await checkScreen(page, 'de', 'overview-fest-day');
  await block.getByRole('button', { name: x.t('overview.wholeProgram'), exact: true }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('program.title'));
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

/** Die Aufgaben unter einer Überschrift des Zeitstrahls. */
const rowsUnder = (page: Page, heading: string): Locator =>
  mainOf(page)
    .locator('.timeline .head', { has: page.getByRole('heading', { name: heading, exact: true }) })
    .locator('xpath=following-sibling::*[1]')
    .getByRole('listitem');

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

  // Die Zahl auf dem Bildschirm ist die der gespeicherten Vorlagen-Datensätze.
  await tab(page, 'tasks');
  await expect(mainOf(page).getByText(x.t('tasks.progress', { done: 0, all: storedTasks.length }), { exact: true })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(storedTasks.length);

  // Ohne Hochzeitsdatum steht die Aufgabe unter ihrem Abstand zur Hochzeit.
  const venue = TEMPLATE_TASKS.find((entry) => entry.key === 'venue')!;
  const venueRow = rowOf(page, x.t('template.tasks.venue'));
  const venueOffset = x.tn('common.offset.monthsBefore', Math.round(Math.abs(venue.offsetDays!) / 30));
  await expect(rowsUnder(page, venueOffset).filter({ hasText: x.t('template.tasks.venue') })).toHaveCount(1);
  await expect(venueRow).toContainText(x.t('template.categories.venue'));
  // Eine Aufgabe ohne Frist steht am Ende unter „ohne Frist“, mit ihrer Kategorie.
  await expect(rowsUnder(page, x.t('common.noDue')).filter({ hasText: x.t('template.tasks.weddingDate') })).toContainText(
    x.t('template.categories.other'),
  );

  // Die Kategorien stehen in den Einstellungen.
  await openSettings(page, x);
  await page.getByRole('button', { name: x.t('settings.categories.manage'), exact: true }).tap();
  await expect(page.getByRole('listitem')).toHaveCount(storedCategories.length);
  for (const entry of TEMPLATE_CATEGORIES) await expect(rowOf(page, x.t(`template.categories.${entry.key}` as never))).toHaveCount(1);
  await page.getByRole('button', { name: x.t('common.back'), exact: true }).tap();

  // Das Hochzeitsdatum setzen: Die Fristen folgen ihm.
  await page.getByRole('button', { name: x.t('settings.wedding.edit'), exact: true }).tap();
  const about = sheet(page, x.t('settings.wedding.title'));
  await about.getByLabel(x.t('settings.wedding.date'), { exact: true }).fill(WEDDING);
  await saveSheet(about, x);
  await tab(page, 'tasks');
  // Bis zum Fest bleibt weniger Zeit, als die Vorlage vorsieht: Ihre Fristen rücken zusammen, keine liegt in der
  // Vergangenheit, und das Datum selbst ist damit erledigt.
  expect(dayPlus(WEDDING, venue.offsetDays!) < TODAY).toBe(true);
  await expect(page.getByRole('heading', { name: x.t('tasks.overdueHeading'), exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: x.t('tasks.nowHeading'), exact: true })).toHaveCount(0);
  await expect(mainOf(page).getByText(x.t('tasks.progress', { done: 1, all: storedTasks.length }), { exact: true })).toBeVisible();
  const rings = suggestedDay(TEMPLATE_TASKS.find((entry) => entry.key === 'rings')!.offsetDays!, WEDDING, TODAY);
  const ringsRow = rowsUnder(page, x.month(rings)).filter({ hasText: x.t('template.tasks.rings') });
  await expect(ringsRow).toHaveCount(1);

  // Eine Vorlagen-Aufgabe ändern: eigener Titel, relative Frist bleibt.
  await venueRow.getByRole('button').first().tap();
  const form = sheet(page, x.t('tasks.editTitle'));
  await expect(form.getByLabel(x.t('common.title'), { exact: true })).toHaveValue(x.t('template.tasks.venue'));
  await expect(form.getByText(x.t('tasks.fitted'))).toBeVisible();
  await form.getByLabel(x.t('common.title'), { exact: true }).fill('Saal besichtigen (angepasst)');
  await saveSheet(form, x);
  expect(await recordById(page, 'tpl:task:venue')).toMatchObject({
    title: 'Saal besichtigen (angepasst)',
    tpl: 'venue',
    due: { offsetDays: venue.offsetDays },
  });

  // Nur die Notiz ändern: Der Titel bleibt leer und folgt weiter der Sprache.
  await rowOf(page, x.t('template.tasks.rings')).getByRole('button').first().tap();
  await form.getByLabel(x.t('common.note'), { exact: true }).fill('Nur die Notiz');
  await saveSheet(form, x);
  expect(await recordById(page, 'tpl:task:rings')).toMatchObject({ title: '', note: 'Nur die Notiz' });

  // Eine andere löschen.
  await rowOf(page, x.t('template.tasks.catering')).getByRole('button').first().tap();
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
  await expect(giftRow).toContainText(vi.t('template.categories.traditions'));
  const giftDay = dayPlus(WEDDING, giftBox.offsetDays!);
  await expect(rowsUnder(page, vi.month(giftDay)).filter({ hasText: vi.t('template.tasks.giftBox') })).toHaveCount(1);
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
