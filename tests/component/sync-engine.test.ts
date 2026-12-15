// Der Abgleich der App mit Auslösern, Status und Kopplung – gegen einen Server im Arbeitsspeicher.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Store, store } from '../../src/lib/db/store.svelte';
import { profileId } from '../../src/lib/model/ids';
import { parseCode } from '../../src/lib/sync/code';
import { derivePairing } from '../../src/lib/sync/crypto';
import { sync } from '../../src/lib/sync/engine.svelte';
import { runPass, type PassContext } from '../../src/lib/sync/pass';
import { FakeServer } from '../unit/helpers/fake-server';

let n = 0;
let server: FakeServer;

const guest = (name: string) =>
  ({ name, side: 'both', household: '', status: 'open', companions: 0, note: '', fromGermany: false }) as const;

/** Ein zweites Gerät mit eigenem Speicher im selben Raum. */
async function otherDevice(code: string): Promise<{ store: Store; pass: () => ReturnType<typeof runPass> }> {
  const other = new Store();
  await other.init({ dbName: `engine-other-${n}` });
  const ctx: PassContext = { store: other, server, pairing: await derivePairing(code), schemaVersion: 1, sids: new Map() };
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
  sync.stop();
  vi.useRealTimers();
});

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
    await newer.init({ dbName: `engine-newer-${n}`, schemaVersion: 2 });
    await newer.create('guest', guest('Gast aus der neuen App'));
    await runPass({ store: newer, server, pairing: await derivePairing(code), schemaVersion: 2, sids: new Map() });

    await sync.now();
    expect(sync.status).toBe('needsUpdate');
    const calls = server.pulls + server.pushes;
    await store.create('guest', guest('Gast Eins'));
    await sync.now();
    expect(server.pulls + server.pushes).toBe(calls);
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
  it('erzeugt einen gültigen Code, macht dieses Gerät zu Profil A und sendet den Bestand', async () => {
    await store.create('guest', guest('Gast Eins'));
    await sync.start(server);
    const code = await sync.create();
    expect(parseCode(code)).toEqual({ code });
    expect(store.meta.pairing).toEqual({ code });
    expect(store.meta.myProfile).toBe('a');
    expect(store.get('profile', profileId('a'))).toBeDefined();
    expect(store.pendingCount).toBe(0);
    const room = server.rooms.get((await derivePairing(code)).roomId)!;
    expect(room.size).toBe(2);
    // Der Code selbst erreicht den Server nie.
    expect(JSON.stringify([...server.rooms.keys()])).not.toContain(code);
  });

  it('tritt nur einem Raum bei, in dem schon Daten liegen, und führt die Bestände zusammen', async () => {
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

    const newCode = await sync.move();
    expect(newCode).toBeDefined();
    expect(newCode).not.toBe(oldCode);
    expect(store.meta.pairing).toEqual({ code: newCode });
    const newRoom = server.rooms.get((await derivePairing(newCode!)).roomId)!;
    expect(newRoom.size).toBe(store.everything().length);
    expect((await other.pass()).state).toBe('moved');
  });

  it('bleibt im alten Raum, wenn der Vermerk nicht geschrieben werden kann', async () => {
    await sync.start(server);
    const code = await sync.create();
    server.fault = () => 'before';
    expect(await sync.move()).toBeUndefined();
    expect(store.meta.pairing).toEqual({ code });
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

  async moveAway(): Promise<void> {
    const { pushMovedMarker } = await import('../../src/lib/sync/pass');
    const { generateCode } = await import('../../src/lib/sync/code');
    await pushMovedMarker({ server, pairing: await derivePairing(this.code), schemaVersion: 1, sids: new Map() }, Date.now());
    this.newCode = generateCode();
    const fresh = new Store();
    await fresh.init({ dbName: `engine-probe-${n}` });
    await fresh.create('profile', { name: 'Profil Zwei' }, profileId('b'));
    await runPass({ store: fresh, server, pairing: await derivePairing(this.newCode), schemaVersion: 1, sids: new Map() });
  }
}
