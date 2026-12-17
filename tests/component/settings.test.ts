import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assigneeOptions,
  categories,
  categoryName,
  manualRate,
  setManualRate,
  weddingDate,
} from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import * as format from '../../src/lib/i18n/format';
import { t } from '../../src/lib/i18n/index.svelte';
import { profileId } from '../../src/lib/model/ids';
import { MAX_LENGTH } from '../../src/lib/model/types';
import { nav } from '../../src/lib/ui/nav.svelte';
import { categoryOf } from '../../src/lib/model/selectors';
import { MAX_SOURCE_AGE_DAYS, RATE_RANGE } from '../../src/lib/rates/sources';
import { refreshRate } from '../../src/lib/rates/rates.svelte';
import CategoriesPage from '../../src/screens/settings/CategoriesPage.svelte';
import SettingsScreen from '../../src/screens/settings/SettingsScreen.svelte';
import TemplateSection from '../../src/screens/settings/TemplateSection.svelte';

let n = 0;
const utcToday = () => new Date().toISOString().slice(0, 10);
// Die Abfragen von Testing Library fassen Leerraum zusammen, auch geschützte Leerzeichen.
const flat = (text: string) => text.replace(/\s+/g, ' ');
const middle = Math.round((RATE_RANGE.min + RATE_RANGE.max) / 2);
const outside = RATE_RANGE.max + 1;
const rateError = () =>
  t('settings.rate.invalid', { min: format.formatNumber(RATE_RANGE.min), max: format.formatNumber(RATE_RANGE.max) });
/** UTC-Tag vor `days` Tagen, so wie ihn die Kursquelle nennt. */
const utcDaysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const RATE_LABEL = 'Manueller Kurs (VND je 1 EUR)';

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `settings-${n}` });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Eingabe tippen und das Feld verlassen, wie es der Finger tut. */
async function enter(label: string, value: string): Promise<HTMLInputElement> {
  const field = screen.getByLabelText(label) as HTMLInputElement;
  await fireEvent.input(field, { target: { value } });
  await fireEvent.change(field);
  return field;
}

describe('Einstellungen: Profile', () => {
  it('speichert die Namen erst beim Verlassen des Feldes und zeigt sie bei „zuständig“', async () => {
    render(SettingsScreen);
    const field = screen.getByLabelText('Name Profil A') as HTMLInputElement;
    await fireEvent.input(field, { target: { value: 'Gast Eins' } });
    expect(store.get('profile', profileId('a'))).toBeUndefined();
    await fireEvent.change(field);
    await enter('Name Profil B', 'Mẫu Ắng');

    await waitFor(() => expect(store.get('profile', profileId('b'))?.name).toBe('Mẫu Ắng'));
    expect(store.get('profile', profileId('a'))?.name).toBe('Gast Eins');
    expect(assigneeOptions().map((option) => option.label)).toEqual(['Gast Eins', 'Mẫu Ắng', t('common.profiles.both')]);
  });

  it('zeigt bei leerem Namen die Vorgabe als Platzhalter und begrenzt die Länge', () => {
    render(SettingsScreen);
    const field = screen.getByLabelText('Name Profil A') as HTMLInputElement;
    expect(field.placeholder).toBe(t('common.profiles.a'));
    expect(field.maxLength).toBe(MAX_LENGTH.name);
  });

  it('zeigt einen per Abgleich eingetroffenen Namen im Feld, solange nicht getippt wird', async () => {
    render(SettingsScreen);
    const field = screen.getByLabelText('Name Profil A') as HTMLInputElement;
    await store.create('profile', { name: 'Gast Eins' }, profileId('a'));
    await waitFor(() => expect(field.value).toBe('Gast Eins'));
  });

  it('schreibt „Dieses Gerät ist“ nach meta.myProfile', async () => {
    await store.create('profile', { name: 'Gast Eins' }, profileId('a'));
    await store.create('profile', { name: 'Mẫu Ắng' }, profileId('b'));
    render(SettingsScreen);
    const group = screen.getByRole('radiogroup', { name: 'Dieses Gerät ist' });
    await fireEvent.click(within(group).getByRole('radio', { name: 'Mẫu Ắng' }));
    await waitFor(() => expect(store.meta.myProfile).toBe('b'));
    await fireEvent.click(within(group).getByRole('radio', { name: 'Gast Eins' }));
    await waitFor(() => expect(store.meta.myProfile).toBe('a'));
  });
});

describe('Einstellungen: Speicherstatus', () => {
  const withStorage = (storage: unknown) =>
    Object.defineProperty(navigator, 'storage', { value: storage, configurable: true });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'storage');
  });

  it('nennt den zugesicherten Speicher', async () => {
    withStorage({ persisted: () => Promise.resolve(true) });
    render(SettingsScreen);
    expect((await screen.findByTestId('storage-status')).textContent?.trim()).toBe(t('settings.storage.persistent'));
  });

  it('rät zur Sicherung, solange nichts zugesichert ist', async () => {
    withStorage({ persisted: () => Promise.resolve(false) });
    render(SettingsScreen);
    expect((await screen.findByTestId('storage-status')).textContent?.trim()).toBe(t('settings.storage.bestEffort'));
  });

  it('zeigt nichts, wenn das System keine Auskunft gibt', async () => {
    withStorage(undefined);
    render(SettingsScreen);
    await screen.findByTestId('version-line');
    expect(screen.queryByTestId('storage-status')).toBeNull();
  });
});

describe('Einstellungen: Hochzeit', () => {
  it('setzt das Hochzeitsdatum und entfernt es wieder', async () => {
    render(SettingsScreen);
    expect(weddingDate()).toBeUndefined();
    await fireEvent.input(screen.getByLabelText('Hochzeitsdatum'), { target: { value: '2027-05-08' } });
    await waitFor(() => expect(weddingDate()).toBe('2027-05-08'));

    await fireEvent.click(screen.getByRole('button', { name: 'Leeren' }));
    await waitFor(() => expect(weddingDate()).toBeUndefined());
  });
});

describe('Einstellungen: Wechselkurs', () => {
  it('speichert einen gültigen manuellen Kurs als VND je 1 EUR', async () => {
    render(SettingsScreen);
    await enter(RATE_LABEL, String(middle));
    await waitFor(() => expect(manualRate()).toBe(middle));
    expect(screen.queryByText(rateError())).toBeNull();
  });

  it('versteht das Format aus dem Hinweis (Tausenderpunkt) und das Dezimalkomma', async () => {
    render(SettingsScreen);
    await enter(RATE_LABEL, format.formatNumber(middle));
    await waitFor(() => expect(manualRate()).toBe(middle));
    await enter(RATE_LABEL, `${format.formatNumber(middle)},5`);
    await waitFor(() => expect(manualRate()).toBe(middle + 0.5));
    expect(screen.queryByText(rateError())).toBeNull();
  });

  it('lehnt Kurse außerhalb des Bereichs und Unsinn ab, zeigt den Fehler und behält den gespeicherten Kurs', async () => {
    await setManualRate(middle);
    render(SettingsScreen);
    for (const bad of [String(outside), String(RATE_RANGE.min - 1), 'abc', '0']) {
      await enter(RATE_LABEL, bad);
      expect(screen.getByText(rateError())).toBeTruthy();
      expect(manualRate()).toBe(middle);
    }
    // Neue Eingabe nimmt den Fehler zurück.
    await fireEvent.input(screen.getByLabelText(RATE_LABEL), { target: { value: '2' } });
    expect(screen.queryByText(rateError())).toBeNull();
  });

  it('zeigt einen per Abgleich eingetroffenen manuellen Kurs im Feld, solange nicht getippt wird', async () => {
    render(SettingsScreen);
    const field = screen.getByLabelText(RATE_LABEL) as HTMLInputElement;
    expect(field.value).toBe('');
    await setManualRate(middle);
    await waitFor(() => expect(field.value).toBe(format.formatNumber(middle, 2)));
  });

  it('entfernt den manuellen Kurs, wenn das Feld geleert wird', async () => {
    await setManualRate(middle);
    render(SettingsScreen);
    const field = screen.getByLabelText('Manueller Kurs (VND je 1 EUR)') as HTMLInputElement;
    expect(field.value).not.toBe('');
    await enter('Manueller Kurs (VND je 1 EUR)', '');
    await waitFor(() => expect(manualRate()).toBeUndefined());
  });

  it('zeigt den manuellen Kurs, solange kein aktueller Tageskurs da ist', async () => {
    await setManualRate(middle);
    render(SettingsScreen);
    expect(screen.getByText(flat(t('budget.rate.manual', { rate: format.formatRate(middle) })))).toBeTruthy();
  });

  it('zeigt den Tageskurs mit Datum vor dem manuellen Kurs und den Quellenhinweis bei der zweiten Quelle', async () => {
    await setManualRate(middle);
    const daily = middle + 500;
    await store.setMeta('rate', { rate: daily, sourceDate: utcToday(), fetchedAt: Date.now(), source: 'er-api' });
    render(SettingsScreen);
    const line = t('budget.rate.daily', { rate: format.formatRate(daily), date: format.formatDay(utcToday()) });
    expect(screen.getByText(flat(line))).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Rates By Exchange Rate API' });
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('zeigt den manuellen Kurs, wenn der Tageskurs älter als 7 Tage ist', async () => {
    await setManualRate(middle);
    const old = middle + 500;
    await store.setMeta('rate', { rate: old, sourceDate: utcDaysAgo(MAX_SOURCE_AGE_DAYS + 1), fetchedAt: Date.now(), source: 'er-api' });
    render(SettingsScreen);
    expect(screen.getByText(flat(t('budget.rate.manual', { rate: format.formatRate(middle) })))).toBeTruthy();
    expect(screen.queryByText(flat(format.formatRate(old)), { exact: false })).toBeNull();
  });

  it('zeigt einen alten Tageskurs als „älter“, wenn es keinen manuellen Kurs gibt', async () => {
    const old = middle + 500;
    const sourceDate = utcDaysAgo(MAX_SOURCE_AGE_DAYS + 1);
    await store.setMeta('rate', { rate: old, sourceDate, fetchedAt: Date.now(), source: 'er-api' });
    render(SettingsScreen);
    const line = t('budget.rate.stale', { rate: format.formatRate(old), date: format.formatDay(sourceDate) });
    expect(screen.getByText(flat(line))).toBeTruthy();
  });

  it('sagt, wo der Kurs einzutragen ist, wenn es keinen gibt', () => {
    render(SettingsScreen);
    expect(screen.getByText(flat(t('settings.rate.missing')))).toBeTruthy();
    expect(screen.queryByText(flat(t('budget.rate.missing')))).toBeNull();
  });

  const oldRate = () => ({
    rate: middle - 700,
    sourceDate: utcDaysAgo(3),
    fetchedAt: Date.now() - 3 * 86_400_000,
    source: 'er-api',
  });
  const stubQuote = (rate: number) =>
    vi.fn(async () => new Response(JSON.stringify({ base: 'EUR', quote: 'VND', rate, date: utcToday() })));

  it('holt den Kurs über „Kurs jetzt abrufen“, ersetzt den älteren und meldet den Erfolg', async () => {
    await store.setMeta('rate', oldRate());
    const fetchStub = stubQuote(middle);
    vi.stubGlobal('fetch', fetchStub);
    render(SettingsScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Kurs jetzt abrufen' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Kurs aktualisiert'));
    expect(fetchStub).toHaveBeenCalled();
    expect(store.meta.rate?.rate).toBe(middle);
    const line = t('budget.rate.daily', { rate: format.formatRate(middle), date: format.formatDay(utcToday()) });
    expect(screen.getByText(flat(line))).toBeTruthy();
  });

  it('meldet „Abruf nicht möglich“, wenn alle Quellen scheitern, auch bei einem gemerkten älteren Kurs', async () => {
    const before = oldRate();
    await store.setMeta('rate', before);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));
    render(SettingsScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Kurs jetzt abrufen' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Abruf nicht möglich'));
    expect(store.meta.rate).toEqual(before);
  });

  it('meldet „Abruf nicht möglich“ auch ohne gemerkten Kurs', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));
    render(SettingsScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Kurs jetzt abrufen' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Abruf nicht möglich'));
    expect(store.meta.rate).toBeUndefined();
  });

  it('holt trotzdem, wenn gerade ein nicht erzwungener Abruf läuft, der nichts holt', async () => {
    // Heute schon geholt: der laufende normale Abruf kehrt ohne Anfrage zurück.
    await store.setMeta('rate', { rate: middle - 700, sourceDate: utcToday(), fetchedAt: Date.now(), source: 'er-api' });
    const fetchStub = stubQuote(middle);
    vi.stubGlobal('fetch', fetchStub);
    render(SettingsScreen);
    void refreshRate();
    await fireEvent.click(screen.getByRole('button', { name: 'Kurs jetzt abrufen' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Kurs aktualisiert'));
    expect(fetchStub).toHaveBeenCalled();
    expect(store.meta.rate?.rate).toBe(middle);
  });
});

describe('Einstellungen: Kategorien', () => {
  const sheet = () => screen.getByRole('dialog');

  async function save(): Promise<void> {
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  }

  it('legt über „+“ eine neue Kategorie ans Ende an', async () => {
    await store.create('category', { name: 'Saal Süd', order: 1 });
    render(CategoriesPage);
    await fireEvent.click(screen.getByRole('button', { name: 'Kategorie hinzufügen' }));
    const save$ = within(sheet()).getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(save$.disabled).toBe(true);
    await fireEvent.input(within(sheet()).getByLabelText('Name'), { target: { value: 'Mẫu Ắng Blumen' } });
    await save();
    expect(categories().map((category) => category.name)).toEqual(['Saal Süd', 'Mẫu Ắng Blumen']);
    expect(screen.getByText('Mẫu Ắng Blumen')).toBeTruthy();
  });

  it('benennt eine Kategorie um', async () => {
    const category = await store.create('category', { name: 'Saal Süd', order: 1 });
    render(CategoriesPage);
    await fireEvent.click(screen.getByText('Saal Süd'));
    await fireEvent.input(within(sheet()).getByLabelText('Name'), { target: { value: 'Saal Nord' } });
    await save();
    expect(store.get('category', category.id)?.name).toBe('Saal Nord');
  });

  it('schreibt beim Speichern ohne Änderung nichts', async () => {
    const category = await store.create('category', { name: 'Saal Süd', order: 1 });
    render(CategoriesPage);
    await fireEvent.click(screen.getByText('Saal Süd'));
    await save();
    expect(store.get('category', category.id)?.updatedAt).toBe(category.updatedAt);
  });

  it('lässt den Namen einer Vorlagen-Kategorie leer, wenn der Text unverändert bleibt', async () => {
    const category = await store.create('category', { name: '', tpl: 'venue', order: 1 });
    render(CategoriesPage);
    const shown = categoryName(category);
    await fireEvent.click(screen.getByText(shown));
    const field = within(sheet()).getByLabelText('Name') as HTMLInputElement;
    expect(field.value).toBe(shown);
    await save();
    expect(store.get('category', category.id)?.name).toBe('');
    // Unverändert gespeichert schreibt nichts, sonst überschriebe der neue Zeitstempel eine Änderung des Partners.
    expect(store.get('category', category.id)?.updatedAt).toBe(category.updatedAt);

    await fireEvent.click(screen.getByText(shown));
    await fireEvent.input(within(sheet()).getByLabelText('Name'), { target: { value: 'Gast Eins Saal' } });
    await save();
    expect(store.get('category', category.id)?.name).toBe('Gast Eins Saal');
  });

  it('löscht erst nach Rückfrage; Einträge zeigen danach „Ohne Kategorie“', async () => {
    const category = await store.create('category', { name: 'Saal Süd', order: 1 });
    const task = await store.create('task', {
      title: 'Aufgabe',
      assignee: 'both',
      done: false,
      note: '',
      categoryId: category.id,
    });
    expect(categoryName(categoryOf(task.categoryId, categories()))).toBe('Saal Süd');
    render(CategoriesPage);
    await fireEvent.click(screen.getByText('Saal Süd'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(store.get('category', category.id)).toBeTruthy();

    confirm.mockReturnValue(true);
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(categories()).toHaveLength(0);
    expect(store.get('task', task.id)?.categoryId).toBe(category.id);
    expect(categoryName(categoryOf(task.categoryId, categories()))).toBe(t('common.noCategory'));
  });

  it('öffnet die Unterseite über die Zeile in den Einstellungen', async () => {
    render(SettingsScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Kategorien bearbeiten' }));
    expect(nav.stacks[nav.tab].at(-1)?.name).toBe('categories');
  });
});

describe('Einstellungen: Vorlage laden', () => {
  it('sagt beim zweiten Laden, dass nichts Neues angelegt wurde – auch gelöschte Einträge bleiben gelöscht', async () => {
    render(TemplateSection);
    await fireEvent.click(screen.getByRole('button', { name: 'Vorlage laden' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Einträge angelegt\.$/));

    await store.remove(store.list('task')[0]!.id);
    await fireEvent.click(screen.getByRole('button', { name: 'Vorlage laden' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        'Nichts Neues angelegt: Vorhandene und gelöschte Einträge der Vorlage bleiben, wie sie sind.',
      ),
    );
  });
});
