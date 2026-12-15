// Abgleichs-Server: genau zwei Endpunkte für verschlüsselte Datensätze. Der Server entschlüsselt
// nichts und protokolliert weder Räume noch Kennungen noch Inhalte.

export interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
  // Rate-Limiting-Bindungen sind optional (V9): Fehlen sie, zählt D1 nur die POSTs.
  RATE_POST?: RateLimit;
  RATE_GET?: RateLimit;
}

const ROUTE = /^\/v1\/rooms\/([0-9a-f]{64})\/changes$/;
const SID = /^[A-Za-z0-9_-]{22}$/;
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const DIGITS = /^[0-9]{1,16}$/;

const MAX_BODY_BYTES = 256 * 1024;
const MAX_CHANGES = 100;
// Der größte Datensatz, den die Längengrenzen der Eingabefelder zulassen, bleibt darunter
// (geprüft in tests/unit/sync-pass.test.ts).
const MAX_DATA_CHARS = 64 * 1024;
const MAX_PAGE_ROWS = 200;
const MAX_PAGE_CHARS = 256 * 1024;
const MAX_FUTURE_MS = 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 60_000;
const POSTS_PER_WINDOW = 60;
// Die Bindung nennt keine Restzeit; ihr Zeitraum ist 60 s.
const BINDING_RETRY_AFTER_S = 60;
// WebKit begrenzt das Zwischenspeichern der Vorabanfrage ohnehin auf 600 s.
const PREFLIGHT_MAX_AGE_S = 600;

// Letzte Änderung gewinnt nach dem Zeitstempel des Geräts. Gleich alt schreibt nicht: Wiederholungen
// derselben Änderung bleiben folgenlos. Jede gespeicherte Fassung erhält die nächste Marke des Raums.
const UPSERT = `INSERT INTO records (room, id, seq, updated_at, data)
VALUES (?1, ?2, (SELECT COALESCE(MAX(seq), 0) + 1 FROM records WHERE room = ?1), ?3, ?4)
ON CONFLICT (room, id) DO UPDATE SET
  seq = excluded.seq, updated_at = excluded.updated_at, data = excluded.data
WHERE excluded.updated_at > records.updated_at
RETURNING seq`;
// Direkt nach dem eigenen Schreibversuch im selben Batch gelesen, damit „stale“ genau den Stand
// meldet, gegen den die Änderung verloren hat – auch bei zwei Änderungen derselben Kennung.
const CURRENT = 'SELECT seq, updated_at AS updatedAt FROM records WHERE room = ?1 AND id = ?2';
const HEAD = 'SELECT COALESCE(MAX(seq), 0) AS head FROM records WHERE room = ?1';
const PAGE = `SELECT id, seq, updated_at AS updatedAt, data FROM records
WHERE room = ?1 AND seq > ?2 ORDER BY seq LIMIT ?3`;
const COUNT_POST = `INSERT INTO post_rate (room, window_start, count) VALUES (?1, ?2, 1)
ON CONFLICT (room) DO UPDATE SET
  count = CASE WHEN post_rate.window_start = excluded.window_start THEN post_rate.count + 1 ELSE 1 END,
  window_start = excluded.window_start
RETURNING count`;

interface Change {
  id: string;
  updatedAt: number;
  data: string;
}

interface Row {
  id: string;
  seq: number;
  updatedAt: number;
  data: string;
}

type Result =
  | { id: string; status: 'stored'; seq: number }
  | { id: string; status: 'stale'; seq: number; updatedAt: number }
  | { id: string; status: 'rejected'; reason: 'future' | 'too_large' };

/** `now` ist die Serverzeit in ms; Tests geben sie vor, statt zu warten. */
export async function handle(request: Request, env: Env, now: number): Promise<Response> {
  const origin = allowedOrigin(request, env);
  if (origin === null) return reply(403, { error: 'forbidden_origin' }, null);
  try {
    return await route(request, env, now, origin);
  } catch {
    return reply(500, { error: 'internal' }, origin);
  }
}

function allowedOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const allowed = env.ALLOWED_ORIGINS.split(',').map((entry) => entry.trim().toLowerCase());
  return allowed.includes(origin.toLowerCase()) ? origin : null;
}

async function route(request: Request, env: Env, now: number, origin: string): Promise<Response> {
  const url = new URL(request.url);
  const match = ROUTE.exec(url.pathname);
  if (!match) return reply(404, { error: 'not_found' }, origin);
  const room = match[1];
  switch (request.method) {
    case 'OPTIONS':
      return new Response(null, {
        status: 204,
        headers: {
          ...baseHeaders(origin),
          'Access-Control-Allow-Methods': 'GET, POST',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': String(PREFLIGHT_MAX_AGE_S),
        },
      });
    case 'GET':
      return getChanges(url, env, room, now, origin);
    case 'POST':
      return postChanges(request, env, room, now, origin);
    default:
      return reply(404, { error: 'not_found' }, origin);
  }
}

async function getChanges(url: URL, env: Env, room: string, now: number, origin: string): Promise<Response> {
  if (env.RATE_GET && !(await env.RATE_GET.limit({ key: room })).success) {
    return tooMany(BINDING_RETRY_AFTER_S, origin);
  }
  const since = parseCount(url.searchParams.get('since'), 0);
  const limit = parseCount(url.searchParams.get('limit'), MAX_PAGE_ROWS);
  if (since === null || limit === null || limit < 1 || limit > MAX_PAGE_ROWS) {
    return reply(400, { error: 'bad_query' }, origin);
  }
  // Eine Zeile mehr holen: Sie verrät nur, ob weitere folgen.
  const [page, top] = await env.DB.batch<Row | { head: number }>([
    env.DB.prepare(PAGE).bind(room, since, limit + 1),
    env.DB.prepare(HEAD).bind(room),
  ]);
  const rows = page.results as Row[];
  const changes: Row[] = [];
  let chars = 0;
  for (const row of rows.slice(0, limit)) {
    chars += row.data.length;
    if (changes.length > 0 && chars > MAX_PAGE_CHARS) break;
    changes.push({ id: row.id, seq: row.seq, updatedAt: row.updatedAt, data: row.data });
  }
  const more = rows.length > changes.length;
  const seq = changes.length > 0 ? changes[changes.length - 1].seq : since;
  const head = (top.results[0] as { head: number }).head;
  return reply(200, { changes, seq, more, head, now }, origin);
}

async function postChanges(request: Request, env: Env, room: string, now: number, origin: string): Promise<Response> {
  const declared = request.headers.get('Content-Length');
  if (declared !== null && Number(declared) > MAX_BODY_BYTES) return reply(413, { error: 'body_too_large' }, origin);

  const retryAfter = await postRetryAfter(env, room, now);
  if (retryAfter !== null) return tooMany(retryAfter, origin);

  const bytes = await readCapped(request);
  if (bytes === null) return reply(413, { error: 'body_too_large' }, origin);
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes));
  } catch {
    return reply(400, { error: 'bad_body' }, origin);
  }
  const list = isObject(body) && Array.isArray(body.changes) ? (body.changes as unknown[]) : null;
  if (list === null) return reply(400, { error: 'bad_body' }, origin);
  if (list.length > MAX_CHANGES) return reply(413, { error: 'too_many_changes' }, origin);
  const changes: Change[] = [];
  for (const item of list) {
    const change = parseChange(item);
    if (change === null) return reply(400, { error: 'bad_change' }, origin);
    changes.push(change);
  }

  const results: (Result | null)[] = changes.map((change) => {
    if (change.data.length > MAX_DATA_CHARS) return { id: change.id, status: 'rejected', reason: 'too_large' };
    if (change.updatedAt > now + MAX_FUTURE_MS) return { id: change.id, status: 'rejected', reason: 'future' };
    return null;
  });
  const accepted = changes.flatMap((change, index) => (results[index] === null ? [index] : []));

  // Ein Batch ist eine Transaktion: Jede Anweisung sieht die Marke der vorigen.
  const upsert = env.DB.prepare(UPSERT);
  const current = env.DB.prepare(CURRENT);
  const statements = accepted.flatMap((index) => {
    const change = changes[index];
    return [upsert.bind(room, change.id, change.updatedAt, change.data), current.bind(room, change.id)];
  });
  statements.push(env.DB.prepare(HEAD).bind(room));
  const out = await env.DB.batch(statements);

  accepted.forEach((index, position) => {
    const id = changes[index].id;
    const written = out[2 * position].results as { seq: number }[];
    if (written.length > 0) {
      results[index] = { id, status: 'stored', seq: written[0].seq };
    } else {
      const stored = (out[2 * position + 1].results as { seq: number; updatedAt: number }[])[0];
      results[index] = { id, status: 'stale', seq: stored.seq, updatedAt: stored.updatedAt };
    }
  });
  const head = (out[out.length - 1].results[0] as { head: number }).head;
  return reply(200, { results, head, now }, origin);
}

/** Sekunden bis zum nächsten erlaubten POST, oder null, wenn der POST erlaubt ist. */
async function postRetryAfter(env: Env, room: string, now: number): Promise<number | null> {
  if (env.RATE_POST) return (await env.RATE_POST.limit({ key: room })).success ? null : BINDING_RETRY_AFTER_S;
  const windowStart = now - (now % RATE_WINDOW_MS);
  const row = await env.DB.prepare(COUNT_POST).bind(room, windowStart).first<{ count: number }>();
  if (row === null || row.count <= POSTS_PER_WINDOW) return null;
  return Math.max(1, Math.ceil((windowStart + RATE_WINDOW_MS - now) / 1000));
}

/** Liest höchstens MAX_BODY_BYTES; null, wenn der Body größer ist (auch bei falscher Längenangabe). */
async function readCapped(request: Request): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function parseChange(item: unknown): Change | null {
  if (!isObject(item)) return null;
  const { id, updatedAt, data } = item;
  if (typeof id !== 'string' || !SID.test(id)) return null;
  if (typeof updatedAt !== 'number' || !Number.isSafeInteger(updatedAt) || updatedAt <= 0) return null;
  if (typeof data !== 'string' || data.length === 0 || !BASE64.test(data)) return null;
  return { id, updatedAt, data };
}

function parseCount(value: string | null, fallback: number): number | null {
  if (value === null) return fallback;
  if (!DIGITS.test(value)) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) ? count : null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function baseHeaders(origin: string | null): Record<string, string> {
  return {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    ...(origin === null ? {} : { 'Access-Control-Allow-Origin': origin }),
  };
}

// Retry-After ist keine CORS-sichere Kopfzeile: Ohne Freigabe liest das Gerät im Browser null.
function tooMany(retryAfter: number, origin: string): Response {
  return reply(429, { error: 'rate_limited' }, origin, {
    'Retry-After': String(retryAfter),
    'Access-Control-Expose-Headers': 'Retry-After',
  });
}

function reply(status: number, body: unknown, origin: string | null, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...baseHeaders(origin), 'Content-Type': 'application/json; charset=utf-8', ...extra },
  });
}
