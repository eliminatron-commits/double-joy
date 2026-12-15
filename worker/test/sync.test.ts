import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { handle, type Env } from '../src/sync';

const ORIGIN = 'http://localhost:4173';
const BASE = 'https://sync.test';
const KIB = 1024;
const HOUR_MS = 3_600_000;
// Beginn eines 60-s-Fensters, weit genug in der Zukunft, dass kein echter Zeitstempel stört.
const WINDOW_START = 1_800_000_000_000;

interface Stored {
  id: string;
  status: string;
  seq?: number;
  updatedAt?: number;
  reason?: string;
}
interface PostBody {
  results: Stored[];
  head: number;
  now: number;
}
interface PageRow {
  id: string;
  seq: number;
  updatedAt: number;
  data: string;
}
interface GetBody {
  changes: PageRow[];
  seq: number;
  more: boolean;
  head: number;
  now: number;
}
interface Change {
  id: string;
  updatedAt: number;
  data: string;
}

function newRoom(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const SID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function newSid(): string {
  return [...crypto.getRandomValues(new Uint8Array(22))].map((byte) => SID_ALPHABET[byte & 63]).join('');
}

/** Gültiges Base64 mit genau `chars` Zeichen (Vielfaches von 4). */
function blob(chars: number, fill = 'QUJD'): string {
  return fill.repeat(chars / 4);
}

function path(room: string, query = ''): string {
  return `/v1/rooms/${room}/changes${query}`;
}

function request(target: string, init: RequestInit = {}, origin: string | null = ORIGIN): Request {
  const headers = new Headers(init.headers);
  if (origin !== null) headers.set('Origin', origin);
  return new Request(BASE + target, { ...init, headers });
}

function call(target: string, init: RequestInit = {}, origin: string | null = ORIGIN): Promise<Response> {
  return exports.default.fetch(request(target, init, origin));
}

function postInit(body: string | ReadableStream): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body };
}

async function post(room: string, changes: Change[]): Promise<PostBody> {
  const response = await call(path(room), postInit(JSON.stringify({ changes })));
  expect(response.status).toBe(200);
  return response.json();
}

async function get(room: string, query = ''): Promise<GetBody> {
  const response = await call(path(room, query));
  expect(response.status).toBe(200);
  return response.json();
}

async function rows(room: string): Promise<{ id: string; seq: number; updated_at: number; data: string }[]> {
  const result = await env.DB.prepare('SELECT id, seq, updated_at, data FROM records WHERE room = ?1 ORDER BY seq')
    .bind(room)
    .all<{ id: string; seq: number; updated_at: number; data: string }>();
  return result.results;
}

function expectCors(response: Response, origin = ORIGIN): void {
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
  expect(response.headers.get('Vary')).toBe('Origin');
  expect(response.headers.get('Cache-Control')).toBe('no-store');
}

/** 429 mit Wartezeit, die der Browser über CORS auch lesen darf. */
function expectRetryAfter(response: Response, seconds: string): void {
  expect(response.status).toBe(429);
  expectCors(response);
  expect(response.headers.get('Retry-After')).toBe(seconds);
  const exposed = (response.headers.get('Access-Control-Expose-Headers') ?? '').split(',').map((name) => name.trim().toLowerCase());
  expect(exposed).toContain('retry-after');
}

/** Umgebung ohne Rate-Limiting-Bindungen: Dann gilt der D1-Zähler. */
function fallbackEnv(): Env {
  return { DB: env.DB, ALLOWED_ORIGINS: env.ALLOWED_ORIGINS };
}

function fakeLimit(success: boolean, keys: string[] = []): RateLimit {
  return {
    limit: async ({ key }) => {
      keys.push(key);
      return { success };
    },
  };
}

describe('Schreiben und Marken', () => {
  it('Marke steigt je Raum und in jedem Raum unabhängig', async () => {
    const a = newRoom();
    const b = newRoom();
    const first = await post(a, [
      { id: newSid(), updatedAt: 1000, data: 'QQ==' },
      { id: newSid(), updatedAt: 1000, data: 'Qg==' },
    ]);
    expect(first.results.map((r) => [r.status, r.seq])).toEqual([['stored', 1], ['stored', 2]]);
    expect(first.head).toBe(2);
    const other = await post(b, [{ id: newSid(), updatedAt: 1000, data: 'QQ==' }]);
    expect(other.results[0]).toMatchObject({ status: 'stored', seq: 1 });
    expect(other.head).toBe(1);
    const again = await post(a, [{ id: newSid(), updatedAt: 5, data: 'Qw==' }]);
    expect(again.results[0]).toMatchObject({ status: 'stored', seq: 3 });
    expect(again.head).toBe(3);
  });

  it('neuerer Zeitstempel gewinnt und erhält die nächste Marke', async () => {
    const room = newRoom();
    const x = newSid();
    const y = newSid();
    await post(room, [{ id: x, updatedAt: 1000, data: 'QQ==' }, { id: y, updatedAt: 1000, data: 'Qg==' }]);
    const update = await post(room, [{ id: x, updatedAt: 2000, data: 'Qw==' }]);
    expect(update.results).toEqual([{ id: x, status: 'stored', seq: 3 }]);
    expect(await rows(room)).toEqual([
      { id: y, seq: 2, updated_at: 1000, data: 'Qg==' },
      { id: x, seq: 3, updated_at: 2000, data: 'Qw==' },
    ]);
  });

  it('gleich alter und älterer Zeitstempel sind „stale“ mit Marke und Zeitstempel der gespeicherten Zeile', async () => {
    const room = newRoom();
    const x = newSid();
    await post(room, [{ id: x, updatedAt: 2000, data: 'QQ==' }, { id: newSid(), updatedAt: 1, data: 'Qg==' }]);
    const before = await rows(room);
    const equal = await post(room, [{ id: x, updatedAt: 2000, data: 'Qw==' }]);
    expect(equal.results).toEqual([{ id: x, status: 'stale', seq: 1, updatedAt: 2000 }]);
    const older = await post(room, [{ id: x, updatedAt: 1999, data: 'RA==' }]);
    expect(older.results).toEqual([{ id: x, status: 'stale', seq: 1, updatedAt: 2000 }]);
    expect(older.head).toBe(2);
    expect(await rows(room)).toEqual(before);
  });

  it('zwei Änderungen derselben Kennung in einer Anfrage wirken wie zwei Anfragen nacheinander', async () => {
    const x = newSid();
    const sequence: Change[] = [
      { id: x, updatedAt: 100, data: 'QQ==' },
      { id: x, updatedAt: 50, data: 'Qg==' },
      { id: x, updatedAt: 200, data: 'Qw==' },
      { id: x, updatedAt: 200, data: 'RA==' },
      { id: x, updatedAt: 150, data: 'RQ==' },
    ];
    const together = newRoom();
    const oneByOne = newRoom();
    const batched = await post(together, sequence);
    const single: Stored[] = [];
    for (const change of sequence) single.push(...(await post(oneByOne, [change])).results);

    expect(batched.results).toEqual(single);
    expect(batched.results.map((r) => r.status)).toEqual(['stored', 'stale', 'stored', 'stale', 'stale']);
    expect(batched.results[1]).toMatchObject({ seq: 1, updatedAt: 100 });
    expect(batched.results[4]).toMatchObject({ seq: 2, updatedAt: 200 });
    expect(await rows(together)).toEqual(await rows(oneByOne));
    expect(await rows(together)).toEqual([{ id: x, seq: 2, updated_at: 200, data: 'Qw==' }]);
  });

  it('lehnt „future“ und „too_large“ einzeln ab und speichert den Rest', async () => {
    const room = newRoom();
    const now = WINDOW_START + 5_000;
    const changes: Change[] = [
      { id: newSid(), updatedAt: now, data: 'QQ==' },
      { id: newSid(), updatedAt: now + 24 * HOUR_MS + 1, data: 'Qg==' },
      { id: newSid(), updatedAt: now + 24 * HOUR_MS, data: 'Qw==' },
      { id: newSid(), updatedAt: now, data: blob(64 * KIB + 4) },
      { id: newSid(), updatedAt: now, data: blob(64 * KIB) },
      { id: newSid(), updatedAt: 1, data: 'RA==' },
    ];
    const response = await handle(request(path(room), postInit(JSON.stringify({ changes }))), env, now);
    expect(response.status).toBe(200);
    const body: PostBody = await response.json();
    expect(body.results).toEqual([
      { id: changes[0].id, status: 'stored', seq: 1 },
      { id: changes[1].id, status: 'rejected', reason: 'future' },
      { id: changes[2].id, status: 'stored', seq: 2 },
      { id: changes[3].id, status: 'rejected', reason: 'too_large' },
      { id: changes[4].id, status: 'stored', seq: 3 },
      { id: changes[5].id, status: 'stored', seq: 4 },
    ]);
    expect(body.head).toBe(4);
    expect(body.now).toBe(now);
    expect((await rows(room)).map((row) => row.id)).toEqual([changes[0].id, changes[2].id, changes[4].id, changes[5].id]);
  });

  it('antwortet auf eine leere Liste ohne zu schreiben', async () => {
    const room = newRoom();
    await post(room, [{ id: newSid(), updatedAt: 1, data: 'QQ==' }]);
    const body = await post(room, []);
    expect(body.results).toEqual([]);
    expect(body.head).toBe(1);
  });
});

describe('Abruf', () => {
  it('liefert Seiten nach Marke mit limit, seq, more und head', async () => {
    const room = newRoom();
    const ids = Array.from({ length: 5 }, newSid);
    await post(room, ids.map((id, i) => ({ id, updatedAt: 10 + i, data: 'QQ==' })));

    const first = await get(room, '?since=0&limit=2');
    expect(first.changes).toEqual([
      { id: ids[0], seq: 1, updatedAt: 10, data: 'QQ==' },
      { id: ids[1], seq: 2, updatedAt: 11, data: 'QQ==' },
    ]);
    expect(first).toMatchObject({ seq: 2, more: true, head: 5 });
    const second = await get(room, '?since=2&limit=2');
    expect(second.changes.map((c) => c.seq)).toEqual([3, 4]);
    expect(second).toMatchObject({ seq: 4, more: true, head: 5 });
    const last = await get(room, '?since=4&limit=2');
    expect(last.changes.map((c) => c.id)).toEqual([ids[4]]);
    expect(last).toMatchObject({ seq: 5, more: false, head: 5 });
    const empty = await get(room, '?since=5');
    expect(empty).toMatchObject({ changes: [], seq: 5, more: false, head: 5 });

    const all = await get(room);
    expect(all.changes.map((c) => c.id)).toEqual(ids);
    expect(all).toMatchObject({ seq: 5, more: false, head: 5 });
  });

  it('ohne limit höchstens 200 Zeilen je Seite', async () => {
    const room = newRoom();
    const make = (n: number, from: number) => Array.from({ length: n }, (_, i) => ({ id: newSid(), updatedAt: from + i, data: 'QQ==' }));
    await post(room, make(100, 1));
    await post(room, make(100, 101));
    await post(room, make(1, 201));
    const first = await get(room);
    expect(first.changes.map((c) => c.seq)).toEqual(Array.from({ length: 200 }, (_, i) => i + 1));
    expect(first).toMatchObject({ seq: 200, more: true, head: 201 });
    const rest = await get(room, '?since=200');
    expect(rest.changes.map((c) => c.updatedAt)).toEqual([201]);
    expect(rest).toMatchObject({ seq: 201, more: false, head: 201 });
  });

  it('liefert erst die gewinnende Fassung an ihrer neuen Marke', async () => {
    const room = newRoom();
    const x = newSid();
    const y = newSid();
    await post(room, [{ id: x, updatedAt: 1, data: 'QQ==' }, { id: y, updatedAt: 1, data: 'Qg==' }]);
    await post(room, [{ id: x, updatedAt: 2, data: 'Qw==' }]);
    const page = await get(room);
    expect(page.changes.map((c) => [c.id, c.seq, c.data])).toEqual([[y, 2, 'Qg=='], [x, 3, 'Qw==']]);
  });

  it('schneidet die Seite nach 256 KiB Daten und meldet more', async () => {
    const room = newRoom();
    const record = 16 * KIB;
    for (let part = 0; part < 2; part++) {
      await post(room, Array.from({ length: 10 }, () => ({ id: newSid(), updatedAt: 1, data: blob(record) })));
    }
    const first = await get(room);
    const chars = first.changes.reduce((sum, c) => sum + c.data.length, 0);
    expect(first.changes.length).toBeLessThan(20);
    expect(chars).toBeLessThanOrEqual(256 * KIB);
    expect(chars + record).toBeGreaterThan(256 * KIB);
    expect(first).toMatchObject({ more: true, head: 20, seq: first.changes.length });

    const second = await get(room, `?since=${first.seq}`);
    expect(second.changes[0].seq).toBe(first.seq + 1);
    expect(first.changes.length + second.changes.length).toBe(20);
    expect(second).toMatchObject({ more: false, seq: 20, head: 20 });
  });

  it('unbekannter Raum liefert eine leere Liste mit head 0', async () => {
    const room = newRoom();
    expect(await get(room)).toMatchObject({ changes: [], seq: 0, more: false, head: 0 });
    expect(await get(room, '?since=7&limit=1')).toMatchObject({ changes: [], seq: 7, more: false, head: 0 });
  });

  it('since jenseits von head liefert nichts und nennt den kleineren head', async () => {
    const room = newRoom();
    await post(room, [1, 2, 3].map((t) => ({ id: newSid(), updatedAt: t, data: 'QQ==' })));
    expect(await get(room, '?since=10')).toMatchObject({ changes: [], seq: 10, more: false, head: 3 });
  });

  it('now ist die Serverzeit', async () => {
    const before = Date.now();
    const page = await get(newRoom());
    expect(page.now).toBeGreaterThanOrEqual(before);
    expect(page.now).toBeLessThanOrEqual(Date.now());
    const injected = await handle(request(path(newRoom())), env, WINDOW_START + 123);
    expect(((await injected.json()) as GetBody).now).toBe(WINDOW_START + 123);
  });

  it('400 für ungültige since- und limit-Werte', async () => {
    const room = newRoom();
    for (const query of ['?since=-1', '?since=abc', '?since=1.5', '?since=', '?limit=0', '?limit=201', '?limit=2e1', '?since=99999999999999999']) {
      const response = await call(path(room, query));
      expect(response.status, query).toBe(400);
      expectCors(response);
    }
    expect((await get(room, '?limit=200')).changes).toEqual([]);
    expect((await get(room, '?limit=1')).changes).toEqual([]);
  });
});

describe('Herkunft und CORS', () => {
  it('fremde oder fehlende Herkunft ergibt 403 ohne CORS-Kopfzeile und schreibt nichts', async () => {
    const room = newRoom();
    const body = JSON.stringify({ changes: [{ id: newSid(), updatedAt: 1, data: 'QQ==' }] });
    for (const origin of ['https://example.test', 'http://localhost:4173.example.test', 'http://localhost:4175', 'null', null]) {
      for (const init of [{}, postInit(body), { method: 'OPTIONS' }]) {
        const response = await call(path(room), init, origin);
        expect(response.status, `${origin} ${init.method ?? 'GET'}`).toBe(403);
        expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
        expect(response.headers.get('Cache-Control')).toBe('no-store');
      }
    }
    expect(await rows(room)).toEqual([]);
  });

  it('vergleicht die Herkunft ohne Groß/Klein', async () => {
    const response = await call(path(newRoom()), {}, 'HTTP://LocalHost:4173');
    expect(response.status).toBe(200);
    expectCors(response, 'HTTP://LocalHost:4173');
    const listed: Env = { DB: env.DB, ALLOWED_ORIGINS: 'https://Example.Test, http://localhost:4174' };
    const upper = await handle(request(path(newRoom()), {}, 'https://example.test'), listed, Date.now());
    expect(upper.status).toBe(200);
    const spaced = await handle(request(path(newRoom()), {}, 'http://localhost:4174'), listed, Date.now());
    expect(spaced.status).toBe(200);
  });

  it('erlaubt alle lokalen Test-Ports', async () => {
    for (const port of [4173, 4174, 5173]) {
      const response = await call(path(newRoom()), {}, `http://localhost:${port}`);
      expect(response.status).toBe(200);
    }
  });

  it('beantwortet die Vorabanfrage der beiden Endpunkte', async () => {
    const response = await call(path(newRoom()), {
      method: 'OPTIONS',
      headers: { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    });
    expect(response.status).toBe(204);
    expectCors(response);
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe('GET, POST');
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe('Content-Type');
    expect(Number(response.headers.get('Access-Control-Max-Age'))).toBeGreaterThan(0);

    const elsewhere = await call('/v1/rooms', { method: 'OPTIONS' });
    expect(elsewhere.status).toBe(404);
    expectCors(elsewhere);
  });

  it('Fehlerantworten tragen die CORS-Kopfzeilen', async () => {
    const room = newRoom();
    const bad = await call(path(room), postInit('{'));
    expect(bad.status).toBe(400);
    expectCors(bad);
    const missing = await call('/nope');
    expect(missing.status).toBe(404);
    expectCors(missing);
    const tooMany = await call(path(room), postInit(JSON.stringify({ changes: Array.from({ length: 101 }, () => ({ id: newSid(), updatedAt: 1, data: 'QQ==' })) })));
    expect(tooMany.status).toBe(413);
    expectCors(tooMany);
    const limited = await handle(request(path(room), postInit('{"changes":[]}')), { ...fallbackEnv(), RATE_POST: fakeLimit(false) }, Date.now());
    expectRetryAfter(limited, '60');

    const broken = {
      ...fallbackEnv(),
      RATE_POST: fakeLimit(true),
      DB: {
        prepare: (query: string) => env.DB.prepare(query),
        batch: async () => {
          throw new Error('D1 nicht erreichbar');
        },
      } as unknown as D1Database,
    };
    const failedPost = await handle(request(path(room), postInit(JSON.stringify({ changes: [{ id: newSid(), updatedAt: 1, data: 'QQ==' }] }))), broken, Date.now());
    expect(failedPost.status).toBe(500);
    expectCors(failedPost);
    const failedGet = await handle(request(path(room)), broken, Date.now());
    expect(failedGet.status).toBe(500);
    expectCors(failedGet);
  });

  it('jede Antwort trägt Cache-Control: no-store', async () => {
    const room = newRoom();
    const valid = JSON.stringify({ changes: [{ id: newSid(), updatedAt: 1, data: 'QQ==' }] });
    const cases: [string, RequestInit, string | null][] = [
      [path(room), {}, ORIGIN],
      [path(room), postInit(valid), ORIGIN],
      [path(room), { method: 'OPTIONS' }, ORIGIN],
      [path(room), postInit('nein'), ORIGIN],
      ['/', {}, ORIGIN],
      [path(room), { method: 'PUT' }, ORIGIN],
      [path(room), {}, 'https://example.test'],
      [path(room), {}, null],
    ];
    for (const [target, init, origin] of cases) {
      const response = await call(target, init, origin);
      expect(response.headers.get('Cache-Control'), `${init.method ?? 'GET'} ${target}`).toBe('no-store');
    }
  });
});

describe('Fehlerhafte Anfragen', () => {
  it('400 für kaputtes JSON, falsche Formen und ungültige Kennungen – ohne etwas zu schreiben', async () => {
    const room = newRoom();
    const ok = { id: newSid(), updatedAt: 1, data: 'QQ==' };
    const bodies: string[] = [
      '',
      '{',
      'null',
      '[]',
      '"changes"',
      '{}',
      '{"changes":{}}',
      '{"changes":"x"}',
      JSON.stringify({ changes: [null] }),
      JSON.stringify({ changes: [[]] }),
      JSON.stringify({ changes: [ok, { ...ok, id: newSid().slice(1) }] }),
      JSON.stringify({ changes: [{ ...ok, id: newSid() + 'A' }] }),
      JSON.stringify({ changes: [{ ...ok, id: newSid().slice(1) + '+' }] }),
      JSON.stringify({ changes: [{ ...ok, id: newSid().slice(1) + '=' }] }),
      JSON.stringify({ changes: [{ ...ok, id: 7 }] }),
      JSON.stringify({ changes: [{ updatedAt: 1, data: 'QQ==' }] }),
      JSON.stringify({ changes: [{ ...ok, updatedAt: 0 }] }),
      JSON.stringify({ changes: [{ ...ok, updatedAt: -5 }] }),
      JSON.stringify({ changes: [{ ...ok, updatedAt: 1.5 }] }),
      JSON.stringify({ changes: [{ ...ok, updatedAt: '5' }] }),
      JSON.stringify({ changes: [{ ...ok, updatedAt: Number.MAX_SAFE_INTEGER + 1 }] }),
      JSON.stringify({ changes: [{ ...ok, data: '' }] }),
      JSON.stringify({ changes: [{ ...ok, data: 'QQ' }] }),
      JSON.stringify({ changes: [{ ...ok, data: 'QQ=' }] }),
      JSON.stringify({ changes: [{ ...ok, data: 'a-_b' }] }),
      JSON.stringify({ changes: [{ ...ok, data: 'QQ== ' }] }),
      JSON.stringify({ changes: [{ ...ok, data: 42 }] }),
    ];
    for (const body of bodies) {
      const response = await call(path(room), postInit(body));
      expect(response.status, body).toBe(400);
      expectCors(response);
    }
    const invalidUtf8 = new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x7d]);
    const binary = await call(path(room), { method: 'POST', body: invalidUtf8 });
    expect(binary.status).toBe(400);
    expect(await rows(room)).toEqual([]);
  });

  it('404 für andere Pfade, ungültige Räume und andere Methoden', async () => {
    const room = newRoom();
    const targets = [
      '/',
      '/v1',
      `/v1/rooms/${room}`,
      `/v1/rooms/${room}/changes/`,
      `/v1/rooms/${room}/changes/1`,
      `/v2/rooms/${room}/changes`,
      `/v1/rooms/${room.toUpperCase()}/changes`,
      `/v1/rooms/${room.slice(1)}/changes`,
      `/v1/rooms/${room}0/changes`,
      `/v1/rooms/${room.slice(1)}g/changes`,
    ];
    for (const target of targets) {
      const response = await call(target);
      expect(response.status, target).toBe(404);
      expectCors(response);
    }
    for (const method of ['PUT', 'PATCH', 'DELETE', 'HEAD']) {
      const response = await call(path(room), { method });
      expect(response.status, method).toBe(404);
      expectCors(response);
    }
  });

  it('413 bei mehr als 100 Änderungen, 100 sind erlaubt', async () => {
    const room = newRoom();
    const make = (n: number) => Array.from({ length: n }, () => ({ id: newSid(), updatedAt: 1, data: 'QQ==' }));
    const tooMany = await call(path(room), postInit(JSON.stringify({ changes: make(101) })));
    expect(tooMany.status).toBe(413);
    expect(await rows(room)).toEqual([]);
    const allowed = await post(room, make(100));
    expect(allowed.results.every((r) => r.status === 'stored')).toBe(true);
    expect(allowed.head).toBe(100);
  });

  it('413 nach Content-Length allein, bevor der D1-Zähler zählt', async () => {
    const room = newRoom();
    // Kleiner, gültiger Body mit zu großer Längenangabe: Nur die Prüfung der Angabe kann ihn abweisen.
    const body = JSON.stringify({ changes: [{ id: newSid(), updatedAt: 1, data: 'QQ==' }] });
    const declared = (bytes: number) => {
      const init = postInit(body);
      return request(path(room), { ...init, headers: { ...(init.headers as Record<string, string>), 'Content-Length': String(bytes) } });
    };
    const over = declared(256 * KIB + 1);
    expect(over.headers.get('Content-Length')).toBe(String(256 * KIB + 1));
    const response = await handle(over, fallbackEnv(), WINDOW_START);
    expect(response.status).toBe(413);
    expectCors(response);
    expect(await rows(room)).toEqual([]);
    const counter = await env.DB.prepare('SELECT count FROM post_rate WHERE room = ?1').bind(room).all();
    expect(counter.results).toEqual([]);

    const fits = await handle(declared(256 * KIB), fallbackEnv(), WINDOW_START);
    expect(fits.status).toBe(200);
    expect(await rows(room)).toHaveLength(1);
  });

  it('413 für einen Body über 256 KiB nach gelesenen Bytes', async () => {
    const room = newRoom();
    const changes = Array.from({ length: 15 }, () => ({ id: newSid(), updatedAt: 1, data: blob(16 * KIB) }));
    const json = JSON.stringify({ changes });
    const exact = json + ' '.repeat(256 * KIB - json.length);
    expect(new TextEncoder().encode(exact).byteLength).toBe(256 * KIB);

    const over = await call(path(room), postInit(exact + ' '));
    expect(over.status).toBe(413);
    expectCors(over);
    expect(await rows(room)).toEqual([]);

    const bytes = new TextEncoder().encode(exact + ' ');
    const streamed = request(
      path(room),
      postInit(
        new ReadableStream({
          start(controller) {
            for (let offset = 0; offset < bytes.length; offset += 16 * KIB) controller.enqueue(bytes.slice(offset, offset + 16 * KIB));
            controller.close();
          },
        }),
      ),
    );
    expect(streamed.headers.get('Content-Length')).toBeNull();
    const streamedResponse = await handle(streamed, env, Date.now());
    expect(streamedResponse.status).toBe(413);
    expect(await rows(room)).toEqual([]);

    const fits = await call(path(room), postInit(exact));
    expect(fits.status).toBe(200);
    expect(((await fits.json()) as PostBody).head).toBe(15);
  });
});

describe('Mengenbegrenzung', () => {
  const postAt = (room: string, now: number, environment: Env) =>
    handle(request(path(room), postInit(JSON.stringify({ changes: [{ id: newSid(), updatedAt: 1, data: 'QQ==' }] }))), environment, now);

  it('D1-Zähler: der 61. POST im Fenster ergibt 429 mit Retry-After, das nächste Fenster erlaubt wieder', async () => {
    const room = newRoom();
    const fallback = fallbackEnv();
    const now = WINDOW_START + 15_000;
    for (let i = 0; i < 60; i++) expect((await postAt(room, now, fallback)).status).toBe(200);

    expectRetryAfter(await postAt(room, now, fallback), '45');
    expectRetryAfter(await postAt(room, WINDOW_START + 59_500, fallback), '1');

    expect((await postAt(newRoom(), now, fallback)).status).toBe(200);
    expect((await postAt(room, WINDOW_START + 60_000, fallback)).status).toBe(200);
    expect(await rows(room)).toHaveLength(61);

    const counter = await env.DB.prepare('SELECT window_start, count FROM post_rate WHERE room = ?1').bind(room).all();
    expect(counter.results).toEqual([{ window_start: WINDOW_START + 60_000, count: 1 }]);
  });

  it('wrangler.jsonc bindet die Begrenzung für POST und GET', () => {
    expect(typeof env.RATE_POST?.limit).toBe('function');
    expect(typeof env.RATE_GET?.limit).toBe('function');
  });

  it('D1-Zähler: GET bleibt ohne Bindung unbegrenzt', async () => {
    const room = newRoom();
    const fallback = fallbackEnv();
    for (let i = 0; i < 130; i++) {
      expect((await handle(request(path(room)), fallback, WINDOW_START)).status).toBe(200);
    }
  });

  it('mit Bindung entscheidet die Bindung je Raum, D1 zählt nicht', async () => {
    const room = newRoom();
    const keys: string[] = [];
    const denied: Env = { ...fallbackEnv(), RATE_POST: fakeLimit(false, keys), RATE_GET: fakeLimit(false, keys) };
    expectRetryAfter(await postAt(room, Date.now(), denied), '60');
    expectRetryAfter(await handle(request(path(room)), denied, Date.now()), '60');
    expect(keys).toEqual([room, room]);
    expect(await rows(room)).toEqual([]);

    const allowed: Env = { ...fallbackEnv(), RATE_POST: fakeLimit(true), RATE_GET: fakeLimit(true) };
    expect((await postAt(room, Date.now(), allowed)).status).toBe(200);
    const counter = await env.DB.prepare('SELECT count FROM post_rate WHERE room = ?1').bind(room).all();
    expect(counter.results).toEqual([]);
  });
});

describe('Zeilenzählung', () => {
  it('je POST ein Batch mit genau einer schreibenden Anweisung je gespeicherter Änderung', async () => {
    const room = newRoom();
    const batches: D1Result[][] = [];
    const spy: Env = {
      ALLOWED_ORIGINS: env.ALLOWED_ORIGINS,
      RATE_POST: fakeLimit(true),
      RATE_GET: fakeLimit(true),
      DB: {
        prepare: (query: string) => env.DB.prepare(query),
        batch: async (statements: D1PreparedStatement[]) => {
          const results = await env.DB.batch(statements);
          batches.push(results);
          return results;
        },
      } as unknown as D1Database,
    };
    const send = async (changes: Change[]) => {
      const response = await handle(request(path(room), postInit(JSON.stringify({ changes }))), spy, WINDOW_START);
      return ((await response.json()) as PostBody).results;
    };
    const [x, y] = [newSid(), newSid()];
    await send([{ id: x, updatedAt: 10, data: 'QQ==' }, { id: y, updatedAt: 10, data: 'QQ==' }]);
    const results = await send([
      { id: x, updatedAt: 20, data: 'Qg==' },
      { id: y, updatedAt: 10, data: 'Qg==' },
      { id: newSid(), updatedAt: 10, data: 'Qg==' },
      { id: newSid(), updatedAt: WINDOW_START + 25 * HOUR_MS, data: 'Qg==' },
    ]);
    expect(results.map((r) => r.status)).toEqual(['stored', 'stale', 'stored', 'rejected']);

    expect(batches).toHaveLength(2);
    const [firstBatch, secondBatch] = batches;
    // Je angenommener Änderung Schreibversuch und Lesen, dazu einmal head.
    expect(firstBatch).toHaveLength(2 * 2 + 1);
    expect(secondBatch).toHaveLength(3 * 2 + 1);
    const writing = (batch: D1Result[]) => batch.filter((result) => result.meta.rows_written > 0);
    expect(writing(firstBatch)).toHaveLength(2);
    expect(writing(secondBatch)).toHaveLength(2);
    // Tabelle ohne rowid: Eine gespeicherte Fassung schreibt die Zeile und ihren Marken-Index-Eintrag.
    expect(secondBatch.map((result) => result.meta.rows_written)).toEqual([2, 0, 0, 0, 2, 0, 0]);

    batches.length = 0;
    await handle(request(path(room)), spy, WINDOW_START);
    expect(batches).toHaveLength(1);
    expect(batches[0].every((result) => result.meta.rows_written === 0)).toBe(true);
  });

  it('der D1-Zähler zählt jeden POST genau einmal', async () => {
    const room = newRoom();
    const fallback = fallbackEnv();
    for (let i = 1; i <= 3; i++) {
      await postAt(room, WINDOW_START + i);
      const counter = await env.DB.prepare('SELECT count FROM post_rate WHERE room = ?1').bind(room).first<{ count: number }>();
      expect(counter?.count).toBe(i);
    }

    function postAt(target: string, now: number) {
      return handle(request(path(target), postInit('{"changes":[]}')), fallback, now);
    }
  });
});
