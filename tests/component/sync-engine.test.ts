// Der Abgleich der App mit Auslösern, Status und Kopplung – gegen einen Server im Arbeitsspeicher.
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Store, store } from '../../src/lib/db/store.svelte';
import { budgetIdForStart, templateCategoryId, WEDDING_ID } from '../../src/lib/model/ids';
import { SCHEMA_VERSION } from '../../src/lib/model/types';
import { parseCode } from '../../src/lib/sync/code';
import { derivePairing } from '../../src/lib/sync/crypto';
import { sync } from '../../src/lib/sync/engine.svelte';
import { runPass, type PassContext } from '../../src/lib/sync/pass';
import { t } from '../../src/lib/i18n/index.svelte';
import JoinSheet from '../../src/screens/settings/pairing/JoinSheet.svelte';
import { FakeServer } from '../unit/helpers/fake-server';

let n = 0;
let server: FakeServer;

/** Daten eines anderen Geräts, an denen sich zeigt, was zusammengeführt wurde. */
const category = (name: string) => ({ name, order: 0 }) as const;

const guest = (name: string) =>
  ({ name, side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false }) as const;

/** Ein zweites Gerät mit eigenem Speicher im selben Raum. */
async function otherDevice(code: string): Promise<{ store: Store; pass: () => ReturnType<typeof runPass> }> {
  const other = new Store();
  await other.init({ dbName: `engine-other-${n}` });
  const ctx: PassContext = { store: other, server, pairing: await derivePairing(code), schemaVersion: SCHEMA_VERSION, sids: new Map() };
  return { store: other, pass: () => runPass(ctx) };
}

function setVisibility(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(async () => {
  n += 1;
  server = new FakeServer();
  await store.init({ dbName: `engine-${n}` });
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
});

afterEach(() => {
  cleanup();
  sync.stop();
  vi.useRealTimers();
});

/** Ein zweites Gerät, das selbst einen Code erzeugt hat und in dessen Raum schon Daten liegen. */
async function partnerRoom(name: string): Promise<{ code: string; store: Store; pass: () => ReturnType<typeof runPass> }> {
  const { generateCode } = await import('../../src/lib/sync/code');
  const code = generateCode();
  const partner = await otherDevice(code);
  await partner.store.create('category', category(name));
  await partner.pass();
  return { code, ...partner };
}

/** Das andere Gerät zieht mit seinem ganzen Bestand in einen neuen Raum (wie die App es tut). */
async function partnerMoves(code: string): Promise<{ code: string; store: Store; pass: () => ReturnType<typeof runPass> }> {
  const { generateCode } = await import('../../src/lib/sync/code');
  const { leaveRoom } = await import('../../src/lib/sync/pass');
  const other = await otherDevice(code);
  await other.pass();
  const old: PassContext = { store: other.store, server, pairing: await derivePairing(code), schemaVersion: SCHEMA_VERSION, sids: new Map() };
  expect(await leaveRoom(old, 'partner', Date.now())).toEqual({ state: 'left' });
  const fresh = generateCode();
  await other.store.enqueueAll();
  const ctx: PassContext = { store: other.store, server, pairing: await derivePairing(fresh), schemaVersion: SCHEMA_VERSION, sids: new Map() };
  await runPass(ctx);
  return { code: fresh, store: other.store, pass: () => runPass(ctx) };
}

describe('Status', () => {
  it('ist aus, wenn der Build keinen Sync-Server kennt, und sonst „nicht gekoppelt“', async () => {
    await sync.start();
    expect(sync.status).toBe('off');
    await sync.start(server);
    expect(sync.status).toBe('unpaired');
  });

  it('wechselt über ausstehend → aktuell → offline → aktuell', async () => {
    await sync.start(server);
    await sync.create();
    expect(sync.status).toBe('current');

    await store.create('guest', guest('Gast Eins'));
    expect(sync.status).toBe('pending');
    await sync.now();
    expect(sync.status).toBe('current');
    expect(sync.lastSyncAt).toBeGreaterThan(0);

    server.fault = () => 'before';
    await store.create('guest', guest('Gast Zwei'));
    await sync.now();
    expect(sync.status).toBe('offline');

    server.fault = () => 'none';
    await sync.now();
    expect(sync.status).toBe('current');
    expect(store.pendingCount).toBe(0);
  });

  it('zeigt „Update nötig“ und ruht, sobald Daten einer neueren App ankommen', async () => {
    await sync.start(server);
    const code = await sync.create();
    const newer = new Store();
    await newer.init({ dbName: `engine-newer-${n}`, schemaVersion: SCHEMA_VERSION + 1 });
    await newer.create('guest', guest('Gast aus der neuen App'));
    await runPass({ store: newer, server, pairing: await derivePairing(code), schemaVersion: SCHEMA_VERSION + 1, sids: new Map() });

    await sync.now();
    expect(sync.status).toBe('needsUpdate');
    const calls = server.pulls + server.pushes;
    await store.create('guest', guest('Gast Eins'));
    await sync.now();
    expect(server.pulls + server.pushes).toBe(calls);
  });

  it('bleibt nach einem Neustart im selben App-Stand gesperrt und sendet nichts', async () => {
    await sync.start(server);
    const code = await sync.create();
    const newer = new Store();
    await newer.init({ dbName: `engine-newer-${n}`, schemaVersion: SCHEMA_VERSION + 1 });
    await newer.create('guest', guest('Gast aus der neuen App'));
    await runPass({ store: newer, server, pairing: await derivePairing(code), schemaVersion: SCHEMA_VERSION + 1, sids: new Map() });
    await sync.now();
    expect(sync.status).toBe('needsUpdate');

    await store.create('guest', guest('Gast Eins'));
    sync.stop();
    await store.init({ dbName: `engine-${n}` });
    const calls = server.pulls + server.pushes;
    await sync.start(server);
    await sync.now();
    expect(sync.status).toBe('needsUpdate');
    expect(server.pulls + server.pushes).toBe(calls);

    // Ein neuer App-Stand, der die Daten immer noch nicht kennt: erst holen, dann wieder sperren – nichts geht hinaus.
    sync.stop();
    const pushes = server.pushes;
    await sync.start(server, 'neuer Stand');
    await sync.now();
    expect(sync.status).toBe('needsUpdate');
    expect(server.pushes).toBe(pushes);

    // Ein App-Stand, der das neue Schema kennt: Die Sperre fällt, das Wartende geht hinaus.
    sync.stop();
    await store.init({ dbName: `engine-${n}`, schemaVersion: SCHEMA_VERSION + 1 });
    await sync.start(server, 'Stand mit neuerem Schema');
    await sync.now();
    expect(sync.status).toBe('current');
    expect(store.meta.syncLockedBuild).toBeUndefined();
    expect(store.pendingCount).toBe(0);
    expect(store.list('guest')).toHaveLength(2);
  });

  it('meldet eine falsch gehende Uhr und nimmt die Meldung nach erfolgreichem Senden zurück', async () => {
    await sync.start(server);
    await sync.create();
    const realNow = Date.now();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(realNow + 3 * 24 * 3600 * 1000);
    server.now = () => realNow;
    await store.create('guest', guest('Gast Eins'));
    await sync.now();
    expect(sync.clockWarning).toBe(true);
    expect(store.pendingCount).toBe(0);
    vi.setSystemTime(realNow + 5000);
    await store.create('guest', guest('Gast Zwei'));
    await sync.now();
    expect(sync.clockWarning).toBe(false);
  });
});

describe('Auslöser', () => {
  it('gleicht zwei Sekunden nach einer Änderung von selbst ab', async () => {
    await sync.start(server);
    await sync.create();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const pushes = server.pushes;
    await store.create('guest', guest('Gast Eins'));
    await vi.advanceTimersByTimeAsync(1900);
    expect(server.pushes).toBe(pushes);
    await vi.advanceTimersByTimeAsync(200);
    await vi.waitFor(() => expect(store.pendingCount).toBe(0));
    expect(server.pushes).toBe(pushes + 1);
  });

  it('gleicht bei Rückkehr in die App und bei „online“ sofort ab', async () => {
    await sync.start(server);
    const code = await sync.create();
    const other = await otherDevice(code);
    await other.store.create('guest', guest('Gast vom anderen Gerät'));
    await other.pass();

    setVisibility('hidden');
    setVisibility('visible');
    await vi.waitFor(() => expect(store.list('guest')).toHaveLength(1));

    await other.store.create('guest', guest('Zweiter Gast'));
    await other.pass();
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(store.list('guest')).toHaveLength(2));
  });

  it('sendet beim Verlassen der App sofort, ohne zu holen', async () => {
    await sync.start(server);
    await sync.create();
    await store.create('guest', guest('Gast Eins'));
    const pulls = server.pulls;
    const sent = server.keepalives.length;
    setVisibility('hidden');
    await vi.waitFor(() => expect(store.pendingCount).toBe(0));
    expect(server.keepalives.slice(sent)).toEqual([true]);
    expect(server.pulls).toBe(pulls);
  });

  it('gibt einem Auslöser, der während eines Durchgangs eintrifft, danach einen eigenen Durchgang', async () => {
    await sync.start(server);
    await sync.create();
    let release: () => void = () => undefined;
    let held = false;
    server.gate = (kind) => {
      if (kind !== 'push' || held) return Promise.resolve();
      held = true;
      return new Promise<void>((resolve) => (release = resolve));
    };
    await store.create('guest', guest('Gast Eins'));
    setVisibility('hidden');
    await vi.waitFor(() => expect(held).toBe(true));
    // Zurück in der App, noch während der Sendeversuch vom Verlassen läuft.
    setVisibility('visible');
    await new Promise((resolve) => setTimeout(resolve, 20));
    const pulls = server.pulls;
    release();
    await vi.waitFor(() => expect(server.pulls).toBeGreaterThan(pulls));
    await vi.waitFor(() => expect(sync.status).toBe('current'));
  });

  it('hält die vom Server verlangte Wartezeit ein, auch wenn das Gerät „online“ meldet', async () => {
    await sync.start(server);
    await sync.create();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    let attempts = 0;
    server.fault = () => {
      attempts += 1;
      return 'limit';
    };
    await store.create('guest', guest('Gast Eins'));
    await vi.advanceTimersByTimeAsync(2100);
    await vi.waitFor(() => expect(attempts).toBe(1));
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(attempts).toBe(1);
    await vi.advanceTimersByTimeAsync(11_000);
    await vi.waitFor(() => expect(attempts).toBe(2));
  });

  it('wartet nach Fehlschlägen wachsend länger und hält eine verlangte Wartezeit genau ein', async () => {
    await sync.start(server);
    await sync.create();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    let attempts = 0;
    server.fault = () => {
      attempts += 1;
      return 'before';
    };
    await store.create('guest', guest('Gast Eins'));
    await vi.advanceTimersByTimeAsync(2100);
    await vi.waitFor(() => expect(attempts).toBe(1));
    // Erster Fehlschlag: 2 s Pause, zweiter: 4 s.
    await vi.advanceTimersByTimeAsync(1500);
    expect(attempts).toBe(1);
    await vi.advanceTimersByTimeAsync(700);
    await vi.waitFor(() => expect(attempts).toBe(2));
    await vi.advanceTimersByTimeAsync(3500);
    expect(attempts).toBe(2);
    await vi.advanceTimersByTimeAsync(700);
    await vi.waitFor(() => expect(attempts).toBe(3));
    expect(sync.status).toBe('offline');
  });
});

describe('Kopplung', () => {
  it('erzeugt einen gültigen Code und sendet den Bestand', async () => {
    await store.create('guest', guest('Gast Eins'));
    await sync.start(server);
    const code = await sync.create();
    expect(parseCode(code)).toEqual({ code });
    expect(store.meta.pairing).toEqual({ code });
    expect(store.pendingCount).toBe(0);
    // Der Bestand und das Einzelstück Hochzeitsdatum (ohne Datum, Zeitstempel 1), das den Raum auch
    // bei leerem Bestand entstehen lässt.
    expect(store.get('wedding', WEDDING_ID)).toMatchObject({ updatedAt: 1, deleted: false });
    expect(store.get('wedding', WEDDING_ID)!.date).toBeUndefined();
    const room = server.rooms.get((await derivePairing(code)).roomId)!;
    expect(room.size).toBe(2);
    // Der Code selbst erreicht den Server nie.
    expect(JSON.stringify([...server.rooms.keys()])).not.toContain(code);
  });

  it('tritt nur einem Raum bei, in dem schon Daten liegen, und führt die Bestände zusammen', async () => {
    // Ohne eigene Daten: Das Erzeugen lässt den Raum trotzdem entstehen, das andere Gerät kann beitreten.
    expect(store.everything()).toHaveLength(0);
    await sync.start(server);
    const code = await sync.create();
    const other = await otherDevice(code);
    await other.store.create('guest', guest('Gast vom anderen Gerät'));
    await other.pass();
    await sync.unpair();
    expect(sync.status).toBe('unpaired');
    expect(store.meta.pairing).toBeUndefined();
    expect(store.meta.cursor).toBeUndefined();

    const calls = server.pushes;
    const wrong = await sync.create().then(() => sync.unpair()).then(() => '0000000000000000000000' + '00');
    expect(server.pushes).toBeGreaterThan(calls);
    expect(await sync.join(wrong)).toBe('empty');
    expect(sync.paired).toBe(false);

    await store.create('guest', guest('Eigener Gast'));
    expect(await sync.join(code)).toBe('ok');
    expect(store.list('guest').map((entry) => entry.name).sort()).toEqual(['Eigener Gast', 'Gast vom anderen Gerät']);
    await other.pass();
    expect(other.store.list('guest')).toHaveLength(2);
  });

  it('ist nach bestandener Raum-Prüfung gekoppelt, auch wenn der erste Abgleich scheitert, und holt ihn nach', async () => {
    await sync.start(server);
    const code = await sync.create();
    const other = await otherDevice(code);
    await other.store.create('guest', guest('Gast vom anderen Gerät'));
    await other.pass();
    await sync.unpair();

    // Die Raum-Prüfung (erster Abruf) gelingt, danach fällt das Netz aus.
    let pulls = 0;
    server.fault = (kind) => (kind === 'pull' && (pulls += 1) === 1 ? 'none' : 'before');
    expect(await sync.join(code)).toBe('ok');
    expect(sync.paired).toBe(true);
    expect(sync.status).toBe('offline');

    server.fault = () => 'none';
    await sync.now();
    expect(store.list('guest')).toHaveLength(1);
    expect(sync.status).toBe('current');
  });

  it('folgt das Gerät dem Umzug des anderen, gewinnt weiter die letzte Änderung', async () => {
    await sync.start(server);
    const code = await sync.create();
    const entry = await store.create('category', category('Alter Name'));
    await sync.now();
    const partner = await partnerMoves(code);
    // Die Korrektur entsteht, nachdem das andere Gerät zuletzt geholt hat – sie liegt nur hier.
    await store.update('category', entry.id, { name: 'Neuer Name' });
    await sync.now();
    expect(sync.status).toBe('moved');

    expect(await sync.join(partner.code)).toBe('ok');
    expect(store.get('category', entry.id)!.name).toBe('Neuer Name');
    await partner.pass();
    expect(partner.store.get('category', entry.id)!.name).toBe('Neuer Name');
  });

  it('führt den Budget-Start nur beim Beitreten zusammen, nicht beim Folgen eines Umzugs', async () => {
    const id = budgetIdForStart(templateCategoryId('catering'));
    const part = { title: '', categoryId: templateCategoryId('catering'), plan: 7000_00, currency: 'EUR', note: '' } as const;
    const { generateCode } = await import('../../src/lib/sync/code');
    const first = generateCode();
    const other = await otherDevice(first);
    await other.store.create('budgetItem', { ...part, title: 'Bankett' }, id);
    await other.pass();

    await sync.start(server);
    await store.create('budgetItem', part, id);
    await store.remove(id);
    expect(await sync.join(first)).toBe('ok');
    expect(store.get('budgetItem', id)?.title).toBe('Bankett');
    expect(store.meta.merging).toBeUndefined();

    // Das andere Gerät zieht um; währenddessen wird der Posten hier bewusst gelöscht.
    const partner = await partnerMoves(first);
    await store.remove(id);
    await sync.now();
    expect(sync.status).toBe('moved');
    expect(await sync.join(partner.code)).toBe('ok');
    expect(store.get('budgetItem', id)).toBeUndefined();
  });

  it('führt den Budget-Start auch dann zusammen, wenn zuerst der veraltete Code eingegeben wurde', async () => {
    const id = budgetIdForStart(templateCategoryId('catering'));
    const part = { title: '', categoryId: templateCategoryId('catering'), plan: 7000_00, currency: 'EUR', note: '' } as const;
    const { generateCode } = await import('../../src/lib/sync/code');
    const first = generateCode();
    const other = await otherDevice(first);
    await other.store.create('guest', guest('Gast Eins'));
    await other.pass();
    const partner = await partnerMoves(first);
    await partner.store.create('budgetItem', { ...part, title: 'Bankett' }, id);
    await partner.pass();

    await sync.start(server);
    await store.create('budgetItem', part, id);
    await store.remove(id);
    expect(await sync.join(first)).toBe('moved');
    expect(await sync.join(partner.code)).toBe('ok');
    expect(store.get('budgetItem', id)?.title).toBe('Bankett');
    await partner.pass();
    expect(partner.store.get('budgetItem', id)?.title).toBe('Bankett');
  });

  it('schützt den ausgearbeiteten Plan, wenn das andere iPhone neu eingerichtet ist und einen neuen Raum aufmacht', async () => {
    const id = budgetIdForStart(templateCategoryId('catering'));
    const part = { title: '', categoryId: templateCategoryId('catering'), plan: 7000_00, currency: 'EUR', note: '' } as const;
    const { generateCode } = await import('../../src/lib/sync/code');
    const first = await partnerRoom('Kategorie Dort');
    await sync.start(server);
    expect(await sync.join(first.code)).toBe('ok');
    await store.create('budgetItem', { ...part, title: 'Bankett' }, id);
    await sync.now();
    await sync.unpair();

    n += 1000; // eigener Speicher für das neu eingerichtete Gerät
    const code = generateCode();
    const fresh = await otherDevice(code);
    n -= 1000;
    await fresh.store.create('budgetItem', part, id);
    await fresh.store.remove(id);
    await fresh.pass();
    expect(await sync.join(code)).toBe('ok');
    expect(store.get('budgetItem', id)?.title).toBe('Bankett');
  });

  describe('Gerätewerte aus einem App-Stand, der das Zusammenführen noch nicht vermerkt', () => {
    const FULL = { date: '2028-03-04', nameA: 'Mẫu Ắng', nameB: 'Gast Eins', place: 'Hội An' };

    it('beigetreten, aber vor dem ersten Abruf aktualisiert: Die Bestände werden trotzdem zusammengeführt', async () => {
      const partner = await partnerRoom('Kategorie Dort');
      await partner.store.create('wedding', FULL, WEDDING_ID);
      await partner.pass();
      await store.create('wedding', { date: '2028-03-05' }, WEDDING_ID);
      await store.enqueueAll({ pairing: { code: partner.code }, pullFirst: true });
      await sync.start(server);
      await sync.now();
      expect(store.get('wedding', WEDDING_ID)).toMatchObject({ ...FULL, date: '2028-03-05' });
      await partner.pass();
      expect(partner.store.get('wedding', WEDDING_ID)).toMatchObject({ ...FULL, date: '2028-03-05' });
    });

    it('schon gekoppelt: Nach Lösen und Wiederkoppeln gilt weiter die letzte Änderung', async () => {
      const partner = await partnerRoom('Kategorie Dort');
      await store.enqueueAll({ pairing: { code: partner.code } });
      await sync.start(server);
      const budget = { amount: 20_000_00, currency: 'EUR' } as const;
      await store.create('wedding', { budget }, WEDDING_ID);
      await sync.now();
      await sync.unpair();
      await store.update('wedding', WEDDING_ID, { budget: { ...budget, amount: 25_000_00 } });
      expect(await sync.join(partner.code)).toBe('ok');
      expect(store.get('wedding', WEDDING_ID)?.budget?.amount).toBe(25_000_00);
    });
  });

  it('behandelt den Partner nach dem Lösen der Kopplung nicht wieder wie einen fremden', async () => {
    const id = budgetIdForStart(templateCategoryId('catering'));
    const part = { title: '', categoryId: templateCategoryId('catering'), plan: 7000_00, currency: 'EUR', note: '' } as const;
    const { generateCode } = await import('../../src/lib/sync/code');
    const code = generateCode();
    const other = await otherDevice(code);
    await other.store.create('budgetItem', part, id);
    await other.pass();
    await sync.start(server);
    expect(await sync.join(code)).toBe('ok');
    await sync.unpair();

    // Der Betrag ändert sich hier, solange die Kopplung gelöst ist: Das ist die jüngere Änderung.
    await store.update('budgetItem', id, { plan: 5200_00 });
    expect(await sync.join(code)).toBe('ok');
    expect(store.get('budgetItem', id)?.plan).toBe(5200_00);

    await sync.unpair();
    await other.pass();
    await other.store.remove(id);
    await other.pass();
    expect(await sync.join(code)).toBe('ok');
    expect(store.get('budgetItem', id)).toBeUndefined();
  });

  it('zieht in einem Schritt in den neuen Raum: scheitert das Schreiben, bleibt alles beim Alten', async () => {
    await sync.start(server);
    const code = await sync.create();
    await store.create('guest', guest('Gast Eins'));
    await sync.now();
    const partner = await partnerMoves(code);
    await sync.now();
    expect(sync.status).toBe('moved');
    const cursor = store.meta.cursor;
    expect(cursor).toBeGreaterThan(0);

    const { Database } = await import('../../src/lib/db/idb');
    const failing = vi.spyOn(Database.prototype, 'run').mockRejectedValueOnce(new Error('Speicher voll'));
    await expect(sync.join(partner.code)).rejects.toThrow('Speicher voll');
    failing.mockRestore();
    // Weder halb gekoppelt noch die Marke des alten Raums im neuen.
    expect(store.meta.pairing).toEqual({ code });
    expect(store.meta.moved).toBe(true);
    expect(store.meta.cursor).toBe(cursor);

    // Nach dem Neuladen gelingt derselbe Schritt, und nichts aus dem neuen Raum fehlt.
    sync.stop();
    await store.init({ dbName: `engine-${n}` });
    await sync.start(server);
    expect(await sync.join(partner.code)).toBe('ok');
    expect(store.meta.cursor).toBeGreaterThan(0);
    expect(store.meta.foreignMarker).toBeUndefined();
    expect(sync.status).toBe('current');
    expect(store.list('guest')).toHaveLength(1);
  });

  it('sendet beim Beitreten mit einem veralteten Code nichts in den verlassenen Raum', async () => {
    // Das andere Gerät ist umgezogen; im alten Raum liegt sein Vermerk. Dieses Gerät hat eigene
    // Daten und scannt noch einmal den alten Code (etwa von einem Bildschirmfoto).
    const { generateCode } = await import('../../src/lib/sync/code');
    const { leaveRoom } = await import('../../src/lib/sync/pass');
    const old = generateCode();
    const partner = await otherDevice(old);
    await partner.store.create('category', category('Kategorie Dort'));
    await partner.pass();
    const ctx: PassContext = { store: partner.store, server, pairing: await derivePairing(old), schemaVersion: SCHEMA_VERSION, sids: new Map() };
    expect(await leaveRoom(ctx, 'partner', Date.now())).toEqual({ state: 'left' });
    const room = server.rooms.get((await derivePairing(old)).roomId)!;
    const rows = room.size;

    await sync.start(server);
    await store.create('guest', guest('Gast Eins'));
    await store.create('guest', guest('Gast Zwei'));
    expect(await sync.join(old)).toBe('moved');
    // Der alte Code gilt als bekannt geworden: Vom eigenen Bestand ist nichts dort angekommen.
    expect(room.size).toBe(rows);
    expect(sync.status).toBe('moved');
    expect(store.pendingCount).toBeGreaterThan(0);
  });

  it('sendet auch nach einem Neustart nichts in den verlassenen Raum, wenn der erste Abgleich nach dem Beitreten scheiterte', async () => {
    const { generateCode } = await import('../../src/lib/sync/code');
    const { leaveRoom } = await import('../../src/lib/sync/pass');
    const old = generateCode();
    const partner = await otherDevice(old);
    await partner.store.create('category', category('Kategorie Dort'));
    await partner.pass();
    const ctx: PassContext = { store: partner.store, server, pairing: await derivePairing(old), schemaVersion: SCHEMA_VERSION, sids: new Map() };
    expect(await leaveRoom(ctx, 'partner', Date.now())).toEqual({ state: 'left' });
    const room = server.rooms.get((await derivePairing(old)).roomId)!;
    const rows = room.size;

    await sync.start(server);
    await store.create('guest', guest('Gast Eins'));
    // Die Raum-Prüfung (erster Abruf) gelingt, danach fällt das Netz aus.
    let pulls = 0;
    server.fault = (kind) => (kind === 'pull' && (pulls += 1) === 1 ? 'none' : 'before');
    expect(await sync.join(old)).toBe('ok');
    expect(sync.status).toBe('offline');

    // Die App wird beendet und ohne Netzprobleme neu gestartet.
    sync.stop();
    await store.init({ dbName: `engine-${n}` });
    server.fault = () => 'none';
    await sync.start(server);
    await sync.now();
    expect(sync.status).toBe('moved');
    expect(room.size).toBe(rows);
    expect(store.pendingCount).toBeGreaterThan(0);
  });

  it('holt nach einem Neustart zuerst und sendet danach, wenn der erste Abgleich nach dem Beitreten scheiterte', async () => {
    const partner = await partnerRoom('Kategorie Dort');
    await sync.start(server);
    await store.create('guest', guest('Gast Eins'));
    let pulls = 0;
    server.fault = (kind) => (kind === 'pull' && (pulls += 1) === 1 ? 'none' : 'before');
    expect(await sync.join(partner.code)).toBe('ok');
    expect(store.meta.pullFirst).toBe(true);

    sync.stop();
    await store.init({ dbName: `engine-${n}` });
    server.fault = () => 'none';
    await sync.start(server);
    await sync.now();
    expect(sync.status).toBe('current');
    // Der Vermerk gilt nur bis zum ersten gelungenen Durchgang.
    expect(store.meta.pullFirst).toBeUndefined();
    await partner.pass();
    expect(partner.store.list('guest').map((entry) => entry.name)).toEqual(['Gast Eins']);
    expect(store.list('category').map((entry) => entry.name)).toEqual(['Kategorie Dort']);
  });

  it('meldet beim Beitreten einen nicht erreichbaren Server und bleibt ungekoppelt', async () => {
    await sync.start(server);
    const code = await sync.create();
    await sync.unpair();
    server.fault = () => 'before';
    expect(await sync.join(code)).toBe('unreachable');
    expect(sync.paired).toBe(false);
  });

  it('zieht mit neuem Code um und hinterlässt dem anderen Gerät einen Vermerk', async () => {
    await sync.start(server);
    const oldCode = await sync.create();
    await store.create('guest', guest('Gast Eins'));
    await sync.now();
    const other = await otherDevice(oldCode);
    await other.pass();

    expect(await sync.move()).toBe('moved');
    const newCode = store.meta.pairing!.code;
    expect(newCode).not.toBe(oldCode);
    expect(parseCode(newCode)).toEqual({ code: newCode });
    expect(sync.moving).toBe(false);
    const newRoom = server.rooms.get((await derivePairing(newCode)).roomId)!;
    expect(newRoom.size).toBe(store.everything().length);
    expect((await other.pass()).state).toBe('moved');
  });

  it('merkt den Umzug vor, wenn der Server nicht erreichbar ist, und schließt ihn später ab', async () => {
    await sync.start(server);
    const code = await sync.create();
    const other = await otherDevice(code);
    server.fault = () => 'before';
    expect(await sync.move()).toBe('pending');
    expect(sync.moving).toBe(true);
    expect(sync.status).toBe('offline');
    expect(store.meta.pairing).toEqual({ code });

    // Bis zum Umzug sendet das Gerät im alten Raum nichts mehr außer dem Vermerk.
    const oldRoom = server.rooms.get((await derivePairing(code)).roomId)!;
    const before = oldRoom.size;
    await store.create('guest', guest('Gast Eins'));

    server.fault = () => 'none';
    await sync.now();
    expect(oldRoom.size).toBe(before + 1);
    expect(sync.moving).toBe(false);
    expect(sync.status).toBe('current');
    const newCode = store.meta.pairing!.code;
    expect(newCode).not.toBe(code);
    expect(server.rooms.get((await derivePairing(newCode)).roomId)!.size).toBe(store.everything().length);
    expect((await other.pass()).state).toBe('moved');
  });

  it('schließt den Umzug auch ab, wenn die Antwort auf den Vermerk verloren ging – ohne sich selbst als umgezogen zu melden', async () => {
    await sync.start(server);
    const code = await sync.create();
    await store.create('guest', guest('Gast Eins'));
    await sync.now();
    let pushes = 0;
    server.fault = (kind) => (kind === 'push' && (pushes += 1) === 1 ? 'after' : 'none');
    expect(await sync.move()).toBe('pending');
    // Der Vermerk liegt schon im alten Raum; der nächste Durchgang erkennt das und zieht um.
    await sync.now();
    expect(sync.status).toBe('current');
    expect(store.meta.moved).toBeUndefined();
    expect(sync.moving).toBe(false);
    const newCode = store.meta.pairing!.code;
    expect(newCode).not.toBe(code);
    expect(server.rooms.get((await derivePairing(newCode)).roomId)!.size).toBe(store.everything().length);
  });

  it('verliert nichts, wenn während des Umzugs noch ein Durchgang für den alten Raum läuft', async () => {
    await sync.start(server);
    await sync.create();
    await store.create('guest', guest('Gast Eins'));
    await store.create('guest', guest('Gast Zwei'));
    // Der laufende Durchgang hängt an seiner Sendung fest, während der Umzug beginnt.
    let release: () => void = () => undefined;
    let held = false;
    server.gate = (kind) => {
      if (kind !== 'push' || held) return Promise.resolve();
      held = true;
      return new Promise<void>((resolve) => (release = resolve));
    };
    const running = sync.now();
    await vi.waitFor(() => expect(held).toBe(true));
    const moving = sync.move();
    release();
    await running;
    expect(await moving).toBe('moved');

    expect(sync.status).toBe('current');
    expect(store.meta.moved).toBeUndefined();
    expect(store.pendingCount).toBe(0);
    const newRoom = server.rooms.get((await derivePairing(store.meta.pairing!.code)).roomId)!;
    expect(newRoom.size).toBe(store.everything().length);
    expect(store.list('guest')).toHaveLength(2);
  });

  it('hält an, wenn das andere Gerät umgezogen ist, bis ein neuer Code eingegeben wird', async () => {
    await sync.start(server);
    const code = await sync.create();
    const second = new SyncProbe(code);
    await second.moveAway();
    await sync.now();
    expect(sync.status).toBe('moved');
    const calls = server.pulls + server.pushes;
    await store.create('guest', guest('Gast Eins'));
    await sync.now();
    expect(server.pulls + server.pushes).toBe(calls);

    expect(await sync.join(second.newCode)).toBe('ok');
    expect(sync.status).toBe('current');
    expect(store.meta.moved).toBeUndefined();
  });

  it('bleibt im alten Raum und verlangt den neuen Code, wenn das andere Gerät zuerst umgezogen ist', async () => {
    await sync.start(server);
    const code = await sync.create();
    const second = new SyncProbe(code);
    // Der Vermerk des anderen liegt schon dort, dieses Gerät hat ihn noch nicht geholt.
    await second.moveAway();

    expect(await sync.move()).toBe('lost');
    expect(sync.status).toBe('moved');
    expect(sync.moving).toBe(false);
    expect(store.meta.pairing).toEqual({ code });
    // Ein zweiter Versuch ändert daran nichts.
    expect(await sync.move()).toBeUndefined();

    expect(await sync.join(second.newCode)).toBe('ok');
    expect(sync.status).toBe('current');
  });

  it('bleibt nach einer verlorenen Antwort das erste Gerät, auch wenn das andere inzwischen umziehen wollte', async () => {
    await sync.start(server);
    const code = await sync.create();
    let pushes = 0;
    server.fault = (kind) => (kind === 'push' && (pushes += 1) === 1 ? 'after' : 'none');
    expect(await sync.move()).toBe('pending');
    server.fault = () => 'none';

    // Das andere Gerät versucht denselben Schritt, sieht den Vermerk und bleibt.
    const { leaveRoom } = await import('../../src/lib/sync/pass');
    const other = await otherDevice(code);
    const ctx: PassContext = { store: other.store, server, pairing: await derivePairing(code), schemaVersion: SCHEMA_VERSION, sids: new Map() };
    expect(await leaveRoom(ctx, 'other', Date.now())).toEqual({ state: 'lost' });

    // Der zweite Versuch behält den Zeitstempel des Vermerks – und damit dessen Platz vor dem anderen.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await sync.now();
    expect(sync.status).toBe('current');
    expect(store.meta.moved).toBeUndefined();
    expect(store.meta.pairing!.code).not.toBe(code);
  });

  it('zieht auch um, wenn die Uhr des Geräts weit vorgeht (der Vermerk bekommt die Zeit des Servers)', async () => {
    await sync.start(server);
    const code = await sync.create();
    const other = await otherDevice(code);
    const real = Date.now();
    server.now = () => real;
    vi.spyOn(Date, 'now').mockReturnValue(real + 3 * 24 * 3600 * 1000);
    try {
      expect(await sync.move()).toBe('moved');
    } finally {
      vi.restoreAllMocks();
    }
    expect(sync.status).toBe('current');
    expect(store.meta.pairing!.code).not.toBe(code);
    expect((await other.pass()).state).toBe('moved');
  });

  it('sendet nach einem gescheiterten Schreiben nichts mehr, bis die App neu geladen ist', async () => {
    await sync.start(server);
    await sync.create();
    const { Database } = await import('../../src/lib/db/idb');
    const failing = vi.spyOn(Database.prototype, 'run').mockRejectedValueOnce(new Error('Speicher voll'));
    await expect(store.create('guest', guest('Gast Eins'))).rejects.toThrow();
    failing.mockRestore();
    expect(store.failed).toBe(true);

    await store.create('guest', guest('Gast Zwei'));
    const calls = server.pulls + server.pushes;
    await sync.now();
    expect(server.pulls + server.pushes).toBe(calls);
    // Der Status sagt es, statt „Aktuell“ oder „Ausstehend“ stehen zu lassen.
    expect(sync.status).toBe('stopped');
  });

  it('übersteht einen Neustart: Der Code bleibt, Raum und Schlüssel werden neu abgeleitet', async () => {
    await sync.start(server);
    const code = await sync.create();
    sync.stop();
    await store.init({ dbName: `engine-${n}` });
    await sync.start(server);
    expect(sync.status).not.toBe('unpaired');
    await store.create('guest', guest('Gast nach dem Neustart'));
    await sync.now();
    const other = await otherDevice(code);
    await other.pass();
    expect(other.store.list('guest')).toHaveLength(1);
  });
});

/** Ein zweites Gerät, das mit einem neuen Code umzieht (ohne den Speicher der App zu berühren). */
class SyncProbe {
  newCode = '';
  constructor(readonly code: string) {}

  async moveAway(name = 'Kategorie Zwei'): Promise<void> {
    const { pushMovedMarker } = await import('../../src/lib/sync/pass');
    const { generateCode } = await import('../../src/lib/sync/code');
    await pushMovedMarker({ server, pairing: await derivePairing(this.code), schemaVersion: SCHEMA_VERSION, sids: new Map() }, 'probe', Date.now());
    this.newCode = generateCode();
    const fresh = new Store();
    await fresh.init({ dbName: `engine-probe-${n}` });
    await fresh.create('category', category(name));
    await runPass({ store: fresh, server, pairing: await derivePairing(this.newCode), schemaVersion: SCHEMA_VERSION, sids: new Map() });
  }
}

describe('Koppeln im Formular', () => {
  async function enter(code: string): Promise<void> {
    render(JoinSheet, { onclose: () => undefined });
    await fireEvent.input(screen.getByLabelText(t('sync.join.codeLabel')), { target: { value: code } });
    await fireEvent.click(screen.getByRole('button', { name: t('sync.join.action') }));
    await screen.findByText(t('sync.join.success'));
  }

  it('endet nach dem ersten Abgleich mit der Bestätigung und schließt mit „Fertig“', async () => {
    const partner = await partnerRoom('Kategorie Dort');
    await sync.start(server);
    const onclose = vi.fn();
    render(JoinSheet, { onclose });
    await fireEvent.input(screen.getByLabelText(t('sync.join.codeLabel')), { target: { value: partner.code } });
    await fireEvent.click(screen.getByRole('button', { name: t('sync.join.action') }));
    await screen.findByText(t('sync.join.success'));
    expect(store.list('category').map((entry) => entry.name)).toEqual(['Kategorie Dort']);
    await fireEvent.click(screen.getByRole('button', { name: t('sync.join.finish') }));
    expect(onclose).toHaveBeenCalledOnce();
  });

  it('meldet „Gekoppelt“ erst, wenn der erste Abgleich die Daten des anderen gebracht hat', async () => {
    const partner = await partnerRoom('Kategorie Dort');
    await sync.start(server);
    // Die Raum-Prüfung (erster Abruf) gelingt, danach fällt das Netz aus.
    let pulls = 0;
    server.fault = (kind) => (kind === 'pull' && (pulls += 1) === 1 ? 'none' : 'before');
    render(JoinSheet, { onclose: () => undefined });
    await fireEvent.input(screen.getByLabelText(t('sync.join.codeLabel')), { target: { value: partner.code } });
    await fireEvent.click(screen.getByRole('button', { name: t('sync.join.action') }));

    await screen.findByText(t('sync.join.successPending'));
    expect(screen.queryByText(t('sync.join.success'))).toBeNull();
    expect(store.list('category')).toHaveLength(0);

    server.fault = () => 'none';
    await fireEvent.click(screen.getByRole('button', { name: t('sync.create.retry') }));
    await screen.findByText(t('sync.join.success'));
    expect(store.list('category').map((entry) => entry.name)).toEqual(['Kategorie Dort']);
  });

  it('meldet nicht „Gekoppelt“, solange der Abgleich wegen einer neueren App ruht', async () => {
    const partner = await partnerRoom('Kategorie Dort');
    // Im Raum liegen Daten einer neueren App: Dieses Gerät holt nichts, bis es aktualisiert ist.
    const newer = new Store();
    await newer.init({ dbName: `engine-newer-join-${n}`, schemaVersion: SCHEMA_VERSION + 1 });
    await newer.create('guest', guest('Gast aus der neuen App'));
    await runPass({ store: newer, server, pairing: await derivePairing(partner.code), schemaVersion: SCHEMA_VERSION + 1, sids: new Map() });

    await sync.start(server);
    render(JoinSheet, { onclose: () => undefined });
    await fireEvent.input(screen.getByLabelText(t('sync.join.codeLabel')), { target: { value: partner.code } });
    await fireEvent.click(screen.getByRole('button', { name: t('sync.join.action') }));

    await screen.findByText(t('sync.join.pairedWaiting'));
    expect(sync.status).toBe('needsUpdate');
    expect(screen.getByText(t('sync.detail.needsUpdate'))).toBeTruthy();
    expect(screen.queryByText(t('sync.join.success'))).toBeNull();
    // Kein „Erneut versuchen“: Das hülfe hier nicht.
    expect(screen.queryByRole('button', { name: t('sync.create.retry') })).toBeNull();
  });

  it('sagt beim Warten, wenn der Abgleich angehalten ist, statt weiter auf den Server zu verweisen', async () => {
    const partner = await partnerRoom('Kategorie Dort');
    await sync.start(server);
    let pulls = 0;
    server.fault = (kind) => (kind === 'pull' && (pulls += 1) === 1 ? 'none' : 'before');
    render(JoinSheet, { onclose: () => undefined });
    await fireEvent.input(screen.getByLabelText(t('sync.join.codeLabel')), { target: { value: partner.code } });
    await fireEvent.click(screen.getByRole('button', { name: t('sync.join.action') }));
    await screen.findByText(t('sync.join.successPending'));

    // Ein Schreiben in den Speicher scheitert: Bis zum Neuladen wird nicht abgeglichen.
    const { Database } = await import('../../src/lib/db/idb');
    const failing = vi.spyOn(Database.prototype, 'run').mockRejectedValueOnce(new Error('Speicher voll'));
    await expect(store.create('guest', guest('Gast Eins'))).rejects.toThrow();
    failing.mockRestore();

    await screen.findByText(t('sync.join.pairedWaiting'));
    expect(screen.getByText(t('sync.detail.stopped'))).toBeTruthy();
    expect(screen.queryByText(t('sync.join.successPending'))).toBeNull();
    expect(screen.queryByRole('button', { name: t('sync.create.retry') })).toBeNull();
  });

  it('meldet einen veralteten Code und bleibt bei der Eingabe', async () => {
    const { generateCode } = await import('../../src/lib/sync/code');
    const { leaveRoom } = await import('../../src/lib/sync/pass');
    const old = generateCode();
    const partner = await otherDevice(old);
    await partner.store.create('category', category('Kategorie Dort'));
    await partner.pass();
    const ctx: PassContext = { store: partner.store, server, pairing: await derivePairing(old), schemaVersion: SCHEMA_VERSION, sids: new Map() };
    await leaveRoom(ctx, 'partner', Date.now());

    await sync.start(server);
    render(JoinSheet, { onclose: () => undefined });
    await fireEvent.input(screen.getByLabelText(t('sync.join.codeLabel')), { target: { value: old } });
    await fireEvent.click(screen.getByRole('button', { name: t('sync.join.action') }));
    await screen.findByText(t('sync.join.problems.moved'));
    expect(screen.queryByText(t('sync.join.success'))).toBeNull();
    expect(screen.getByLabelText(t('sync.join.codeLabel'))).toBeTruthy();
  });

  it('geht zurück zur Eingabe, wenn der nachgeholte Abgleich zeigt, dass der Code veraltet ist', async () => {
    const partner = await partnerRoom('Kategorie Dort');
    await sync.start(server);
    let pulls = 0;
    server.fault = (kind) => (kind === 'pull' && (pulls += 1) === 1 ? 'none' : 'before');
    render(JoinSheet, { onclose: () => undefined });
    await fireEvent.input(screen.getByLabelText(t('sync.join.codeLabel')), { target: { value: partner.code } });
    await fireEvent.click(screen.getByRole('button', { name: t('sync.join.action') }));
    await screen.findByText(t('sync.join.successPending'));

    // Während dieses Gerät wartet, zieht das andere auf einen neuen Code um.
    server.fault = () => 'none';
    const moved = await partnerMoves(partner.code);
    await fireEvent.click(screen.getByRole('button', { name: t('sync.create.retry') }));

    await screen.findByText(t('sync.join.problems.moved'));
    expect(sync.status).toBe('moved');
    expect(screen.queryByText(t('sync.join.pairedWaiting'))).toBeNull();
    expect(screen.queryByText(t('sync.join.success'))).toBeNull();
    // Mit dem neuen Code im selben Formular weiter bis zur Bestätigung.
    await fireEvent.input(screen.getByLabelText(t('sync.join.codeLabel')), { target: { value: moved.code } });
    await fireEvent.click(screen.getByRole('button', { name: t('sync.join.action') }));
    await screen.findByText(t('sync.join.success'));
    expect(store.list('category').map((entry) => entry.name)).toEqual(['Kategorie Dort']);
  });
});
