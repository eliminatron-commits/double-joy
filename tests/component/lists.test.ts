import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { applyLocale, t, tn } from '../../src/lib/i18n/index.svelte';
import { templateListId } from '../../src/lib/model/ids';
import { itemsOf } from '../../src/lib/model/lists';
import { LIST_TEMPLATES } from '../../src/lib/template/list-templates';
import { applyListTemplate } from '../../src/lib/template/lists';
import { currentPage, push } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import ListPage from '../../src/screens/lists/ListPage.svelte';
import ListsPage from '../../src/screens/lists/ListsPage.svelte';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `lists-${n}` });
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (Element.prototype as Partial<Element>).animate;
});

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const sheet = () => within(screen.getByRole('dialog'));
const row = (text: string) => screen.getByText(text).closest('li')!;
const titles = () => [...document.querySelectorAll('li .title')].map((title) => title.textContent);
const field = () => screen.getByLabelText(t('lists.addItem')) as HTMLInputElement;
const check = (title: string) => button(new RegExp(`^${title}: als `));
const stored = (listId: string) => itemsOf(listId, store.list('listItem'), store.list('list'));

/** Eine eigene Liste mit Einträgen; ein „x“ vor dem Titel heißt erledigt. */
async function fill(...entries: string[]): Promise<string> {
  const list = await store.create('list', { name: 'Liste Eins', order: 1 });
  for (const [index, entry] of entries.entries()) {
    const done = entry.startsWith('x ');
    await store.create('listItem', { listId: list.id, title: entry.replace(/^x /, ''), done, order: index + 1 });
  }
  return list.id;
}

function openList(id: string, item?: string) {
  push('list', { id });
  return render(ListPage, { params: { id, item } });
}

async function type(value: string): Promise<void> {
  await fireEvent.input(field(), { target: { value } });
  await fireEvent.submit(field().closest('form')!);
}

const paste = (text: string) => fireEvent.paste(field(), { clipboardData: { getData: () => text } });

describe('Listen: Übersicht', () => {
  it('übernimmt eine Vorlage: Sie wandert zu den Listen, der Rest bleibt im Angebot', async () => {
    render(ListsPage);
    expect(screen.getByRole('heading', { name: 'Noch keine Listen' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Übernehmen: / })).toHaveLength(LIST_TEMPLATES.length);

    const [template] = LIST_TEMPLATES;
    const name = t(`lists.templates.${template!.key}.name`);
    expect(row(name).textContent).toContain(tn('lists.itemCount', template!.items.length));
    await fireEvent.click(button(`Übernehmen: ${name}`));
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Übernehmen: / })).toHaveLength(LIST_TEMPLATES.length - 1));
    expect(stored(templateListId(template!.key))).toHaveLength(template!.items.length);
    expect(row(name).textContent).toContain(`0 von ${template!.items.length}`);
    await waitFor(() => expect(toast.current?.text).toContain(name));
  });

  it('bietet die Vorlage einer gelöschten Liste nicht noch einmal an', async () => {
    const { key } = LIST_TEMPLATES[1]!;
    await applyListTemplate(key);
    await store.remove(templateListId(key));
    render(ListsPage);
    expect(screen.queryByText(t(`lists.templates.${key}.name`))).toBeNull();
  });

  it('zeigt je Liste den Fortschritt als Text und als Ring und zählt im Kopf alles zusammen', async () => {
    await fill('x Eins', 'x Zwei', 'Drei', 'Vier', 'Fünf');
    const other = await store.create('list', { name: 'Liste Zwei', order: 2 });
    await store.create('listItem', { listId: other.id, title: 'Sechs', done: true, order: 1 });
    await store.create('list', { name: 'Liste Drei', order: 3 });
    // Einträge einer gelöschten Liste zählen nicht.
    await store.create('listItem', { listId: 'weg', title: 'Verwaist', done: false, order: 1 });
    render(ListsPage);

    expect(row('Liste Eins').textContent).toContain('2 von 5');
    expect(row('Liste Eins').querySelectorAll('.arc')).toHaveLength(5);
    expect(row('Liste Eins').querySelectorAll('.arc.done')).toHaveLength(2);
    expect(row('Liste Zwei').textContent).toContain('Alles erledigt');
    expect(row('Liste Drei').textContent).toContain('noch leer');
    expect(screen.getByText('3 von 6 erledigt')).toBeTruthy();
    expect(screen.getByText('Einträge offen').textContent).toContain('3');

    await fireEvent.click(within(row('Liste Zwei')).getByRole('button'));
    expect(currentPage()).toMatchObject({ name: 'list', params: { id: other.id } });
  });

  it('legt eine eigene Liste hinter den vorhandenen an und öffnet sie', async () => {
    await fill();
    render(ListsPage);
    await fireEvent.click(button('Eigene Liste anlegen'));
    const save = sheet().getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await fireEvent.input(sheet().getByLabelText('Name der Liste'), { target: { value: '  Tischdeko  ' } });
    await fireEvent.click(save);
    await waitFor(() => expect(currentPage()?.name).toBe('list'));
    const created = store.get('list', currentPage()!.params!.id)!;
    expect(created).toMatchObject({ name: 'Tischdeko', order: 2 });
  });
});

describe('Liste: Schnelleingabe', () => {
  it('legt mit Enter an, leert das Feld und behält den Fokus', async () => {
    const id = await fill('Eins');
    openList(id);
    await type('  Zwei ');
    await type('Drei');
    await waitFor(() => expect(stored(id).map((item) => item.title)).toEqual(['Eins', 'Zwei', 'Drei']));
    expect(titles()).toEqual(['Eins', 'Zwei', 'Drei']);
    expect(field().value).toBe('');
    expect(document.activeElement).toBe(field());
    await type('   ');
    expect(stored(id)).toHaveLength(3);
  });

  it('macht aus mehreren eingefügten Zeilen mehrere Einträge, rückgängig in einem Schritt', async () => {
    const id = await fill('Eins');
    openList(id);
    field().focus();
    expect(await paste('- Zwei\n- Drei\n\n- Vier')).toBe(false);
    // Sonst läge „Rückgängig“ hinter der Tastatur.
    expect(document.activeElement).not.toBe(field());
    await waitFor(() => expect(titles()).toEqual(['Eins', 'Zwei', 'Drei', 'Vier']));
    await waitFor(() => expect(toast.current?.text).toBe('3 Einträge hinzugefügt'));
    toast.current!.action!();
    await waitFor(() => expect(titles()).toEqual(['Eins']));
  });

  it('überlässt eine einzelne eingefügte Zeile dem Feld', async () => {
    const id = await fill();
    openList(id);
    expect(await paste('nur eine Zeile')).toBe(true);
    expect(stored(id)).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Diese Liste ist noch leer' })).toBeTruthy();
  });
});

describe('Liste: Abhaken', () => {
  it('erledigte wandern in den eingeklappten Abschnitt und von dort zurück', async () => {
    const id = await fill('Eins', 'Zwei', 'x Drei');
    openList(id);
    expect(titles()).toEqual(['Eins', 'Zwei']);
    expect(screen.getByText('1 von 3')).toBeTruthy();

    await fireEvent.click(check('Eins'));
    await waitFor(() => expect(titles()).toEqual(['Zwei']));
    expect(stored(id)[0]!.done).toBe(true);
    expect(screen.getByText('2 von 3')).toBeTruthy();

    const fold = button('2 erledigte Einträge anzeigen');
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    await fireEvent.click(fold);
    expect(titles()).toEqual(['Zwei', 'Eins', 'Drei']);
    await fireEvent.click(check('Drei'));
    await waitFor(() => expect(titles()).toEqual(['Zwei', 'Drei', 'Eins']));
    expect(stored(id)[2]!.done).toBe(false);
  });

  it('lässt einen abgehakten Eintrag kurz stehen, gespeichert ist er sofort', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    Element.prototype.animate = () => ({ finished: Promise.resolve() }) as unknown as Animation;
    const id = await fill('Eins', 'Zwei');
    openList(id);
    await fireEvent.click(check('Eins'));
    expect(stored(id)[0]!.done).toBe(true);
    expect(titles()).toEqual(['Eins', 'Zwei']);
    await waitFor(() => expect(titles()).toEqual(['Zwei']), { timeout: 2000 });
  });

  it('setzt alle zurück und macht das auf Wunsch rückgängig', async () => {
    const id = await fill('x Eins', 'Zwei', 'x Drei');
    openList(id);
    await fireEvent.click(button('Alle zurücksetzen'));
    await waitFor(() => expect(titles()).toEqual(['Eins', 'Zwei', 'Drei']));
    expect(screen.queryByRole('button', { name: 'Alle zurücksetzen' })).toBeNull();
    await waitFor(() => expect(toast.current?.text).toBe('Alle Einträge sind wieder offen'));
    toast.current!.action!();
    await waitFor(() => expect(stored(id).map((item) => item.done)).toEqual([true, false, true]));
  });

  it('klappt die erledigten auf, wenn die Suche auf einen davon zeigt', async () => {
    const id = await fill('Eins', 'x Zwei');
    openList(id, stored(id)[1]!.id);
    expect(titles()).toEqual(['Eins', 'Zwei']);
  });
});

describe('Liste: Eintrag bearbeiten', () => {
  it('benennt um und verschiebt mit Knöpfen, am Rand gesperrt', async () => {
    const id = await fill('Eins', 'Zwei', 'Drei');
    openList(id);
    await fireEvent.click(within(row('Drei')).getByRole('button', { name: 'Drei' }));
    expect(sheet().getByText('Platz 3 von 3')).toBeTruthy();
    expect((sheet().getByRole('button', { name: 'Nach unten' }) as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.click(sheet().getByRole('button', { name: 'Nach oben' }));
    await waitFor(() => expect(sheet().getByText('Platz 2 von 3')).toBeTruthy());

    await fireEvent.input(sheet().getByLabelText('Eintrag'), { target: { value: 'Drei neu' } });
    await fireEvent.click(sheet().getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(titles()).toEqual(['Eins', 'Drei neu', 'Zwei']));
  });

  it('löscht ohne Rückfrage, „Rückgängig“ holt den Eintrag an seinen Platz zurück', async () => {
    const id = await fill('Eins', 'Zwei', 'Drei');
    openList(id);
    await fireEvent.click(within(row('Zwei')).getByRole('button', { name: 'Zwei' }));
    await fireEvent.click(sheet().getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(titles()).toEqual(['Eins', 'Drei']));
    await waitFor(() => expect(toast.current?.text).toBe('Gelöscht'));
    toast.current!.action!();
    await waitFor(() => expect(titles()).toEqual(['Eins', 'Zwei', 'Drei']));
  });

  it('lässt unveränderte Vorlagen-Texte leer, damit sie der Sprache folgen', async () => {
    const { key, items } = LIST_TEMPLATES[1]!;
    await applyListTemplate(key);
    const id = templateListId(key);
    openList(id);
    const first = t(`lists.templates.${key}.items.${items[0]}` as 'lists.title');
    await fireEvent.click(within(row(first)).getByRole('button', { name: first }));
    await fireEvent.click(sheet().getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Ohne Änderung bleibt auch der Zeitstempel der Vorlage stehen.
    expect(stored(id)[0]).toMatchObject({ title: '', updatedAt: 1 });

    applyLocale('vi');
    const translated = t(`lists.templates.${key}.items.${items[0]}` as 'lists.title');
    expect(translated).not.toBe(first);
    await waitFor(() => expect(titles()[0]).toBe(translated));
  });
});

describe('Liste: umbenennen und löschen', () => {
  it('benennt die Liste um', async () => {
    const id = await fill();
    openList(id);
    await fireEvent.click(button('Liste umbenennen'));
    await fireEvent.input(sheet().getByLabelText('Name der Liste'), { target: { value: 'Liste Neu' } });
    await fireEvent.click(sheet().getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Liste Neu'));
    expect(store.get('list', id)!.name).toBe('Liste Neu');
  });

  it('löscht, verlässt die Seite genau einmal und kommt mit allen Einträgen zurück', async () => {
    const id = await fill('Eins', 'Zwei');
    push('lists');
    openList(id);
    expect(screen.queryByText(t('lists.confirmDeleteTemplate'))).toBeNull();
    await fireEvent.click(button('Liste löschen'));
    await waitFor(() => expect(currentPage()?.name).toBe('lists'));
    expect(store.get('list', id)).toBeUndefined();
    await waitFor(() => expect(toast.current?.text).toBe('Gelöscht'));
    toast.current!.action!();
    await waitFor(() => expect(stored(id)).toHaveLength(2));
  });

  it('sagt bei Vorlagen-Listen vorher, dass sie nicht wiederkommen', async () => {
    const { key } = LIST_TEMPLATES[0]!;
    await applyListTemplate(key);
    openList(templateListId(key));
    expect(screen.getByText(t('lists.confirmDeleteTemplate'))).toBeTruthy();
    expect(screen.getByText(t(`lists.templates.${key}.hint`))).toBeTruthy();
  });
});
