// Ablauf Aufgaben (P4-A7): anlegen, Reihenfolge und „überfällig“ unter fester Uhr, Filter,
// Erledigen, Bearbeiten, Löschen – jeweils über die Oberfläche und gegen die gespeicherten Datensätze.
import { expect, test } from '@playwright/test';
import { seed, setLanguage, type SeedRecord } from './helpers/app';
import {
  answerConfirms,
  category,
  checkScreen,
  dayPlus,
  expectRecord,
  liveRecords,
  nfc,
  openFixed,
  profile,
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
} from './helpers/data';

const NAME_A = 'Profil Eins';
const NAME_B = nfc('Hồ sơ Hai');
const PROFILES = [profile('a', NAME_A), profile('b', NAME_B)];

type Due = { date: string } | { offsetDays: number };

interface Sample {
  id: string;
  title: string;
  assignee: 'a' | 'b' | 'both';
  due?: Due;
  done?: boolean;
}

// Alle Tage leiten sich von der festen Uhr ab.
const SAMPLES: Sample[] = [
  { id: 't1', title: 'Aufgabe Eins', assignee: 'a', due: { date: dayPlus(TODAY, -14) } },
  { id: 't2', title: 'Aufgabe Zwei', assignee: 'both', due: { date: dayPlus(TODAY, -5) } },
  { id: 't3', title: 'Aufgabe Drei', assignee: 'b', due: { date: TODAY } },
  { id: 't4', title: 'Aufgabe Vier', assignee: 'a', due: { date: dayPlus(TODAY, 30) } },
  { id: 't5', title: 'Aufgabe Fünf', assignee: 'b', due: { offsetDays: -100 } },
  { id: 't6', title: 'Aufgabe Sechs', assignee: 'both' },
  { id: 't7', title: 'Aufgabe Sieben', assignee: 'a', due: { date: dayPlus(TODAY, -30) }, done: true },
];

const seedRecords = (): SeedRecord[] => [
  ...PROFILES,
  wedding(WEDDING),
  ...SAMPLES.map((sample) =>
    task(sample.id, sample.title, { assignee: sample.assignee, due: sample.due, done: sample.done ?? false }),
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

const isOverdue = (sample: Sample): boolean => {
  const day = dayOf(sample);
  return !sample.done && day !== undefined && day < TODAY;
};

test('Aufgabe über das Formular anlegen: Titel, Frist, Zuständigkeit, neue Kategorie, Notiz', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, PROFILES);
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
  await form.getByRole('radiogroup', { name: x.t('tasks.assignee') }).getByRole('radio', { name: NAME_B }).tap();

  // Die Kategorie entsteht gleich im Formular.
  const select = form.getByLabel(x.t('common.category'), { exact: true });
  await select.selectOption({ label: x.t('common.newCategory') });
  await form.getByPlaceholder(x.t('common.newCategory')).fill('Kategorie Eins');
  await form.getByRole('button', { name: x.t('common.add'), exact: true }).tap();
  await expect(select.locator('option:checked')).toHaveText('Kategorie Eins');

  const note = 'Notiz mit Tonzeichen: Ắng và Ễ';
  await form.getByLabel(x.t('common.note'), { exact: true }).fill(nfc(note));
  await saveSheet(form, x);

  // Ein Eintrag, überfällig unter der festen Uhr, mit Frist, Kategorie und Zuständigem in der Zeile.
  const row = rowOf(page, title);
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(`${x.day(day)} · Kategorie Eins · ${NAME_B}`);
  await expect(row).toContainText(x.t('tasks.overdue'));

  const categories = await liveRecords(page, 'category');
  expect(categories).toHaveLength(1);
  expect(categories[0]).toMatchObject({ name: 'Kategorie Eins' });
  const tasks = await liveRecords(page, 'task');
  expect(tasks).toHaveLength(1);
  expect(tasks[0]).toMatchObject({
    title,
    due: { date: day },
    assignee: 'b',
    categoryId: categories[0]!.id,
    note: nfc(note),
    done: false,
  });
});

test('offene Aufgaben nach Frist, Überfälliges oben mit Marke, Filter nach Zuständigkeit', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, seedRecords());
  await tab(page, 'tasks');

  const { open, done } = expectedOrder(SAMPLES);
  const rows = page.getByRole('listitem');
  await expect(rows).toContainText([...open, ...done].map((sample) => sample.title));
  // Überfälliges steht ganz oben.
  expect(open.slice(0, 2).every(isOverdue)).toBe(true);

  for (const sample of SAMPLES) {
    const row = rowOf(page, sample.title);
    if (isOverdue(sample)) await expect(row).toContainText(x.t('tasks.overdue'));
    else await expect(row).not.toContainText(x.t('tasks.overdue'));
  }
  // Eine relative Frist zeigt den Tag, der sich aus dem Hochzeitsdatum ergibt.
  await expect(rowOf(page, 'Aufgabe Fünf')).toContainText(x.day(dayOf(SAMPLES[4]!)!));
  await expect(page.getByRole('heading', { name: x.t('tasks.doneHeading', { n: done.length }), level: 2 })).toBeVisible();

  const filter = page.getByRole('radiogroup', { name: x.t('tasks.filter') });
  const options: { label: string; keep: (sample: Sample) => boolean }[] = [
    // Ein Profil sieht auch die gemeinsamen Aufgaben, „Beide“ nur die gemeinsamen.
    { label: NAME_A, keep: (sample) => sample.assignee === 'a' || sample.assignee === 'both' },
    { label: NAME_B, keep: (sample) => sample.assignee === 'b' || sample.assignee === 'both' },
    { label: x.t('common.profiles.both'), keep: (sample) => sample.assignee === 'both' },
    { label: x.t('common.all'), keep: () => true },
  ];
  for (const option of options) {
    await filter.getByRole('radio', { name: option.label, exact: true }).tap();
    await expect(filter.getByRole('radio', { name: option.label, exact: true })).toBeChecked();
    const shown = expectedOrder(SAMPLES.filter(option.keep));
    await expect(rows).toContainText([...shown.open, ...shown.done].map((sample) => sample.title));
    const doneHeading = page.getByRole('heading', { name: x.t('tasks.doneHeading', { n: shown.done.length }), level: 2 });
    if (shown.done.length > 0) await expect(doneHeading).toBeVisible();
    else await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
  }
});

test('Erledigen verschiebt in die Liste „Erledigt“, hebt die Überfällig-Marke auf und übersteht ein Neuladen', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, seedRecords());
  await tab(page, 'tasks');

  const row = rowOf(page, 'Aufgabe Eins');
  await expect(row).toContainText(x.t('tasks.overdue'));
  await row.getByRole('button', { name: x.t('tasks.markDone') }).tap();

  const after = SAMPLES.map((sample) => (sample.id === 't1' ? { ...sample, done: true } : sample));
  const expected = expectedOrder(after);
  await expect(page.getByRole('heading', { name: x.t('tasks.doneHeading', { n: expected.done.length }), level: 2 })).toBeVisible();
  await expect(page.getByRole('listitem')).toContainText([...expected.open, ...expected.done].map((sample) => sample.title));
  await expect(row.getByRole('button', { name: x.t('tasks.markOpen') })).toBeVisible();
  await expect(row).not.toContainText(x.t('tasks.overdue'));
  await expectRecord(page, 't1', { done: true });

  await page.reload();
  await tab(page, 'tasks');
  await expect(page.getByRole('listitem')).toContainText([...expected.open, ...expected.done].map((sample) => sample.title));
  await expect(row.getByRole('button', { name: x.t('tasks.markOpen') })).toBeVisible();

  // Und wieder zurück: offen, wieder überfällig.
  await row.getByRole('button', { name: x.t('tasks.markOpen') }).tap();
  await expect(row.getByRole('button', { name: x.t('tasks.markDone') })).toBeVisible();
  await expect(row).toContainText(x.t('tasks.overdue'));
  await expectRecord(page, 't1', { done: false });
});

test('Aufgabe bearbeiten und löschen', async ({ page }) => {
  const x = texts('de');
  const confirms = answerConfirms(page, false);
  await openFixed(page, seedRecords());
  await tab(page, 'tasks');

  // Eine relative Frist erscheint als Hinweis und bleibt beim Speichern erhalten.
  await rowOf(page, 'Aufgabe Fünf').getByRole('button', { name: 'Aufgabe Fünf' }).tap();
  const relative = sheet(page, x.t('tasks.editTitle'));
  await expect(relative.getByText(x.t('tasks.fromTemplate', { offset: x.tn('common.offset.monthsBefore', Math.round(100 / 30)) }))).toBeVisible();
  await expect(relative.getByLabel(x.t('tasks.due'), { exact: true })).toHaveValue('');
  await saveSheet(relative, x);
  expect(await recordById(page, 't5')).toMatchObject({ due: { offsetDays: -100 } });

  // Titel ändern, Frist entfernen, als erledigt markieren.
  await rowOf(page, 'Aufgabe Vier').getByRole('button', { name: 'Aufgabe Vier' }).tap();
  const form = sheet(page, x.t('tasks.editTitle'));
  await expect(form.getByLabel(x.t('common.title'), { exact: true })).toHaveValue('Aufgabe Vier');
  await expect(form.getByLabel(x.t('tasks.due'), { exact: true })).toHaveValue(dayOf(SAMPLES[3]!)!);
  await form.getByLabel(x.t('common.title'), { exact: true }).fill('Aufgabe Vier (geändert)');
  await form.getByRole('button', { name: x.t('tasks.removeDue') }).tap();
  await expect(form.getByLabel(x.t('tasks.due'), { exact: true })).toHaveValue('');
  await form.getByRole('switch', { name: x.t('tasks.done') }).tap();
  await expect(form.getByRole('switch', { name: x.t('tasks.done') })).toBeChecked();
  await saveSheet(form, x);

  const edited = await recordById(page, 't4');
  expect(edited).toMatchObject({ title: 'Aufgabe Vier (geändert)', done: true });
  expect(edited?.due).toBeUndefined();
  await expect(rowOf(page, 'Aufgabe Vier (geändert)').getByRole('button', { name: x.t('tasks.markOpen') })).toBeVisible();

  // Löschen: Die Rückfrage kann abgelehnt werden, dann bleibt alles.
  await rowOf(page, 'Aufgabe Zwei').getByRole('button', { name: 'Aufgabe Zwei' }).tap();
  const deleting = sheet(page, x.t('tasks.editTitle'));
  await deleting.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
  expect(confirms).toEqual([x.t('common.confirmDelete')]);
  await expect(deleting).toBeVisible();
  expect(await recordById(page, 't2')).toMatchObject({ deleted: false, title: 'Aufgabe Zwei' });

  answerConfirms(page, true);
  await deleting.getByRole('button', { name: x.t('common.delete'), exact: true }).tap();
  await expect(deleting).toBeHidden();
  await expect(rowOf(page, 'Aufgabe Zwei')).toHaveCount(0);
  // Gelöscht heißt: Löschmarke ohne Inhalte.
  const tombstone = await recordById(page, 't2');
  expect(tombstone).toMatchObject({ id: 't2', type: 'task', deleted: true });
  expect(tombstone?.title).toBeUndefined();
  expect(await liveRecords(page, 'task')).toHaveLength(SAMPLES.length - 1);

  await page.reload();
  await tab(page, 'tasks');
  await expect(rowOf(page, 'Aufgabe Zwei')).toHaveCount(0);
  await expect(rowOf(page, 'Aufgabe Vier (geändert)')).toHaveCount(1);
});

for (const locale of ['de', 'vi'] as const) {
  test(`Aufgaben-Bildschirme ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await openFixed(page);
    await setLanguage(page, locale);
    await tab(page, 'tasks');
    await checkScreen(page, locale, 'tasks-empty');

    await seed(page, [...seedRecords(), category('c1', 'Kategorie Eins', 1)]);
    await tab(page, 'tasks');
    await expect(rowOf(page, 'Aufgabe Eins')).toBeVisible();
    await checkScreen(page, locale, 'tasks-list');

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

    await rowOf(page, 'Aufgabe Eins').getByRole('button', { name: 'Aufgabe Eins' }).tap();
    await expect(sheet(page, x.t('tasks.editTitle'))).toBeVisible();
    await checkScreen(page, locale, 'task-edit');
  });
}
