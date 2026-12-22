import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setWeddingDate } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { applyLocale, t } from '../../src/lib/i18n/index.svelte';
import { CUSTOMS, PHRASE_GROUPS, PHRASES } from '../../src/lib/template/culture';
import { applyProgramTemplate } from '../../src/lib/template/program';
import { currentPage, push } from '../../src/lib/ui/nav.svelte';
import CulturePage from '../../src/screens/culture/CulturePage.svelte';
import { splitTitle } from '../../src/screens/culture/view';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `culture-${n}` });
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (Element.prototype as Partial<Element>).scrollIntoView;
});

const custom = (key: string) => document.querySelector<HTMLElement>(`[data-custom="${key}"]`)!;
const fold = (key: string) => within(custom(key)).getAllByRole('button')[0]!;
const sheet = () => within(screen.getByRole('dialog'));
const phrase = (key: string) => PHRASES.find((entry) => entry.key === key)!;

/** Merkt sich, was vorgelesen wird; jsdom hat keine Stimme. */
function stubSpeech(): { text: string; lang: string }[] {
  const spoken: { text: string; lang: string }[] = [];
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      lang = '';
      constructor(public text: string) {}
    },
  );
  vi.stubGlobal('speechSynthesis', {
    cancel: () => {},
    getVoices: () => [],
    speak: ({ text, lang }: { text: string; lang: string }) => spoken.push({ text, lang }),
  });
  return spoken;
}

describe('Bräuche', () => {
  it('stehen nach Herkunft, mit Zeichnung und Kurzfassung; der ganze Text ist eingeklappt', () => {
    render(CulturePage);
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Aus Vietnam',
      'Aus Deutschland',
    ]);
    expect(document.querySelectorAll('[data-custom]')).toHaveLength(CUSTOMS.length);
    for (const { key } of CUSTOMS) {
      const { name, gloss = '' } = splitTitle(t(`culture.customs.${key}.title`));
      expect(fold(key).textContent).toContain(name);
      expect(fold(key).textContent).toContain(gloss);
      expect(fold(key).getAttribute('aria-expanded')).toBe('false');
      expect(within(custom(key)).getByText(t(`culture.customs.${key}.summary`))).toBeTruthy();
      expect(custom(key).querySelector('.medal path')?.getAttribute('d')).toMatch(/^M/);
      expect(within(custom(key)).queryByText(t(`culture.customs.${key}.body`))).toBeNull();
    }
    const drawings = [...document.querySelectorAll('.medal path')].map((path) => path.getAttribute('d'));
    expect(new Set(drawings).size).toBe(CUSTOMS.length);
  });

  it('klappen einzeln auf und wieder zu', async () => {
    render(CulturePage);
    await fireEvent.click(fold('anHoi'));
    expect(fold('anHoi').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(t('culture.customs.anHoi.body'))).toBeTruthy();
    expect(screen.getByText(t('culture.customs.anHoi.tip'))).toBeTruthy();
    expect(fold('songHy').getAttribute('aria-expanded')).toBe('false');
    await fireEvent.click(fold('anHoi'));
    await waitFor(() => expect(screen.queryByText(t('culture.customs.anHoi.body'))).toBeNull());
  });

  it('`params.custom` öffnet den Brauch und holt ihn ins Bild', () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    render(CulturePage, { params: { view: 'customs', custom: 'polterabend' } });
    expect(screen.getByText(t('culture.customs.polterabend.body'))).toBeTruthy();
    expect(scrolled).toEqual([custom('polterabend')]);
  });

  it('verweisen auf den eigenen Programmpunkt und öffnen ihn', async () => {
    await setWeddingDate('2028-03-04');
    await applyProgramTemplate();
    render(CulturePage, { params: { custom: 'teaCeremony' } });
    const title = t('program.events.tea.title');
    const link = within(custom('teaCeremony')).getByRole('button', { name: new RegExp(`^${title}.*04\\.03\\.2028, 09:05$`) });
    await fireEvent.click(link);
    expect((sheet().getByLabelText('Titel') as HTMLInputElement).value).toBe(title);
  });

  it('nennen kein Programm, solange es keinen passenden Punkt gibt', () => {
    render(CulturePage, { params: { custom: 'teaCeremony' } });
    expect(screen.queryByText('In eurem Programm')).toBeNull();
  });
});

describe('Sätze', () => {
  it('stehen nach Gruppen: Vietnamesisch groß, darunter Aussprache, Bedeutung und Anmerkung', () => {
    render(CulturePage, { params: { view: 'phrases' } });
    const groups = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(groups).toEqual(PHRASE_GROUPS.map((group) => t(`culture.groups.${group}`)));
    const { vi: text, de, say, note } = phrase('cheers');
    const row = screen.getByRole('button', { name: text }).closest('li')!;
    expect(screen.getByRole('button', { name: text }).getAttribute('lang')).toBe('vi');
    for (const part of [say, de, t(`culture.phraseNotes.${note!}`)]) expect(within(row).getByText(part)).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(PHRASES.length);
  });

  it('wechseln mit der Auswahl im Kopf', async () => {
    render(CulturePage);
    await fireEvent.click(screen.getByRole('radio', { name: 'Sätze' }));
    expect(screen.getByRole('button', { name: 'Xin chào' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('radio', { name: 'Bräuche' }));
    expect(screen.getByRole('heading', { name: 'Aus Vietnam' })).toBeTruthy();
  });

  it('zeigen ohne Stimme keinen Vorlesen-Knopf, mit Stimme lesen sie Vietnamesisch', async () => {
    const silent = render(CulturePage, { params: { view: 'phrases' } });
    expect(screen.queryByRole('button', { name: /^Anhören/ })).toBeNull();
    silent.unmount();

    const spoken = stubSpeech();
    render(CulturePage, { params: { view: 'phrases' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Anhören: Xin chào' }));
    expect(spoken).toEqual([{ text: 'Xin chào', lang: 'vi-VN' }]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('erklären die Umschrift auf Wunsch', async () => {
    render(CulturePage, { params: { view: 'phrases' } });
    expect(screen.queryByText(t('culture.sayLegend'))).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Aussprache' }));
    expect(screen.getByText(t('culture.sayLegend'))).toBeTruthy();
    expect(screen.getByText(t('culture.toneLegend'))).toBeTruthy();
  });
});

describe('Großanzeige', () => {
  it('zeigt den angetippten Satz und blättert durch seine Gruppe, am Rand gesperrt', async () => {
    const group = PHRASES.filter((entry) => entry.group === 'emergency');
    const spoken = stubSpeech();
    render(CulturePage, { params: { view: 'phrases' } });
    await fireEvent.click(screen.getByRole('button', { name: group[0]!.vi }));
    const big = () => document.querySelector('.big')!.textContent;
    const step = (name: string) => sheet().getByRole('button', { name }) as HTMLButtonElement;
    expect(sheet().getByRole('heading').textContent).toBe('Notfall');
    expect(big()).toBe(group[0]!.vi);
    expect(sheet().getByText(group[0]!.de)).toBeTruthy();
    expect(step('Vorheriger Satz').disabled).toBe(true);

    await fireEvent.click(step('Nächster Satz'));
    expect(big()).toBe(group[1]!.vi);
    expect(sheet().getByText(`2 von ${group.length}`)).toBeTruthy();
    await fireEvent.click(step('Anhören'));
    expect(spoken).toEqual([{ text: group[1]!.vi, lang: 'vi-VN' }]);

    for (let i = 2; i < group.length; i += 1) await fireEvent.click(step('Nächster Satz'));
    expect(big()).toBe(group.at(-1)!.vi);
    expect(step('Nächster Satz').disabled).toBe(true);
    await fireEvent.click(step('Schließen'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('`params.phrase` zeigt den Satz gleich groß, aber nicht noch einmal bei der Rückkehr auf die Seite', async () => {
    push('culture', { view: 'phrases', phrase: PHRASES[3]!.key });
    const first = render(CulturePage, { params: currentPage()!.params });
    expect(within(screen.getByRole('dialog')).getByText(PHRASES[3]!.vi)).toBeTruthy();
    first.unmount();
    render(CulturePage, { params: currentPage()!.params });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(PHRASES[3]!.vi)).toBeTruthy();
  });

  it('auf Vietnamesisch ist Deutsch das Lernziel, vorgelesen wird deutsch', async () => {
    applyLocale('vi');
    const spoken = stubSpeech();
    render(CulturePage, { params: { view: 'phrases' } });
    const { vi: meaning, de, say } = phrase('takeMeThere');
    expect(screen.queryByText(say)).toBeNull();
    expect(screen.queryByRole('button', { name: t('culture.sayLabel') })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: de }));
    expect(document.querySelector('.big')!.textContent).toBe(de);
    expect(document.querySelector('.big')!.getAttribute('lang')).toBe('de');
    expect(sheet().getByText(meaning)).toBeTruthy();
    await fireEvent.click(sheet().getByRole('button', { name: t('culture.listen') }));
    expect(spoken).toEqual([{ text: de, lang: 'de-DE' }]);
  });

  it('zeigt und liest auf Vietnamesisch den eigenen deutschen Lernsatz', async () => {
    applyLocale('vi');
    const spoken = stubSpeech();
    render(CulturePage, { params: { view: 'phrases' } });
    const { de, toGermans } = phrase('yes');
    expect(screen.queryByRole('button', { name: de })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: toGermans!.de }));
    expect(document.querySelector('.big')!.textContent).toBe(toGermans!.de);
    expect(sheet().getByText(toGermans!.vi)).toBeTruthy();
    await fireEvent.click(sheet().getByRole('button', { name: t('culture.listen') }));
    expect(spoken).toEqual([{ text: toGermans!.de, lang: 'de-DE' }]);
  });
});
