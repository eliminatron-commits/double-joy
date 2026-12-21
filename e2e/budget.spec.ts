// Ablauf Budget (P4-A2, P4-A3): Posten in EUR und VND in zwei Kategorien, Zahlungen mit und ohne
// fixierten Kurs, Plan und Bezahltes in beiden Währungen gegen eine Rechnung im Test, Kurszeile mit
// gemerktem Kurs, manuellem Kurs und ganz ohne Kurs; Lacktablett, fällige Zahlungen, Beträge je Person.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { cachedRate, seed, setLanguage, type SeedRecord } from './helpers/app';
import {
  budgetItem,
  category,
  checkScreen,
  dayPlus,
  eurToVnd,
  expectRecord,
  guest,
  liveRecords,
  manualRate,
  openFixed,
  payment,
  RATE,
  rowOf,
  saveSheet,
  seq,
  sheet,
  tab,
  TODAY,
  texts,
  vndToEur,
  type Texts,
} from './helpers/data';

type Currency = 'EUR' | 'VND';

const CATEGORIES = [category('c1', 'Kategorie Eins', 1), category('c2', 'Kategorie Zwei', 2)];

interface ItemSpec {
  id: string;
  title: string;
  categoryId: string;
  currency: Currency;
  /** Wie getippt. */
  text: string;
  /** Wie gespeichert (kleinste Einheit). */
  plan: number;
}

interface PaymentSpec {
  id: string;
  itemId: string;
  currency: Currency;
  text: string;
  amount: number;
  kind: 'deposit' | 'rest';
  date: string;
  /** Wie getippt und wie gespeichert. */
  fixedText?: string;
  fixedRate?: number;
}

const ITEMS: ItemSpec[] = [
  { id: 'i1', title: 'Posten Eins', categoryId: 'c1', currency: 'EUR', text: '1.500,00', plan: 150_000 },
  { id: 'i2', title: 'Posten Zwei', categoryId: 'c1', currency: 'VND', text: '30.000.000', plan: 30_000_000 },
  { id: 'i3', title: 'Posten Drei', categoryId: 'c2', currency: 'EUR', text: '800,50', plan: 80_050 },
];

// Anzahlungen mit fixiertem Kurs, Reste ohne; eine Zahlung in der anderen Währung als ihr Posten.
const PAYMENTS: PaymentSpec[] = [
  { id: 'p1', itemId: 'i1', currency: 'EUR', text: '500,00', amount: 50_000, kind: 'deposit', date: dayPlus(TODAY, -40), fixedText: '26.500', fixedRate: 26_500 },
  { id: 'p2', itemId: 'i1', currency: 'EUR', text: '250,00', amount: 25_000, kind: 'rest', date: dayPlus(TODAY, -10) },
  { id: 'p3', itemId: 'i2', currency: 'VND', text: '10.000.000', amount: 10_000_000, kind: 'deposit', date: dayPlus(TODAY, -30), fixedText: '26.500', fixedRate: 26_500 },
  { id: 'p4', itemId: 'i3', currency: 'EUR', text: '100,25', amount: 10_025, kind: 'rest', date: dayPlus(TODAY, -5) },
  { id: 'p5', itemId: 'i3', currency: 'VND', text: '2.700.000', amount: 2_700_000, kind: 'rest', date: dayPlus(TODAY, -3) },
];

const itemRecords = (): SeedRecord[] =>
  ITEMS.map((item) => budgetItem(item.id, item.title, item.plan, item.currency, { categoryId: item.categoryId }));
const paymentRecords = (): SeedRecord[] =>
  PAYMENTS.map((entry) =>
    payment(entry.id, entry.itemId, entry.amount, entry.currency, {
      kind: entry.kind,
      date: entry.date,
      fixedRate: entry.fixedRate,
    }),
  );
const allRecords = (): SeedRecord[] => [...CATEGORIES, ...itemRecords(), ...paymentRecords()];

// ───────────────────────────── Erwartete Zahlen: einfache Rechnung im Test ─────────────────────────────

interface Dual {
  EUR: number;
  VND: number;
}
interface Sums {
  native: Dual;
  total: Dual | null;
}

/** Eine Zahlung in beiden Währungen: mit eigenem Kurs, sonst mit dem geltenden; null, wenn keiner da ist. */
function paymentInBoth(entry: PaymentSpec, rate: number | undefined): Dual | null {
  const used = entry.fixedRate ?? rate;
  if (used === undefined) return null;
  return entry.currency === 'EUR'
    ? { EUR: entry.amount, VND: eurToVnd(entry.amount, used) }
    : { EUR: vndToEur(entry.amount, used), VND: entry.amount };
}

function actualOf(itemIds: string[], rate: number | undefined): Sums {
  const own = PAYMENTS.filter((entry) => itemIds.includes(entry.itemId));
  const native: Dual = { EUR: 0, VND: 0 };
  let total: Dual | null = { EUR: 0, VND: 0 };
  for (const entry of own) {
    native[entry.currency] += entry.amount;
    const both = paymentInBoth(entry, rate);
    if (both === null) total = null;
    else if (total) {
      total.EUR += both.EUR;
      total.VND += both.VND;
    }
  }
  return { native, total };
}

/** Soll: erst je Währung summieren, dann zum geltenden Kurs umrechnen. */
function planOf(itemIds: string[], rate: number | undefined): Sums {
  const native: Dual = { EUR: 0, VND: 0 };
  for (const item of ITEMS.filter((entry) => itemIds.includes(entry.id))) native[item.currency] += item.plan;
  if (rate === undefined) return { native, total: null };
  return {
    native,
    total: { EUR: native.EUR + vndToEur(native.VND, rate), VND: native.VND + eurToVnd(native.EUR, rate) },
  };
}

/** Haupt- und Nebenzeile einer Summe, wie die App sie zeigt; ohne Kurs je Währung, in der etwas steht. */
function shown(x: Texts, sums: Sums): string[] {
  if (sums.total) return [x.money(sums.total.EUR, 'EUR'), x.money(sums.total.VND, 'VND')];
  return [
    (['EUR', 'VND'] as const)
      .filter((currency) => sums.native[currency] !== 0)
      .map((currency) => x.money(sums.native[currency], currency))
      .join(' + '),
  ];
}

/**
 * Das Bezahlte in der Zeile eines Postens: mit Kurs in EUR wie die Summen; ohne Kurs in der Währung des
 * Postens, wenn fixierte Kurse das erlauben, sonst je Währung, in der gezahlt wurde.
 */
function itemSubtitle(x: Texts, item: ItemSpec, rate: number | undefined): string {
  const actual = actualOf([item.id], rate);
  let text: string;
  if (actual.total && rate !== undefined) text = x.money(actual.total.EUR, 'EUR');
  else if (actual.total) text = x.money(actual.total[item.currency], item.currency);
  else {
    const paid = (['EUR', 'VND'] as const).filter((currency) => actual.native[currency] !== 0);
    text = paid.map((currency) => x.money(actual.native[currency], currency)).join(' + ');
  }
  return x.t('budget.paid', { paid: text });
}

const summaryOf = (page: Page, x: Texts): Locator => page.getByRole('group', { name: x.t('budget.summary'), exact: true });
const groupOf = (page: Page, name: string): Locator =>
  page.locator('section.category', { has: page.getByRole('heading', { name, exact: true, level: 3 }) });
const slicesOf = (page: Page): Locator => page.locator('main .tray .slice');

/** Klappt eine Kategorie auf, falls sie noch zu ist. */
async function unfold(page: Page, name: string): Promise<void> {
  const head = groupOf(page, name).getByRole('heading', { level: 3 }).getByRole('button');
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.tap();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
}

/** Plan und Bezahltes des Bildschirms (oder Postens) in der Reihenfolge des Kopfs. */
async function expectSummary(group: Locator, x: Texts, plan: Sums, actual: Sums): Promise<void> {
  await expect(group).toContainText(seq(x.t('budget.plan'), ...shown(x, plan), x.t('budget.actual'), ...shown(x, actual)));
}

async function expectBudgetScreen(page: Page, x: Texts, rate: number | undefined): Promise<void> {
  const all = ITEMS.map((item) => item.id);
  await expectSummary(summaryOf(page, x), x, planOf(all, rate), actualOf(all, rate));
  for (const [name, ids] of [
    ['Kategorie Eins', ['i1', 'i2']],
    ['Kategorie Zwei', ['i3']],
  ] as const) {
    const group = groupOf(page, name);
    const plan = planOf([...ids], rate);
    const actual = actualOf([...ids], rate);
    if (rate !== undefined) {
      await expect(group.getByRole('heading', { level: 3 })).toContainText(
        x.t('budget.paidOf', { paid: shown(x, actual)[0]!, plan: shown(x, plan)[0]! }),
      );
    }
    await unfold(page, name);
    for (const item of ITEMS.filter((entry) => ids.some((id) => id === entry.id))) {
      const row = group.getByRole('listitem').filter({ hasText: item.title });
      await expect(row).toContainText(itemSubtitle(x, item, rate));
      // Rechts der Plan des Postens: groß in EUR, darunter in VND (ohne Kurs wie eingegeben).
      await expect(row).toContainText(seq(...shown(x, planOf([item.id], rate))));
    }
  }
}

// ───────────────────────────── Bedienschritte ─────────────────────────────

async function addItem(page: Page, x: Texts, item: ItemSpec): Promise<void> {
  await page.getByRole('button', { name: x.t('budget.addItem'), exact: true }).tap();
  const form = sheet(page, x.t('budget.item.newTitle'));
  await form.getByLabel(x.t('common.title'), { exact: true }).fill(item.title);
  // Erst die Währung, dann der Betrag: Die Zahl wird in der gewählten Währung gelesen.
  await form.getByRole('radiogroup', { name: x.t('common.currency') }).getByRole('radio', { name: item.currency, exact: true }).tap();
  await form.getByLabel(x.t('budget.item.plan'), { exact: true }).fill(item.text);
  await expect(form.getByText(`= ${x.money(item.plan, item.currency)}`)).toBeVisible();
  const categoryName = CATEGORIES.find((entry) => entry.id === item.categoryId)!.name as string;
  await form.getByLabel(x.t('common.category'), { exact: true }).selectOption({ label: categoryName });
  await saveSheet(form, x);
}

async function addPayment(page: Page, x: Texts, entry: PaymentSpec): Promise<void> {
  await page.getByRole('button', { name: x.t('budget.addPayment'), exact: true }).tap();
  const form = sheet(page, x.t('budget.payment.newTitle'));
  await form.getByRole('radiogroup', { name: x.t('common.currency') }).getByRole('radio', { name: entry.currency, exact: true }).tap();
  await form.getByLabel(x.t('common.amount'), { exact: true }).fill(entry.text);
  await form.getByLabel(x.t('common.date'), { exact: true }).fill(entry.date);
  await form.getByRole('radiogroup', { name: x.t('budget.payment.kind'), exact: true }).getByRole('radio', { name: x.t(`budget.kind.${entry.kind}`), exact: true }).tap();
  if (entry.fixedText) await form.getByLabel(x.t('budget.payment.fixedRate'), { exact: true }).fill(entry.fixedText);
  await saveSheet(form, x);
}

test('Posten und Zahlungen anlegen: Plan und Bezahltes in EUR und VND entsprechen der Rechnung mit Kurs 27.000', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, CATEGORIES, cachedRate(RATE, TODAY));
  await tab(page, 'budget');
  await expect(page.getByRole('heading', { name: x.t('budget.emptyTitle') })).toBeVisible();

  for (const item of ITEMS) await addItem(page, x, item);

  const items = await liveRecords(page, 'budgetItem');
  expect(items).toHaveLength(ITEMS.length);
  for (const item of ITEMS) {
    expect(items.find((record) => record.title === item.title)).toMatchObject({
      plan: item.plan,
      currency: item.currency,
      categoryId: item.categoryId,
    });
  }

  const fixedWord = x.t('budget.payment.fixedRateLine', { rate: '' }).replace(/[:\s]+$/, '');
  for (const item of ITEMS) {
    await rowOf(page, item.title).getByRole('button').tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(item.title);
    for (const entry of PAYMENTS.filter((candidate) => candidate.itemId === item.id)) await addPayment(page, x, entry);

    // Die Seite des Postens zeigt dessen Plan, Bezahltes und jede Zahlung mit ihrem Kurs.
    await expectSummary(summaryOf(page, x), x, planOf([item.id], RATE), actualOf([item.id], RATE));
    for (const entry of PAYMENTS.filter((candidate) => candidate.itemId === item.id)) {
      const row = page.getByRole('listitem').filter({ hasText: x.money(entry.amount, entry.currency) });
      await expect(row).toContainText(x.day(entry.date));
      await expect(row).toContainText(x.t(`budget.kind.${entry.kind}`));
      if (entry.fixedRate) {
        await expect(row).toContainText(x.t('budget.payment.fixedRateLine', { rate: x.rate(entry.fixedRate) }));
      } else {
        await expect(row).not.toContainText(fixedWord);
      }
    }
    await page.getByRole('button', { name: x.t('common.back'), exact: true }).tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('common.tabs.budget'));
  }

  const payments = await liveRecords(page, 'payment');
  expect(payments).toHaveLength(PAYMENTS.length);
  for (const entry of PAYMENTS) {
    const stored = payments.find((record) => record.amount === entry.amount && record.currency === entry.currency);
    // Die Posten sind über die Oberfläche entstanden und tragen zufällige Kennungen: Zuordnung über den Titel.
    const title = ITEMS.find((item) => item.id === entry.itemId)!.title;
    const itemId = items.find((record) => record.title === title)!.id;
    expect(stored).toMatchObject({ budgetItemId: itemId, kind: entry.kind, date: entry.date });
    if (entry.fixedRate) expect(stored).toMatchObject({ fixedRate: entry.fixedRate });
    else expect(stored?.fixedRate).toBeUndefined();
  }

  await expectBudgetScreen(page, x, RATE);
  await expect(page.getByRole('main')).toContainText(x.t('budget.rate.daily', { rate: x.rate(RATE), date: x.day(TODAY) }));

  // Auch nach dem Neuladen steht dasselbe da.
  await page.reload();
  await tab(page, 'budget');
  await expectBudgetScreen(page, x, RATE);
});

const RATE_CASES: {
  name: string;
  meta: Record<string, unknown>;
  records: SeedRecord[];
  rate: number | undefined;
  line: (x: Texts) => string;
}[] = [
  {
    name: 'Tageskurs von heute',
    meta: cachedRate(RATE, TODAY),
    records: [],
    rate: RATE,
    line: (x) => x.t('budget.rate.daily', { rate: x.rate(RATE), date: x.day(TODAY) }),
  },
  {
    name: 'gemerkter Tageskurs von vorgestern ist noch ein Tageskurs mit seinem Datum',
    meta: cachedRate(26_800, dayPlus(TODAY, -2)),
    records: [],
    rate: 26_800,
    line: (x) => x.t('budget.rate.daily', { rate: x.rate(26_800), date: x.day(dayPlus(TODAY, -2)) }),
  },
  {
    name: 'gemerkter Kurs von einem älteren Tag wird mit seinem Datum als älterer Tageskurs gezeigt und gilt',
    meta: cachedRate(26_500, dayPlus(TODAY, -45)),
    records: [],
    rate: 26_500,
    line: (x) => x.t('budget.rate.stale', { rate: x.rate(26_500), date: x.day(dayPlus(TODAY, -45)) }),
  },
  {
    name: 'manueller Kurs hat Vorrang vor einem älteren Tageskurs',
    meta: cachedRate(26_500, dayPlus(TODAY, -45)),
    records: [manualRate(26_000)],
    rate: 26_000,
    line: (x) => x.t('budget.rate.manual', { rate: x.rate(26_000) }),
  },
  {
    name: 'ohne jeden Kurs: Summen je Währung und der Hinweis „Kurs fehlt“',
    meta: {},
    records: [],
    rate: undefined,
    line: (x) => x.t('budget.rate.missing'),
  },
];

for (const scenario of RATE_CASES) {
  test(`Kurszeile und Summen: ${scenario.name}`, async ({ page }) => {
    const x = texts('de');
    await openFixed(page, [...allRecords(), ...scenario.records], scenario.meta);
    await tab(page, 'budget');
    await expect(page.getByRole('main')).toContainText(scenario.line(x));
    await expectBudgetScreen(page, x, scenario.rate);
    // Gemischte Währungen lassen sich ohne Kurs nicht vergleichen: kein Tablett, kein Rest, nichts umzuschalten.
    const known = scenario.rate === undefined ? 0 : 1;
    await expect(slicesOf(page)).toHaveCount(known * CATEGORIES.length);
    await expect(summaryOf(page, x).getByTestId('budget-standing')).toHaveCount(known);
    await expect(page.getByRole('button', { name: x.t('budget.switchCurrency', { lead: 'EUR', other: 'VND' }) })).toHaveCount(known);
  });
}

for (const locale of ['de', 'vi'] as const) {
  test(`Budget-Bildschirme ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page);
    await setLanguage(page, locale);
    await seed(page, allRecords());
    await tab(page, 'budget');
    await expect(summaryOf(page, x)).toBeVisible();
    await checkScreen(page, locale, 'budget-no-rate');

    await seed(page, [], cachedRate(RATE, TODAY));
    await tab(page, 'budget');
    await expect(page.getByRole('main')).toContainText(x.t('budget.rate.daily', { rate: x.rate(RATE), date: x.day(TODAY) }));
    await checkScreen(page, locale, 'budget');
    await unfold(page, 'Kategorie Eins');
    await checkScreen(page, locale, 'budget-open');
    await page.getByRole('button', { name: x.t('budget.switchCurrency', { lead: 'EUR', other: 'VND' }), exact: true }).tap();
    await checkScreen(page, locale, 'budget-vnd');

    await page.getByRole('button', { name: x.t('budget.addItem'), exact: true }).tap();
    await expect(sheet(page, x.t('budget.item.newTitle'))).toBeVisible();
    await checkScreen(page, locale, 'budget-item-new');
    await sheet(page, x.t('budget.item.newTitle')).getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await rowOf(page, 'Posten Eins').getByRole('button').tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Posten Eins');
    await checkScreen(page, locale, 'budget-item');

    await page.getByRole('button', { name: x.t('budget.addPayment'), exact: true }).tap();
    await expect(sheet(page, x.t('budget.payment.newTitle'))).toBeVisible();
    await checkScreen(page, locale, 'payment-new');
    await sheet(page, x.t('budget.payment.newTitle')).getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();

    await page.getByRole('button', { name: x.t('common.edit'), exact: true }).tap();
    await expect(sheet(page, x.t('budget.item.editTitle'))).toBeVisible();
    await checkScreen(page, locale, 'budget-item-edit');
  });

  test(`Budget-Stand, wenn EUR wegen eines fixierten Kurses etwas anderes sagt (${locale})`, async ({ page }) => {
    const x = texts(locale);
    // Plan 27.000.000 ₫ zum geltenden Kurs; bezahlt 26.500.000 ₫ zum fixierten Kurs 26.000:
    // in VND bleibt ein Rest, in EUR liegt das Bezahlte schon über dem Plan.
    const plan = 27_000_000;
    const paid = 26_500_000;
    const fixedRate = 26_000;
    const planEur = vndToEur(plan, RATE);
    const paidEur = vndToEur(paid, fixedRate);
    expect(paidEur).toBeGreaterThan(planEur);
    await openFixed(page);
    await setLanguage(page, locale);
    await seed(
      page,
      [budgetItem('s1', 'Posten Saal', plan, 'VND'), payment('ps', 's1', paid, 'VND', { fixedRate, date: dayPlus(TODAY, -5) })],
      cachedRate(RATE, TODAY),
    );
    const split = x.t('budget.splitOver', { currency: 'EUR', amount: x.money(paidEur - planEur, 'EUR') });

    await tab(page, 'budget');
    await expect(summaryOf(page, x)).toContainText(seq(x.t('budget.rest'), x.money(plan - paid, 'VND'), split));
    await unfold(page, x.t('common.noCategory'));
    await expect(rowOf(page, 'Posten Saal')).toContainText(
      x.t('budget.paid', { paid: `${x.money(paidEur, 'EUR')} (${x.money(paid, 'VND')})` }),
    );
    await checkScreen(page, locale, 'budget-split');
  });

  test(`Lacktablett, fällige Zahlung und Betrag je Person (${locale})`, async ({ page }) => {
    const x = texts(locale);
    const each = 1_800;
    const persons = 12;
    const total = each * persons;
    const hall = 100_000;
    await openFixed(page);
    await setLanguage(page, locale);
    await seed(
      page,
      [
        ...CATEGORIES,
        category('c3', 'Kategorie Drei', 3),
        guest('g1', 'Gast Eins', { status: 'yes', companions: 9 }),
        guest('g2', 'Gast Zwei', { status: 'open', companions: 1 }),
        guest('g3', 'Gast Drei', { status: 'no', companions: 3 }),
        budgetItem('d1', 'Posten Saal', hall, 'EUR', { categoryId: 'c1', dueDate: dayPlus(TODAY, -3) }),
        budgetItem('d2', 'Posten Menü', each, 'EUR', { categoryId: 'c2', per: 'person', dueDate: dayPlus(TODAY, 20) }),
        payment('q1', 'd1', 25_000, 'EUR', { date: dayPlus(TODAY, -60) }),
      ],
      cachedRate(RATE, TODAY),
    );
    await tab(page, 'budget');

    // Ein Fach wählen: Mitte und Zeile darunter nennen die Kategorie, sie klappt auf und kommt in Sicht.
    const center = page.locator('main .tray .center');
    await expect(center).toContainText(x.t('budget.paidWord'));
    await slicesOf(page).first().dispatchEvent('click');
    await expect(center).toContainText(x.t('budget.percent', { percent: '25' }));
    await expect(center).toContainText('Kategorie Eins');
    await expect(rowOf(page, 'Posten Saal').last()).toBeInViewport();
    await checkScreen(page, locale, 'budget-picked');
    await page.locator('main .tray .hub').dispatchEvent('click');
    await expect(center).not.toContainText('Kategorie Eins');

    // Kategorien ohne Posten stehen in einer Zeile und bieten dort einen neuen Posten an.
    await page.getByRole('button', { name: x.t('budget.withoutItems') }).tap();
    await expect(page.getByRole('button', { name: x.t('budget.addItemIn', { category: 'Kategorie Drei' }), exact: true })).toBeVisible();

    // Herleitung und Betrag je Person.
    await unfold(page, 'Kategorie Zwei');
    await expect(groupOf(page, 'Kategorie Zwei').getByRole('listitem')).toContainText(`${persons} × ${x.money(each, 'EUR')}`);
    await expect(groupOf(page, 'Kategorie Zwei').getByRole('listitem')).toContainText(x.money(total, 'EUR'));

    // Fällige Zahlung: überfällig als Wort, „Bezahlt“ belegt den Rest vor.
    const dueList = page.locator('section.group', { has: page.getByRole('heading', { name: x.t('budget.due.heading') }) });
    const late = dueList.getByRole('listitem').first();
    await expect(late).toContainText('Posten Saal');
    await expect(late).toContainText(x.t('budget.due.overdue'));
    await expect(late).toContainText(x.money(75_000, 'EUR'));
    await late.getByRole('button', { name: x.t('budget.due.settleItem', { title: 'Posten Saal' }), exact: true }).tap();
    const form = sheet(page, x.t('budget.payment.newTitle'));
    await expect(form.getByText(`= ${x.money(75_000, 'EUR')}`)).toBeVisible();
    await checkScreen(page, locale, 'payment-settle');
    await saveSheet(form, x);
    await expect(dueList.getByRole('listitem')).toHaveCount(1);
    const stored = (await liveRecords(page, 'payment')).find((record) => record.amount === 75_000);
    expect(stored).toMatchObject({ budgetItemId: 'd1', currency: 'EUR', kind: 'rest', date: TODAY });

    // Der Posten je Person: Zeitleiste mit offenem Rest, Rechnung im Formular.
    await dueList.getByRole('button', { name: /Posten Menü/ }).first().tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Posten Menü');
    await expect(page.getByRole('listitem')).toContainText(x.t('budget.due.on', { date: x.day(dayPlus(TODAY, 20)) }));
    await checkScreen(page, locale, 'budget-item-due');
    await page.getByRole('button', { name: x.t('common.edit'), exact: true }).tap();
    const edit = sheet(page, x.t('budget.item.editTitle'));
    await expect(edit).toContainText(
      x.t('budget.item.sum', { count: x.tn('budget.persons', persons), amount: x.money(each, 'EUR'), total: x.money(total, 'EUR') }),
    );
    await checkScreen(page, locale, 'budget-item-per-person');
    await edit.getByRole('radio', { name: x.t('budget.item.perTable'), exact: true }).tap();
    await saveSheet(edit, x);
    await expectRecord(page, 'd2', { per: 'table', plan: each });
  });
}
