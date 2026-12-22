import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyUpdate,
  CHECK_TIMEOUT_MS,
  checkForUpdate,
  initUpdates,
  MIN_CHECK_INTERVAL_MS,
  resetUpdatesForTest,
  update,
} from '../../src/lib/pwa/update.svelte';

/** Nachgebildete Registrierung, wie sie der Browser liefert. */
class FakeWorker extends EventTarget {
  state = 'installed';
  posted: unknown[] = [];
  postMessage(message: unknown): void {
    this.posted.push(message);
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = new FakeWorker();
  updateCalls = 0;
  /** Was die nächste Suche findet. */
  next: 'same' | 'new' | 'offline' | 'hangs' = 'same';
  async update(): Promise<void> {
    this.updateCalls += 1;
    if (this.next === 'hangs') return new Promise(() => undefined);
    if (this.next === 'offline') throw new TypeError('Load failed');
    if (this.next === 'new') {
      this.waiting = new FakeWorker();
      this.dispatchEvent(new Event('updatefound'));
    }
  }
}

class FakeContainer extends EventTarget {
  controller: object | null = {};
  registered: { url: string; options: RegistrationOptions }[] = [];
  constructor(readonly registration: FakeRegistration | undefined) {
    super();
  }
  async register(url: string, options: RegistrationOptions): Promise<FakeRegistration | undefined> {
    this.registered.push({ url, options });
    return this.registration;
  }
}

function install(container: FakeContainer | undefined): void {
  Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true });
}

let reg: FakeRegistration;
let container: FakeContainer;
let reloads = 0;
const options = { enabled: true, base: '/double-joy/', reload: () => (reloads += 1) };

beforeEach(() => {
  resetUpdatesForTest();
  vi.useFakeTimers({ now: 1_000_000, toFake: ['Date'] });
  reg = new FakeRegistration();
  container = new FakeContainer(reg);
  install(container);
  reloads = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Registrierung', () => {
  it('meldet die sw.js unter dem Basispfad an und umgeht den HTTP-Cache', async () => {
    await initUpdates(options);
    expect(container.registered).toEqual([
      { url: '/double-joy/sw.js', options: { scope: '/double-joy/', type: 'classic', updateViaCache: 'none' } },
    ]);
    expect(update.available).toBe(false);
  });

  it('tut außerhalb des Produktions-Builds nichts', async () => {
    await initUpdates({ ...options, enabled: false });
    expect(container.registered).toEqual([]);
  });

  it('verträgt eine fehlende Registrierung', async () => {
    container = new FakeContainer(undefined);
    install(container);
    await initUpdates(options);
    expect(update.check).toBe('unsupported');
    expect(await checkForUpdate(true)).toBe('unsupported');
  });

  it('zeigt bei der allerersten Installation keinen Hinweis', async () => {
    reg.active = null;
    reg.waiting = new FakeWorker();
    await initUpdates(options);
    expect(update.available).toBe(false);
  });

  it('zeigt den Hinweis, wenn beim Start schon eine neue Version wartet', async () => {
    reg.waiting = new FakeWorker();
    await initUpdates(options);
    expect(update.available).toBe(true);
  });
});

describe('Suche', () => {
  it('meldet „aktuell“, „neue Version“ und „nicht möglich“', async () => {
    await initUpdates(options);
    expect(await checkForUpdate(true)).toBe('current');
    reg.next = 'offline';
    expect(await checkForUpdate(true)).toBe('error');
    expect(update.available).toBe(false);
    reg.next = 'new';
    expect(await checkForUpdate(true)).toBe('available');
    expect(update.available).toBe(true);
  });

  it('gibt eine Suche auf, die der Browser nie beendet, und lässt sich danach neu starten', async () => {
    vi.useFakeTimers({ now: 1_000_000, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    await initUpdates(options);
    reg.next = 'hangs';
    const search = checkForUpdate(true);
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS - 1);
    expect(update.check).toBe('checking');
    await vi.advanceTimersByTimeAsync(1);
    expect(await search).toBe('error');
    reg.next = 'same';
    expect(await checkForUpdate(true)).toBe('current');
  });

  it('sucht bei Rückkehr in die App höchstens einmal pro Minute', async () => {
    await initUpdates(options);
    const back = () => document.dispatchEvent(new Event('visibilitychange'));
    back();
    await vi.waitFor(() => expect(reg.updateCalls).toBe(1));
    back();
    back();
    await Promise.resolve();
    expect(reg.updateCalls).toBe(1);

    vi.setSystemTime(1_000_000 + MIN_CHECK_INTERVAL_MS + 1);
    back();
    await vi.waitFor(() => expect(reg.updateCalls).toBe(2));
  });

  it('drosselt den Knopf nicht', async () => {
    await initUpdates(options);
    await checkForUpdate(true);
    await checkForUpdate(true);
    expect(reg.updateCalls).toBe(2);
  });
});

describe('Übernahme', () => {
  it('lädt nicht automatisch neu: Die neue Version wartet auf das Tippen', async () => {
    await initUpdates(options);
    reg.next = 'new';
    await checkForUpdate(true);
    expect(reg.waiting!.posted).toEqual([]);
    expect(reloads).toBe(0);
  });

  it('schickt auf Tippen die Nachricht und lädt bei controllerchange genau einmal neu', async () => {
    await initUpdates(options);
    reg.next = 'new';
    await checkForUpdate(true);
    applyUpdate();
    expect(reg.waiting!.posted).toEqual([{ type: 'SKIP_WAITING' }]);
    container.dispatchEvent(new Event('controllerchange'));
    container.dispatchEvent(new Event('controllerchange'));
    expect(reloads).toBe(1);
  });

  it('lädt beim ersten Start nicht neu, wenn der Worker die Seite übernimmt', async () => {
    container.controller = null;
    await initUpdates(options);
    container.dispatchEvent(new Event('controllerchange'));
    expect(reloads).toBe(0);
    // Erst ein späterer Wechsel ist ein Update.
    container.dispatchEvent(new Event('controllerchange'));
    expect(reloads).toBe(1);
  });
});
