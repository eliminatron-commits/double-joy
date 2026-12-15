// Der geltende Wechselkurs. Der Tageskurs wird online geholt und mit Datum auf dem Gerät gemerkt;
// der manuelle Kurs aus den Einstellungen ist Rückfall.

import { store, type CachedRate } from '../db/store.svelte';
import { manualRate } from '../data.svelte';
import { CONFIRM_WITHIN, isPlausible, MAX_JUMP, MAX_SOURCE_AGE_DAYS, RATE_SOURCES, type RateSource } from './sources';

export interface EffectiveRate {
  /** VND je 1 EUR. */
  rate: number;
  /** `daily`: aktueller Tageskurs · `manual`: manueller Kurs · `stale`: älterer Tageskurs ohne manuellen Kurs. */
  kind: 'daily' | 'manual' | 'stale';
  /** Bei Tageskursen: Tag und Name der Quelle. */
  sourceDate?: string;
  source?: string;
}

const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** Regel: Tageskurs höchstens 7 Tage alt → sonst manueller Kurs → sonst älterer Tageskurs → keiner. */
export function resolveRate(
  cached: CachedRate | undefined,
  manual: number | undefined,
  now: number = Date.now(),
): EffectiveRate | undefined {
  const fresh = cached && daysBetween(cached.sourceDate, utcDay(now)) <= MAX_SOURCE_AGE_DAYS;
  if (cached && fresh) {
    return { rate: cached.rate, kind: 'daily', sourceDate: cached.sourceDate, source: cached.source };
  }
  if (manual !== undefined && Number.isFinite(manual) && manual > 0) return { rate: manual, kind: 'manual' };
  if (cached) return { rate: cached.rate, kind: 'stale', sourceDate: cached.sourceDate, source: cached.source };
  return undefined;
}

/** Der geltende Kurs (reaktiv) oder undefined, wenn es weder Tageskurs noch manuellen Kurs gibt. */
export function effectiveRate(): EffectiveRate | undefined {
  return resolveRate(store.meta.rate, manualRate());
}

/** Kurzform für Auswertungen: nur die Zahl. */
export function currentRate(): number | undefined {
  return effectiveRate()?.rate;
}

const TIMEOUT_MS = 5000;
const RETRY_AFTER_MS = 60 * 60 * 1000;

async function fetchQuote(source: RateSource): Promise<CachedRate> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // Ohne eigene Kopfzeilen bleibt es eine einfache Anfrage; `no-store`, weil die Quellen lange
    // Cache-Zeiten senden und der Browser sonst offline einen alten Kurs als neu ausgäbe.
    const response = await fetch(source.url, { cache: 'no-store', credentials: 'omit', signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const quote = source.parse(await response.json());
    const now = Date.now();
    if (!isPlausible(quote, utcDay(now))) throw new Error('Kurs nicht plausibel');
    return { ...quote, fetchedAt: now, source: source.name };
  } finally {
    clearTimeout(timer);
  }
}

let running: Promise<void> | undefined;
let runningForced = false;

async function refresh(force: boolean): Promise<void> {
  const now = Date.now();
  const cached = store.meta.rate;
  const fetchedToday = cached && utcDay(cached.fetchedAt) === utcDay(now);
  const triedRecently = now - (store.meta.rateAttemptAt ?? 0) < RETRY_AFTER_MS;
  if (!force && (fetchedToday || triedRecently)) return;
  await store.setMeta('rateAttemptAt', now);
  const apart = (a: number, b: number): number => Math.abs(a - b) / b;
  /** Ein Kurs, der stark vom gemerkten abweicht: glaubhaft erst, wenn die andere Quelle ihn bestätigt. */
  let suspect: CachedRate | undefined;
  for (const source of RATE_SOURCES) {
    try {
      const quote = await fetchQuote(source);
      if (cached && apart(quote.rate, cached.rate) > MAX_JUMP) {
        if (suspect && apart(quote.rate, suspect.rate) <= CONFIRM_WITHIN) {
          await store.setMeta('rate', quote);
          return;
        }
        suspect ??= quote;
        continue;
      }
      await store.setMeta('rate', quote);
      return;
    } catch {
      // nächste Quelle versuchen
    }
  }
}

/**
 * Holt den Tageskurs, wenn der gemerkte von einem früheren Tag stammt und der letzte Versuch über
 * eine Stunde her ist. Fehler jeder Art bleiben folgenlos: Es gilt weiter der gemerkte Kurs.
 */
export function refreshRate(force = false): Promise<void> {
  // Ein laufender, nicht erzwungener Abruf kann ohne Anfrage enden; der erzwungene folgt ihm dann.
  if (running && force && !runningForced) return running.then(() => refreshRate(true));
  if (!running) {
    runningForced = force;
    // Das Zurücksetzen hängt an `finally` der Zusage, nicht im Rumpf: Endet der Rumpf ohne `await`,
    // liefe ein Zurücksetzen dort vor der Zuweisung und die Sperre bliebe für immer gesetzt.
    running = refresh(force).finally(() => {
      running = undefined;
    });
  }
  return running;
}

export function startRates(): void {
  void refreshRate();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refreshRate();
  });
}
