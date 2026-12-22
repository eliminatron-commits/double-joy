import { describe, expect, it } from 'vitest';
import { applyLocale, LOCALES, t } from '../../src/lib/i18n/index.svelte';
import { TEMPLATE_CATEGORIES, TEMPLATE_TASKS } from '../../src/lib/template/template';
import { TABS } from '../../src/lib/ui/nav.svelte';
import { pageNamed } from '../../src/screens/registry';
import { destinationOf, TASK_DESTINATIONS, type Destination } from '../../src/screens/tasks/destination';

/** Alles, wohin eine Vorlagen-Aufgabe führen kann, samt dem Weg über die Kategorie. */
const reachable = (): Destination[] =>
  TEMPLATE_TASKS.flatMap((task) => destinationOf(task.key, task.category) ?? []);

const where = (tpl: string | undefined, categoryTpl: string | undefined): string | undefined => {
  const found = destinationOf(tpl, categoryTpl);
  return found && ('tab' in found ? `tab ${found.tab}` : `page ${found.page}`);
};

describe('Weg von der Aufgabe in ihren Bereich', () => {
  it('führt nur zu Tabs und Seiten, die es gibt', () => {
    expect(reachable().length).toBeGreaterThan(0);
    for (const destination of [...reachable(), ...Object.values(TASK_DESTINATIONS)]) {
      if ('tab' in destination) expect(TABS).toContain(destination.tab);
      else expect(pageNamed(destination.page), destination.page).toBeTruthy();
    }
  });

  it('nennt in der Tabelle nur Aufgaben, die die Vorlage kennt', () => {
    const keys = TEMPLATE_TASKS.map((task) => task.key);
    for (const key of Object.keys(TASK_DESTINATIONS)) expect(keys).toContain(key);
  });

  it('hat für jedes Ziel einen Namen in beiden Sprachen', () => {
    for (const locale of LOCALES) {
      applyLocale(locale);
      for (const { label } of reachable()) expect(t(label)).not.toBe(label);
    }
    applyLocale('de');
  });

  it('geht zuerst nach der Aufgabe und sonst nach der Kategorie, in der man bucht', () => {
    expect(where('seatingPlan', 'other')).toBe('page seating');
    expect(where('finalHeadcount', 'catering')).toBe('tab guests');
    expect(where('marriagePaperwork', 'other')).toBe('page papers');
    expect(where('marriageRegistration', 'other')).toBe('page papers');
    expect(where('venue', 'venue')).toBe('tab vendors');
    expect(where(undefined, 'photoVideo')).toBe('tab vendors');
  });

  it('bietet ohne passenden Bereich keinen Weg an', () => {
    expect(where('marriageRecognition', 'other')).toBeUndefined();
    expect(where(undefined, undefined)).toBeUndefined();
    const bookable = ['venue', 'catering', 'photoVideo', 'music', 'decoration', 'attire'];
    for (const { key } of TEMPLATE_CATEGORIES.filter((category) => !bookable.includes(category.key))) {
      expect(where(undefined, key), key).toBeUndefined();
    }
  });
});
