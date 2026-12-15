import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { refreshRate, resolveRate } from '../../src/lib/rates/rates.svelte';
import { exchangeRateApi, frankfurter, isPlausible } from '../../src/lib/rates/sources';

const NOW = Date.parse('2027-03-10T09:00:00Z');
const cached = (sourceDate: string, rate = 28_000) => ({ rate, sourceDate, fetchedAt: Date.parse(`${sourceDate}T08:00:00Z`), source: 'frankfurter' });

describe('Quellen', () => {
  it('liest die Antwort der Hauptquelle', () => {
    expect(frankfurter.parse({ date: '2027-03-10', base: 'EUR', quote: 'VND', rate: 28016 })).toEqual({ rate: 28016, sourceDate: '2027-03-10' });
  });

  it('lehnt unerwartete Antworten der Hauptquelle ab', () => {
    expect(() => frankfurter.parse({ message: 'not found' })).toThrow();
    expect(() => frankfurter.parse({ date: '2027-03-10', base: 'USD', quote: 'VND', rate: 26000 })).toThrow();
    expect(() => frankfurter.parse({ date: '2027-03-10', base: 'EUR', quote: 'VND', rate: '28016' })).toThrow();
    expect(() => frankfurter.parse([{ date: '2027-03-10', base: 'EUR', quote: 'VND', rate: 28016 }])).toThrow();
    expect(() => frankfurter.parse(null)).toThrow();
  });

  it('liest die Antwort der Ersatzquelle', () => {
    const body = { result: 'success', base_code: 'EUR', time_last_update_unix: Date.parse('2027-03-10T00:02:31Z') / 1000, rates: { VND: 27969.696906, USD: 1.05 } };
    expect(exchangeRateApi.parse(body)).toEqual({ rate: 27969.696906, sourceDate: '2027-03-10' });
    expect(() => exchangeRateApi.parse({ result: 'error', 'error-type': 'unsupported-code' })).toThrow();
    expect(() => exchangeRateApi.parse({ result: 'success', base_code: 'EUR', rates: {} })).toThrow();
  });

  it('prüft Bereich und Datum', () => {
    expect(isPlausible({ rate: 28_000, sourceDate: '2027-03-10' }, '2027-03-10')).toBe(true);
    expect(isPlausible({ rate: 28_000, sourceDate: '2027-03-03' }, '2027-03-10')).toBe(true);
    expect(isPlausible({ rate: 28_000, sourceDate: '2027-03-02' }, '2027-03-10')).toBe(false); // zu alt
    expect(isPlausible({ rate: 28_000, sourceDate: '2027-03-12' }, '2027-03-10')).toBe(false); // Zukunft
    expect(isPlausible({ rate: 280, sourceDate: '2027-03-10' }, '2027-03-10')).toBe(false); // Faktor 100
    expect(isPlausible({ rate: 2_800_000, sourceDate: '2027-03-10' }, '2027-03-10')).toBe(false);
    expect(isPlausible({ rate: Number.NaN, sourceDate: '2027-03-10' }, '2027-03-10')).toBe(false);
  });
});

describe('Geltender Kurs', () => {
  it('nimmt den Tageskurs, solange er höchstens 7 Tage alt ist', () => {
    expect(resolveRate(cached('2027-03-10'), 27_000, NOW)).toMatchObject({ rate: 28_000, kind: 'daily', sourceDate: '2027-03-10' });
    expect(resolveRate(cached('2027-03-03'), 27_000, NOW)).toMatchObject({ kind: 'daily' });
  });

  it('fällt bei älterem Tageskurs auf den manuellen Kurs zurück', () => {
    expect(resolveRate(cached('2027-03-02'), 27_000, NOW)).toEqual({ rate: 27_000, kind: 'manual' });
    expect(resolveRate(undefined, 27_000, NOW)).toEqual({ rate: 27_000, kind: 'manual' });
  });

  it('nutzt offline ohne manuellen Kurs den letzten Tageskurs mit Datum', () => {
    expect(resolveRate(cached('2027-01-15'), undefined, NOW)).toMatchObject({ rate: 28_000, kind: 'stale', sourceDate: '2027-01-15' });
  });

  it('hat ohne jeden Kurs keinen', () => {
    expect(resolveRate(undefined, undefined, NOW)).toBeUndefined();
    expect(resolveRate(undefined, 0, NOW)).toBeUndefined();
  });
});

describe('Abruf', () => {
  let n = 0;
  const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

  beforeEach(async () => {
    n += 1;
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    await store.init({ dbName: `rates-${n}` });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('merkt sich den Kurs der Hauptquelle mit Datum', async () => {
    const fetchMock = vi.fn(() => ok({ date: '2027-03-10', base: 'EUR', quote: 'VND', rate: 28016 }));
    vi.stubGlobal('fetch', fetchMock);
    await refreshRate();
    expect(store.meta.rate).toEqual({ rate: 28016, sourceDate: '2027-03-10', fetchedAt: NOW, source: 'frankfurter' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]).toEqual([frankfurter.url, expect.objectContaining({ cache: 'no-store', credentials: 'omit' })]);
  });

  it('weicht auf die Ersatzquelle aus, wenn die Hauptquelle ausfällt oder Unsinn liefert', async () => {
    const fetchMock = vi.fn((url: string) =>
      url === frankfurter.url
        ? ok({ date: '2027-03-10', base: 'EUR', quote: 'VND', rate: 280.16 })
        : ok({ result: 'success', base_code: 'EUR', time_last_update_unix: NOW / 1000, rates: { VND: 27970 } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    await refreshRate();
    expect(store.meta.rate).toMatchObject({ rate: 27970, source: 'er-api' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('glaubt einem Sprung von mehr als 10 % erst, wenn die zweite Quelle ihn bestätigt', async () => {
    const er = (rate: number) => ok({ result: 'success', base_code: 'EUR', time_last_update_unix: NOW / 1000, rates: { VND: rate } });
    const fr = (rate: number) => ok({ date: '2027-03-10', base: 'EUR', quote: 'VND', rate });

    // Nur die Hauptquelle springt (fehlerhafter Wert): Es gilt der Wert der Ersatzquelle.
    await store.setMeta('rate', cached('2027-03-08'));
    const before = store.meta.rate!.rate;
    vi.stubGlobal('fetch', vi.fn((url: string) => (url === frankfurter.url ? fr(before * 1.5) : er(before * 1.01))));
    await refreshRate(true);
    expect(store.meta.rate).toMatchObject({ rate: before * 1.01, source: 'er-api' });

    // Die Hauptquelle springt und die Ersatzquelle fällt aus: Der gemerkte Kurs bleibt.
    await store.setMeta('rate', cached('2027-03-08'));
    vi.stubGlobal('fetch', vi.fn((url: string) => (url === frankfurter.url ? fr(before * 1.5) : Promise.reject(new TypeError('Load failed')))));
    await refreshRate(true);
    expect(store.meta.rate).toEqual(cached('2027-03-08'));

    // Beide Quellen melden denselben Sprung: Er ist echt.
    vi.stubGlobal('fetch', vi.fn((url: string) => (url === frankfurter.url ? fr(before * 1.2) : er(before * 1.21))));
    await refreshRate(true);
    expect(store.meta.rate).toMatchObject({ rate: before * 1.21, source: 'er-api' });
  });

  it('behält offline den gemerkten Kurs und versucht es frühestens nach einer Stunde erneut', async () => {
    await store.setMeta('rate', cached('2027-03-08'));
    const fetchMock = vi.fn(() => Promise.reject(new TypeError('Load failed')));
    vi.stubGlobal('fetch', fetchMock);
    await refreshRate();
    expect(store.meta.rate).toEqual(cached('2027-03-08'));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await refreshRate();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.setSystemTime(NOW + 61 * 60 * 1000);
    await refreshRate();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('holt am selben Tag nicht noch einmal', async () => {
    await store.setMeta('rate', { ...cached('2027-03-10'), fetchedAt: NOW - 1000 });
    const fetchMock = vi.fn(() => ok({}));
    vi.stubGlobal('fetch', fetchMock);
    await refreshRate();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
