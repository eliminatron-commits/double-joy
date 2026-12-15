// GitHub-Pages-ähnlicher Server für die Update- und Offline-Tests (Projektseite unter /double-joy/):
// Cache-Control max-age=600 auf jeder Datei, ETag mit 304, echte 404 für unbekannte Pfade.
//   /__root?to=<name>   schaltet auf einen anderen vorab gebauten Stand um („neuer Deploy“)
//   /__down?on=1|0      trennt jede Verbindung („kein Netz“)
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.PORT ?? 4174);
const BUILDS = process.env.BUILDS ?? new URL('./.builds/', import.meta.url).pathname;
const BASE = '/double-joy/';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};
let root = process.env.ROOT ?? 'a';
let down = false;

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  if (url.pathname === '/__root') {
    root = url.searchParams.get('to') ?? root;
    res.writeHead(200, { 'access-control-allow-origin': '*' });
    res.end(root);
    return;
  }
  if (url.pathname === '/__down') {
    down = url.searchParams.get('on') === '1';
    res.writeHead(200, { 'access-control-allow-origin': '*' });
    res.end(String(down));
    return;
  }
  if (down) {
    req.socket.destroy();
    return;
  }
  const send = (status, headers, body) => {
    res.writeHead(status, headers);
    res.end(body);
  };
  if (url.pathname === BASE.slice(0, -1)) return send(301, { location: BASE }, '');
  if (!url.pathname.startsWith(BASE)) return send(404, { 'content-type': 'text/plain' }, 'not found');
  let rel = normalize(decodeURIComponent(url.pathname.slice(BASE.length)));
  if (rel === '.' || rel === '' || rel.endsWith('/')) rel = join(rel, 'index.html');
  if (rel.startsWith('..')) return send(403, {}, '');
  const file = join(BUILDS, root, rel);
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('keine Datei');
    const body = await readFile(file);
    const etag = `"${createHash('sha1').update(body).digest('hex').slice(0, 16)}"`;
    const headers = {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'max-age=600',
      etag,
    };
    if (req.headers['if-none-match'] === etag) return send(304, headers, '');
    return send(200, headers, body);
  } catch {
    return send(404, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'max-age=600' }, '<h1>404</h1>');
  }
});
server.listen(PORT, '127.0.0.1', () => console.log(`bereit auf http://localhost:${PORT}${BASE}`));
