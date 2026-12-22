import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { dictionaries } from '../../src/lib/i18n/index.svelte';
import { addDays, effectiveDay } from '../../src/lib/model/dates';
import { templateCategoryId, templateTaskId } from '../../src/lib/model/ids';
import { applyTemplate, declineTemplate } from '../../src/lib/template/apply';
import { TEMPLATE_CATEGORIES, TEMPLATE_TASKS } from '../../src/lib/template/template';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `template-${n}` });
});

const sorted = (keys: string[]) => [...keys].sort();

describe('Vorlage: Inhalt', () => {
  it('hat zu jedem Aufgaben- und Kategorie-Schlüssel einen Text in beiden Sprachen – und umgekehrt', () => {
    const taskKeys = TEMPLATE_TASKS.map((task) => task.key);
    const categoryKeys = TEMPLATE_CATEGORIES.map((category) => category.key);
    for (const locale of ['de', 'vi'] as const) {
      const texts = dictionaries[locale].template;
      expect(sorted(Object.keys(texts.tasks)), locale).toEqual(sorted(taskKeys));
      expect(sorted(Object.keys(texts.categories)), locale).toEqual(sorted(categoryKeys));
      for (const text of [...Object.values(texts.tasks), ...Object.values(texts.categories)]) {
        expect(text.trim()).not.toBe('');
      }
    }
  });

  it('hat eindeutige, nur vom Schlüssel abhängige Kennungen', async () => {
    const taskIds = TEMPLATE_TASKS.map((task) => templateTaskId(task.key));
    const categoryIds = TEMPLATE_CATEGORIES.map((category) => templateCategoryId(category.key));
    expect(new Set([...taskIds, ...categoryIds]).size).toBe(taskIds.length + categoryIds.length);

    await applyTemplate();
    const first = sorted(store.everything().map((record) => record.id));
    await store.init({ dbName: `template-again-${n}` });
    await applyTemplate();
    expect(sorted(store.everything().map((record) => record.id))).toEqual(first);
  });

  it('umfasst rund 30 Aufgaben', () => {
    expect(TEMPLATE_TASKS.length).toBeGreaterThanOrEqual(28);
    expect(TEMPLATE_TASKS.length).toBeLessThanOrEqual(34);
  });

  it('führt die rechtliche Eheschließung als eigene Aufgabe vor dem Fest', () => {
    const task = TEMPLATE_TASKS.find((entry) => entry.key === 'marriageRegistration')!;
    expect(task.category).toBe('other');
    // Nach den Unterlagen, aber vor der Hochzeit: Manche Nachweise gelten nur wenige Monate.
    const paperwork = TEMPLATE_TASKS.find((entry) => entry.key === 'marriagePaperwork')!;
    expect(task.offsetDays).toBeGreaterThan(paperwork.offsetDays!);
    expect(task.offsetDays).toBeLessThan(0);
    expect(dictionaries.de.template.tasks.marriageRegistration).toMatch(/Standesamt.*đăng ký kết hôn/);
    expect(dictionaries.vi.template.tasks.marriageRegistration).toMatch(/đăng ký kết hôn/);
  });

  it('verweist nur auf vorhandene Kategorien, und angelegte Aufgaben zeigen auf angelegte Kategorien', async () => {
    const known = new Set(TEMPLATE_CATEGORIES.map((category) => category.key));
    for (const task of TEMPLATE_TASKS) {
      if (task.category) expect(known.has(task.category), task.key).toBe(true);
    }
    await applyTemplate();
    for (const task of store.list('task')) {
      if (task.categoryId) expect(store.get('category', task.categoryId), task.id).toBeDefined();
    }
  });
});

describe('Vorlage anwenden', () => {
  it('legt Einträge ohne eigenen Text an: leerer Titel bzw. Name, Schlüssel in tpl, Zeitstempel 1', async () => {
    const created = await applyTemplate();
    expect(created).toBe(TEMPLATE_TASKS.length + TEMPLATE_CATEGORIES.length);
    const tasks = store.list('task');
    expect(tasks).toHaveLength(TEMPLATE_TASKS.length);
    for (const task of tasks) {
      expect(task).toMatchObject({ title: '', done: false, updatedAt: 1 });
      expect(task.tpl).toBeTruthy();
      const { offsetDays } = TEMPLATE_TASKS.find((entry) => entry.key === task.tpl)!;
      expect(task.due).toEqual(offsetDays === undefined ? undefined : { offsetDays });
    }
    for (const category of store.list('category')) {
      expect(category).toMatchObject({ name: '', updatedAt: 1 });
      expect(category.tpl).toBeTruthy();
    }
  });

  it('erzeugt beim zweiten Anwenden keine Doppelten', async () => {
    await applyTemplate();
    const count = store.everything().length;
    expect(await applyTemplate()).toBe(0);
    expect(store.everything()).toHaveLength(count);
  });

  it('holt eine gelöschte Aufgabe nicht zurück', async () => {
    await applyTemplate();
    const gone = templateTaskId(TEMPLATE_TASKS[0]!.key);
    await store.remove(gone);
    await applyTemplate();
    expect(store.get('task', gone)).toBeUndefined();
    expect(store.peek(gone)?.deleted).toBe(true);
    expect(store.list('task')).toHaveLength(TEMPLATE_TASKS.length - 1);
  });

  it('lässt eine geänderte Aufgabe unverändert', async () => {
    await applyTemplate();
    const id = templateTaskId(TEMPLATE_TASKS[1]!.key);
    await store.update('task', id, { title: 'Eigener Titel', done: true });
    await applyTemplate();
    expect(store.get('task', id)).toMatchObject({ title: 'Eigener Titel', done: true });
  });

  it('lässt relative Fristen dem Hochzeitsdatum folgen', async () => {
    await applyTemplate();
    const first = '2028-02-05';
    const second = '2028-11-20';
    for (const task of store.list('task')) {
      const { offsetDays } = TEMPLATE_TASKS.find((entry) => entry.key === task.tpl)!;
      if (offsetDays === undefined) continue;
      expect(effectiveDay(task.due, first)).toBe(addDays(first, offsetDays));
      expect(effectiveDay(task.due, second)).toBe(addDays(second, offsetDays));
      expect(effectiveDay(task.due, first)).not.toBe(effectiveDay(task.due, second));
      expect(effectiveDay(task.due, undefined)).toBeUndefined();
    }
  });
});

describe('Vorlage: Besonderheiten', () => {
  it('gibt keiner Aufgabe eine Frist, die am Datum hängt, das sie erst festlegen soll', async () => {
    await applyTemplate();
    const task = store.get('task', templateTaskId('weddingDate'))!;
    expect(task.due).toBeUndefined();
    expect(effectiveDay(task.due, '2028-02-05')).toBeUndefined();
  });

  it('reiht die Vorlagen-Kategorien hinter eigene Kategorien ein, ohne gleiche Positionen', async () => {
    const own = await store.create('category', { name: 'Eigene Kategorie Eins', order: 1 });
    const other = await store.create('category', { name: 'Eigene Kategorie Zwei', order: 2 });
    await applyTemplate();
    const ownOrders = [own.order, other.order];
    const templateOrders = store.list('category').filter((category) => category.tpl).map((category) => category.order);
    expect(templateOrders).toHaveLength(TEMPLATE_CATEGORIES.length);
    for (const order of templateOrders) expect(order).toBeGreaterThan(Math.max(...ownOrders));
    // Die Reihenfolge innerhalb der Vorlage bleibt erhalten.
    const byOrder = store.list('category').filter((category) => category.tpl).sort((a, b) => a.order - b.order);
    expect(byOrder.map((category) => category.tpl)).toEqual(TEMPLATE_CATEGORIES.map((category) => category.key));
    expect(new Set(store.list('category').map((category) => category.order)).size).toBe(store.list('category').length);
  });
});

describe('Erster Start', () => {
  it('merkt sich nach dem Laden, dass entschieden ist', async () => {
    expect(store.meta.onboarded).toBeUndefined();
    await applyTemplate();
    expect(store.meta.onboarded).toBe(true);
  });

  it('merkt sich „ohne Vorlage“, ohne etwas anzulegen', async () => {
    await declineTemplate();
    expect(store.meta.onboarded).toBe(true);
    expect(store.everything()).toHaveLength(0);
  });
});
