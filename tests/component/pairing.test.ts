import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { formatDateTime } from '../../src/lib/i18n/format';
import { t, tn } from '../../src/lib/i18n/index.svelte';
import { formatCode, generateCode } from '../../src/lib/sync/code';
import { sync } from '../../src/lib/sync/engine.svelte';
import SyncStatus from '../../src/lib/sync/SyncStatus.svelte';
import PairingSection from '../../src/screens/settings/pairing/PairingSection.svelte';

let n = 0;

/** Der Abgleich läuft hier nicht: Der Zustand entsteht aus Merkern des Speichers und der Anzeige. */
beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `pairing-${n}` });
  sync.available = true;
  sync.failing = false;
  sync.locked = false;
  sync.lastSyncAt = undefined;
});

afterEach(() => {
  sync.available = false;
  sync.failing = false;
  sync.locked = false;
  sync.lastSyncAt = undefined;
  vi.restoreAllMocks();
});

const link = () => document.querySelector('[data-link]')?.getAttribute('data-link');
const label = (status: Parameters<typeof t>[0]) => `${t('sync.heading')}: ${t(status)}`;
const pair = () => store.setMeta('pairing', { code: generateCode() });

describe('Bild und Wort des Abgleichs', () => {
  it('zeigt ohne Sync-Server „Nicht eingerichtet“ und keine Knöpfe', () => {
    sync.available = false;
    render(PairingSection);
    expect(link()).toBe('off');
    expect(screen.getByText(label('sync.status.off'))).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('bietet ungekoppelt beide Schritte an', async () => {
    render(PairingSection);
    expect(link()).toBe('loose');
    expect(screen.getByText(label('sync.status.unpaired'))).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    await fireEvent.click(screen.getByRole('button', { name: 'Code scannen oder eingeben' }));
    expect(within(screen.getByRole('dialog')).getByLabelText('Paar-Code')).toBeTruthy();
  });

  it('wechselt mit dem Zustand: verbunden, wartet, offline, angehalten', async () => {
    await pair();
    sync.lastSyncAt = Date.parse('2027-01-02T10:00:00Z');
    render(PairingSection);
    expect(link()).toBe('joined');
    expect(screen.getByText(label('sync.status.current'))).toBeTruthy();
    expect(screen.getByText(t('sync.detail.lastSync', { date: formatDateTime(sync.lastSyncAt) }))).toBeTruthy();

    await store.create('category', { name: 'Kategorie Eins', order: 1 });
    await waitFor(() => expect(link()).toBe('waiting'));
    expect(screen.getByText(label('sync.status.pending'))).toBeTruthy();
    expect(screen.getByText(tn('sync.detail.pending', 1))).toBeTruthy();

    sync.failing = true;
    await waitFor(() => expect(link()).toBe('broken'));
    expect(screen.getByText(label('sync.status.offline'))).toBeTruthy();

    sync.locked = true;
    await waitFor(() => expect(link()).toBe('held'));
    expect(screen.getByText(label('sync.status.needsUpdate'))).toBeTruthy();
  });

  it('führt nach dem Umzug des anderen Geräts zum neuen Code', async () => {
    await pair();
    await store.setMeta('moved', true);
    render(PairingSection);
    expect(link()).toBe('held');
    expect(screen.getByText(t('sync.detail.moved'))).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Code scannen oder eingeben' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Jetzt abgleichen' })).toBeNull();
    // Der alte Code gilt nicht mehr und wird nicht gezeigt.
    await fireEvent.click(screen.getByRole('button', { name: t('sync.details') }));
    expect(screen.queryByText('Code anzeigen')).toBeNull();
    expect(screen.getByText('Kopplung lösen')).toBeTruthy();
  });
});

describe('Code und Kopplung', () => {
  const open = () => fireEvent.click(screen.getByRole('button', { name: t('sync.details') }));

  it('zeigt den Code in Blöcken; der Text enthält ihn mit Trennstrichen', async () => {
    await pair();
    await store.setMeta('cursor', 1);
    render(PairingSection);
    await open();
    await fireEvent.click(screen.getByText('Code anzeigen'));
    const code = screen.getByTestId('pair-code');
    expect(code.textContent?.trim()).toBe(formatCode(store.meta.pairing!.code));
    expect(code.querySelectorAll('.block')).toHaveLength(6);
    expect(await screen.findByRole('img', { name: t('sync.code.qrLabel') })).toBeTruthy();
  });

  it('löst die Kopplung erst nach Rückfrage und behält die Daten', async () => {
    await pair();
    const category = await store.create('category', { name: 'Kategorie Eins', order: 1 });
    render(PairingSection);
    await open();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await fireEvent.click(screen.getByText('Kopplung lösen'));
    expect(confirm).toHaveBeenCalledWith(t('sync.confirmUnpair'));
    expect(sync.paired).toBe(true);

    confirm.mockReturnValue(true);
    await fireEvent.click(screen.getByText('Kopplung lösen'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sync.paired).toBe(false);
    expect(store.get('category', category.id)).toBeTruthy();
  });

  it('erzeugt einen neuen Code erst nach Rückfrage', async () => {
    await pair();
    const move = vi.spyOn(sync, 'move').mockResolvedValue('pending');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(PairingSection);
    await open();
    await fireEvent.click(screen.getByText('Neuen Code erzeugen'));
    expect(confirm).toHaveBeenCalledWith(t('sync.confirmNewCode'));
    expect(move).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    await fireEvent.click(screen.getByText('Neuen Code erzeugen'));
    expect(move).toHaveBeenCalledOnce();
  });
});

describe('Zeile auf der Startseite', () => {
  it('fehlt ohne Sync-Server und nennt sonst Zustand und Zeitpunkt', async () => {
    sync.available = false;
    const { unmount } = render(SyncStatus);
    expect(screen.queryByRole('status')).toBeNull();
    unmount();

    sync.available = true;
    sync.lastSyncAt = Date.parse('2027-01-02T10:00:00Z');
    await pair();
    render(SyncStatus);
    const line = screen.getByRole('status');
    expect(line.textContent).toContain(label('sync.status.current'));
    expect(line.textContent).toContain(formatDateTime(sync.lastSyncAt));
  });
});
