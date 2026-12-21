import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { createBackup } from '../../src/lib/export/json';
import { applyLocale, t } from '../../src/lib/i18n/index.svelte';
import BackupSection from '../../src/screens/settings/BackupSection.svelte';
import ExportSection from '../../src/screens/settings/ExportSection.svelte';

let n = 0;
let shared: File[] = [];

beforeEach(async () => {
  n += 1;
  shared = [];
  await store.init({ dbName: `export-section-${n}` });
  // Wie auf dem iPhone: Teilen mit Dateien ist möglich.
  vi.stubGlobal('navigator', {
    ...navigator,
    canShare: () => true,
    share: async (data: ShareData) => {
      shared.push(...(data.files ?? []));
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Der Lesezugriff über FileReader, weil nicht jede Umgebung Blob.arrayBuffer kennt. */
function bytesOf(file: File): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

describe('Export: CSV', () => {
  it('zeigt Überschrift, drei Knöpfe und den Hinweis', () => {
    render(ExportSection);
    expect(screen.getByRole('heading', { name: t('exports.csv.heading') })).toBeTruthy();
    for (const key of ['budget', 'guests', 'vendors'] as const) {
      expect(screen.getByRole('button', { name: t(`exports.csv.${key}`) })).toBeTruthy();
    }
    expect(screen.getByText(t('exports.csv.hint'))).toBeTruthy();
  });

  // Je Knopf ein Datensatz der passenden Art: Nur wenn die Datei aus dem Speicher gebaut wird, steht er darin.
  it.each([
    ['budget', 'Posten Eins'],
    ['guests', 'Mẫu Ắng'],
    ['vendors', 'Saal Sued'],
  ] as const)('teilt beim Tippen auf „%s“ eine CSV-Datei mit BOM und dem Datensatz aus dem Speicher', async (key, expected) => {
    await store.create('guest', {
      name: 'Mẫu Ắng', side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false,
    });
    await store.create('budgetItem', { title: 'Posten Eins', plan: 12345, currency: 'EUR', note: '' });
    await store.create('vendor', {
      name: 'Saal Sued', phone: '', zalo: '', email: '', address: '', status: 'idea', notes: '',
    });
    render(ExportSection);
    await fireEvent.click(screen.getByRole('button', { name: t(`exports.csv.${key}`) }));
    await waitFor(() => expect(shared).toHaveLength(1));

    const file = shared[0]!;
    expect(file.name).toBe(`double-joy-${t(`exports.files.${key}`)}-${clock.today}.csv`);
    expect(file.type).toBe('text/csv');
    const bytes = await bytesOf(file);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes.slice(3));
    expect(text).toContain(expected);
    // Die anderen beiden Arten stehen nicht in dieser Datei.
    for (const other of ['Posten Eins', 'Mẫu Ắng', 'Saal Sued'].filter((name) => name !== expected)) {
      expect(text).not.toContain(other);
    }
  });

  it('rechnet Posten „je Person“ mit der Gästeliste hoch, wie das Budget selbst', async () => {
    await store.create('guest', {
      name: 'Gast Eins', side: 'both', household: '', status: 'yes', companions: 2, note: '', fromGermany: false,
    });
    await store.create('budgetItem', { title: 'Essen', plan: 1800, currency: 'EUR', note: '', per: 'person' });
    render(ExportSection);
    await fireEvent.click(screen.getByRole('button', { name: t('exports.csv.budget') }));
    await waitFor(() => expect(shared).toHaveLength(1));
    const row = new TextDecoder().decode(await bytesOf(shared[0]!)).split('\r\n').find((line) => line.includes('Essen'));
    // Drei Personen zu 18,00 €.
    expect(row).toContain('54,00');
    expect(row).not.toContain('18,00');
  });

  it('benennt die Dateien in der Sprache der App', async () => {
    try {
      applyLocale('vi');
      render(ExportSection);
      for (const [key, part] of [['budget', 'ngan-sach'], ['guests', 'khach-moi'], ['vendors', 'nha-cung-cap']] as const) {
        await fireEvent.click(screen.getByRole('button', { name: t(`exports.csv.${key}`) }));
        await waitFor(() => expect(shared.at(-1)?.name).toBe(`double-joy-${part}-${clock.today}.csv`));
      }
    } finally {
      applyLocale('de');
    }
  });
});

describe('Sicherung einspielen', () => {
  const backupText = (): string => JSON.stringify(createBackup(store.everything(), store.schemaVersion));

  /** Wählt eine Datei im Dateifeld; die Komponente liest nur `text()`, jsdom kennt das nicht überall. */
  async function pick(text: string): Promise<void> {
    const input = screen.getByLabelText(t('exports.backup.import')) as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [{ text: async () => text }] });
    await fireEvent.change(input);
  }

  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('meldet ein Speicherproblem nicht als beschädigte Sicherung', async () => {
    await store.create('guest', {
      name: 'Gast Eins', side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false,
    });
    const text = backupText();
    vi.spyOn(store, 'restore').mockRejectedValue(new Error('QuotaExceededError'));
    render(BackupSection);
    await pick(text);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(t('exports.backup.problems.storage'));
    expect(alert.textContent).not.toBe(t('exports.backup.problems.invalid-record'));
  });

  it('meldet eine beschädigte Sicherung weiterhin als beschädigt', async () => {
    const broken = JSON.stringify({ format: 'double-joy-backup', schemaVersion: 1, exportedAt: '', records: [null] });
    render(BackupSection);
    await pick(broken);
    expect((await screen.findByRole('alert')).textContent).toBe(t('exports.backup.problems.invalid-record'));
  });

  it('spielt eine gültige Sicherung ein', async () => {
    const guest = await store.create('guest', {
      name: 'Gast Eins', side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false,
    });
    const text = backupText();
    await store.remove(guest.id);
    render(BackupSection);
    await pick(text);
    expect((await screen.findByRole('status')).textContent).toBe(t('exports.backup.done'));
    expect(store.peek(guest.id)?.deleted).toBe(false);
  });
});
