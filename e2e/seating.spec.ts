// Tischplan: Zuweisen per Tippen und per Ziehen, Sitzvorschlag, Menge, Layout und zwei Geräte.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openApp, readRecords, seed, setLanguage, type SeedRecord } from './helpers/app';
import { expectScreenOk, shoot, simulateSafeArea } from './helpers/layout';
import { settled } from './helpers/settled';
import { closePhones, goOffline, goOnline, joinWithCode, createCode, newPhone, syncNow, type Phone } from './helpers/sync';
import { center, realTouch, synthTouch } from './helpers/touch';

const STAMP = Date.now();
test.afterEach(closePhones);

function guest(id: string, name: string, extra: Record<string, unknown> = {}): SeedRecord {
  return {
    id,
    type: 'guest',
    updatedAt: STAMP,
    deleted: false,
    name,
    side: 'both',
    household: '',
    status: 'yes',
    companions: 0,
    note: '',
    fromGermany: false,
    ...extra,
  };
}

function table(id: string, name: string, seats: number, order: number): SeedRecord {
  return { id, type: 'table', updatedAt: STAMP, deleted: false, name, seats, order };
}

function seat(guestId: string, tableId: string | undefined): SeedRecord {
  return { id: `seat:${guestId}`, type: 'seat', updatedAt: STAMP, deleted: false, guestId, tableId };
}

/** Kleiner Bestand: zwei Tische, drei Gäste, einer davon schon an Tisch Eins. */
const SMALL: SeedRecord[] = [
  table('t1', 'Tisch Eins', 3, 1),
  table('t2', 'Tisch Zwei', 10, 2),
  guest('g1', 'Gast Eins', { side: 'bride', companions: 1 }),
  guest('g2', 'Gast Zwei', { side: 'groom' }),
  guest('g3', 'Gast Drei'),
  guest('g4', 'Gast Abgesagt', { status: 'no' }),
  seat('g3', 't1'),
];

/** 30 Tische, 300 Gäste: die ersten 250 reihum an den Tischen, die übrigen 50 ohne Tisch. */
function crowd(): SeedRecord[] {
  const tables = Array.from({ length: 30 }, (_, index) => table(`t${index + 1}`, `Tisch ${index + 1}`, 10, index + 1));
  const guests = Array.from({ length: 300 }, (_, index) =>
    guest(`g${index + 1}`, `Gast ${String(index + 1).padStart(3, '0')}`, {
      side: (['bride', 'groom', 'both'] as const)[index % 3],
      companions: index % 7 === 0 ? 1 : 0,
    }),
  );
  const seats = guests.slice(0, 250).map((entry, index) => seat(entry.id, `t${(index % 30) + 1}`));
  return [...tables, ...guests, ...seats];
}

/** Über die Übersicht: Der zweite Tipp auf den Tab führt von einer Unterseite zurück zu ihr. */
async function openSeating(page: Page, locale: 'de' | 'vi' = 'de'): Promise<void> {
  const overview = page.locator('[data-tab="overview"]');
  await overview.tap();
  await overview.tap();
  await page.getByRole('main').getByRole('button', { name: locale === 'de' ? /^Tischplan/ : /^Sơ đồ bàn/ }).tap();
  // Ohne Tische gibt es noch keinen Saal, die Seite erkennt man dann nur am Titel.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(locale === 'de' ? 'Tischplan' : 'Sơ đồ bàn');
  // Erst nach dem Seitenwechsel stimmen die gemessenen Punkte mit dem Bild überein.
  await settled(page);
}

const view = (page: Page): Locator => page.locator('[data-drag-state]');
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tableButton = (page: Page, name: string): Locator =>
  view(page).getByRole('button', { name: new RegExp(`^${escape(name)}:`) });
const guestButton = (page: Page, name: string): Locator =>
  view(page).getByRole('button', { name: new RegExp(`^${escape(name)} `) });
const hero = (page: Page): Locator => page.locator('.hero');
const area = (page: Page, id: string): Locator => page.locator(`section[data-drop-id="${id}"]`);
const handleOf = (page: Page, name: string): Locator =>
  view(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: new RegExp(`^${escape(name)} `) }) })
    .locator('[data-drag-handle]');
const dragState = (page: Page) => view(page).getAttribute('data-drag-state');
const scrollTop = (page: Page) => view(page).evaluate((el) => el.closest('[data-scroll]')!.scrollTop);

async function tableOf(page: Page, guestId: string): Promise<{ count: number; tableId: unknown }> {
  const seats = (await readRecords(page)).filter((record) => record.type === 'seat' && record.guestId === guestId);
  return { count: seats.length, tableId: seats[0]?.tableId };
}

test.describe('Tischplan', () => {
  test('Zuweisen per Tippen, Umsetzen und Entfernen im Tisch-Sheet (echte Tipp-Eingabe)', async ({ page }) => {
    await openApp(page);
    await seed(page, SMALL);
    await openSeating(page);

    // Gast Eins bringt eine Begleitung mit: zwei Gäste ohne Platz sind drei Personen.
    await expect(hero(page)).toContainText('1 von 4 Personen haben einen Platz');
    await expect(hero(page)).toContainText('Noch 12 Plätze frei');
    await expect(area(page, 'none').getByText('3 Personen', { exact: true })).toBeVisible();
    await expect(view(page).getByText('Gast Abgesagt')).toHaveCount(0);

    await guestButton(page, 'Gast Eins').tap();
    await expect(guestButton(page, 'Gast Eins')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('status').getByText('Tisch antippen, um Gast Eins zu setzen')).toBeVisible();
    await tableButton(page, 'Tisch Eins').tap();
    await expect(area(page, 't1').getByText('Gast Eins')).toBeVisible();
    await expect(tableButton(page, 'Tisch Eins')).toHaveAccessibleName('Tisch Eins: 3 von 3 Plätzen belegt');
    expect(await tableOf(page, 'g1')).toEqual({ count: 1, tableId: 't1' });

    // Nochmals tippen hebt die Auswahl auf.
    await guestButton(page, 'Gast Zwei').tap();
    await expect(guestButton(page, 'Gast Zwei')).toHaveAttribute('aria-pressed', 'true');
    await guestButton(page, 'Gast Zwei').tap();
    await expect(guestButton(page, 'Gast Zwei')).toHaveAttribute('aria-pressed', 'false');

    // Überbelegen ist erlaubt und wird mit Text angezeigt, nicht nur mit Farbe.
    await guestButton(page, 'Gast Zwei').tap();
    await tableButton(page, 'Tisch Eins').tap();
    await expect(tableButton(page, 'Tisch Eins')).toHaveAccessibleName('Tisch Eins: 4 von 3 Plätzen belegt · +1 zu viel');
    await expect(tableButton(page, 'Tisch Eins').getByText('+1 zu viel', { exact: true })).toBeVisible();

    // Tisch-Sheet: Namen, Umsetzen, Entfernen.
    await tableButton(page, 'Tisch Eins').tap();
    const sheet = page.getByRole('dialog', { name: 'Tisch Eins' });
    await expect(sheet.getByText('4 von 3 Plätzen belegt · +1 zu viel')).toBeVisible();
    await expect(sheet.getByText('Gast Zwei')).toBeVisible();
    await sheet.getByRole('button', { name: 'Gast Eins umsetzen' }).tap();
    await sheet.getByRole('button', { name: /^Tisch Zwei/ }).tap();
    await expect(sheet.getByText('Gast Eins')).toHaveCount(0);
    expect(await tableOf(page, 'g1')).toEqual({ count: 1, tableId: 't2' });
    await sheet.getByRole('button', { name: 'Gast Zwei vom Tisch entfernen' }).tap();
    await expect(sheet.getByRole('button', { name: 'Gast Zwei vom Tisch entfernen' })).toHaveCount(0);
    // Wer keinen Platz mehr hat, steht im selben Blatt wieder unter „Hierher setzen“.
    await expect(sheet.getByRole('button', { name: /^Gast Zwei/ })).toBeVisible();
    expect((await tableOf(page, 'g2')).tableId).toBeUndefined();
    await sheet.getByRole('button', { name: 'Fertig' }).tap();
    await expect(area(page, 'none').getByText('Gast Zwei')).toBeVisible();
  });

  test('Ziehen mit nachgebildeten Touch-Ereignissen: Liste → Tisch, Tisch → Tisch, Tisch → ohne Tisch, Abbruch', async ({ page }) => {
    await openApp(page);
    await seed(page, SMALL);
    await openSeating(page);
    const synth = await synthTouch(page);

    // Liste → Tisch; während des Ziehens folgt ein Chip dem Finger und das Scrollen ist blockiert.
    let from = await center(handleOf(page, 'Gast Eins'));
    let to = await center(tableButton(page, 'Tisch Eins'));
    await synth.down(from);
    await expect.poll(() => dragState(page)).toBe('dragging');
    await expect(page.locator('.drag-chip')).toHaveText('Gast Eins');
    const prevented = await synth.moveTo(from, to);
    expect(prevented).toBe(true);
    await expect(tableButton(page, 'Tisch Eins')).toHaveAttribute('data-drag-over', '');
    await synth.up(to);
    await expect(area(page, 't1').getByText('Gast Eins')).toBeVisible();
    expect(await tableOf(page, 'g1')).toEqual({ count: 1, tableId: 't1' });
    await expect(page.locator('.drag-chip')).toHaveCount(0);
    await expect.poll(() => dragState(page)).toBe('idle');

    // Tisch → Tisch.
    from = await center(handleOf(page, 'Gast Eins'));
    to = await center(tableButton(page, 'Tisch Zwei'));
    await synth.drag(from, to);
    await expect(area(page, 't2').getByText('Gast Eins')).toBeVisible();
    expect(await tableOf(page, 'g1')).toEqual({ count: 1, tableId: 't2' });

    // Tisch → ohne Tisch.
    from = await center(handleOf(page, 'Gast Drei'));
    to = await center(area(page, 'none').getByRole('heading'));
    await synth.drag(from, to);
    await expect(area(page, 'none').getByText('Gast Drei')).toBeVisible();
    expect((await tableOf(page, 'g3')).tableId).toBeUndefined();

    // Abbruch: pointercancel mitten im Ziehen schreibt nichts.
    const before = await readRecords(page);
    from = await center(handleOf(page, 'Gast Zwei'));
    to = await center(tableButton(page, 'Tisch Eins'));
    await synth.down(from);
    await synth.moveTo(from, to);
    await synth.cancel(to);
    await expect.poll(() => dragState(page)).toBe('idle');
    await expect(page.locator('.drag-chip')).toHaveCount(0);
    await expect(area(page, 'none').getByText('Gast Zwei')).toBeVisible();
    expect(await readRecords(page)).toEqual(before);

    // Loslassen neben jedem Ziel bricht ebenfalls ab.
    from = await center(handleOf(page, 'Gast Zwei'));
    const beside = await center(hero(page));
    await synth.drag(from, beside);
    await expect.poll(() => dragState(page)).toBe('idle');
    expect(await readRecords(page)).toEqual(before);
  });

  test('@realtouch Ziehen mit echter Touch-Eingabe weist zu und scrollt nicht; Wischen außerhalb des Griffs scrollt', async ({ page }) => {
    const many = Array.from({ length: 40 }, (_, index) => guest(`m${index}`, `Gast ${String(index + 1).padStart(2, '0')}`));
    await openApp(page);
    await seed(page, [table('t1', 'Tisch Eins', 10, 1), table('t2', 'Tisch Zwei', 10, 2), ...many]);
    await openSeating(page);
    const touch = await realTouch(page);

    // Ziehen: Der Finger wandert nach oben – ohne Griff würde das die Liste scrollen.
    expect(await scrollTop(page)).toBe(0);
    const from = await center(handleOf(page, 'Gast 01'));
    const to = await center(tableButton(page, 'Tisch Zwei'));
    await touch.start(from);
    await expect.poll(() => dragState(page)).toBe('dragging');
    await touch.moveTo(from, to, 14);
    const during = await scrollTop(page);
    await touch.end();
    await expect(area(page, 't2').getByText('Gast 01')).toBeVisible();
    expect(await tableOf(page, 'm0')).toEqual({ count: 1, tableId: 't2' });
    expect(during).toBe(0);
    expect(await scrollTop(page)).toBe(0);
    // Das Loslassen über dem Tisch ist kein Tippen: Das Tisch-Sheet bleibt zu.
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Abbruch durch das System (touchcancel) schreibt nichts.
    const again = await center(handleOf(page, 'Gast 06'));
    await touch.start(again);
    await touch.moveTo(again, { x: again.x, y: again.y - 80 }, 6);
    await touch.cancel();
    await expect.poll(() => dragState(page)).toBe('idle');
    await expect(page.locator('.drag-chip')).toHaveCount(0);
    expect((await readRecords(page)).filter((record) => record.type === 'seat')).toHaveLength(1);
    // Wischen auf dem Namen (nicht auf dem Griff) scrollt weiter und zieht nichts.
    const row = await guestButton(page, 'Gast 05').boundingBox();
    const start = { x: Math.round(row!.x + 60), y: Math.round(row!.y + row!.height / 2) };
    await touch.swipe(start, { x: start.x, y: start.y - 300 });
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(100);
    expect(await dragState(page)).toBe('idle');
    expect((await readRecords(page)).filter((record) => record.type === 'seat')).toHaveLength(1);

  });

  test('30 Tische und 300 Gäste: Kreise groß genug und ohne Überlappung', async ({ page }) => {
    await openApp(page);
    await seed(page, crowd());
    await openSeating(page);

    const circles = page.getByRole('group', { name: 'Tische' }).getByRole('button');
    await expect(circles).toHaveCount(30);
    const boxes = await circles.evaluateAll((elements) =>
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
      }),
    );
    for (const box of boxes) {
      expect(box.right - box.left).toBeGreaterThanOrEqual(96);
      expect(box.bottom - box.top).toBeGreaterThanOrEqual(96);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(440);
    }
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlap = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        expect(overlap, `Tisch ${i + 1} und Tisch ${j + 1} überlappen`).toBe(false);
      }
    }
    // Zwei Spalten auf 440 Punkten Breite, dazwischen der Gang zur Bühne.
    expect(new Set(boxes.map((box) => Math.round(box.left))).size).toBe(2);
    // 50 Gäste ohne Platz, sieben davon mit Begleitung.
    await expect(area(page, 'none').getByRole('heading', { name: 'Ohne Platz' })).toBeAttached();
    await expect(area(page, 'none').getByText('57 Personen', { exact: true })).toBeAttached();
    await expect(area(page, 'none').getByRole('listitem')).toHaveCount(50);

    await simulateSafeArea(page, 'portrait');
    await expectScreenOk(page);
  });

  test('@realtouch 300 Gäste: der letzte Gast ohne Tisch ist per Wischen erreichbar', async ({ page }) => {
    await openApp(page);
    await seed(page, crowd());
    await openSeating(page);
    const touch = await realTouch(page);
    const scroller = view(page).locator('xpath=ancestor::*[@data-scroll][1]');
    const last = guestButton(page, 'Gast 300');

    // Echtes Wischen links im Inhalt (fern der Griffe); Schwung kann übers Ziel tragen, dann zurück.
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const frame = (await scroller.boundingBox())!;
      const box = (await last.boundingBox())!;
      if (box.y >= frame.y && box.y + box.height <= frame.y + frame.height) break;
      const down = box.y + box.height > frame.y + frame.height;
      const from = { x: Math.round(frame.x + 40), y: Math.round(frame.y + frame.height * (down ? 0.75 : 0.25)) };
      const distance = Math.round(frame.height * 0.5) * (down ? -1 : 1);
      await touch.drag(from, { x: from.x, y: from.y + distance }, 20);
    }
    await expect(last).toBeInViewport();
    expect(await dragState(page)).toBe('idle');
    await last.tap();
    await expect(last).toHaveAttribute('aria-pressed', 'true');
    await simulateSafeArea(page, 'portrait');
    await expectScreenOk(page);
  });

  test('Sitzvorschlag: Übernehmen legt fehlende Tische an und setzt alle, „Rückgängig“ stellt den Stand davor her', async ({ page }) => {
    await openApp(page);
    await seed(page, [
      table('t1', 'Tisch 1', 4, 1),
      guest('g1', 'Gast Eins', { household: 'Haus Eins' }),
      guest('g2', 'Gast Zwei', { household: 'Haus Eins', companions: 1 }),
      guest('g3', 'Gast Drei', { side: 'bride', companions: 7 }),
      seat('g1', 't1'),
    ]);
    await openSeating(page);
    const plan = async (): Promise<Record<string, unknown>> => {
      const live = (await readRecords(page)).filter((record) => !record.deleted);
      return {
        tables: live.filter((record) => record.type === 'table').map((record) => record.name).sort(),
        seats: live.filter((record) => record.type === 'seat').map((record) => record.guestId).sort(),
      };
    };
    const before = await plan();

    await page.getByRole('button', { name: 'Sitzplan vorschlagen' }).tap();
    const sheet = page.getByRole('dialog', { name: 'Sitzvorschlag' });
    await expect(sheet.getByRole('switch', { name: '1 Tisch anlegen' })).toBeChecked();
    await expect(sheet.getByRole('listitem').filter({ hasText: 'Tisch 1' })).toContainText('Gast Zwei (+1)');
    await expect(sheet.getByRole('listitem').filter({ hasText: 'Tisch 2' })).toContainText('Gast Drei (+7)');
    expect(await plan()).toEqual(before);

    await sheet.getByRole('button', { name: 'Übernehmen' }).tap();
    await expect(sheet).toHaveCount(0);
    await expect(hero(page)).toContainText('11 von 11 Personen haben einen Platz');
    // Wer schon saß, sitzt noch da; der Haushalt ist beisammen.
    for (const id of ['g1', 'g2']) expect(await tableOf(page, id)).toEqual({ count: 1, tableId: 't1' });
    expect(await plan()).toEqual({ tables: ['Tisch 1', 'Tisch 2'], seats: ['g1', 'g2', 'g3'] });

    await page.getByRole('button', { name: 'Rückgängig' }).tap();
    await expect(hero(page)).toContainText('1 von 11 Personen haben einen Platz');
    await expect.poll(plan).toEqual(before);
  });

  test('Löschen eines Tisches geschieht ohne Rückfrage; „Rückgängig“ bringt ihn samt Gästen zurück', async ({ page }) => {
    await openApp(page);
    await seed(page, SMALL);
    await openSeating(page);
    await tableButton(page, 'Tisch Eins').tap();
    await page.getByRole('dialog').getByRole('button', { name: 'Tisch bearbeiten' }).tap();
    await page.getByRole('dialog', { name: 'Tisch bearbeiten' }).getByRole('button', { name: 'Löschen' }).tap();
    await expect(tableButton(page, 'Tisch Eins')).toHaveCount(0);
    await expect(area(page, 'none').getByText('Gast Drei')).toBeVisible();
    await page.getByRole('button', { name: 'Rückgängig' }).tap();
    await expect(area(page, 't1').getByText('Gast Drei')).toBeVisible();
  });

  for (const locale of ['de', 'vi'] as const) {
    test(`Layout von Tischplan, Tisch-Sheet und Tisch-Details (${locale})`, async ({ page }) => {
      const texts = {
        de: {
          add: 'Tisch hinzufügen',
          edit: 'Tisch bearbeiten',
          table: 'Tisch Eins',
          cancel: 'Abbrechen',
          count: 'Anzahl der Tische',
          more: 'Mehr',
          suggest: 'Sitzplan vorschlagen',
        },
        vi: {
          add: 'Thêm bàn',
          edit: 'Sửa bàn',
          table: 'Bàn Một',
          cancel: 'Hủy',
          count: 'Số bàn',
          more: 'Tăng',
          suggest: 'Gợi ý xếp chỗ',
        },
      }[locale];
      const check = async (name: string): Promise<void> => {
        await simulateSafeArea(page, 'portrait');
        await expectScreenOk(page);
        await shoot(page, `${locale}/${name}`);
      };
      await openApp(page);
      await setLanguage(page, locale);
      await openSeating(page, locale);
      await check('seating-empty');
      await seed(page, [
        table('t1', texts.table, 2, 1),
        table('t2', 'Tisch Mẫu Ắng mit einem sehr langen Namen für den Kreis', 8, 2),
        guest('g1', 'Mẫu Ắng', { side: 'bride', companions: 2 }),
        guest('g2', 'Gast Zwei', { side: 'groom' }),
        guest('g3', 'Gast Drei'),
        guest('g5', 'Mẫu Nguyễn Thị Hồng Ắng mit einem sehr langen Namen für den Chip', { companions: 11 }),
        seat('g1', 't1'),
        seat('g3', 't2'),
      ]);
      await openSeating(page, locale);
      await check('seating-small');

      // Mit gewähltem Gast liegt die Anweisung über dem Saal und verdeckt keinen Tisch.
      await guestButton(page, 'Gast Zwei').tap();
      const bar = (await page.getByRole('status').filter({ hasText: 'Gast Zwei' }).locator('.bar').boundingBox())!;
      const name = (await tableButton(page, texts.table).locator('.name').boundingBox())!;
      expect(bar.y + bar.height).toBeLessThanOrEqual(name.y);
      await check('seating-selected');
      await guestButton(page, 'Gast Zwei').tap();

      await page.getByRole('button', { name: texts.suggest }).tap();
      await expect(page.getByRole('dialog')).toBeVisible();
      await check('seating-suggest');
      await page.getByRole('dialog').getByRole('button', { name: texts.cancel, exact: true }).tap();
      await expect(page.getByRole('dialog')).toHaveCount(0);

      await view(page).getByRole('button', { name: texts.add }).tap();
      await expect(page.getByRole('dialog')).toBeVisible();
      await simulateSafeArea(page, 'portrait');
      await expectScreenOk(page);
      await shoot(page, `${locale}/seating-table-sheet`);
      await page.getByRole('group', { name: texts.count }).getByRole('button', { name: texts.more }).tap();
      await check('seating-tables-sheet');
      await page.getByRole('dialog').getByRole('button', { name: texts.cancel, exact: true }).tap();
      await expect(page.getByRole('dialog')).toHaveCount(0);

      await tableButton(page, texts.table).tap();
      const detail = page.getByRole('dialog', { name: texts.table });
      await expect(detail.getByText('Mẫu Ắng')).toBeVisible();
      await simulateSafeArea(page, 'portrait');
      await expectScreenOk(page);
      await shoot(page, `${locale}/seating-table-detail`);

      await detail.getByRole('button', { name: texts.edit }).tap();
      await expect(page.getByRole('dialog', { name: texts.edit })).toBeVisible();
      await simulateSafeArea(page, 'portrait');
      await expectScreenOk(page);
      await shoot(page, `${locale}/seating-table-edit`);
    });
  }

  test.describe('zwei Geräte', () => {
    test.setTimeout(90_000);

    const shared: SeedRecord[] = [
      table('t1', 'Tisch Eins', 10, 1),
      table('t2', 'Tisch Zwei', 1, 2),
      guest('g1', 'Gast Eins'),
      guest('g2', 'Gast Zwei'),
      guest('g3', 'Gast Drei'),
    ];

    async function pairWithPlan(browser: Parameters<typeof newPhone>[0]): Promise<{ a: Phone; b: Phone }> {
      const a = await newPhone(browser);
      const b = await newPhone(browser);
      await seed(a.page, shared);
      await seed(b.page, shared);
      const code = await createCode(a.page);
      await joinWithCode(b.page, code);
      await syncNow(b.page);
      await syncNow(a.page);
      return { a, b };
    }

    async function tapAssign(phone: Phone, guestName: string, tableName: string): Promise<void> {
      await openSeating(phone.page);
      await guestButton(phone.page, guestName).tap();
      await tableButton(phone.page, tableName).tap();
      await expect(guestButton(phone.page, guestName)).toHaveAttribute('aria-pressed', 'false');
    }

    async function syncBoth(a: Phone, b: Phone): Promise<void> {
      await syncNow(a.page);
      await syncNow(b.page);
      await syncNow(a.page);
    }

    test('beide setzen offline denselben Gast an verschiedene Tische: danach zeigen beide denselben Tisch', async ({ browser }) => {
      const { a, b } = await pairWithPlan(browser);
      await goOffline(a);
      await goOffline(b);
      await tapAssign(a, 'Gast Eins', 'Tisch Eins');
      await tapAssign(b, 'Gast Eins', 'Tisch Zwei');
      await goOnline(a);
      await goOnline(b);
      await syncBoth(a, b);

      const seatA = (await readRecords(a.page)).filter((record) => record.type === 'seat');
      const seatB = (await readRecords(b.page)).filter((record) => record.type === 'seat');
      expect(seatA).toHaveLength(1);
      expect(seatA).toEqual(seatB);
      // Die spätere Änderung (von B) gewinnt auf beiden Geräten.
      expect(seatA[0]).toMatchObject({ id: 'seat:g1', guestId: 'g1', tableId: 't2' });
      for (const phone of [a, b]) {
        await openSeating(phone.page);
        await expect(area(phone.page, 't2').getByText('Gast Eins')).toBeVisible();
        await expect(area(phone.page, 't1')).toHaveCount(0);
      }
    });

    test('zwei Gäste gleichzeitig auf den letzten freien Platz: beide Geräte zeigen die Überbelegung', async ({ browser }) => {
      const { a, b } = await pairWithPlan(browser);
      await goOffline(a);
      await goOffline(b);
      await tapAssign(a, 'Gast Zwei', 'Tisch Zwei');
      await tapAssign(b, 'Gast Drei', 'Tisch Zwei');
      await goOnline(a);
      await goOnline(b);
      await syncBoth(a, b);

      for (const phone of [a, b]) {
        await openSeating(phone.page);
        const circle = tableButton(phone.page, 'Tisch Zwei');
        await expect(circle).toHaveAccessibleName('Tisch Zwei: 2 von 1 Plätzen belegt · +1 zu viel');
        await expect(circle.getByText('+1 zu viel', { exact: true })).toBeVisible();
        await expect(area(phone.page, 't2').getByText('Gast Zwei')).toBeVisible();
        await expect(area(phone.page, 't2').getByText('Gast Drei')).toBeVisible();
      }
    });
  });
});
