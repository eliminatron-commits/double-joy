import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { papers, papersStand, setWeddingDate, weddingDeadline } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { formatDay } from '../../src/lib/i18n/format';
import { applyLocale, t, tn } from '../../src/lib/i18n/index.svelte';
import { OFFICE_ID, paperEventId, paperId } from '../../src/lib/model/ids';
import type { DataOf } from '../../src/lib/model/types';
import { applyTemplate, declineTemplate } from '../../src/lib/template/apply';
import { PAPERS } from '../../src/lib/template/papers';
import { currentPage, nav, push, resetNav } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import OverviewScreen from '../../src/screens/overview/OverviewScreen.svelte';
import PapersPage from '../../src/screens/papers/PapersPage.svelte';
import SearchPage from '../../src/screens/search/SearchPage.svelte';
import TasksScreen from '../../src/screens/tasks/TasksScreen.svelte';

let n = 0;
const realToday = clock.today;
const DOCUMENTS = PAPERS.filter(({ group }) => group !== 'office');

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `papers-${n}` });
  clock.today = '2027-06-15';
});

afterEach(() => {
  clock.today = realToday;
  applyLocale('de');
  resetNav();
  for (const name of ['share', 'clipboard']) Reflect.deleteProperty(navigator, name);
});

const put = (key: string, steps: string[], extra: Partial<DataOf<'paper'>> = {}) =>
  store.create('paper', { tpl: key, title: '', steps, note: '', ...extra }, paperId(key));
const row = (title: string): HTMLElement =>
  screen.getAllByRole('listitem').find((entry) => entry.querySelector('.title')?.textContent === title)!;
const check = (title: string): HTMLElement => within(row(title)).getAllByRole('button').at(-1)!;
const open = (title: string) => fireEvent.click(within(row(title)).getAllByRole('button')[0]!);
const dialog = (name: string): Promise<HTMLElement> => screen.findByRole('dialog', { name });
const press = (name: string, within_: HTMLElement = document.body) => fireEvent.click(within(within_).getByRole('button', { name }));
const steps = (key: string) => store.get('paper', paperId(key))?.steps;
const undo = () => waitFor(() => expect(toast.current?.action).toBeDefined()).then(() => toast.current!.action!());

describe('Papierkram: die Seite', () => {
  it('zeigt ohne jede Eingabe alle Unterlagen und Schritte mit dem, was verlangt ist (P9-A1)', () => {
    for (const locale of ['de', 'vi'] as const) {
      applyLocale(locale);
      const { unmount } = render(PapersPage);
      for (const { key } of PAPERS) {
        expect(row(t(`papers.items.${key}.title` as 'papers.title')).textContent).toContain(t(`papers.items.${key}.brief` as 'papers.title'));
      }
      expect(screen.getAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent)).toEqual(
        (['forms', 'german', 'vietnamese', 'office'] as const).map((group) => t(`papers.groups.${group}`)),
      );
      unmount();
    }
    expect(store.list('paper')).toEqual([]);
  });

  it('hakt mit jedem Tipp den nächsten Schritt ab, nimmt ihn zurück und zählt im Kopf mit (P9-A2)', async () => {
    const { container } = render(PapersPage);
    const count = () => container.querySelector('.count')!.textContent!.trim();
    expect(count()).toBe(`0 von ${DOCUMENTS.length} Unterlagen bereit`);

    await fireEvent.click(check('Personalausweis'));
    await waitFor(() => expect(steps('idCard')).toEqual(['copied']));
    await waitFor(() => expect(count()).toBe(`1 von ${DOCUMENTS.length} Unterlagen bereit`));
    expect(toast.current?.text).toBe('Erledigt: Kopie machen');
    await undo();
    await waitFor(() => expect(steps('idCard')).toEqual([]));

    for (const step of ['precertified', 'legalised', 'translated'] as const) {
      await fireEvent.click(check('Geburtsurkunde aus Vietnam'));
      await waitFor(() => expect(row('Geburtsurkunde aus Vietnam').textContent).toContain(`Jetzt: ${t(`papers.steps.${step}`)}`));
    }
    await fireEvent.click(check('Geburtsurkunde aus Vietnam'));
    await waitFor(() => expect(row('Geburtsurkunde aus Vietnam').textContent).toContain('Bereit'));
    // Fertig: Der nächste Tipp öffnet den letzten Schritt wieder.
    expect(check('Geburtsurkunde aus Vietnam').getAttribute('aria-label')).toBe('Geburtsurkunde aus Vietnam: wieder öffnen: Übersetzen lassen');
    await fireEvent.click(check('Geburtsurkunde aus Vietnam'));
    await waitFor(() => expect(steps('birthVietnam')).toEqual(['obtained', 'precertified', 'legalised']));
  });

  it('nennt im Kopf, wo ihr steht (P9-A3)', async () => {
    const { container } = render(PapersPage);
    const title = () => container.querySelector('.type-display.title')!.textContent;
    expect(title()).toBe('Fangt mit Vietnam an');
    await put('idCard', ['copied']);
    await waitFor(() => expect(title()).toBe(`Noch ${DOCUMENTS.length - 1} Unterlagen`));
    for (const { key, steps: all } of DOCUMENTS.slice(0, -1)) if (key !== 'idCard') await put(key, [...all]);
    await waitFor(() => expect(title()).toBe(tn('papers.stage.collect.title', 1, { n: '1' })));
    const last = DOCUMENTS.at(-1)!;
    await put(last.key, [...last.steps]);
    await waitFor(() => expect(title()).toBe('Alles beisammen'));
    await put('handIn', ['handedIn']);
    await waitFor(() => expect(title()).toBe('Abgegeben'));
    await put('ceremony', ['married']);
    await waitFor(() => expect(title()).toBe('Verheiratet'));
  });
});

describe('Papierkram: das Formular', () => {
  it('schaltet einzelne Schritte und behält die Notiz', async () => {
    render(PapersPage);
    await open('Ledigkeitsbescheinigung');
    const form = await dialog('Ledigkeitsbescheinigung');
    // Der Name in der anderen Sprache: So heißt sie beim Volkskomitee.
    expect(within(form).getByText('Giấy xác nhận tình trạng hôn nhân').getAttribute('lang')).toBe('vi');
    await press('Ledigkeitsbescheinigung: abhaken: Übersetzen lassen', form);
    await waitFor(() => expect(steps('single')).toEqual(['translated']));
    const note = within(form).getByLabelText('Notiz');
    await fireEvent.input(note, { target: { value: 'Zwei Provinzen' } });
    await press('Fertig', form);
    await waitFor(() => expect(store.get('paper', paperId('single'))).toMatchObject({ steps: ['translated'], note: 'Zwei Provinzen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('was ihr nicht braucht, zählt nicht mehr mit und ist zurückholbar (P9-A2)', async () => {
    const { container } = render(PapersPage);
    await open('Aufenthaltstitel');
    await press('Brauchen wir nicht');
    await waitFor(() => expect(papersStand().total).toBe(DOCUMENTS.length - 1));
    expect(row('Aufenthaltstitel')).toBeUndefined();
    await undo();
    await waitFor(() => expect(papersStand().total).toBe(DOCUMENTS.length));

    await open('Aufenthaltstitel');
    await press('Brauchen wir nicht');
    await press('1 nicht nötige anzeigen');
    await press('Doch nötig: Aufenthaltstitel');
    await waitFor(() => expect(container.querySelector('.count')!.textContent).toContain(`von ${DOCUMENTS.length}`));
    expect(check('Aufenthaltstitel').getAttribute('aria-label')).toContain('abhaken');
  });

  it('die Schritte beim Standesamt lassen sich nicht weglassen', async () => {
    render(PapersPage);
    await open('Trauung');
    expect(within(await dialog('Trauung')).queryByRole('button', { name: 'Brauchen wir nicht' })).toBeNull();
  });

  it('eigene Unterlagen lassen sich ergänzen, umbenennen und löschen (P9-A2)', async () => {
    render(PapersPage);
    await press('Unterlage ergänzen');
    const form = await dialog('Neue Unterlage');
    expect((within(form).getByRole('button', { name: 'Speichern' }) as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.input(within(form).getByLabelText('Was wird verlangt?'), { target: { value: ' Meldebescheinigung ' } });
    await press('Speichern', form);
    await waitFor(() => expect(row('Meldebescheinigung').textContent).toContain('Noch offen'));
    expect(papersStand().total).toBe(DOCUMENTS.length + 1);

    await open('Meldebescheinigung');
    const title = within(await dialog('Meldebescheinigung')).getByLabelText('Was wird verlangt?');
    await fireEvent.input(title, { target: { value: 'Erweiterte Meldebescheinigung' } });
    await press('Fertig');
    await waitFor(() => expect(row('Erweiterte Meldebescheinigung')).toBeDefined());

    await open('Erweiterte Meldebescheinigung');
    await press('Löschen');
    await waitFor(() => expect(papersStand().total).toBe(DOCUMENTS.length));
    await undo();
    await waitFor(() => expect(papersStand().total).toBe(DOCUMENTS.length + 1));
  });

  it('merkt sich das Standesamt und nimmt es als Ort des Termins (P9-A5)', async () => {
    render(PapersPage);
    await open('Euer Standesamt');
    const form = await dialog('Euer Standesamt');
    await fireEvent.input(within(form).getByLabelText('Name des Standesamts'), { target: { value: 'Standesamt Musterstadt' } });
    await fireEvent.input(within(form).getByLabelText('Anschrift, Telefon, Aktenzeichen'), { target: { value: 'Musterstraße 1\nZimmer 2' } });
    await press('Speichern', form);
    await waitFor(() => expect(row('Standesamt Musterstadt').textContent).toContain('Musterstraße 1'));

    await open('Trauung');
    await press('Termin eintragen');
    const event = await dialog(t('program.appointment.newTitle'));
    await fireEvent.input(within(event).getByLabelText(t('common.date')), { target: { value: '2027-11-05' } });
    await press('Speichern', event);
    await waitFor(() => expect(store.get('event', paperEventId('ceremony'))).toMatchObject({
      appointment: true, tpl: 'ceremony', title: '', on: { date: '2027-11-05' }, place: 'Standesamt Musterstadt',
    }));
    expect(store.list('event')).toHaveLength(1);
    await waitFor(() => expect(row('Trauung').textContent).toContain(formatDay('2027-11-05')));
  });

  it('leere Angaben zum Standesamt hinterlassen nichts', async () => {
    await store.create('paper', { title: 'Standesamt Musterstadt', steps: [], note: '' }, OFFICE_ID);
    render(PapersPage);
    await open('Standesamt Musterstadt');
    await fireEvent.input(within(await dialog('Euer Standesamt')).getByLabelText('Name des Standesamts'), { target: { value: ' ' } });
    await press('Speichern');
    await waitFor(() => expect(store.get('paper', OFFICE_ID)).toBeUndefined());
    expect(row('Euer Standesamt')).toBeDefined();
  });

  it('teilt und kopiert die Anleitung für die Familie auf Vietnamesisch', async () => {
    const share = vi.fn(async (_data: ShareData) => {});
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(PapersPage);
    await open('Geburtsurkunde aus Vietnam');
    await press('Auf Vietnamesisch teilen');
    await press('Auf Vietnamesisch kopieren');
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const [text] = writeText.mock.calls[0]!;
    expect(text).toContain('Giấy khai sinh');
    expect(share.mock.calls[0]![0]).toEqual({ text });
    expect(document.documentElement.lang).toBe('de');
  });
});

describe('Papierkram: die Frist (P9-A4)', () => {
  it('fragt nach dem Haken gleich nach dem Datum und rechnet die Frist aus', async () => {
    const { container } = render(PapersPage);
    await fireEvent.click(check('Befreiung vom Ehefähigkeitszeugnis'));
    const form = await screen.findByRole('dialog', { name: 'Befreiung vom Ehefähigkeitszeugnis' });
    await fireEvent.input(within(form).getByLabelText('Datum der Befreiung'), { target: { value: '2027-06-10' } });
    await waitFor(() => expect(weddingDeadline()).toEqual({ until: '2027-12-10' }));
    await press('Fertig', form);
    expect(container.querySelector('.deadline')!.textContent).toContain(formatDay('2027-12-10', 'long'));
    expect(container.querySelector('.deadline.problem')).toBeNull();
    expect(row('Befreiung vom Ehefähigkeitszeugnis').textContent).toContain(`gilt bis ${formatDay('2027-12-10')}`);
  });

  it('wer nur das Datum einträgt, hat das Schreiben: Der Haken kommt mit', async () => {
    render(PapersPage);
    await open('Mitteilung, dass ihr heiraten könnt');
    await fireEvent.input(screen.getByLabelText('Datum der Mitteilung'), { target: { value: '2027-06-10' } });
    await waitFor(() => expect(store.get('paper', paperId('clearance'))).toMatchObject({ day: '2027-06-10', steps: ['cleared'] }));
  });

  it('ein Trautermin danach steht auf der Seite und auf der Startseite als Problem', async () => {
    await setWeddingDate('2028-03-04');
    await put('exemption', ['granted'], { day: '2027-06-10' });
    const event = { title: '', tpl: 'ceremony', on: { date: '2027-12-11' }, place: '', dress: '', note: '', appointment: true };
    await store.create('event', event, paperEventId('ceremony'));
    const page = render(PapersPage);
    expect(page.container.querySelector('.deadline.problem')!.textContent).toContain(formatDay('2027-12-11'));
    page.unmount();

    render(OverviewScreen);
    const [start] = t('overview.focus.deadline.late').split('{');
    await fireEvent.click(screen.getAllByRole('button').find((button) => button.textContent!.includes(start!))!);
    expect(currentPage()).toMatchObject({ name: 'papers' });
  });
});

describe('Papierkram: Wege dorthin (P9-A7)', () => {
  it('die Karte steht auf „Aufgaben“ und auf der Startseite und nennt den Stand', async () => {
    await put('idCard', ['copied']);
    for (const page of [TasksScreen, OverviewScreen]) {
      const { container, unmount } = render(page);
      const card = [...container.querySelectorAll('button')].find((button) => button.querySelector('.stage'))!;
      expect(card.textContent).toContain(`Noch ${DOCUMENTS.length - 1} Unterlagen`);
      await fireEvent.click(card);
      expect(currentPage()).toMatchObject({ name: 'papers' });
      unmount();
      resetNav();
    }
  });

  it('auch ohne jede Aufgabe und ohne Angebot der Vorlage steht die Karte auf „Aufgaben“', async () => {
    await declineTemplate();
    const { container } = render(TasksScreen);
    expect(container.querySelector('button .stage')?.textContent).toBe('Fangt mit Vietnam an');
  });

  it('die Aufgabe der Vorlage zeigt den Stand und ist mit der letzten Unterlage erledigt', async () => {
    await setWeddingDate('2028-03-04');
    await applyTemplate();
    render(TasksScreen);
    const title = t('template.tasks.marriagePaperwork');
    // Solange nichts begonnen ist, sagt die Aufgabe nichts dazu.
    expect(row(title).textContent).not.toContain('Unterlagen bereit');
    await put('idCard', ['copied']);
    await waitFor(() => expect(row(title).textContent).toContain(`1 von ${DOCUMENTS.length} Unterlagen bereit`));
    await put('handIn', ['handedIn']);
    await waitFor(() => expect(row(title)).toBeUndefined());
  });

  it('die Suche findet jede Unterlage und öffnet sie', async () => {
    for (const { key } of PAPERS) {
      const { unmount } = render(SearchPage);
      const title = t(`papers.items.${key}.title` as 'papers.title');
      await fireEvent.input(screen.getByRole('searchbox'), { target: { value: title } });
      await waitFor(() => expect(row(title)).toBeDefined());
      await fireEvent.click(within(row(title)).getByRole('button'));
      expect(currentPage()).toMatchObject({ name: 'papers', params: { paper: paperId(key) } });
      unmount();
      resetNav();
    }
  });

  it('ein Treffer öffnet das Formular einmal; beim Zurückkehren steht die Seite da', async () => {
    push('papers', { paper: paperId('single') });
    const { unmount } = render(PapersPage, { params: currentPage()!.params });
    await press('Fertig', await dialog('Ledigkeitsbescheinigung'));
    unmount();
    render(PapersPage, { params: currentPage()!.params });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(nav.tab).toBe('overview');
    expect(papers().every(({ done }) => done.length === 0)).toBe(true);
  });
});
