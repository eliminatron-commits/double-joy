import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { WEDDING_ID } from '../../src/lib/model/ids';
import type { DataOf } from '../../src/lib/model/types';
import { currentPage, nav, push } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import TravelPage from '../../src/screens/guests/TravelPage.svelte';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `travel-${n}` });
});

afterEach(() => {
  vi.unstubAllGlobals();
  applyLocale('de');
});

function guest(data: Partial<DataOf<'guest'>>): DataOf<'guest'> {
  return {
    name: 'Gast Eins',
    side: 'both',
    household: '',
    status: 'yes',
    companions: 0,
    note: '',
    fromGermany: true,
    ...data,
  };
}

/** Drei Reisende (6 Personen), eine Absage und ein Gast ohne Anreise. */
async function fill(): Promise<void> {
  await store.create('wedding', { date: '2028-03-04' }, WEDDING_ID);
  await store.create('guest', guest({ name: 'Gast Eins', companions: 2, arrival: '2028-03-02', departure: '2028-03-08', lodging: 'Hotel Beispiel' }));
  await store.create('guest', guest({ name: 'Gast Zwei', companions: 1, arrival: '2028-03-05', departure: '2028-03-08', lodging: 'hotel beispiel' }));
  await store.create('guest', guest({ name: 'Mẫu Ắng', status: 'open' }));
  await store.create('guest', guest({ name: 'Gast Ab', status: 'no', arrival: '2028-03-01', departure: '2028-03-20', lodging: 'Pension Muster' }));
  await store.create('guest', guest({ name: 'Gast Vor Ort', fromGermany: false, diet: 'vegetarisch' }));
}

function section(heading: string): HTMLElement {
  return screen.getByRole('heading', { name: heading }).closest('section')!;
}

const titles = (scope: HTMLElement) =>
  within(scope)
    .queryAllByRole('listitem')
    .map((row) => row.querySelector('.title')?.textContent);

const dayButton = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Personen vor Ort je Tag' })).getByRole('button', { name });

describe('Anreise', () => {
  it('sagt, wie viele Angereiste am Hochzeitstag da sind, und markiert ihn auf der Zeitachse', async () => {
    await fill();
    const { container } = render(TravelPage);
    expect(container.querySelector('.total')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '3 von 6 Personen aus Deutschland sind am Hochzeitstag da',
    );
    const strip = within(screen.getByRole('group', { name: 'Personen vor Ort je Tag' }));
    // Drei Tage vor der Hochzeit bis zur letzten Abreise; die Absage verlängert nichts.
    expect(strip.getAllByRole('button')).toHaveLength(8);
    expect(dayButton(/4\. März: 3 Personen da, Hochzeitstag/)).toBeTruthy();
    expect(dayButton(/1\. März: 0 Personen da$/)).toBeTruthy();
    expect(dayButton(/5\. März: 5 Personen da$/)).toBeTruthy();
  });

  it('zeigt beim Tippen auf einen Tag nur dessen Ankünfte und Abreisen', async () => {
    await fill();
    const { container } = render(TravelPage);
    const board = section('Ankünfte und Abreisen');
    expect(titles(board)).toEqual(['Gast Eins', 'Gast Zwei', 'Gast Eins', 'Gast Zwei']);

    await fireEvent.click(dayButton(/5\. März/));
    expect(dayButton(/5\. März/).getAttribute('aria-pressed')).toBe('true');
    expect(titles(board)).toEqual(['Gast Zwei']);
    expect(container.querySelector('.total')?.textContent).toContain('am Sonntag, 5. März');
    expect(container.querySelector('.total .number')?.textContent).toBe('5');

    await fireEvent.click(dayButton(/3\. März/));
    expect(within(board).getByText(/niemand reist ab/)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Alle Tage zeigen' }));
    expect(titles(board)).toHaveLength(4);
    // Ein zweites Tippen auf denselben Tag hebt die Auswahl ebenfalls auf.
    await fireEvent.click(dayButton(/5\. März/));
    await fireEvent.click(dayButton(/5\. März/));
    expect(titles(board)).toHaveLength(4);
  });

  it('trennt je Tag Ankünfte und Abreisen, nennt die Summe einmal und in der Zeile nur die Unterkunft', async () => {
    await fill();
    render(TravelPage);
    const lists = [...section('Ankünfte und Abreisen').querySelectorAll('section')].map((list) => [
      list.querySelector('h2')?.textContent,
      list.querySelector('.head .trailing')?.textContent,
      [...list.querySelectorAll('.subtitle')].map((line) => line.textContent?.trim()),
    ]);
    expect(lists).toEqual([
      ['Donnerstag, 2. März', '3 kommen an', ['Hotel Beispiel']],
      ['Sonntag, 5. März', '2 kommen an', ['hotel beispiel']],
      ['Mittwoch, 8. März', '5 reisen ab', ['Hotel Beispiel', 'hotel beispiel']],
    ]);
  });

  it('zeigt von einer großen Gruppe erst vier Gäste, damit Unterkünfte und Essen nah bleiben', async () => {
    await store.create('wedding', { date: '2028-03-04' }, WEDDING_ID);
    for (const n of ['Eins', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben']) {
      const departure = n === 'Sechs' || n === 'Sieben' ? '2028-03-09' : '2028-03-08';
      await store.create('guest', guest({ name: `Gast ${n}`, arrival: '2028-03-02', departure }));
    }
    render(TravelPage);
    const lists = () => [...section('Ankünfte und Abreisen').querySelectorAll('section')].map((list) => titles(list).length);
    // Fünf passen ganz hin: Für einen einzigen verborgenen Eintrag lohnt der Knopf nicht.
    expect(lists()).toEqual([4, 5, 2]);
    await fireEvent.click(screen.getByRole('button', { name: 'Alle 7 Einträge zeigen: Donnerstag, 2. März, 7 kommen an' }));
    expect(lists()).toEqual([7, 5, 2]);
    expect(screen.queryByRole('button', { name: /Einträge zeigen/ })).toBeNull();
  });

  it('stellt die Lücken vor die An- und Abreisen und klappt sie ab vier Gästen ein', async () => {
    await fill();
    for (const name of ['Gast Drei', 'Gast Vier']) await store.create('guest', guest({ name }));
    render(TravelPage);
    const before = (first: Element, second: Element) =>
      (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    const board = screen.getByRole('heading', { name: 'Ankünfte und Abreisen' });
    // Drei Lücken stehen offen.
    expect(before(screen.getByRole('heading', { name: 'Angaben fehlen noch' }), board)).toBe(true);
    expect(titles(section('Angaben fehlen noch'))).toHaveLength(3);

    await store.create('guest', guest({ name: 'Gast Fünf' }));
    const toggle = await screen.findByRole('button', { name: 'Bei 4 Gästen fehlen Angaben' });
    expect(before(toggle, board)).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(/^Es fehlt:/)).toBeNull();
    await fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByText(/^Es fehlt:/)).toHaveLength(4);
  });

  it('nennt über der Zeitachse die Spanne und an jedem Monatsanfang den Monat', async () => {
    await fill();
    await store.create('guest', guest({ name: 'Gast Früh', arrival: '2028-02-27' }));
    const { container } = render(TravelPage);
    expect(container.querySelector('.range')?.textContent).toBe('27. Februar 2028 bis 8. März 2028');
    const marks = [...container.querySelectorAll('.strip button')].map((button) => [
      button.querySelector('.day')?.textContent,
      button.querySelector('.month')?.textContent ?? '',
    ]);
    expect(marks.filter(([, month]) => month !== '')).toEqual([
      ['27', 'Feb'],
      ['1', 'Mär'],
    ]);
  });

  it('sagt auf Vietnamesisch „trong số“ – „trên“ vor der Zahl hieße „mehr als“', async () => {
    await fill();
    applyLocale('vi');
    const { container } = render(TravelPage);
    expect(container.querySelector('.total')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '3 trong số 6 người từ Đức sang có mặt vào ngày cưới',
    );
  });

  it('fasst Unterkünfte mit Personen und Zeitraum zusammen', async () => {
    await fill();
    render(TravelPage);
    const lodgings = section('Unterkünfte');
    expect(titles(lodgings)).toEqual(['Hotel Beispiel']);
    expect(within(lodgings).getByText('5 Personen')).toBeTruthy();
    expect(within(lodgings).getByText('02.03.2028 bis 08.03.2028')).toBeTruthy();
    expect(within(lodgings).getByText('Gast Eins, Gast Zwei')).toBeTruthy();
  });

  it('nennt fehlende Reisedaten und öffnet den Gast zum Ergänzen', async () => {
    await fill();
    render(TravelPage);
    const missing = section('Angaben fehlen noch');
    expect(titles(missing)).toEqual(['Mẫu Ắng']);
    expect(within(missing).getByText('Es fehlt: Ankunft, Abreise, Unterkunft')).toBeTruthy();
    await fireEvent.click(within(missing).getByRole('button'));
    const form = within(screen.getByRole('dialog'));
    await fireEvent.input(form.getByLabelText('Ankunft'), { target: { value: '2028-03-04' } });
    await fireEvent.click(form.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(missing).getByText('Es fehlt: Abreise, Unterkunft')).toBeTruthy();
    expect(dayButton(/4\. März: 4 Personen da/)).toBeTruthy();
  });

  it('nennt ohne Reisetage nur die Zahl der Reisenden', async () => {
    await store.create('guest', guest({ name: 'Mẫu Ắng', companions: 1 }));
    const { container } = render(TravelPage);
    expect(container.querySelector('.total')?.textContent).toContain('Personen reisen aus Deutschland an');
    expect(container.querySelector('.total .number')?.textContent).toBe('2');
    expect(screen.queryByRole('group', { name: 'Personen vor Ort je Tag' })).toBeNull();
    expect(screen.getByText('Noch hat niemand einen Reisetag eingetragen.')).toBeTruthy();
  });

  it('führt ohne Reisende zur Gästeliste, auch wenn dort noch eine Unterseite offen ist', async () => {
    nav.tab = 'guests';
    push('gifts');
    nav.tab = 'overview';
    push('travel');
    render(TravelPage);
    expect(screen.getByText('Noch keine Anreise')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Zur Gästeliste' }));
    expect(nav.tab).toBe('guests');
    expect(currentPage()).toBeUndefined();
  });
});

describe('Essen', () => {
  it('fasst die Ernährung zusammen und kopiert sie als Text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    await fill();
    await store.create('guest', guest({ name: 'Gast Drei', fromGermany: false, diet: 'Vegetarisch', companions: 1, dietCount: 2 }));
    await store.create('guest', guest({ name: 'Gast Vier', fromGermany: false, diet: 'Allergie gegen Nüsse' }));
    await store.create('guest', guest({ name: 'Gast Fünf', fromGermany: false, diet: 'vegan', status: 'no' }));
    render(TravelPage);
    const food = section('Essen');
    expect(titles(food)).toHaveLength(2);
    expect(within(food).getByText('3 Personen')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Text kopieren' }));
    await waitFor(() => expect(toast.current?.text).toBe('Kopiert'));
    const lines = (writeText.mock.calls[0]![0] as string).split('\n');
    // 6 Reisende, ein Gast vor Ort, Gast Drei mit Begleitung und Gast Vier; Absagen essen nicht mit.
    expect(lines[0]).toBe('Essen für 10 erwartete Personen');
    expect(lines[1]).toMatch(/^vegetarisch: 3 Personen \(Gast Drei, Gast Vor Ort\)$/i);
    expect(lines[2]).toBe('Allergie gegen Nüsse: 1 Person (Gast Vier)');
    expect(lines).toHaveLength(3);
  });

  it('zählt Vorschläge aus beiden Sprachen zusammen und zeigt sie in der eigenen', async () => {
    await store.create('guest', guest({ name: 'Gast Eins', diet: 'ăn chay' }));
    await store.create('guest', guest({ name: 'Gast Zwei', diet: 'vegetarisch', companions: 1, dietCount: 2 }));
    render(TravelPage);
    const food = section('Essen');
    expect(titles(food)).toEqual(['vegetarisch']);
    expect(within(food).getByText('3 Personen')).toBeTruthy();
    applyLocale('vi');
    await waitFor(() => expect(titles(section('Ăn uống'))).toEqual(['ăn chay']));
  });

  it('zählt eine Angabe nur für eine Person, solange nichts anderes vermerkt ist', async () => {
    await store.create('guest', guest({ name: 'Gast Eins', diet: 'vegetarisch', companions: 3 }));
    render(TravelPage);
    expect(within(section('Essen')).getByText('1 Person')).toBeTruthy();
  });

  it('sagt ohne Angaben, wo sie herkommen', async () => {
    render(TravelPage);
    expect(within(section('Essen')).getByText(/direkt beim Gast ein/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Text kopieren' })).toBeNull();
  });
});
