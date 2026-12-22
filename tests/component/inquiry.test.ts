import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { updateWedding } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { applyLocale, dictionaries } from '../../src/lib/i18n/index.svelte';
import type { DataOf, VendorStatus } from '../../src/lib/model/types';
import { AREA_QUESTIONS } from '../../src/lib/template/inquiry';
import VendorPage from '../../src/screens/vendors/VendorPage.svelte';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `inquiry-${n}` });
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'clipboard');
});

function vendor(data: Partial<DataOf<'vendor'>> = {}): DataOf<'vendor'> {
  return { name: 'Saal Süd', phone: '', zalo: '', email: '', address: '', status: 'idea', notes: '', ...data };
}

const labels = dictionaries.de.vendors.inquiry.questions;
const sheet = (): HTMLElement => screen.getByRole('dialog');
const inSheet = (name: string): HTMLElement => within(sheet()).getByRole('button', { name });
const preview = (): string => sheet().querySelector('.preview .text')!.textContent!;
const pressed = (): (string | null)[] =>
  within(within(sheet()).getByRole('group'))
    .getAllByRole('button', { pressed: true })
    .map((chip) => chip.textContent);

async function open(data: Partial<DataOf<'vendor'>> = {}): Promise<string> {
  const { id } = await store.create('vendor', vendor(data));
  render(VendorPage, { params: { id } });
  await fireEvent.click(screen.getByRole('button', { name: 'Anfrage schreiben' }));
  return id;
}

function stubClipboard() {
  const writeText = vi.fn(async (_text: string) => {});
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return writeText;
}

function stubShare(share: (data: ShareData) => Promise<void>): void {
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
}

describe('Anfrage: Knopf auf der Seite des Dienstleisters', () => {
  const buttons = (): string[] =>
    screen
      .getAllByRole('button')
      .filter((button) => /^(Anfrage schreiben|Angebot hinzufügen|Als gebucht eintragen)$/.test(button.textContent!.trim()))
      .map((button) => `${button.textContent!.trim()}${button.classList.contains('primary') ? ' (Haupt)' : ''}`);

  async function show(status: VendorStatus, withOffer: boolean): Promise<string[]> {
    cleanup();
    const { id } = await store.create('vendor', vendor({ status }));
    if (withOffer) {
      await store.create('offer', { vendorId: id, title: 'Paket Eins', price: 1, currency: 'EUR', values: [], note: '' });
    }
    render(VendorPage, { params: { id } });
    return buttons();
  }

  it('steht ohne Angebot als Hauptknopf vorn, danach hinter „Angebot hinzufügen“ und entfällt bei „Gebucht“', async () => {
    for (const status of ['idea', 'requested'] as const) {
      expect(await show(status, false)).toEqual(['Anfrage schreiben (Haupt)', 'Angebot hinzufügen']);
      expect(await show(status, true)).toEqual(['Als gebucht eintragen (Haupt)', 'Angebot hinzufügen', 'Anfrage schreiben']);
    }
    // Von Hand auf „Angebot“ gesetzt: Es bleibt bei einem Hauptknopf.
    expect(await show('offer', false)).toEqual(['Als gebucht eintragen (Haupt)', 'Angebot hinzufügen', 'Anfrage schreiben']);
    expect(await show('booked', false)).toEqual(['Angebot hinzufügen']);
    expect(await show('booked', true)).toEqual(['Angebot hinzufügen']);
  });
});

describe('Anfrage: Nachricht zusammenstellen', () => {
  it('wählt die Fragen der Kategorie mit Termin, Preis und Anzahlung vor, nicht aber „Wir sind in Deutschland“', async () => {
    const category = await store.create('category', { name: 'Eigener Name', tpl: 'music', order: 1 });
    await open({ categoryId: category.id });
    const expected = ['available', ...AREA_QUESTIONS.music!, 'price', 'deposit'] as (keyof typeof labels)[];
    expect(pressed()).toEqual(expected.map((key) => labels[key].label));
    expect(inSheet('Wir sind in Deutschland').getAttribute('aria-pressed')).toBe('false');
  });

  it('ändert die Vorschau sofort mit der Auswahl', async () => {
    await updateWedding({ nameA: 'Mẫu Ắng', nameB: 'Gast Eins', date: '2028-03-04', place: 'Musterstadt' });
    await open();
    expect(preview()).toContain('Chúng tôi là Mẫu Ắng & Gast Eins');
    expect(preview()).toContain('Musterstadt');

    const { ask, label } = dictionaries.vi.vendors.inquiry.questions.cancel;
    expect(label).not.toBe(labels.cancel.label);
    expect(preview()).not.toContain(ask);
    await fireEvent.click(inSheet(labels.cancel.label));
    expect(preview()).toContain(`– ${ask}`);
    await fireEvent.click(inSheet(labels.cancel.label));
    expect(preview()).not.toContain(ask);

    const abroad = dictionaries.vi.vendors.inquiry.message.inGermany;
    expect(preview()).not.toContain(abroad);
    await fireEvent.click(inSheet('Wir sind in Deutschland'));
    expect(preview()).toContain(abroad);
  });

  async function addGuests(persons: number): Promise<void> {
    await store.create('guest', {
      name: 'Gast Eins',
      side: 'both',
      household: '',
      status: 'open',
      companions: persons - 1,
      note: '',
      fromGermany: false,
    });
  }

  it('nennt die Gästezahl erst ab einem vollen Tisch von allein, auf Antippen aber immer', async () => {
    await addGuests(3);
    await open();
    await fireEvent.click(within(sheet()).getByRole('radio', { name: 'Deutsch' }));
    const chip = inSheet('Mit 3 Gästen');
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(preview()).not.toContain('Wir rechnen mit');
    await fireEvent.click(chip);
    expect(preview()).toContain('Wir rechnen mit etwa 3 Gästen, das ist 1 Tisch.');
  });

  it('wählt die Gästezahl ab zehn Personen vor und lässt sie abwählen', async () => {
    await addGuests(10);
    await open();
    await fireEvent.click(within(sheet()).getByRole('radio', { name: 'Deutsch' }));
    const chip = inSheet('Mit 10 Gästen');
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(preview()).toContain('Wir rechnen mit etwa 10 Gästen');
    await fireEvent.click(chip);
    expect(preview()).not.toContain('Wir rechnen mit');
  });

  it('bietet ohne Gäste keine Gästezahl an', async () => {
    await open();
    expect(within(sheet()).queryByRole('button', { name: /^Mit \d/ })).toBeNull();
  });

  it('wechselt mit der Sprache nur die Nachricht, nicht die Beschriftungen', async () => {
    await open();
    const captions = (): (string | null)[] => within(sheet()).getAllByRole('button').map((button) => button.textContent);
    const before = captions();
    expect(within(sheet()).getByRole('radio', { name: 'Tiếng Việt' }).getAttribute('aria-checked')).toBe('true');
    expect(preview()).toMatch(/^Chào anh\/chị,/);
    await fireEvent.click(within(sheet()).getByRole('radio', { name: 'Deutsch' }));
    expect(preview()).toMatch(/^Guten Tag,/);
    expect(sheet().querySelector('.preview .text')!.getAttribute('lang')).toBe('de');
    expect(captions()).toEqual(before);
  });

  it('beschriftet in einer vietnamesischen App vietnamesisch, auch bei deutscher Nachricht', async () => {
    applyLocale('vi');
    const { id } = await store.create('vendor', vendor());
    render(VendorPage, { params: { id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Soạn tin hỏi giá' }));
    await fireEvent.click(within(sheet()).getByRole('radio', { name: 'Deutsch' }));
    expect(preview()).toMatch(/^Guten Tag,/);
    expect(inSheet(dictionaries.vi.vendors.inquiry.questions.available.label)).toBeTruthy();
  });
});

describe('Anfrage: weitergeben', () => {
  it('kopiert die Vorschau; „Kopiert“ gilt, bis sich der Text ändert', async () => {
    const writeText = stubClipboard();
    await open();
    expect(within(sheet()).queryByRole('button', { name: 'Teilen' })).toBeNull();
    await fireEvent.click(inSheet('Kopieren'));
    expect(writeText.mock.calls).toEqual([[preview()]]);
    expect(await within(sheet()).findByRole('button', { name: 'Kopiert' })).toBeTruthy();
    await fireEvent.click(inSheet(labels.price.label));
    expect(inSheet('Kopieren')).toBeTruthy();
  });

  it('markiert nach dem Kopieren nur auf Wunsch als angefragt und bestätigt es', async () => {
    stubClipboard();
    const id = await open();
    expect(within(sheet()).queryByRole('button', { name: 'Als angefragt markieren' })).toBeNull();
    await fireEvent.click(inSheet('Kopieren'));
    const mark = await within(sheet()).findByRole('button', { name: 'Als angefragt markieren' });
    expect(store.get('vendor', id)!.status).toBe('idea');
    await fireEvent.click(mark);
    await waitFor(() => expect(within(sheet()).getByRole('status').textContent).toBe('Steht jetzt auf „Angefragt“.'));
    expect(store.get('vendor', id)!.status).toBe('requested');
    expect(within(sheet()).queryByRole('button', { name: 'Als angefragt markieren' })).toBeNull();
  });

  it('bietet das Markieren nicht an, wenn schon angefragt ist', async () => {
    stubClipboard();
    await open({ status: 'requested' });
    await fireEvent.click(inSheet('Kopieren'));
    await within(sheet()).findByRole('button', { name: 'Kopiert' });
    expect(within(sheet()).queryByRole('button', { name: 'Als angefragt markieren' })).toBeNull();
  });

  it('teilt den Text; ein geschlossenes Teilen-Menü zählt nicht als angefragt', async () => {
    const share = vi.fn(async (_data: ShareData) => {});
    share.mockRejectedValueOnce(new DOMException('Abgebrochen', 'AbortError'));
    stubShare(share);
    await open();
    await fireEvent.click(inSheet('Teilen'));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(within(sheet()).queryByRole('button', { name: 'Als angefragt markieren' })).toBeNull();
    await fireEvent.click(inSheet('Teilen'));
    expect(share.mock.calls[1]![0]).toEqual({ text: preview() });
    expect(await within(sheet()).findByRole('button', { name: 'Als angefragt markieren' })).toBeTruthy();
  });

  it('führt zu Zalo und zur E-Mail, wo etwas hinterlegt ist', async () => {
    await updateWedding({ nameA: 'Mẫu Ắng', nameB: 'Gast Eins' });
    await open({ zalo: '+84 000 0000002', email: 'anbieter@example.invalid' });
    const zalo = within(sheet()).getByRole('link', { name: 'Zalo öffnen' });
    expect(zalo.getAttribute('href')).toBe('https://zalo.me/840000000002');
    expect(within(sheet()).getByText('Nachricht erst kopieren, dann in Zalo einfügen.')).toBeTruthy();
    await fireEvent.click(within(sheet()).getByRole('radio', { name: 'Deutsch' }));

    const mail = within(sheet()).getByRole('link', { name: 'Als E-Mail' });
    for (const link of [zalo, mail]) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
    const href = mail.getAttribute('href')!;
    expect(href).toMatch(/^mailto:anbieter@example\.invalid\?subject=Anfrage%20f%C3%BCr%20unsere%20Hochzeit&body=Guten%20Tag%2C%0D%0A%0D%0A/);
    expect(href).toContain('M%E1%BA%ABu%20%E1%BA%AEng%20%26%20Gast%20Eins');
    expect(decodeURIComponent(href.split('&body=')[1]!)).toBe(preview().replace(/\n/g, '\r\n'));

    // jsdom kennt keine Navigation; hier zählt, dass der Tipp das Markieren freigibt.
    mail.addEventListener('click', (event) => event.preventDefault());
    await fireEvent.click(mail);
    expect(inSheet('Als angefragt markieren')).toBeTruthy();
  });

  it('zeigt ohne Kontaktdaten weder Zalo noch E-Mail noch den Hinweis', async () => {
    await open();
    expect(within(sheet()).queryAllByRole('link')).toEqual([]);
    expect(within(sheet()).queryByText('Nachricht erst kopieren, dann in Zalo einfügen.')).toBeNull();
  });
});
