// Quellen für den Tageskurs EUR → VND. Beide liefern VND ohne Schlüssel und erlauben den Abruf
// aus dem Browser. Jede Quelle ist ein kleiner Adapter, damit ein Wechsel wenige Zeilen bleibt.

export interface RateQuote {
  /** VND je 1 EUR. */
  rate: number;
  /** Tag, für den die Quelle den Kurs nennt (JJJJ-MM-TT). */
  sourceDate: string;
}

export interface RateSource {
  name: string;
  url: string;
  /** Liest die Antwort; wirft bei unerwarteter Form. */
  parse(body: unknown): RateQuote;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function fail(source: string): never {
  throw new Error(`Unerwartete Antwort von ${source}`);
}

export const frankfurter: RateSource = {
  name: 'frankfurter',
  url: 'https://api.frankfurter.dev/v2/rate/EUR/VND',
  parse(body) {
    const data = body as { base?: unknown; quote?: unknown; rate?: unknown; date?: unknown } | null;
    if (!data || data.base !== 'EUR' || data.quote !== 'VND') fail('frankfurter');
    if (typeof data.rate !== 'number' || typeof data.date !== 'string' || !DAY.test(data.date)) fail('frankfurter');
    return { rate: data.rate, sourceDate: data.date };
  },
};

export const exchangeRateApi: RateSource = {
  name: 'er-api',
  url: 'https://open.er-api.com/v6/latest/EUR',
  parse(body) {
    const data = body as {
      result?: unknown;
      base_code?: unknown;
      rates?: { VND?: unknown };
      time_last_update_unix?: unknown;
    } | null;
    if (!data || data.result !== 'success' || data.base_code !== 'EUR') fail('er-api');
    const rate = data.rates?.VND;
    const updated = data.time_last_update_unix;
    if (typeof rate !== 'number' || typeof updated !== 'number') fail('er-api');
    return { rate, sourceDate: new Date(updated * 1000).toISOString().slice(0, 10) };
  },
};

/** Reihenfolge: Hauptquelle, dann Ersatz. */
export const RATE_SOURCES: readonly RateSource[] = [frankfurter, exchangeRateApi];

/** Für die zweite Quelle verlangen deren Bedingungen einen sichtbaren Quellenhinweis mit Link. */
export const ATTRIBUTION: Record<string, { label: string; href: string } | undefined> = {
  'er-api': { label: 'Rates By Exchange Rate API', href: 'https://www.exchangerate-api.com' },
};

/** Plausibler Bereich für VND je 1 EUR; alles außerhalb gilt als Fehler der Quelle. */
export const RATE_RANGE = { min: 15_000, max: 60_000 } as const;
/** Ein Kurs der Quelle darf höchstens so viele Tage alt sein. */
export const MAX_SOURCE_AGE_DAYS = 7;

/** Weicht ein neuer Kurs stärker vom gemerkten ab, muss ihn die zweite Quelle bestätigen. */
export const MAX_JUMP = 0.1;
/** So nah müssen zwei Quellen beieinander liegen, damit ein Sprung als bestätigt gilt. */
export const CONFIRM_WITHIN = 0.02;

/** Prüft einen gelieferten Kurs gegen Bereich und Datum. */
export function isPlausible(quote: RateQuote, todayUtc: string): boolean {
  if (!Number.isFinite(quote.rate) || quote.rate < RATE_RANGE.min || quote.rate > RATE_RANGE.max) return false;
  const age = (Date.parse(todayUtc) - Date.parse(quote.sourceDate)) / 86_400_000;
  return Number.isFinite(age) && age >= -1 && age <= MAX_SOURCE_AGE_DAYS;
}
