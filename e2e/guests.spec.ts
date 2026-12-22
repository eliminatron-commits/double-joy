// Ablauf Gäste (P4-A8): schnelles Formular, mehrere einfügen, Suche ohne Tonzeichen, Filter, Status mit einem
// Tippen, Zähler mit Begleitung, Reisedaten, Bearbeiten und Löschen, „Anreise und Essen“, Geschenke mit
// Summen je Währung und Seite, 300 Gäste.
// Der Tischplan gehört zu seating.spec.ts.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed, setLanguage, type SeedRecord } from './helpers/app';
import {
  checkScreen,
  dayPlus,
  expectRecord,
  gift,
  guest,
  liveRecords,
  nfc,
  openFixed,
  recordById,
  rowOf,
  saveSheet,
  seq,
  sheet,
  tab,
  TODAY,
  texts,
  VI_NAMES,
  WEDDING,
  wedding,
  type Texts,
} from './helpers/data';

type Side = 'bride' | 'groom' | 'both';
type Status = 'open' | 'yes' | 'no';

interface Sample {
  id: string;
  name: string;
  side: Side;
  status: Status;
  companions: number;
  fromGermany: boolean;
  household?: string;
}

const SAMPLES: Sample[] = [
  { id: 'g1', name: 'Gast Eins', side: 'bride', status: 'yes', companions: 2, fromGermany: true, household: 'Haushalt Nord' },
  { id: 'g2', name: 'Gast Zwei', side: 'groom', status: 'open', companions: 0, fromGermany: false },
  { id: 'g3', name: 'Gast Drei', side: 'both', status: 'no', companions: 1, fromGermany: true },
  { id: 'g4', name: VI_NAMES.one, side: 'bride', status: 'yes', companions: 1, fromGermany: false, household: nfc('Haushalt Hà Nội') },
  { id: 'g5', name: VI_NAMES.two, side: 'groom', status: 'open', companions: 0, fromGermany: false },
  { id: 'g6', name: VI_NAMES.three, side: 'bride', status: 'no', companions: 0, fromGermany: true },
  { id: 'g7', name: 'Gast Vier', side: 'groom', status: 'yes', companions: 3, fromGermany: true },
  { id: 'g8', name: VI_NAMES.four, side: 'both', status: 'yes', companions: 0, fromGermany: false },
];

const sampleRecords = (samples: Sample[] = SAMPLES): SeedRecord[] =>
  samples.map((sample) =>
    guest(sample.id, sample.name, {
      side: sample.side,
      status: sample.status,
      companions: sample.companions,
      fromGermany: sample.fromGermany,
      household: sample.household ?? '',
      ...(sample.fromGermany ? { arrival: dayPlus(TODAY, 200), departure: dayPlus(TODAY, 212), lodging: 'Hotel Beispiel' } : {}),
    }),
  );

/** Der Kopf der Gästeliste: erwartete Personen und Antworten, jeweils einschließlich Begleitung. */
async function expectCounters(page: Page, x: Texts, list: { status: Status; companions: number }[]): Promise<void> {
  const sum = (status: Status) =>
    list.filter((entry) => entry.status === status).reduce((total, entry) => total + 1 + entry.companions, 0);
  const main = page.getByRole('main');
  await expect(main.locator('.expected')).toHaveText(seq(x.number(sum('yes') + sum('open')), x.tn('guests.expected', sum('yes') + sum('open'))));
  for (const status of ['yes', 'open', 'no'] as const) {
    await expect(main.getByText(x.t(`guests.replies.${status}`, { n: x.number(sum(status)) }), { exact: true })).toBeVisible();
    await expect(main.locator(`.seats .${status}`)).toHaveCount(sum(status));
  }
}

/** Öffnet das Formular über den Namen; der zweite Knopf der Zeile schaltet den Status. */
const openGuest = (page: Page, name: string): Promise<void> => rowOf(page, name).getByRole('button').first().tap();
const statusButton = (page: Page, x: Texts, name: string, status: Status): Locator =>
  rowOf(page, name).getByRole('button', { name: x.t('guests.changeStatus', { status: x.t(`guests.status.${status}`), name }), exact: true });

/** Ein Filter-Chip; hinter den Antworten steht die Zahl der Personen. */
const chip = (page: Page, x: Texts, name: string): Locator =>
  page.getByRole('group', { name: x.t('guests.filters'), exact: true }).getByRole('button', { name: new RegExp(`^${name}(\\s*\\d+)?$`) });

const sideLabel = (x: Texts, side: Side): string => x.t(`common.sides.${side}`);

async function expectGuests(page: Page, x: Texts, names: string[]): Promise<void> {
  await expect(page.getByRole('listitem')).toHaveCount(names.length);
  for (const name of names) await expect(rowOf(page, name)).toHaveCount(1);
  if (names.length === 0) await expect(page.getByText(x.t('guests.noMatches'))).toBeVisible();
}

const searchBox = (page: Page, x: Texts): Locator => page.getByRole('searchbox', { name: x.t('guests.search') });
const group = (scope: Page | Locator, name: string): Locator => scope.getByRole('radiogroup', { name, exact: true });

test('schnelles Formular: drei Gäste hintereinander, Enter im Namensfeld speichert auch', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  await tab(page, 'guests');
  await expect(page.getByRole('heading', { name: x.t('guests.emptyTitle') })).toBeVisible();

  await page.getByRole('button', { name: x.t('guests.add'), exact: true }).tap();
  const form = sheet(page, x.t('guests.newTitle'));
  const name = form.getByLabel(x.t('common.name'), { exact: true });
  const saveButton = form.getByRole('button', { name: x.t('common.save'), exact: true });
  const savedLine = form.locator('p[role="status"]');
  await expect(saveButton).toBeDisabled();

  // Enter bei leerem Namen speichert nichts.
  await name.press('Enter');
  expect(await liveRecords(page, 'guest')).toHaveLength(0);

  await name.fill('Gast Eins');
  await name.press('Enter');
  await expect(savedLine).toHaveText(x.t('guests.saved', { name: 'Gast Eins' }));
  await expect(name).toHaveValue('');
  await expect(name).toBeFocused();

  // Zweiter Gast mit Seite, Zusage und Begleitung, gespeichert über den Knopf.
  await name.fill('Gast Zwei');
  await group(form, x.t('guests.side')).getByRole('radio', { name: sideLabel(x, 'groom'), exact: true }).tap();
  await group(form, x.t('guests.statusField')).getByRole('radio', { name: x.t('guests.status.yes'), exact: true }).tap();
  const companions = form.getByRole('group', { name: x.t('guests.companionsField') });
  await companions.getByRole('button', { name: x.t('common.increase') }).tap();
  await companions.getByRole('button', { name: x.t('common.increase') }).tap();
  await expect(companions.locator('output')).toHaveText('2');
  await saveButton.tap();
  await expect(savedLine).toHaveText(x.t('guests.saved', { name: 'Gast Zwei' }));
  // Begleitung und Name beginnen für den nächsten Gast von vorn.
  await expect(name).toHaveValue('');
  await expect(companions.locator('output')).toHaveText('0');

  // Dritter Gast mit Vietnamesisch (Tonzeichen), wieder mit Enter.
  await group(form, x.t('guests.side')).getByRole('radio', { name: sideLabel(x, 'bride'), exact: true }).tap();
  await group(form, x.t('guests.statusField')).getByRole('radio', { name: x.t('guests.status.open'), exact: true }).tap();
  await name.fill(VI_NAMES.one);
  await name.press('Enter');
  await expect(savedLine).toHaveText(x.t('guests.saved', { name: VI_NAMES.one }));

  await form.getByRole('button', { name: x.t('common.done'), exact: true }).tap();
  await expect(form).toBeHidden();

  const stored = await liveRecords(page, 'guest');
  expect(stored).toHaveLength(3);
  const byName = (value: string) => stored.find((record) => record.name === value);
  expect(byName('Gast Eins')).toMatchObject({ side: 'both', status: 'open', companions: 0, fromGermany: false });
  expect(byName('Gast Zwei')).toMatchObject({ side: 'groom', status: 'yes', companions: 2, fromGermany: false });
  expect(byName(VI_NAMES.one)).toMatchObject({ side: 'bride', status: 'open', companions: 0 });

  await expectGuests(page, x, ['Gast Eins', 'Gast Zwei', VI_NAMES.one]);
  await expectCounters(page, x, [
    { status: 'open', companions: 0 },
    { status: 'yes', companions: 2 },
    { status: 'open', companions: 0 },
  ]);
});

test('mehrere einfügen: Vorschau, gemeinsame Angaben, Rückgängig nimmt genau die neuen zurück', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, [guest('g1', 'Gast Eins')]);
  await tab(page, 'guests');
  await page.getByRole('button', { name: x.t('guests.paste.action'), exact: true }).tap();
  const form = sheet(page, x.t('guests.paste.title'));
  await form.getByLabel(x.t('guests.paste.names'), { exact: true }).fill(`1. Gast Eins\n2. Gast Zwei +2\n- ${VI_NAMES.one}`);
  await expect(form.getByRole('listitem')).toHaveCount(3);
  await expect(form.getByRole('listitem').first()).toContainText(x.t('guests.paste.exists'));
  await group(form, x.t('guests.side')).getByRole('radio', { name: sideLabel(x, 'bride'), exact: true }).tap();
  await form.getByLabel(x.t('guests.household'), { exact: true }).fill('Haushalt Nord');
  await form.getByRole('button', { name: x.tn('guests.paste.create', 2), exact: true }).tap();
  await expect(form).toBeHidden();

  await expectGuests(page, x, ['Gast Eins', 'Gast Zwei', VI_NAMES.one]);
  const stored = await liveRecords(page, 'guest');
  expect(stored.find((record) => record.name === 'Gast Zwei')).toMatchObject({ side: 'bride', household: 'Haushalt Nord', companions: 2, status: 'open' });

  await expect(page.getByText(x.tn('guests.paste.created', 2), { exact: true })).toBeVisible();
  await page.getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
  await expectGuests(page, x, ['Gast Eins']);
  await expect.poll(async () => (await liveRecords(page, 'guest')).map((record) => record.id)).toEqual(['g1']);
});

test('ein Tippen schaltet den Status weiter, Rückgängig nimmt ihn zurück', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, sampleRecords());
  await tab(page, 'guests');
  await statusButton(page, x, 'Gast Zwei', 'open').tap();
  await expect(statusButton(page, x, 'Gast Zwei', 'yes')).toBeVisible();
  await expectRecord(page, 'g2', { status: 'yes' });
  await expectCounters(page, x, SAMPLES.map((sample) => (sample.id === 'g2' ? { ...sample, status: 'yes' as Status } : sample)));
  await page.getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
  await expect(statusButton(page, x, 'Gast Zwei', 'open')).toBeVisible();
  await expectRecord(page, 'g2', { status: 'open' });
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Suche ohne Tonzeichen, Filter nach Seite, Status und Anreise, Zähler mit Begleitung', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, sampleRecords());
  await tab(page, 'guests');

  const everyone = SAMPLES.map((sample) => sample.name);
  await expectGuests(page, x, everyone);
  await expectCounters(page, x, SAMPLES);

  // Gruppiert nach Haushalt; die Zeile zeigt Begleitung, Anreise und Status.
  const first = SAMPLES[0]!;
  await expect(page.getByRole('heading', { level: 2, name: first.household, exact: true })).toBeVisible();
  await expect(rowOf(page, first.name)).toContainText(
    [x.tn('guests.companions', first.companions), x.t('guests.fromGermanyShort')].join(' · '),
  );
  await expect(rowOf(page, first.name)).toContainText(x.t('guests.status.yes'));

  const search = searchBox(page, x);
  const queries: [string, string[]][] = [
    ['nguyen', [VI_NAMES.one]],
    [nfc('NGUYỄN'), [VI_NAMES.one]],
    ['duc', [VI_NAMES.two]],
    ['hong nhung', [VI_NAMES.three]],
    // Auch der Haushalt wird durchsucht, ebenfalls ohne Tonzeichen.
    ['haushalt ha noi', [VI_NAMES.one]],
    // Ein Begriff ohne Fundstelle ergibt „Keine Treffer“.
    ['xyz', []],
  ];
  for (const [query, expected] of queries) {
    await search.fill(query);
    await expectGuests(page, x, expected);
    await expectCounters(page, x, SAMPLES);
  }
  await search.fill('');
  await expectGuests(page, x, everyone);

  const names = (keep: (sample: Sample) => boolean) => SAMPLES.filter(keep).map((sample) => sample.name);
  const clear = page.getByRole('button', { name: x.t('guests.clearFilters'), exact: true });
  await expect(clear).toHaveCount(0);
  await chip(page, x, sideLabel(x, 'bride')).tap();
  await expect(chip(page, x, sideLabel(x, 'bride'))).toHaveAttribute('aria-pressed', 'true');
  await expectGuests(page, x, names((sample) => sample.side === 'bride'));

  await chip(page, x, x.t('guests.status.yes')).tap();
  await expectGuests(page, x, names((sample) => sample.side === 'bride' && sample.status === 'yes'));

  await chip(page, x, x.t('guests.fromGermanyShort')).tap();
  await expectGuests(page, x, names((sample) => sample.side === 'bride' && sample.status === 'yes' && sample.fromGermany));

  // Zähler und Filter sind unabhängig: Der Kopf zeigt weiter alle Gäste.
  await expectCounters(page, x, SAMPLES);

  // Filter und Suche arbeiten zusammen; die Filter gelten auch nach einem Besuch der Geschenke.
  await chip(page, x, x.t('common.all')).tap();
  await search.fill('hong');
  await expectGuests(page, x, names((sample) => sample.side === 'bride' && sample.fromGermany && sample.name === VI_NAMES.three));
  await search.fill('');
  await page.getByRole('button', { name: x.t('guests.views.gifts'), exact: true }).tap();
  await page.getByRole('button', { name: x.t('common.back'), exact: true }).tap();
  await expectGuests(page, x, names((sample) => sample.side === 'bride' && sample.fromGermany));

  await clear.tap();
  await expectGuests(page, x, everyone);
  await expect(clear).toHaveCount(0);
});

test('Reisedaten, Bearbeiten und Löschen eines Gasts', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, sampleRecords());
  await tab(page, 'guests');

  const arrival = dayPlus(TODAY, 250);
  const departure = dayPlus(TODAY, 262);
  await openGuest(page, 'Gast Zwei');
  const form = sheet(page, x.t('guests.editTitle'));
  await expect(form.getByLabel(x.t('common.name'), { exact: true })).toHaveValue('Gast Zwei');
  // Bearbeiten ist kein schnelles Formular: keine Statuszeile, Schließen heißt „Abbrechen“.
  await expect(form.locator('p[role="status"]')).toHaveCount(0);
  await expect(form.getByRole('button', { name: x.t('common.cancel'), exact: true })).toBeVisible();

  const travel = form.getByRole('switch', { name: x.t('guests.fromGermany') });
  await expect(form.getByLabel(x.t('guests.arrival'), { exact: true })).toHaveCount(0);
  await travel.tap();
  await expect(travel).toBeChecked();
  await form.getByLabel(x.t('guests.arrival'), { exact: true }).fill(arrival);
  await form.getByLabel(x.t('guests.departure'), { exact: true }).fill(departure);
  await form.getByLabel(x.t('guests.lodging'), { exact: true }).fill('Hotel Beispiel');
  await group(form, x.t('guests.statusField')).getByRole('radio', { name: x.t('guests.status.yes'), exact: true }).tap();
  await form.getByRole('group', { name: x.t('guests.companionsField') }).getByRole('button', { name: x.t('common.increase') }).tap();
  await form.getByLabel(x.t('guests.household'), { exact: true }).fill('Haushalt Süd');
  // Telefon, Ernährung und Einladung: Die Kontaktknöpfe erscheinen mit der Nummer.
  await expect(form.getByRole('link', { name: x.t('guests.call') })).toHaveCount(0);
  await form.getByLabel(x.t('guests.phone'), { exact: true }).fill('+00 000 111 222');
  await expect(form.getByRole('link', { name: x.t('guests.call') })).toHaveAttribute('href', 'tel:+00000111222');
  await expect(form.getByRole('link', { name: x.t('guests.zalo') })).toHaveAttribute('href', 'https://zalo.me/00000111222');
  await form.getByRole('button', { name: x.t('guests.dietChoices.vegan'), exact: true }).tap();
  await form.getByRole('switch', { name: x.t('guests.invited') }).tap();
  await saveSheet(form, x);

  expect(await recordById(page, 'g2')).toMatchObject({
    name: 'Gast Zwei',
    fromGermany: true,
    arrival,
    departure,
    lodging: 'Hotel Beispiel',
    status: 'yes',
    companions: 1,
    household: 'Haushalt Süd',
    phone: '+00 000 111 222',
    diet: x.t('guests.dietChoices.vegan'),
    invited: TODAY,
  });
  const edited: Sample[] = SAMPLES.map((sample) =>
    sample.id === 'g2' ? { ...sample, fromGermany: true, status: 'yes', companions: 1 } : sample,
  );
  await expect(rowOf(page, 'Gast Zwei')).toContainText(
    [x.tn('guests.companions', 1), x.t('guests.fromGermanyShort')].join(' · '),
  );
  await expectCounters(page, x, edited);

  // Der Anreise-Filter findet ihn jetzt.
  await chip(page, x, x.t('guests.fromGermanyShort')).tap();
  await expectGuests(page, x, edited.filter((sample) => sample.fromGermany).map((sample) => sample.name));
  await page.getByRole('button', { name: x.t('guests.clearFilters'), exact: true }).tap();

  // Die Reisedaten stehen wieder im Formular; „Anreise“ aus räumt sie beim Speichern weg.
  await openGuest(page, 'Gast Zwei');
  await expect(form.getByLabel(x.t('guests.arrival'), { exact: true })).toHaveValue(arrival);
  await expect(form.getByLabel(x.t('guests.departure'), { exact: true })).toHaveValue(departure);
  await expect(form.getByLabel(x.t('guests.lodging'), { exact: true })).toHaveValue('Hotel Beispiel');
  await form.getByRole('switch', { name: x.t('guests.fromGermany') }).tap();
  await expect(form.getByLabel(x.t('guests.arrival'), { exact: true })).toHaveCount(0);
  await saveSheet(form, x);
  const cleared = await recordById(page, 'g2');
  expect(cleared).toMatchObject({ fromGermany: false });
  expect(cleared?.arrival).toBeUndefined();
  expect(cleared?.departure).toBeUndefined();
  expect(cleared?.lodging).toBeUndefined();

  // Löschen wirkt sofort und lässt sich zurückholen.
  const remaining = SAMPLES.filter((sample) => sample.id !== 'g3');
  const deleteThird = async (): Promise<void> => {
    await openGuest(page, 'Gast Drei');
    await form.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
    await expect(form).toBeHidden();
    await expectGuests(page, x, remaining.map((sample) => sample.name));
  };
  await deleteThird();
  await page.getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
  await expectGuests(page, x, SAMPLES.map((sample) => sample.name));
  await expectRecord(page, 'g3', { deleted: false, name: 'Gast Drei', lodging: 'Hotel Beispiel', companions: 1 });

  await deleteThird();
  await expectCounters(
    page,
    x,
    remaining.map((sample) => (sample.id === 'g2' ? { ...sample, status: 'yes' as Status, companions: 1 } : sample)),
  );
  await expectRecord(page, 'g3', { id: 'g3', type: 'guest', deleted: true });
  expect((await recordById(page, 'g3'))?.name).toBeUndefined();
});

/** Reisende rund um die Hochzeit; „Gast Drei“ hat noch keine Reisedaten. */
const travelRecords = (): SeedRecord[] => [
  wedding(WEDDING),
  guest('t1', 'Gast Eins', { status: 'yes', companions: 2, fromGermany: true, arrival: dayPlus(WEDDING, -2), departure: dayPlus(WEDDING, 4), lodging: 'Hotel Beispiel', diet: 'vegetarisch' }),
  guest('t2', VI_NAMES.one, { status: 'yes', companions: 1, fromGermany: true, arrival: dayPlus(WEDDING, 1), departure: dayPlus(WEDDING, 9), lodging: 'Hotel Beispiel', diet: 'Allergie gegen Nüsse' }),
  guest('t3', 'Gast Drei', { status: 'open', fromGermany: true }),
  guest('t4', 'Gast Vier', { status: 'yes', diet: 'Vegetarisch' }),
];

test('Anreise und Essen: Zeitachse, Tag wählen, fehlende Daten ergänzen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, travelRecords());
  await tab(page, 'guests');
  await page.getByRole('button', { name: x.t('guests.views.travel'), exact: true }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('travel.title'));

  const total = page.locator('.total');
  await expect(total).toHaveText(seq('3', x.tn('travel.presentAtWedding', 6)));
  const days = page.getByRole('group', { name: x.t('travel.timeline'), exact: true }).getByRole('button');
  // Von drei Tagen vor der Hochzeit bis zur letzten Abreise.
  await expect(days).toHaveCount(13);
  // Der Hochzeitstag ist ohne Schieben zu sehen.
  await expect(days.nth(3)).toBeInViewport({ ratio: 1 });
  // Am Rand steht ein angeschnittener Tag: So ist zu sehen, dass sich die Achse schieben lässt.
  const cut = await page.locator('.strip').evaluate((strip) => {
    const edge = strip.getBoundingClientRect().right;
    return [...strip.children].some((day) => {
      const box = day.getBoundingClientRect();
      return box.left < edge - 4 && box.right > edge + 4;
    });
  });
  expect(cut).toBe(true);

  await days.nth(4).tap();
  await expect(days.nth(4)).toHaveAttribute('aria-pressed', 'true');
  await expect(total.locator('.number')).toHaveText('5');
  const board = page.locator('section').filter({ has: page.getByRole('heading', { name: x.t('travel.board'), exact: true }) }).last();
  await expect(board.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: x.t('travel.allDays'), exact: true }).tap();
  await expect(board.getByRole('listitem')).toHaveCount(4);

  await rowOf(page, x.t('guests.lodging')).filter({ hasText: 'Gast Drei' }).getByRole('button').tap();
  const form = sheet(page, x.t('guests.editTitle'));
  await form.getByLabel(x.t('guests.arrival'), { exact: true }).fill(WEDDING);
  await saveSheet(form, x);
  await expectRecord(page, 't3', { arrival: WEDDING });
  await expect(total.locator('.number')).toHaveText('4');
});

test('Geschenke: Summen je Währung und Seite, ein gelöschter Gast nimmt sein Geschenk mit', async ({ page }) => {
  const x = texts('de');
  const guests: Sample[] = [
    { id: 'gb', name: VI_NAMES.one, side: 'bride', status: 'yes', companions: 0, fromGermany: false },
    { id: 'gg', name: 'Gast Eins', side: 'groom', status: 'yes', companions: 0, fromGermany: false },
    { id: 'gt', name: 'Gast Zwei', side: 'both', status: 'open', companions: 0, fromGermany: false },
  ];
  await openFixed(page, sampleRecords(guests));
  await tab(page, 'guests');
  await page.getByRole('button', { name: x.t('guests.views.gifts'), exact: true }).tap();
  await expect(page.getByRole('heading', { name: x.t('gifts.emptyTitle') })).toBeVisible();

  const gifts: { guest: string; text: string; amount: number; currency: 'EUR' | 'VND'; note: string }[] = [
    { guest: 'gb', text: '50', amount: 5_000, currency: 'EUR', note: 'Umschlag Eins' },
    { guest: 'gb', text: '2.000.000', amount: 2_000_000, currency: 'VND', note: '' },
    { guest: 'gg', text: '100,50', amount: 10_050, currency: 'EUR', note: '' },
    { guest: 'gg', text: '500.000', amount: 500_000, currency: 'VND', note: 'Umschlag Zwei' },
    { guest: 'gt', text: '20', amount: 2_000, currency: 'EUR', note: '' },
  ];
  const nameOf = (id: string) => guests.find((entry) => entry.id === id)!.name;
  const sideOf = (id: string) => guests.find((entry) => entry.id === id)!.side;

  for (const entry of gifts) {
    await page.getByRole('button', { name: x.t('gifts.add'), exact: true }).tap();
    const form = sheet(page, x.t('gifts.newTitle'));
    const saveButton = form.getByRole('button', { name: x.t('common.save'), exact: true });
    await expect(saveButton).toBeDisabled();
    await form.getByRole('listitem').filter({ hasText: nameOf(entry.guest) }).getByRole('button').tap();
    await form.getByRole('radiogroup', { name: x.t('common.currency') }).getByRole('radio', { name: entry.currency, exact: true }).tap();
    await form.getByLabel(x.t('common.amount'), { exact: true }).fill(entry.text);
    if (entry.note) await form.getByLabel(x.t('common.note'), { exact: true }).fill(entry.note);
    await saveSheet(form, x);
  }

  const stored = await liveRecords(page, 'gift');
  expect(stored).toHaveLength(gifts.length);
  for (const entry of gifts) {
    expect(stored.find((record) => record.guestId === entry.guest && record.amount === entry.amount && record.currency === entry.currency)).toMatchObject({
      note: entry.note,
    });
  }

  /** Summen je Währung, Seite und gesamt, nur für Geschenke bestehender Gäste. */
  const expectSums = async (alive: string[]): Promise<void> => {
    const sums = { bride: { EUR: 0, VND: 0 }, groom: { EUR: 0, VND: 0 }, both: { EUR: 0, VND: 0 }, total: { EUR: 0, VND: 0 } };
    for (const entry of gifts.filter((candidate) => alive.includes(candidate.guest))) {
      sums[sideOf(entry.guest)][entry.currency] += entry.amount;
      sums.total[entry.currency] += entry.amount;
    }
    const table = page.getByRole('table', { name: x.t('gifts.summary') });
    const rows: [string, { EUR: number; VND: number }][] = [
      [sideLabel(x, 'bride'), sums.bride],
      [sideLabel(x, 'groom'), sums.groom],
      [sideLabel(x, 'both'), sums.both],
      [x.t('gifts.total'), sums.total],
    ];
    await expect(table.getByRole('columnheader')).toHaveText([x.t('gifts.sideColumn'), 'EUR', 'VND']);
    for (const [label, sum] of rows) {
      const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) });
      // Ein leeres Feld einer Seite zeigt einen Strich (der Betrag 0 steht für Vorleseprogramme dahinter);
      // die Gesamtzeile nennt immer den Betrag.
      const cell = (currency: 'EUR' | 'VND'): string =>
        sum[currency] === 0 && label !== x.t('gifts.total') ? `–${x.money(0, currency)}` : x.money(sum[currency], currency);
      await expect(row).toHaveText(seq(label, cell('EUR'), cell('VND')));
    }
  };
  await expectSums(['gb', 'gg', 'gt']);
  for (const entry of gifts) {
    const row = rowOf(page, nameOf(entry.guest)).filter({ hasText: x.money(entry.amount, entry.currency) });
    await expect(row).toHaveCount(1);
    if (entry.note) await expect(row).toContainText(entry.note);
  }

  // Ein Geschenk ändern.
  const first = gifts[0]!;
  await rowOf(page, 'Umschlag Eins').getByRole('button').tap();
  const editing = sheet(page, x.t('gifts.editTitle'));
  await expect(editing.getByRole('group', { name: x.t('gifts.guest'), exact: true })).toContainText(nameOf('gb'));
  await editing.getByLabel(x.t('common.amount'), { exact: true }).fill('75');
  await saveSheet(editing, x);
  first.amount = 7_500;
  expect(await liveRecords(page, 'gift')).toContainEqual(expect.objectContaining({ guestId: 'gb', amount: 7_500, currency: 'EUR' }));
  await expectSums(['gb', 'gg', 'gt']);

  // Den Gast „gg“ löschen: Seine Geschenke zählen und erscheinen nirgends mehr, die Datensätze bleiben.
  await page.getByRole('button', { name: x.t('common.back'), exact: true }).tap();
  await openGuest(page, nameOf('gg'));
  const deleting = sheet(page, x.t('guests.editTitle'));
  await deleting.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
  await expect(deleting).toBeHidden();
  await page.getByRole('button', { name: x.t('guests.views.gifts'), exact: true }).tap();
  await expect(rowOf(page, nameOf('gg'))).toHaveCount(0);
  await expect(page.getByRole('listitem')).toHaveCount(gifts.filter((entry) => entry.guest !== 'gg').length);
  await expectSums(['gb', 'gt']);
  expect(await liveRecords(page, 'gift')).toHaveLength(gifts.length);
});

test('300 Gäste: alle Zeilen werden gezeichnet, die letzte lässt sich in den Sichtbereich scrollen', async ({ page }) => {
  const x = texts('de');
  const sides: Side[] = ['bride', 'groom', 'both'];
  const statuses: Status[] = ['open', 'yes', 'no'];
  const many: Sample[] = Array.from({ length: 300 }, (_, index) => ({
    id: `g${index}`,
    name: `Gast Nummer ${String(index + 1).padStart(3, '0')}`,
    side: sides[index % 3]!,
    status: statuses[index % 3]!,
    companions: index % 4,
    fromGermany: index % 5 === 0,
  }));
  await openFixed(page, sampleRecords(many));
  await tab(page, 'guests');

  await expect(page.getByRole('listitem')).toHaveCount(300);
  await expectCounters(page, x, many);

  const last = rowOf(page, 'Gast Nummer 300');
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  // Nicht hinter der Tab-Leiste: sie ist ein normales Kind der Spalte und überdeckt nichts.
  const rowBox = await last.boundingBox();
  const barBox = await page.locator('nav').boundingBox();
  expect(rowBox!.y + rowBox!.height).toBeLessThanOrEqual(barBox!.y + 1);

  // Und zurück nach oben.
  const first = rowOf(page, 'Gast Nummer 001');
  await first.scrollIntoViewIfNeeded();
  await expect(first).toBeInViewport({ ratio: 1 });
});

for (const locale of ['de', 'vi'] as const) {
  test(`Gäste-Bildschirme ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page);
    await setLanguage(page, locale);
    await tab(page, 'guests');
    await checkScreen(page, locale, 'guests-empty');

    await seed(page, [...sampleRecords(), gift('gf1', 'g4', 2_000_000, 'VND', 'Umschlag')]);
    await tab(page, 'guests');
    await expect(rowOf(page, 'Gast Eins')).toBeVisible();
    await checkScreen(page, locale, 'guests');

    await chip(page, x, sideLabel(x, 'bride')).tap();
    await expect(page.getByRole('button', { name: x.t('guests.clearFilters'), exact: true })).toBeVisible();
    await checkScreen(page, locale, 'guests-filters');
    await page.getByRole('button', { name: x.t('guests.clearFilters'), exact: true }).tap();
    await group(page, x.t('guests.grouping.label')).getByRole('radio', { name: x.t('guests.grouping.alphabet'), exact: true }).tap();
    await checkScreen(page, locale, 'guests-alphabet');

    await page.getByRole('button', { name: x.t('guests.paste.action'), exact: true }).tap();
    const paste = sheet(page, x.t('guests.paste.title'));
    await checkScreen(page, locale, 'guests-paste-empty');
    await paste.getByLabel(x.t('guests.paste.names'), { exact: true }).fill(`Gast Eins\nGast Sechs +2\n${VI_NAMES.one}`);
    await expect(paste.getByRole('listitem')).toHaveCount(3);
    await checkScreen(page, locale, 'guests-paste');
    await paste.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await page.getByRole('button', { name: x.t('guests.add'), exact: true }).tap();
    const fast = sheet(page, x.t('guests.newTitle'));
    await expect(fast).toBeVisible();
    await checkScreen(page, locale, 'guest-new');
    await fast.getByLabel(x.t('common.name'), { exact: true }).fill('Gast Fünf');
    await fast.getByLabel(x.t('common.name'), { exact: true }).press('Enter');
    await expect(fast.locator('p[role="status"]')).toHaveText(x.t('guests.saved', { name: 'Gast Fünf' }));
    await checkScreen(page, locale, 'guest-new-saved');
    await fast.getByRole('button', { name: x.t('common.done'), exact: true }).tap();

    // Ein Gast mit Anreise zeigt die Reisefelder.
    await openGuest(page, 'Gast Eins');
    const edit = sheet(page, x.t('guests.editTitle'));
    await expect(edit.getByLabel(x.t('guests.arrival'), { exact: true })).toBeVisible();
    await edit.getByLabel(x.t('guests.phone'), { exact: true }).fill('+00 000 111 222');
    await checkScreen(page, locale, 'guest-edit');
    await edit.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await page.getByRole('button', { name: x.t('guests.views.gifts'), exact: true }).tap();
    await expect(page.getByRole('table')).toBeVisible();
    await checkScreen(page, locale, 'gifts');
    await page.getByRole('button', { name: x.t('gifts.add'), exact: true }).tap();
    await expect(sheet(page, x.t('gifts.newTitle'))).toBeVisible();
    await checkScreen(page, locale, 'gift-new');
    await sheet(page, x.t('gifts.newTitle')).getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();
    await rowOf(page, 'Umschlag').getByRole('button').tap();
    await expect(sheet(page, x.t('gifts.editTitle'))).toBeVisible();
    await checkScreen(page, locale, 'gift-edit');
  });

  test(`Anreise und Essen ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page);
    await setLanguage(page, locale);
    const openTravel = async (): Promise<void> => {
      await tab(page, 'guests');
      await page.getByRole('button', { name: x.t('guests.views.travel'), exact: true }).tap();
    };
    await openTravel();
    await expect(page.getByRole('heading', { name: x.t('travel.emptyTitle') })).toBeVisible();
    await checkScreen(page, locale, 'travel-empty');

    await seed(page, travelRecords());
    await openTravel();
    await expect(rowOf(page, 'Hotel Beispiel').first()).toBeVisible();
    await checkScreen(page, locale, 'travel');
    await page.getByRole('group', { name: x.t('travel.timeline'), exact: true }).getByRole('button').nth(4).tap();
    await checkScreen(page, locale, 'travel-day');
    await page.getByRole('button', { name: x.t('travel.copyText'), exact: true }).scrollIntoViewIfNeeded();
    await checkScreen(page, locale, 'travel-food');
  });
}
