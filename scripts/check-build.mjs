// Prüft den Build: Jede Datei aus dist/ außer Startbildern, sw.js und Manifest steht genau einmal
// im Precache (sonst fehlt sie im Flugmodus), und es sind keine ausgeblendeten Bibliotheken dabei.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [relative(dist, path)];
  });
}

const sw = readFileSync(join(dist, 'sw.js'), 'utf8');
const precached = [...sw.matchAll(/["']?url["']?\s*:\s*["']([^"']+)["']/g)].map((match) => match[1]);
const problems = [];

const expected = files(dist).filter(
  (file) => !file.startsWith('splash/') && file !== 'sw.js' && !file.endsWith('.map'),
);
for (const file of expected) {
  const hits = precached.filter((url) => url === file).length;
  if (hits === 0) problems.push(`nicht im Precache: ${file}`);
  if (hits > 1) problems.push(`mehrfach im Precache: ${file}`);
}
for (const url of precached) {
  if (url.startsWith('splash/')) problems.push(`Startbild im Precache: ${url}`);
  if (!expected.includes(url)) problems.push(`im Precache, aber nicht in dist: ${url}`);
}
// jsPDF lädt diese drei nur für Funktionen nach, die die App nicht nutzt.
for (const file of expected) {
  if (/html2canvas|canvg|purify/i.test(file)) problems.push(`ausgeblendete Bibliothek im Build: ${file}`);
}
// Die neue Version übernimmt nur auf Tippen: skipWaiting steht genau einmal im Service Worker,
// und zwar in der Antwort auf die Nachricht SKIP_WAITING – unabhängig davon, wie der Build Anführungszeichen setzt.
const skips = sw.match(/skipWaiting\(\)/g)?.length ?? 0;
if (skips !== 1 || !/SKIP_WAITING[^]{0,160}skipWaiting\(\)/.test(sw)) {
  problems.push(`sw.js ruft skipWaiting ${skips}-mal auf; erlaubt ist genau ein Aufruf als Antwort auf SKIP_WAITING`);
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const bytes = expected.reduce((sum, file) => sum + statSync(join(dist, file)).size, 0);
console.log(`Build in Ordnung: ${expected.length} Dateien im Precache, ${(bytes / 1024).toFixed(0)} KiB.`);
