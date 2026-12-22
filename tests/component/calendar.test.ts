import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { setWeddingDate, updateWedding, weddingDate } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { formatDay, formatMonth } from '../../src/lib/i18n/format';
import { applyLocale, t, tn } from '../../src/lib/i18n/index.svelte';
import { nextGoodDays } from '../../src/lib/lunar/day-check';
import { formatLunar } from '../../src/lib/lunar/format';
import { addDays, dayToLocalDate } from '../../src/lib/model/dates';
import type { DataOf, Day } from '../../src/lib/model/types';
import { currentPage, push, resetNav } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import CalendarPage from '../../src/screens/calendar/CalendarPage.svelte';

let n = 0;
const realToday = clock.today;
const TODAY = '2027-06-15';
// 2028-03-04: Tư Mệnh, 9. Mondtag, günstig. 2028-03-02: Tam Nương und hắc đạo, eher meiden.
const WEDDING = '2028-03-04';

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `calendar-${n}` });
  clock.today = TODAY;
});

afterEach(() => {
  clock.today = realToday;
  vi.unstubAllGlobals();
});

const task = (data: Partial<DataOf<'task'>>): DataOf<'task'> => ({ title: 'Aufgabe Eins', done: false, note: '', ...data });

/** Die Zelle eines Tages; ihr Name beginnt mit dem vollen Datum. */
const cell = (day: Day): HTMLElement =>
  screen.getByRole('button', { name: (name) => name.startsWith(`${formatDay(day, 'full')}, ${formatLunar(day)}`) });
const month = (name: string) => screen.getByRole('heading', { level: 2, name: formatMonth(name) });
const panel = () => within(screen.getByTestId('day-panel'));
const button = (name: string) => screen.getByRole('button', { name });

describe('Kalender: Monatsblatt', () => {
  it('öffnet mit heute, `params.day` wählt einen anderen Tag vor', () => {
    const first = render(CalendarPage);
    expect(month('2027-06')).toBeTruthy();
    expect(cell(TODAY).getAttribute('aria-pressed')).toBe('true');
    expect(cell(TODAY).getAttribute('aria-current')).toBe('date');
    first.unmount();

    render(CalendarPage, { params: { day: WEDDING } });
    expect(month('2028-03')).toBeTruthy();
    expect(cell(WEDDING).getAttribute('aria-pressed')).toBe('true');
    expect(panel().getByText(formatDay(WEDDING, 'full'))).toBeTruthy();
    expect(panel().getByText(formatLunar(WEDDING))).toBeTruthy();
  });

  it('blättert mit den Knöpfen und springt zu heute und zur Hochzeit', async () => {
    await setWeddingDate(WEDDING);
    render(CalendarPage);
    await fireEvent.click(button(t('calendar.next')));
    expect(month('2027-07')).toBeTruthy();
    expect(cell('2027-07-01').getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(button(t('calendar.previous')));
    await fireEvent.click(button(t('calendar.previous')));
    expect(month('2027-05')).toBeTruthy();
    await fireEvent.click(button(t('calendar.wedding')));
    expect(cell(WEDDING).getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(button(t('calendar.today')));
    expect(cell(TODAY).getAttribute('aria-pressed')).toBe('true');
  });

  it('blättert beim Wischen, aber weder vom linken Rand noch beim Scrollen', async () => {
    render(CalendarPage);
    const swipe = async (from: [number, number], to: [number, number]) => {
      const target = cell(TODAY);
      await fireEvent.touchStart(target, { touches: [{ clientX: from[0], clientY: from[1] }] });
      await fireEvent.touchEnd(target, { changedTouches: [{ clientX: to[0], clientY: to[1] }] });
    };
    await swipe([200, 300], [180, 100]);
    await swipe([10, 300], [40, 300]);
    expect(month('2027-06')).toBeTruthy();
    await swipe([300, 300], [180, 310]);
    expect(month('2027-07')).toBeTruthy();
  });

  it('ein Tipp auf einen Nachbartag wechselt in dessen Monat', async () => {
    render(CalendarPage);
    await fireEvent.click(cell('2027-07-02'));
    expect(month('2027-07')).toBeTruthy();
    expect(cell('2027-07-02').getAttribute('aria-pressed')).toBe('true');
  });

  it('nennt in der Zelle die Zahl der Einträge und zeigt sie zum gewählten Tag', async () => {
    await setWeddingDate(WEDDING);
    await store.create('task', task({ due: { offsetDays: -1 } }));
    await store.create('task', task({ title: 'Aufgabe Zwei', due: { date: '2028-03-03' }, done: true }));
    render(CalendarPage, { params: { day: '2028-03-05' } });
    expect(screen.getByText(t('calendar.nothing'))).toBeTruthy();
    expect(cell('2028-03-03').textContent).toContain(tn('calendar.entries', 2));
    expect(cell(WEDDING).textContent).toContain(t('calendar.kinds.wedding'));
    await fireEvent.click(cell('2028-03-03'));
    expect(screen.getByText('Aufgabe Eins')).toBeTruthy();
    expect(screen.getByText('Aufgabe Zwei')).toBeTruthy();
    expect(screen.queryByText(t('calendar.nothing'))).toBeNull();
  });

  it('legt mit „Speichern und weitere“ jede Aufgabe an den gewählten Tag', async () => {
    render(CalendarPage, { params: { day: WEDDING } });
    await fireEvent.click(button(t('calendar.addTask')));
    for (const title of ['Eins', 'Zwei']) {
      await fireEvent.input(screen.getByLabelText('Titel'), { target: { value: title } });
      await fireEvent.click(screen.getByRole('button', { name: 'Speichern und weitere' }));
      await screen.findByText(`Gespeichert: ${title}`);
    }
    expect(store.list('task').map(({ due }) => due)).toEqual([{ date: WEDDING }, { date: WEDDING }]);
  });

  it('führt von einem Programmpunkt zu dessen Tag und merkt sich den eigenen', async () => {
    await setWeddingDate(WEDDING);
    const eve = addDays(WEDDING, -1);
    await store.create('event', { title: 'Probe', on: { offsetDays: -1 }, place: '', dress: '', note: '' });
    push('calendar');
    render(CalendarPage, { params: { day: WEDDING } });
    await fireEvent.click(cell(eve));
    await waitFor(() => expect(currentPage()?.params).toEqual({ day: eve }));
    await fireEvent.click(screen.getByRole('button', { name: /^Probe/ }));
    expect(currentPage()).toMatchObject({ name: 'program', params: { day: eve } });
    resetNav();
  });

  it('legt neben Aufgaben auch einen Termin am gewählten Tag an', async () => {
    render(CalendarPage, { params: { day: WEDDING } });
    await fireEvent.click(button(t('calendar.addAppointment')));
    const dialog = within(screen.getByRole('dialog'));
    await fireEvent.input(dialog.getByLabelText(t('common.title')), { target: { value: 'Besichtigung' } });
    await fireEvent.click(dialog.getByRole('button', { name: t('common.save') }));
    await waitFor(() => expect(store.list('event')).toHaveLength(1));
    expect(store.list('event')[0]).toMatchObject({ title: 'Besichtigung', appointment: true, on: { date: WEDDING } });
  });

  it('öffnet einen Termin direkt im Formular statt im Festprogramm', async () => {
    await store.create('event', {
      title: 'Probeessen', on: { date: WEDDING }, place: '', dress: '', note: '', appointment: true,
    });
    push('calendar');
    render(CalendarPage, { params: { day: WEDDING } });
    await fireEvent.click(screen.getByRole('button', { name: /^Probeessen/ }));
    const dialog = within(screen.getByRole('dialog'));
    expect((dialog.getByLabelText(t('common.title')) as HTMLInputElement).value).toBe('Probeessen');
    expect(currentPage()?.name).toBe('calendar');
    resetNav();
  });

  it('gibt nur Aufgaben eine Haken-Spalte, damit die Pfeile übrig bleibender Zeilen bündig stehen', async () => {
    await store.create('task', task({ due: { date: WEDDING } }));
    await store.create('event', { title: 'Probe', on: { date: WEDDING }, place: '', dress: '', note: '' });
    render(CalendarPage, { params: { day: WEDDING } });
    const row = (title: string) => screen.getByText(title).closest('li')!;
    expect(row('Aufgabe Eins').querySelector('.action')).not.toBeNull();
    // Eine leere Hülle zöge mit ihrem negativen Außenabstand die ganze Zeile nach rechts.
    expect(row('Probe').querySelector('.action')).toBeNull();
  });

  it('nennt an Neujahr Tết statt 1/1', async () => {
    // Mit gesetztem Datum gibt es die Übernahme nur an günstigen Tagen.
    await setWeddingDate(WEDDING);
    render(CalendarPage, { params: { day: '2028-01-26' } });
    expect(cell('2028-01-26').querySelector('.lunar')!.textContent!.trim()).toBe(t('lunar.label.tet'));
    expect(panel().getByText(t('lunar.explain.tet'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('calendar.adopt.action') })).toBeNull();
    // Andere Monatserste bleiben Zahlen.
    await fireEvent.click(button(t('calendar.next')));
    expect(cell('2028-02-25').querySelector('.lunar')!.textContent!.trim()).toBe('1/2');
  });

  it('zeigt alles in der Sprache des Geräts', () => {
    applyLocale('vi');
    render(CalendarPage, { params: { day: WEDDING } });
    expect(month('2028-03')).toBeTruthy();
    expect(panel().getByText('mùng 9 tháng 2 năm Mậu Thân')).toBeTruthy();
    expect(panel().getByText('Ngày đẹp')).toBeTruthy();
  });
});

describe('Kalender: Tagesprüfung', () => {
  it('begründet einen guten und einen zu meidenden Tag', async () => {
    render(CalendarPage, { params: { day: WEDDING } });
    expect(panel().getByText(t('lunar.rating.good'))).toBeTruthy();
    expect(panel().getByText(t('calendar.star', { star: t('lunar.star.tuMenh') }))).toBeTruthy();
    expect(panel().queryByText(t('lunar.label.tamNuong'))).toBeNull();
    expect(panel().getByText(t('calendar.tradition'))).toBeTruthy();

    await fireEvent.click(cell('2028-03-02'));
    expect(panel().getByText(t('lunar.rating.avoid'))).toBeTruthy();
    expect(panel().getByText(t('calendar.starBad'))).toBeTruthy();
    expect(panel().getByText(t('lunar.label.tamNuong'))).toBeTruthy();
    expect(panel().queryByText(t('lunar.label.nguyetKy'))).toBeNull();
  });

  it('nennt die sechs günstigen Doppelstunden', () => {
    render(CalendarPage, { params: { day: WEDDING } });
    expect(panel().getAllByText(/^\d\d:00–\d\d:00$/)).toHaveLength(6);
  });

  it('fragt nach den Geburtstagen und prüft dann das Gegenzeichen', async () => {
    // 10. März 2028: günstig für alle, aber gegen das Zeichen von 1996 (Ratte).
    render(CalendarPage, { params: { day: '2028-03-10' } });
    expect(panel().getByText(t('lunar.rating.good'))).toBeTruthy();
    await fireEvent.click(button(t('calendar.birthsAdd')));
    expect(screen.getByRole('dialog', { name: t('settings.wedding.title') })).toBeTruthy();

    await updateWedding({ birthA: '1996-06-01', birthB: '1995-06-01' });
    await waitFor(() => expect(panel().getByText(t('lunar.rating.avoid'))).toBeTruthy());
    expect(panel().getByText(t('calendar.clashBride'))).toBeTruthy();
    expect(panel().queryByText(t('calendar.clashGroom'))).toBeNull();
    expect(panel().queryByText(t('calendar.birthsAdd'))).toBeNull();
  });

  it('prüft das Hochzeitsdatum, sobald eines gesetzt ist', async () => {
    render(CalendarPage);
    expect(screen.queryByTestId('wedding-check')).toBeNull();
    await setWeddingDate('2028-03-02');
    await waitFor(() => expect(screen.getByTestId('wedding-check')).toBeTruthy());
    const card = within(screen.getByTestId('wedding-check'));
    expect(card.getByText(formatDay('2028-03-02', 'full'))).toBeTruthy();
    expect(card.getByText(t('lunar.rating.avoid'))).toBeTruthy();
    // Am Tag selbst steht die Prüfung nur einmal.
    await fireEvent.click(button(t('calendar.wedding')));
    expect(screen.queryByTestId('wedding-check')).toBeNull();
    expect(panel().getByText(t('calendar.yourDay'))).toBeTruthy();
  });
});

describe('Kalender: Vorbehalte zur Zeit im Jahr und zum Alter', () => {
  it('nennt den 7. Mondmonat als Grund', () => {
    render(CalendarPage, { params: { day: '2027-08-10' } });
    expect(panel().getByText(t('lunar.label.month7'))).toBeTruthy();
    expect(panel().getByText(t('lunar.explain.month7'))).toBeTruthy();
    expect(panel().queryByText(t('lunar.rating.good'))).toBeNull();
  });

  it('prüft Kim Lâu nur beim Hochzeitstag und vor dem Übernehmen', async () => {
    // Braut 1996: im Mondjahr 2028 nach vietnamesischer Zählung 33, also Kim Lâu.
    await updateWedding({ birthA: '1996-06-01' });
    const affected = t('lunar.kimLau.affected', { year: 2028, n: 33 });
    render(CalendarPage, { params: { day: WEDDING } });
    expect(panel().queryByText(affected)).toBeNull();

    await fireEvent.click(button(t('calendar.adopt.action')));
    const dialog = within(screen.getByRole('dialog', { name: t('calendar.adopt.title') }));
    expect(dialog.getByText(affected)).toBeTruthy();
    await fireEvent.click(dialog.getByRole('button', { name: t('calendar.adopt.primary') }));
    await waitFor(() => expect(panel().getByText(affected)).toBeTruthy());

    await fireEvent.click(cell('2028-03-05'));
    expect(panel().queryByText(affected)).toBeNull();
    expect(within(screen.getByTestId('wedding-check')).getByText(affected)).toBeTruthy();
  });

  it('sagt auch, wenn die Braut nicht im Kim-Lâu-Alter ist', async () => {
    await updateWedding({ birthA: '1998-06-01' });
    await setWeddingDate(WEDDING);
    render(CalendarPage, { params: { day: WEDDING } });
    expect(panel().getByText(t('lunar.kimLau.free', { n: 31 }))).toBeTruthy();
  });

  it('nennt beim Gegenzeichen auf Vietnamesisch die Zweige statt der Tiere', async () => {
    // 10. März 2028 steht gegen die Ratte (Tý) von 1996.
    await updateWedding({ birthA: '1996-06-01' });
    applyLocale('vi');
    render(CalendarPage, { params: { day: '2028-03-10' } });
    expect(panel().getByText(t('calendar.clashText', { day: t('lunar.chi.horse'), birth: t('lunar.chi.rat') }))).toBeTruthy();
  });
});

describe('Kalender: gute Tage finden', () => {
  const open = () => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${t('calendar.find.title')}`) }));
  const sheet = () => within(screen.getByRole('dialog', { name: t('calendar.find.title') }));

  it('listet gute Tage ab heute, auf Wunsch nur am Wochenende, und springt hin', async () => {
    render(CalendarPage);
    await open();
    const shown = () => sheet().getAllByRole('listitem').map((row) => row.querySelector('.title')?.textContent);
    expect(shown()).toEqual(nextGoodDays(TODAY, shown().length).map(({ day }) => formatDay(day, 'full')));

    await fireEvent.click(sheet().getByRole('switch', { name: t('calendar.find.weekend') }));
    const weekend = nextGoodDays(TODAY, shown().length, {}, { weekendOnly: true }).map(({ day }) => day);
    expect(weekend.every((day) => [0, 6].includes(dayToLocalDate(day).getDay()))).toBe(true);
    expect(shown()).toEqual(weekend.map((day) => formatDay(day, 'full')));

    const target = weekend[3]!;
    await fireEvent.click(sheet().getByText(formatDay(target, 'full')));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: t('calendar.find.title') })).toBeNull());
    expect(cell(target).getAttribute('aria-pressed')).toBe('true');
  });

  it('übernimmt einen guten Tag erst nach der Rückfrage und macht es rückgängig', async () => {
    await setWeddingDate('2028-03-02');
    await store.create('task', task({ due: { offsetDays: -30 } }));
    await store.create('task', task({ title: 'Aufgabe Zwei', due: { date: '2027-07-01' } }));
    render(CalendarPage, { params: { day: WEDDING } });
    await fireEvent.click(button(t('calendar.adopt.action')));
    const dialog = within(screen.getByRole('dialog', { name: t('calendar.adopt.title') }));
    expect(dialog.getByText(t('calendar.adopt.before', { date: formatDay('2028-03-02', 'full') }))).toBeTruthy();
    // Nur die Aufgabe mit Abstand zur Hochzeit verschiebt sich.
    expect(dialog.getByText(tn('calendar.adopt.moves', 1))).toBeTruthy();
    expect(weddingDate()).toBe('2028-03-02');

    await fireEvent.click(dialog.getByRole('button', { name: t('calendar.adopt.primary') }));
    await waitFor(() => expect(weddingDate()).toBe(WEDDING));
    await waitFor(() => expect(toast.current?.text).toBe(t('calendar.adopt.done')));
    toast.current!.action!();
    await waitFor(() => expect(weddingDate()).toBe('2028-03-02'));
    expect(toast.current).toBeUndefined();
  });

  it('übernimmt ohne Hochzeitsdatum auch einen Tag mit Vorbehalt, aber keinen vergangenen', async () => {
    const first = render(CalendarPage, { params: { day: addDays(TODAY, -1) } });
    expect(screen.queryByRole('button', { name: t('calendar.adopt.action') })).toBeNull();
    first.unmount();

    // 5. März 2028: künftig, aber hắc đạo.
    render(CalendarPage, { params: { day: '2028-03-05' } });
    expect(panel().getByText(t('lunar.rating.mixed'))).toBeTruthy();
    await fireEvent.click(button(t('calendar.adopt.action')));
    const dialog = within(screen.getByRole('dialog', { name: t('calendar.adopt.title') }));
    await fireEvent.click(dialog.getByRole('button', { name: t('calendar.adopt.primary') }));
    await waitFor(() => expect(weddingDate()).toBe('2028-03-05'));
  });

  it('bietet mit Hochzeitsdatum nur günstige künftige Tage zur Übernahme an', async () => {
    const past = nextGoodDays('2027-05-01', 1)[0]!.day;
    render(CalendarPage, { params: { day: past } });
    expect(panel().getByText(t('lunar.rating.good'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('calendar.adopt.action') })).toBeNull();
    // 5. März 2028: künftig, aber hắc đạo.
    await setWeddingDate('2028-03-02');
    await fireEvent.click(await screen.findByRole('button', { name: t('calendar.wedding') }));
    await fireEvent.click(cell('2028-03-05'));
    expect(panel().getByText(t('lunar.rating.mixed'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('calendar.adopt.action') })).toBeNull();
    await fireEvent.click(cell(WEDDING));
    expect(button(t('calendar.adopt.action'))).toBeTruthy();
  });
});

describe('Kalender: in den iPhone-Kalender', () => {
  it('teilt den Hochzeitstag, Programmpunkte, offene Aufgaben und offene Zahlungen als Kalenderdatei', async () => {
    const shared: File[] = [];
    vi.stubGlobal('navigator', {
      ...navigator,
      canShare: () => true,
      share: async (data: ShareData) => {
        shared.push(...(data.files ?? []));
      },
    });
    await setWeddingDate(WEDDING);
    await store.create('event', { title: 'Feier Eins', on: { offsetDays: 0 }, place: '', dress: '', note: '' });
    await store.create('task', task({ due: { offsetDays: -30 } }));
    await store.create('task', task({ title: 'Erledigt', done: true, due: { offsetDays: -30 } }));
    await store.create('task', task({ title: 'Ohne Frist' }));
    await store.create('budgetItem', { title: 'Saal Eins', plan: 50_000, currency: 'EUR', note: '', dueDate: '2028-02-01' });
    render(CalendarPage);
    await fireEvent.click(button(t('calendar.ics.open')));
    expect(screen.getByText(tn('calendar.ics.count', 4))).toBeTruthy();
    expect(screen.getByText(t('calendar.ics.later'))).toBeTruthy();
    await fireEvent.click(button(t('calendar.ics.share')));
    await waitFor(() => expect(shared).toHaveLength(1));

    expect(shared[0]!.name).toMatch(/\.ics$/);
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(shared[0]!);
    });
    expect(text.match(/^SUMMARY:.*(?=\r)/gm)).toEqual([
      `SUMMARY:${t('calendar.kinds.wedding')}`,
      'SUMMARY:Feier Eins',
      'SUMMARY:Aufgabe Eins',
      `SUMMARY:${t('calendar.ics.payment', { title: 'Saal Eins' })}`,
    ]);
  });

  it('bietet ohne Termine nichts zum Teilen an', async () => {
    render(CalendarPage);
    await fireEvent.click(button(t('calendar.ics.open')));
    expect(screen.getByText(t('calendar.ics.none'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('calendar.ics.share') })).toBeNull();
  });
});

describe('Kalender: Erklärungen', () => {
  it('klappen einzeln auf, die Bewertung mit dem Hinweis auf die Familien', async () => {
    render(CalendarPage);
    const rating = button(t('lunar.label.rating'));
    expect(rating.getAttribute('aria-expanded')).toBe('false');
    await fireEvent.click(rating);
    expect(screen.getByText(t('lunar.explain.rating'))).toBeTruthy();
    expect(screen.getByText(t('lunar.tradition'))).toBeTruthy();
    await fireEvent.click(button(t('lunar.label.star')));
    expect(rating.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText(t('lunar.explain.star'))).toBeTruthy();
  });
});
