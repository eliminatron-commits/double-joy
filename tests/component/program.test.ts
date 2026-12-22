import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agendaInput, setWeddingDate } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { agenda } from '../../src/lib/model/agenda';
import { addDays } from '../../src/lib/model/dates';
import { templateEventId } from '../../src/lib/model/ids';
import type { DataOf } from '../../src/lib/model/types';
import { applyProgramTemplate, PROGRAM_TEMPLATE } from '../../src/lib/template/program';
import { currentPage, push, resetNav } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import FestDay from '../../src/screens/overview/FestDay.svelte';
import EventSheet from '../../src/screens/program/EventSheet.svelte';
import ProgramPage from '../../src/screens/program/ProgramPage.svelte';

const WEDDING = '2028-03-04';
let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `program-${n}` });
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'canShare');
  Reflect.deleteProperty(navigator, 'clipboard');
});

function event(data: Partial<DataOf<'event'>>): DataOf<'event'> {
  return { title: 'Punkt', on: { offsetDays: 0 }, place: '', dress: '', note: '', ...data };
}

const at = (time: string, day = WEDDING) => () => new Date(`${day}T${time}:00`);
const sheet = (): HTMLElement => screen.getByRole('dialog');
const leaves = (): HTMLElement[] => within(screen.getByRole('group', { name: 'Festtage' })).getAllByRole('button');
/** Name eines Blatts; sichtbar stehen dort nur Kürzel. */
const named = (leaf: Element): string => leaf.querySelector('.visually-hidden')!.textContent!;
const pressed = (): string[] => leaves().filter((leaf) => leaf.getAttribute('aria-pressed') === 'true').map(named);
const titles = (): (string | null)[] => [...document.querySelectorAll('.event .title')].map((title) => title.textContent);
const input = (label: string): HTMLInputElement => within(sheet()).getByLabelText(label);
const type = (label: string, value: string) => fireEvent.input(input(label), { target: { value } });

async function save(): Promise<void> {
  await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

describe('Festprogramm: leer', () => {
  it('lädt die Vorlage und zeigt danach den Hochzeitstag', async () => {
    await setWeddingDate(WEDDING);
    render(ProgramPage, { now: at('10:00', '2027-06-15') });
    expect(screen.getByRole('heading', { name: 'Noch kein Programm' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Programm teilen' })).toBeNull();

    await fireEvent.click(screen.getByRole('button', { name: 'Vorlage laden' }));
    await waitFor(() => expect(leaves()).toHaveLength(5));
    expect(store.list('event')).toHaveLength(PROGRAM_TEMPLATE.length);
    expect(pressed()).toEqual(['Samstag, 4. März, Hochzeitstag, 16 Programmpunkte']);
    expect(titles()).toHaveLength(16);
    expect(screen.getByRole('heading', { name: 'Samstag, 4. März' })).toBeTruthy();
    expect(screen.getByText(/Mondmonat/)).toBeTruthy();
  });

  it('sagt, wenn die Vorlage nichts mehr anlegt', async () => {
    await applyProgramTemplate();
    for (const { key } of PROGRAM_TEMPLATE) await store.remove(templateEventId(key));
    render(ProgramPage);
    await fireEvent.click(screen.getByRole('button', { name: 'Vorlage laden' }));
    expect(await screen.findByText(/^Nichts Neues angelegt/)).toBeTruthy();
  });

  it('bietet die Vorlage auch neben eigenen Punkten an, nach dem Löschen aber nicht erneut', async () => {
    await store.create('event', event({ title: 'Eigener Punkt', start: '09:00' }));
    render(ProgramPage);
    await fireEvent.click(screen.getByRole('button', { name: 'Vorlage laden' }));
    await waitFor(() => expect(store.list('event').length).toBeGreaterThan(1));
    expect(titles()).toContain('Eigener Punkt');
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
    await store.removeMany(store.list('event').filter((entry) => entry.tpl).map((entry) => entry.id));
    await waitFor(() => expect(titles()).toEqual(['Eigener Punkt']));
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
  });

  it('„Selbst anlegen“ öffnet das Formular', async () => {
    render(ProgramPage);
    await fireEvent.click(screen.getByRole('button', { name: 'Selbst anlegen' }));
    expect(input('Titel').value).toBe('');
  });
});

describe('Festprogramm: Tage und Ablauf', () => {
  it('wechselt mit dem Kalenderblatt den Tag', async () => {
    await setWeddingDate(WEDDING);
    await store.create('event', event({ title: 'Abendessen', on: { offsetDays: -2 }, start: '18:00' }));
    await store.create('event', event({ title: 'Trauung', start: '09:00', place: 'Haus Eins', dress: 'Áo dài' }));
    render(ProgramPage, { now: at('10:00', '2027-06-15') });
    expect(titles()).toEqual(['Trauung']);
    expect(screen.getByText('Haus Eins')).toBeTruthy();
    expect(screen.getByText('Áo dài')).toBeTruthy();
    await fireEvent.click(leaves()[0]!);
    expect(titles()).toEqual(['Abendessen']);
    expect(pressed()).toEqual(['Donnerstag, 2. März, 2 Tage vorher, 1 Programmpunkt']);
  });

  it('öffnet den verlangten Tag und merkt sich den gewählten im Seitenstapel', async () => {
    await setWeddingDate(WEDDING);
    await store.create('event', event({ title: 'Probe', on: { offsetDays: -1 } }));
    await store.create('event', event({ title: 'Trauung' }));
    push('program', { day: addDays(WEDDING, -1) });
    render(ProgramPage, { params: { day: addDays(WEDDING, -1) }, now: at('08:00', '2027-01-01') });
    expect(titles()).toEqual(['Probe']);
    await fireEvent.click(leaves()[1]!);
    expect(titles()).toEqual(['Trauung']);
    await waitFor(() => expect(currentPage()?.params).toEqual({ day: WEDDING }));
    resetNav();
  });

  it('zeigt ohne Hochzeitsdatum Abstände und führt zum Datum', async () => {
    await store.create('event', event({ title: 'Probe', on: { offsetDays: -2 }, start: '10:00' }));
    await store.create('event', event({ title: 'Trauung', start: '09:00' }));
    render(ProgramPage);
    expect(leaves().map(named)).toEqual(['2 Tage vorher, 1 Programmpunkt', 'Hochzeitstag, 1 Programmpunkt']);
    expect(titles()).toEqual(['Trauung']);
    expect(screen.queryByText(/Mondmonat/)).toBeNull();

    await fireEvent.click(screen.getByRole('button', { name: 'Hochzeitsdatum eintragen' }));
    await type('Hochzeitsdatum', WEDDING);
    await save();
    expect(pressed()).toEqual(['Samstag, 4. März, Hochzeitstag, 1 Programmpunkt']);
    expect(screen.queryByRole('button', { name: 'Hochzeitsdatum eintragen' })).toBeNull();
  });

  it('nennt längere freie Zeit', async () => {
    await store.create('event', event({ title: 'Mittag', start: '11:30', end: '13:00' }));
    await store.create('event', event({ title: 'Fotos', start: '15:15', end: '16:45' }));
    await store.create('event', event({ title: 'Empfang', start: '17:30' }));
    render(ProgramPage);
    expect(screen.getAllByText(/frei$/).map((gap) => gap.textContent)).toEqual(['2 Std. 15 Min. frei']);
  });

  it('führt von einem Vorlagenpunkt zum Brauch, solange der Titel aus der Vorlage stammt', async () => {
    await setWeddingDate(WEDDING);
    await applyProgramTemplate();
    render(ProgramPage, { now: at('10:00', '2027-06-15') });
    const link = { name: 'Mehr zum Brauch: Teezeremonie' };
    await fireEvent.click(screen.getByRole('button', link));
    expect(currentPage()).toEqual({ name: 'culture', params: { view: 'customs', custom: 'teaCeremony' } });
    await store.update('event', templateEventId('tea'), { title: 'Pause' });
    await waitFor(() => expect(screen.queryByRole('button', link)).toBeNull());
  });
});

describe('Festprogramm: am Festtag', () => {
  beforeEach(async () => {
    await setWeddingDate(WEDDING);
    await applyProgramTemplate();
  });

  it('zeigt, was läuft und was gleich kommt', async () => {
    render(ProgramPage, { now: at('09:10') });
    expect(screen.getByRole('heading', { name: 'Jetzt: Teezeremonie' })).toBeTruthy();
    expect(screen.getByText('läuft bis 09:45')).toBeTruthy();
    expect(screen.getByText('Gleich: Die Braut wird heimgeführt (rước dâu), in 35 Min.')).toBeTruthy();
    const current = document.querySelector('[aria-current="time"]')!;
    expect(within(current as HTMLElement).getByText('Teezeremonie')).toBeTruthy();
    expect(within(current as HTMLElement).getByText('Jetzt, 09:10')).toBeTruthy();
    expect(screen.getAllByText('geschafft')).toHaveLength(4);
  });

  it('nennt in der Pause den nächsten Punkt und setzt die Linie in die freie Zeit', () => {
    render(ProgramPage, { now: at('13:30') });
    expect(screen.getByRole('heading', { name: 'Als Nächstes: Fotos mit Paar und Familien, in 1 Std. 30 Min.' })).toBeTruthy();
    expect(screen.getByText('Jetzt, 13:30').closest('li')!.textContent).toContain('2 Std. frei');
  });

  it('bleibt außerhalb der Festtage ruhig', () => {
    render(ProgramPage, { now: at('09:10', '2028-02-20') });
    expect(screen.queryByText(/^(Jetzt|Gleich|Als Nächstes)/)).toBeNull();
    expect(screen.queryByText('geschafft')).toBeNull();
  });

  it('bleibt nach Mitternacht beim laufenden Punkt des Vortags', async () => {
    await store.update('event', templateEventId('afterParty'), { end: '02:00' });
    render(ProgramPage, { now: at('01:00', '2028-03-05') });
    expect(screen.getByRole('heading', { name: 'Jetzt: Ausklang' })).toBeTruthy();
    expect(pressed()[0]).toContain('Samstag, 4. März');
    expect(document.querySelector('[aria-current="time"]')?.textContent).toContain('Ausklang');
  });

  it('geht mit der Uhr mit', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: at('09:44')() });
    render(ProgramPage);
    expect(screen.getByRole('heading', { name: 'Jetzt: Teezeremonie' })).toBeTruthy();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(screen.getByRole('heading', { name: /^Jetzt: Die Braut wird heimgeführt/ })).toBeTruthy();
  });
});

describe('Programmpunkt: Formular', () => {
  it('legt einen Punkt am gewählten Abstand an und zeigt dessen Tag', async () => {
    await setWeddingDate(WEDDING);
    await store.create('event', event({ title: 'Trauung', start: '09:00' }));
    render(ProgramPage, { now: at('10:00', '2027-06-15') });
    await fireEvent.click(screen.getByRole('button', { name: 'Programmpunkt hinzufügen' }));
    const button = within(sheet()).getByRole<HTMLButtonElement>('button', { name: 'Speichern' });
    expect(button.disabled).toBe(true);
    await type('Titel', 'Probe im Saal');
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Einen Tag früher' }));
    expect(within(sheet()).getByText('1 Tag vorher')).toBeTruthy();
    expect(within(sheet()).getByText('Freitag, 3. März')).toBeTruthy();
    expect(within(sheet()).queryByLabelText('Ende')).toBeNull();
    await type('Beginn', '10:00');
    await type('Ende', '11:30');
    await type('Ort', 'Saal Eins');
    await type('Kleidung', 'Bequem');
    await save();
    expect(store.list('event').find(({ title }) => title === 'Probe im Saal')).toMatchObject({
      on: { offsetDays: -1 }, start: '10:00', end: '11:30', place: 'Saal Eins', dress: 'Bequem',
    });
    expect(titles()).toEqual(['Probe im Saal']);
  });

  it('behält beim Wechsel zwischen Abstand und Datum den Tag', async () => {
    await setWeddingDate(WEDDING);
    const onclose = vi.fn();
    render(EventSheet, { on: { offsetDays: -2 }, onclose });
    await type('Titel', 'Essen');
    await fireEvent.click(screen.getByRole('radio', { name: 'Festes Datum' }));
    expect(input('Datum').value).toBe('2028-03-02');
    await type('Datum', '2028-03-06');
    await fireEvent.click(screen.getByRole('radio', { name: 'Abstand zur Hochzeit' }));
    expect(screen.getByText('2 Tage nachher')).toBeTruthy();
    await fireEvent.click(screen.getByRole('radio', { name: 'Festes Datum' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect(store.list('event')[0]!.on).toEqual({ date: '2028-03-06' });
  });

  it('verlangt bei festem Datum ein Datum', async () => {
    render(EventSheet, { onclose: () => {} });
    await type('Titel', 'Essen');
    await fireEvent.click(screen.getByRole('radio', { name: 'Festes Datum' }));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Speichern' }).disabled).toBe(true);
  });

  it('erklärt ein Ende nach Mitternacht', async () => {
    render(EventSheet, { onclose: () => {} });
    await type('Beginn', '21:00');
    await type('Ende', '23:30');
    expect(screen.queryByText(/über Mitternacht/)).toBeNull();
    await type('Ende', '01:30');
    expect(screen.getByText(/über Mitternacht und endet am nächsten Tag um 01:30/)).toBeTruthy();
  });

  it('speichert mit „Speichern und weitere“ mehrere Punkte nacheinander', async () => {
    const onclose = vi.fn();
    render(EventSheet, { onclose });
    await type('Titel', 'Einzug');
    await fireEvent.click(screen.getByRole('button', { name: 'Einen Tag später' }));
    await type('Beginn', '18:30');
    await type('Ende', '18:50');
    const more = screen.getByRole('button', { name: 'Speichern und weitere' });
    more.click();
    more.click();
    expect(await screen.findByText('Gespeichert: Einzug')).toBeTruthy();
    expect(store.list('event')).toHaveLength(1);
    expect(input('Titel').value).toBe('');
    expect(input('Beginn').value).toBe('18:50');
    await type('Titel', 'Torte');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern und weitere' }));
    await screen.findByText('Gespeichert: Torte');
    expect(store.list('event').map(({ title, on }) => [title, on])).toEqual(
      expect.arrayContaining([['Einzug', { offsetDays: 1 }], ['Torte', { offsetDays: 1 }]]),
    );
    expect(onclose).not.toHaveBeenCalled();
  });

  it('legt den Folgepunkt nach Mitternacht auf den Tag danach', async () => {
    render(EventSheet, { onclose: vi.fn() });
    await type('Titel', 'Party');
    await type('Beginn', '21:00');
    await type('Ende', '00:30');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern und weitere' }));
    await screen.findByText('Gespeichert: Party');
    await type('Titel', 'Karaoke');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern und weitere' }));
    await screen.findByText('Gespeichert: Karaoke');
    expect(store.list('event').map(({ title, on, start }) => [title, on, start])).toEqual(
      expect.arrayContaining([['Party', { offsetDays: 0 }, '21:00'], ['Karaoke', { offsetDays: 1 }, '00:30']]),
    );
  });

  it('lässt den Vorlagen-Titel leer gespeichert und schlägt Kleidung vor', async () => {
    await applyProgramTemplate();
    const id = templateEventId('tea');
    render(EventSheet, { eventId: id, onclose: () => {} });
    expect(input('Titel').value).toBe('Teezeremonie');
    expect(screen.getByText(/^Das Paar reicht Großeltern/)).toBeTruthy();
    expect(screen.getByText('Vorschlag: Áo dài oder Festkleidung')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Speichern und weitere' })).toBeNull();
    await type('Ort', 'Haus Eins');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.get('event', id)).toMatchObject({ title: '', place: 'Haus Eins', start: '09:05' }));
  });

  it('löscht sofort, und „Rückgängig“ holt den Punkt zurück', async () => {
    const created = await store.create('event', event({ title: 'Karaoke', start: '21:00' }));
    render(ProgramPage);
    await fireEvent.click(screen.getByText('Karaoke'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(toast.current?.actionLabel).toBe('Rückgängig'));
    expect(store.get('event', created.id)).toBeUndefined();
    expect(screen.getByRole('heading', { name: 'Noch kein Programm' })).toBeTruthy();
    toast.current!.action!();
    await waitFor(() => expect(store.get('event', created.id)).toMatchObject({ title: 'Karaoke', start: '21:00' }));
  });
});

describe('Programm teilen', () => {
  async function openShare(): Promise<void> {
    render(ProgramPage, { now: at('10:00', '2027-06-15') });
    await fireEvent.click(screen.getByRole('button', { name: 'Programm teilen' }));
  }

  beforeEach(async () => {
    await store.create('event', event({ title: 'Trauung', start: '09:00', end: '10:00', note: 'Ringe bei Gast Eins' }));
    await store.create('event', event({ title: 'Probe', on: { offsetDays: -1 }, start: '10:00' }));
  });

  it('teilt den gewählten Tag oder alle Tage als Text, ohne Notizen', async () => {
    await setWeddingDate(WEDDING);
    const share = vi.fn(async (_data: ShareData) => {});
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    await openShare();
    await fireEvent.click(screen.getByRole('button', { name: 'Als Text teilen' }));
    expect(share.mock.calls[0]![0]).toEqual({ text: 'Festprogramm\n\nSamstag, 4. März 2028\n09:00–10:00 Trauung' });
    await fireEvent.click(screen.getByRole('radio', { name: 'Alle Tage' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Als Text teilen' }));
    expect(share.mock.calls[1]![0].text).toContain('Freitag, 3. März 2028\n10:00 Probe\n\nSamstag');
  });

  it('kopiert den Text', async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await openShare();
    expect(screen.queryByRole('button', { name: 'Als Text teilen' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Kopieren' }));
    expect(writeText.mock.calls[0]![0]).toContain('09:00–10:00 Trauung');
    expect(await screen.findByRole('button', { name: 'Kopiert' })).toBeTruthy();
  });

  it('gibt eine Kalenderdatei weiter, ohne Notizen', async () => {
    await setWeddingDate(WEDDING);
    const files: File[] = [];
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => void files.push(...data.files!), configurable: true });
    await openShare();
    await fireEvent.click(screen.getByRole('radio', { name: 'Alle Tage' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Als Kalenderdatei teilen' }));
    await waitFor(() => expect(files).toHaveLength(1));
    expect(files[0]!.name).toMatch(/\.ics$/);
    const reader = new FileReader();
    const text = await new Promise<string>((resolve) => {
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(files[0]!);
    });
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(text).toContain('DTSTART;TZID=Asia/Ho_Chi_Minh:20280304T090000');
    expect(text).not.toContain('Ringe');
  });

  it('nennt ohne Hochzeitsdatum den Grund, warum es keine Kalenderdatei gibt', async () => {
    await openShare();
    expect(screen.queryByRole('button', { name: 'Als Kalenderdatei teilen' })).toBeNull();
    expect(screen.getByText(/fehlt noch das Hochzeitsdatum/)).toBeTruthy();
  });
});

describe('Termine', () => {
  beforeEach(async () => {
    await setWeddingDate(WEDDING);
  });

  it('beginnen mit festem Datum und ohne die Felder des Festprogramms', async () => {
    const onclose = vi.fn();
    render(EventSheet, { on: { date: '2027-01-05' }, appointment: true, place: 'Saal Süd', onclose });
    expect(screen.getByRole('dialog', { name: 'Neuer Termin' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Abstand zur Hochzeit' })).toBeNull();
    expect(screen.queryByLabelText('Kleidung')).toBeNull();
    expect(input('Datum').value).toBe('2027-01-05');
    expect(input('Ort').value).toBe('Saal Süd');
    await type('Titel', 'Saal ansehen');
    await type('Beginn', '11:00');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect(store.list('event')[0]).toMatchObject({
      title: 'Saal ansehen', on: { date: '2027-01-05' }, start: '11:00', place: 'Saal Süd', appointment: true,
    });
  });

  it('verlangen ohne vorgegebenen Tag ein Datum', async () => {
    render(EventSheet, { appointment: true, onclose: () => {} });
    await type('Titel', 'Anprobe');
    expect(input('Datum').value).toBe('');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Speichern' }).disabled).toBe(true);
  });

  it('öffnen sich als Termin und bleiben es beim Ändern', async () => {
    const entry = await store.create('event', event({ title: 'Probeessen', on: { date: '2027-01-05' }, appointment: true }));
    const onclose = vi.fn();
    render(EventSheet, { eventId: entry.id, onclose });
    expect(screen.getByRole('dialog', { name: 'Termin bearbeiten' })).toBeTruthy();
    expect(screen.queryByLabelText('Kleidung')).toBeNull();
    await type('Ort', 'Saal Eins');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect(store.get('event', entry.id)).toMatchObject({ place: 'Saal Eins', appointment: true });
  });

  it('behalten bei „Speichern und weitere“ den vorgegebenen Ort und Dienstleister', async () => {
    render(EventSheet, { on: { date: '2027-01-05' }, appointment: true, place: 'Saal Süd', vendorId: 'v1', onclose: () => {} });
    await type('Titel', 'Besichtigung');
    await type('Ort', 'Café Eins');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern und weitere' }));
    await screen.findByText('Gespeichert: Besichtigung');
    expect(input('Ort').value).toBe('Saal Süd');
    await type('Titel', 'Probeessen');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.list('event')).toHaveLength(2));
    expect(store.list('event').map(({ title, place, vendorId }) => [title, place, vendorId])).toEqual([
      ['Besichtigung', 'Café Eins', 'v1'],
      ['Probeessen', 'Saal Süd', 'v1'],
    ]);
  });

  it('bekommen den Dienstleister nur beim Anlegen, nicht beim Ändern', async () => {
    const own = await store.create('event', event({ title: 'Anprobe', on: { date: '2027-01-05' }, appointment: true, vendorId: 'v1' }));
    const loose = await store.create('event', event({ title: 'Probeessen', on: { date: '2027-01-06' }, appointment: true }));
    for (const { id } of [own, loose]) {
      const onclose = vi.fn();
      const view = render(EventSheet, { eventId: id, vendorId: 'v2', onclose });
      await type('Ort', 'Café Eins');
      await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
      await waitFor(() => expect(onclose).toHaveBeenCalled());
      view.unmount();
    }
    expect(store.get('event', own.id)).toMatchObject({ place: 'Café Eins', vendorId: 'v1' });
    expect(store.get('event', loose.id)!.vendorId).toBeUndefined();
  });

  it('mit Abstand aus einem älteren Stand zeigen ihren Tag und speichern ihn wieder fest', async () => {
    const entry = await store.create('event', event({ title: 'Anprobe', on: { offsetDays: -60 }, appointment: true }));
    const onclose = vi.fn();
    render(EventSheet, { eventId: entry.id, onclose });
    expect(input('Datum').value).toBe(addDays(WEDDING, -60));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Speichern' }).disabled).toBe(false);
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect(store.get('event', entry.id)!.on).toEqual({ date: addDays(WEDDING, -60) });
  });

  it('heißen auf Vietnamesisch Lịch hẹn', () => {
    applyLocale('vi');
    render(EventSheet, { appointment: true, onclose: () => {} });
    expect(screen.getByRole('dialog', { name: 'Lịch hẹn mới' })).toBeTruthy();
  });

  it('fehlen im Festprogramm und beim Teilen aller Tage, stehen aber im Kalender', async () => {
    await store.create('event', event({ title: 'Trauung', start: '09:00' }));
    await store.create('event', event({ title: 'Probe', on: { offsetDays: -1 } }));
    await store.create('event', event({ title: 'Saal ansehen', on: { date: '2027-01-05' }, start: '11:00', appointment: true }));
    const share = vi.fn(async (_data: ShareData) => {});
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    render(ProgramPage, { now: at('10:00', '2027-01-05') });
    expect(leaves()).toHaveLength(2);
    expect(titles()).toEqual(['Trauung']);
    await fireEvent.click(screen.getByRole('button', { name: 'Programm teilen' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'Alle Tage' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Als Text teilen' }));
    expect(share.mock.calls[0]![0].text).toContain('Probe');
    expect(share.mock.calls[0]![0].text).not.toContain('Saal ansehen');
    expect(agenda(agendaInput(), '2027-01-05', '2027-01-05').map((entry) => entry.kind)).toEqual(['event']);
  });
});

describe('Festprogramm: Monat in der Tagesleiste', () => {
  it('unterscheidet zwei Tage mit gleicher Zahl', async () => {
    await setWeddingDate(WEDDING);
    await store.create('event', event({ title: 'Ăn hỏi', on: { date: '2028-02-05' } }));
    await store.create('event', event({ title: 'Trauung' }));
    await store.create('event', event({ title: 'Besuch', on: { offsetDays: 1 } }));
    render(ProgramPage, { now: at('10:00', '2027-06-15') });
    const shown = leaves().map((leaf) => [leaf.querySelector('.number')!.textContent, leaf.querySelector('.month')!.textContent]);
    expect(shown).toEqual([['5', 'Feb'], ['4', 'Mär'], ['5', 'Mär']]);
  });
});

describe('Programmpunkt: günstige Stunden', () => {
  const list = 'Günstige Stunden zwischen 5 und 19 Uhr: 05–07, 11–13, 15–17, 17–19 Uhr.';

  beforeEach(async () => {
    await applyProgramTemplate();
  });

  it('nennt sie bei einer Zeremonie und bestätigt einen Beginn darin', async () => {
    await setWeddingDate(WEDDING);
    render(EventSheet, { eventId: templateEventId('vuQuy'), onclose: () => {} });
    expect(screen.getByText(list)).toBeTruthy();
    await type('Beginn', '11:30');
    expect(screen.getByText('Liegt in einer günstigen Stunde (11–13 Uhr).')).toBeTruthy();
    expect(screen.queryByText(list)).toBeNull();
    // Das Ende der Stunde gehört schon zur nächsten.
    await type('Beginn', '13:00');
    expect(screen.getByText(list)).toBeTruthy();
  });

  it('ordnet auch eine frühe oder späte Zeit richtig ein, schlägt aber nur Stunden am Tag vor', async () => {
    // Tag Sửu: günstig sind auch 03–05 und 19–21 Uhr.
    await setWeddingDate('2028-03-05');
    render(EventSheet, { eventId: templateEventId('bridalJourney'), onclose: () => {} });
    const suggestion = 'Günstige Stunden zwischen 5 und 19 Uhr: 05–07, 09–11, 15–17 Uhr.';
    await type('Beginn', '04:00');
    expect(screen.getByText('Liegt in einer günstigen Stunde (03–05 Uhr).')).toBeTruthy();
    await type('Beginn', '19:30');
    expect(screen.getByText('Liegt in einer günstigen Stunde (19–21 Uhr).')).toBeTruthy();
    await type('Beginn', '02:00');
    expect(screen.getByText(suggestion)).toBeTruthy();
  });

  it.each(['ancestors', 'bridalJourney', 'thanhHon'])('nennt sie auch bei %s', async (key) => {
    await setWeddingDate(WEDDING);
    render(EventSheet, { eventId: templateEventId(key), onclose: () => {} });
    expect(screen.getByText(list)).toBeTruthy();
  });

  it('schweigt bei anderen Punkten', async () => {
    await setWeddingDate(WEDDING);
    render(EventSheet, { eventId: templateEventId('tea'), onclose: () => {} });
    expect(screen.queryByText(/günstigen? Stunde/i)).toBeNull();
  });

  it('schweigt, solange der Tag nicht feststeht', () => {
    render(EventSheet, { eventId: templateEventId('vuQuy'), onclose: () => {} });
    expect(screen.queryByText(/günstigen? Stunde/i)).toBeNull();
  });
});

describe('Ort und Dienstleister', () => {
  const vendor = (data: Partial<DataOf<'vendor'>>) =>
    store.create('vendor', { name: 'Saal Süd', phone: '+84 000 0000001', zalo: '0000000001', email: '', address: 'Beispielstraße 1', status: 'booked', notes: '', ...data });
  const links = () => screen.queryAllByRole('link').map((link) => [link.textContent!.trim(), link.getAttribute('href')]);

  it('schlägt Dienstleister und schon benutzte Orte einmal vor, abgesagte nicht', async () => {
    await vendor({});
    await vendor({ name: 'Studio Eins', status: 'cancelled' });
    await store.create('event', event({ place: 'saal sud' }));
    await store.create('event', event({ place: 'Elternhaus der Braut ' }));
    await store.create('event', event({ place: '' }));
    render(EventSheet, { onclose: () => {} });
    const options = [...document.getElementById(input('Ort').getAttribute('list')!)!.querySelectorAll('option')];
    expect(options.map((option) => option.value)).toEqual(['Saal Süd', 'Elternhaus der Braut']);
  });

  it('bietet im Formular Anruf, Zalo und Karte, sobald der Ort einen Dienstleister nennt', async () => {
    await vendor({});
    render(EventSheet, { onclose: () => {} });
    await type('Ort', 'saal sued');
    expect(links()).toEqual([]);
    await type('Ort', 'Saal Sud');
    expect(links().map(([name]) => name)).toEqual(['Anrufen', 'Zalo', 'Karte']);
    expect(links()[0]![1]).toBe('tel:+840000000001');
    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });

  it('zeigt nur vorhandene Angaben und nichts von abgesagten', async () => {
    await vendor({ zalo: '', address: '' });
    await vendor({ name: 'Studio Eins', status: 'cancelled' });
    render(EventSheet, { onclose: () => {} });
    await type('Ort', 'Saal Süd');
    expect(links().map(([name]) => name)).toEqual(['Anrufen']);
    await type('Ort', 'Studio Eins');
    expect(links()).toEqual([]);
  });

  it('steht am Festtag beim laufenden Punkt, in der Pause beim nächsten', async () => {
    await setWeddingDate(WEDDING);
    await vendor({});
    await vendor({ name: 'Studio Eins', phone: '+84 000 0000002', zalo: '', address: '' });
    await store.create('event', event({ title: 'Fotos', start: '09:00', end: '10:00', place: 'Studio Eins' }));
    await store.create('event', event({ title: 'Bankett', start: '18:00', place: 'Saal Süd' }));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: at('09:30')() });
    render(FestDay);
    const block = () => screen.getByTestId('fest-day');
    expect(links()).toEqual([['Anrufen', 'tel:+840000000002']]);
    expect(block().querySelector('.place p')!.textContent).toBe('Studio Eins');
    // Nicht in der Knopfzeile der Zeitachse: Ein Verweis in einem Knopf wäre nicht antippbar.
    expect(screen.getByRole('link', { name: 'Anrufen' }).closest('button')).toBeNull();
    await vi.advanceTimersByTimeAsync(3 * 3_600_000);
    expect(links().map(([name]) => name)).toEqual(['Anrufen', 'Zalo', 'Karte']);
    expect(block().querySelector('.place p')!.textContent).toBe('Saal Süd');
  });
});

it('zeigt das Programm auf Vietnamesisch', async () => {
  await setWeddingDate(WEDDING);
  await applyProgramTemplate();
  applyLocale('vi');
  render(ProgramPage, { now: at('09:10') });
  expect(screen.getByRole('heading', { name: 'Đang diễn ra: Dâng trà ông bà, cha mẹ' })).toBeTruthy();
  expect(screen.getByText('Sắp tới: Rước dâu về nhà trai, còn 35 phút')).toBeTruthy();
});
