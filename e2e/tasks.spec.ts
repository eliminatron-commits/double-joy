// Ablauf Aufgaben (P4-A7): anlegen, Zeitstrahl und „überfällig“ unter fester Uhr, Filter nach Kategorie,
// Erledigen, Bearbeiten, Löschen – jeweils über die Oberfläche und gegen die gespeicherten Datensätze.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed, setLanguage, type SeedRecord } from './helpers/app';
import {
  category,
  checkScreen,
  dayPlus,
  expectRecord,
  liveRecords,
  nfc,
  openFixed,
  recordById,
  rowOf,
  saveSheet,
  sheet,
  tab,
  task,
  TODAY,
  texts,
  wedding,
  WEDDING,
  type Texts,
} from './helpers/data';

type Due = { date: string } | { offsetDays: number };

interface Sample {
  id: string;
  title: string;
  due?: Due;
  done?: boolean;
}

// Alle Tage leiten sich von der festen Uhr ab.
const SAMPLES: Sample[] = [
  { id: 't1', title: 'Aufgabe Eins', due: { date: dayPlus(TODAY, -14) } },
  { id: 't2', title: 'Aufgabe Zwei', due: { date: dayPlus(TODAY, -5) } },
  { id: 't3', title: 'Aufgabe Drei', due: { date: TODAY } },
  { id: 't4', title: 'Aufgabe Vier', due: { date: dayPlus(TODAY, 30) } },
  { id: 't5', title: 'Aufgabe Fünf', due: { offsetDays: -100 } },
  { id: 't6', title: 'Aufgabe Sechs' },
  { id: 't7', title: 'Aufgabe Sieben', due: { date: dayPlus(TODAY, -30) }, done: true },
];

const seedRecords = (): SeedRecord[] => [
  wedding(WEDDING),
  ...SAMPLES.map((sample) =>
    task(sample.id, sample.title, { due: sample.due, done: sample.done ?? false }),
  ),
];

/** Der Tag einer Frist wie ihn der Nutzer sieht; relative Fristen hängen am Hochzeitsdatum. */
function dayOf(sample: Sample): string | undefined {
  if (!sample.due) return undefined;
  return 'date' in sample.due ? sample.due.date : dayPlus(WEDDING, sample.due.offsetDays);
}

function byDay(a: Sample, b: Sample): number {
  const dayA = dayOf(a);
  const dayB = dayOf(b);
  if (dayA && dayB) return dayA < dayB ? -1 : dayA > dayB ? 1 : 0;
  if (dayA) return -1;
  if (dayB) return 1;
  return 0;
}

/** Erwartete Reihenfolge: erst die offenen, dann die erledigten, je nach Tag, ohne Frist zuletzt. */
function expectedOrder(samples: Sample[]): { open: Sample[]; done: Sample[] } {
  return {
    open: samples.filter((sample) => !sample.done).sort(byDay),
    done: samples.filter((sample) => sample.done).sort(byDay),
  };
}

/** Öffnet das Formular über den Text der Zeile (der zweite Knopf der Zeile ist die Laterne). */
const openRow = (page: Page, title: string): Promise<void> => rowOf(page, title).getByRole('button').first().tap();

const markDone = (row: Locator, x: Texts): Locator => row.getByRole('button', { name: x.t('tasks.markDone') });
const markOpen = (row: Locator, x: Texts): Locator => row.getByRole('button', { name: x.t('tasks.markOpen') });

const doneToggle = (page: Page, x: Texts, n: number): Locator =>
  page.getByRole('button', { name: x.tn('tasks.showDone', n), exact: true });

const isOverdue = (sample: Sample): boolean => {
  const day = dayOf(sample);
  return !sample.done && day !== undefined && day < TODAY;
};

test('Aufgabe über das Formular anlegen: Titel, Frist, neue Kategorie, Notiz', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  await tab(page, 'tasks');
  await expect(page.getByRole('heading', { name: x.t('tasks.emptyTitle') })).toBeVisible();

  await page.getByRole('button', { name: x.t('tasks.add'), exact: true }).tap();
  const form = sheet(page, x.t('tasks.newTitle'));
  const saveButton = form.getByRole('button', { name: x.t('common.save'), exact: true });
  await expect(saveButton).toBeDisabled();

  const title = 'Aufgabe mit allen Angaben';
  const day = dayPlus(TODAY, -5);
  await form.getByLabel(x.t('common.title'), { exact: true }).fill(title);
  await expect(saveButton).toBeEnabled();
  await form.getByLabel(x.t('tasks.due'), { exact: true }).fill(day);
  await expect(form.getByText(x.day(day, 'long'))).toBeVisible();

  // Die Kategorie entsteht gleich im Formular.
  const select = form.getByLabel(x.t('common.category'), { exact: true });
  await select.selectOption({ label: x.t('common.newCategory') });
  await form.getByPlaceholder(x.t('common.newCategory')).fill('Kategorie Eins');
  await form.getByRole('button', { name: x.t('common.add'), exact: true }).tap();
  await expect(select.locator('option:checked')).toHaveText('Kategorie Eins');

  const note = 'Notiz mit Tonzeichen: Ắng và Ễ';
  await form.getByLabel(x.t('common.note'), { exact: true }).fill(nfc(note));
  await saveSheet(form, x);

  // Ein Eintrag, überfällig unter der festen Uhr, mit Tag und Kategorie in der Zeile.
  const row = rowOf(page, title);
  await expect(row).toHaveCount(1);
  await expect(row.locator('.leaf .day')).toHaveText(String(Number(day.slice(8))));
  await expect(row).toContainText('Kategorie Eins');
  await expect(row).toContainText(x.t('tasks.overdue'));

  const categories = await liveRecords(page, 'category');
  expect(categories).toHaveLength(1);
  expect(categories[0]).toMatchObject({ name: 'Kategorie Eins' });
  const tasks = await liveRecords(page, 'task');
  expect(tasks).toHaveLength(1);
  expect(tasks[0]).toMatchObject({
    title,
    due: { date: day },
    categoryId: categories[0]!.id,
    note: nfc(note),
    done: false,
  });
});

test('mehrere Aufgaben nacheinander anlegen, mit Schnellwahl für die Frist', async ({ page }) => {
  const x = texts('de');
  await openFixed(page);
  await tab(page, 'tasks');
  await page.getByRole('button', { name: x.t('tasks.add'), exact: true }).tap();
  const form = sheet(page, x.t('tasks.newTitle'));
  const title = form.getByLabel(x.t('common.title'), { exact: true });

  await title.fill('Aufgabe Eins');
  await form.getByRole('button', { name: x.t('tasks.dueWeek'), exact: true }).tap();
  await expect(form.getByLabel(x.t('tasks.due'), { exact: true })).toHaveValue(dayPlus(TODAY, 7));
  await form.getByRole('button', { name: x.t('tasks.saveNext'), exact: true }).tap();
  await expect(form.getByRole('status')).toHaveText(x.t('tasks.saved', { title: 'Aufgabe Eins' }));
  await expect(title).toHaveValue('');
  await expect(form.getByLabel(x.t('tasks.due'), { exact: true })).toHaveValue('');

  await title.fill('Aufgabe Zwei');
  await saveSheet(form, x);
  const stored = await liveRecords(page, 'task');
  expect(stored).toHaveLength(2);
  expect(stored.find((record) => record.title === 'Aufgabe Eins')).toMatchObject({ due: { date: dayPlus(TODAY, 7) } });
  expect(stored.find((record) => record.title === 'Aufgabe Zwei')?.due).toBeUndefined();
});

test('Zeitstrahl: offene Aufgaben nach Frist, Überfälliges oben, Hochzeitstag an seiner Stelle', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, seedRecords());
  await tab(page, 'tasks');

  const { open, done } = expectedOrder(SAMPLES);
  const rows = page.getByRole('listitem');
  await expect(rows).toContainText(open.map((sample) => sample.title));
  // Überfälliges steht ganz oben.
  expect(open.slice(0, 2).every(isOverdue)).toBe(true);
  for (const sample of open) {
    const row = rowOf(page, sample.title);
    if (isOverdue(sample)) await expect(row).toContainText(x.t('tasks.overdue'));
    else await expect(row).not.toContainText(x.t('tasks.overdue'));
  }
  await expect(page.getByText(x.tn('tasks.overdueCount', open.filter(isOverdue).length))).toBeVisible();
  await expect(page.getByText(x.t('tasks.progress', { done: done.length, all: SAMPLES.length }))).toBeVisible();

  // Eine relative Frist zeigt den Tag, der sich aus dem Hochzeitsdatum ergibt.
  await expect(rowOf(page, 'Aufgabe Fünf').locator('.leaf .day')).toHaveText(String(Number(dayOf(SAMPLES[4]!)!.slice(8))));
  const headings = page.getByRole('main').getByRole('heading', { level: 2 });
  await expect(headings.first()).toHaveText(x.t('tasks.overdueHeading'));
  await expect(headings.nth(-2)).toHaveText(x.t('calendar.kinds.wedding'));
  await expect(headings.last()).toHaveText(x.t('common.noDue'));
  await expect(page.getByText(x.day(WEDDING, 'full'))).toBeVisible();

  // Erledigtes ist eingeklappt.
  await doneToggle(page, x, done.length).tap();
  await expect(rows).toContainText([...open, ...done].map((sample) => sample.title));
});

test('Filter nach Kategorie', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, [
    category('c1', 'Kategorie Eins', 1),
    category('c2', 'Kategorie Zwei', 2),
    category('c3', 'Kategorie Drei', 3),
    task('t1', 'Aufgabe Eins', { categoryId: 'c1' }),
    task('t2', 'Aufgabe Zwei', { categoryId: 'c2' }),
    task('t3', 'Aufgabe Drei', { categoryId: 'c3', done: true }),
  ]);
  await tab(page, 'tasks');
  const bar = page.getByRole('group', { name: x.t('tasks.filter'), exact: true });
  await expect(bar.getByRole('button')).toContainText([x.t('common.all'), 'Kategorie Eins', 'Kategorie Zwei']);
  await expect(bar.getByRole('button')).toHaveCount(3);

  const chip = bar.getByRole('button', { name: 'Kategorie Zwei' });
  await chip.tap();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('listitem')).toContainText(['Aufgabe Zwei']);
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await bar.getByRole('button', { name: x.t('common.all'), exact: true }).tap();
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('Erledigen verschiebt zu den Erledigten, hebt die Überfällig-Marke auf und übersteht ein Neuladen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, seedRecords());
  await tab(page, 'tasks');

  const row = rowOf(page, 'Aufgabe Eins');
  await expect(row).toContainText(x.t('tasks.overdue'));
  await markDone(row, x).tap();
  await expectRecord(page, 't1', { done: true });

  const after = SAMPLES.map((sample) => (sample.id === 't1' ? { ...sample, done: true } : sample));
  const expected = expectedOrder(after);
  const both = [...expected.open, ...expected.done].map((sample) => sample.title);
  // Die Zeile bleibt kurz mit leuchtender Laterne stehen und verschwindet dann aus dem Zeitstrahl.
  await expect(row).toHaveCount(0);
  await doneToggle(page, x, expected.done.length).tap();
  await expect(page.getByRole('listitem')).toContainText(both);
  await expect(markOpen(row, x)).toBeVisible();
  await expect(row).not.toContainText(x.t('tasks.overdue'));

  await page.reload();
  await tab(page, 'tasks');
  await doneToggle(page, x, expected.done.length).tap();
  await expect(page.getByRole('listitem')).toContainText(both);

  // Und wieder zurück: offen, wieder überfällig.
  await markOpen(row, x).tap();
  await expect(markDone(row, x)).toBeVisible();
  await expect(row).toContainText(x.t('tasks.overdue'));
  await expectRecord(page, 't1', { done: false });

  // Abhaken und über den Hinweis zurücknehmen.
  await markDone(row, x).tap();
  await expectRecord(page, 't1', { done: true });
  await page.getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
  await expectRecord(page, 't1', { done: false });
  await expect(markDone(row, x)).toBeVisible();
});

test('Aufgabe bearbeiten und löschen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, seedRecords());
  await tab(page, 'tasks');

  // Eine relative Frist zeigt ihren Tag im Feld, nennt ihre Herkunft und bleibt beim Speichern erhalten.
  await openRow(page, 'Aufgabe Fünf');
  const relative = sheet(page, x.t('tasks.editTitle'));
  await expect(relative.getByText(x.t('tasks.fromTemplate', { offset: x.tn('common.offset.monthsBefore', Math.round(100 / 30)) }))).toBeVisible();
  await expect(relative.getByLabel(x.t('tasks.due'), { exact: true })).toHaveValue(dayOf(SAMPLES[4]!)!);
  await saveSheet(relative, x);
  expect(await recordById(page, 't5')).toMatchObject({ due: { offsetDays: -100 } });

  // Titel ändern, Frist entfernen, als erledigt markieren.
  await openRow(page, 'Aufgabe Vier');
  const form = sheet(page, x.t('tasks.editTitle'));
  await expect(form.getByLabel(x.t('common.title'), { exact: true })).toHaveValue('Aufgabe Vier');
  await expect(form.getByLabel(x.t('tasks.due'), { exact: true })).toHaveValue(dayOf(SAMPLES[3]!)!);
  await form.getByLabel(x.t('common.title'), { exact: true }).fill('Aufgabe Vier (geändert)');
  await form.getByRole('button', { name: x.t('common.noDue'), exact: true }).tap();
  await expect(form.getByLabel(x.t('tasks.due'), { exact: true })).toHaveValue('');
  await form.getByRole('switch', { name: x.t('tasks.done') }).tap();
  await expect(form.getByRole('switch', { name: x.t('tasks.done') })).toBeChecked();
  await saveSheet(form, x);

  const edited = await recordById(page, 't4');
  expect(edited).toMatchObject({ title: 'Aufgabe Vier (geändert)', done: true });
  expect(edited?.due).toBeUndefined();
  await doneToggle(page, x, 2).tap();
  await expect(markOpen(rowOf(page, 'Aufgabe Vier (geändert)'), x)).toBeVisible();

  // Löschen: ohne Rückfrage, dafür mit „Rückgängig“.
  await openRow(page, 'Aufgabe Zwei');
  const deleting = sheet(page, x.t('tasks.editTitle'));
  await deleting.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
  await expect(deleting).toBeHidden();
  await expect(rowOf(page, 'Aufgabe Zwei')).toHaveCount(0);
  // Gelöscht heißt: Löschmarke ohne Inhalte.
  const tombstone = await recordById(page, 't2');
  expect(tombstone).toMatchObject({ id: 't2', type: 'task', deleted: true });
  expect(tombstone?.title).toBeUndefined();
  expect(await liveRecords(page, 'task')).toHaveLength(SAMPLES.length - 1);
  await page.getByRole('button', { name: x.t('common.undo'), exact: true }).tap();
  await expect(rowOf(page, 'Aufgabe Zwei')).toHaveCount(1);
  await expectRecord(page, 't2', { deleted: false, title: 'Aufgabe Zwei' });

  // Noch einmal, und dabei bleibt es.
  await openRow(page, 'Aufgabe Zwei');
  await deleting.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
  await expectRecord(page, 't2', { deleted: true });

  await page.reload();
  await tab(page, 'tasks');
  await expect(rowOf(page, 'Aufgabe Zwei')).toHaveCount(0);
  await doneToggle(page, x, 2).tap();
  await expect(rowOf(page, 'Aufgabe Vier (geändert)')).toHaveCount(1);
});

for (const locale of ['de', 'vi'] as const) {
  test(`Aufgaben-Bildschirme ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page);
    await setLanguage(page, locale);
    await tab(page, 'tasks');
    await checkScreen(page, locale, 'tasks-empty');

    await seed(page, [
      ...seedRecords(),
      category('c1', 'Kategorie Eins', 1),
      task('t8', 'Aufgabe Acht', { due: { offsetDays: 14 }, categoryId: 'c1' }),
    ]);
    await tab(page, 'tasks');
    await expect(rowOf(page, 'Aufgabe Eins')).toBeVisible();
    await checkScreen(page, locale, 'tasks-list');
    await doneToggle(page, x, 1).tap();
    await rowOf(page, 'Aufgabe Sieben').scrollIntoViewIfNeeded();
    await checkScreen(page, locale, 'tasks-done');

    await page.getByRole('button', { name: x.t('tasks.add'), exact: true }).tap();
    const form = sheet(page, x.t('tasks.newTitle'));
    await expect(form).toBeVisible();
    await checkScreen(page, locale, 'task-new');

    await form.getByLabel(x.t('common.category'), { exact: true }).selectOption({ label: x.t('common.newCategory') });
    await expect(form.getByPlaceholder(x.t('common.newCategory'))).toBeVisible();
    await checkScreen(page, locale, 'task-new-category');
    // Der erste „Abbrechen“-Knopf gehört zur Kopfzeile des Sheets, der zweite zur neuen Kategorie.
    await form.getByRole('button', { name: x.t('common.cancel'), exact: true }).first().tap();
    await expect(form).toBeHidden();

    await openRow(page, 'Aufgabe Eins');
    await expect(sheet(page, x.t('tasks.editTitle'))).toBeVisible();
    await checkScreen(page, locale, 'task-edit');
  });
}
