import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { t } from '../../src/lib/i18n/index.svelte';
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
    expect(file.name).toBe(`double-joy-${key}-${clock.today}.csv`);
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
});
