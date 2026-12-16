// Jede Kriteriums-Kennung aus PLAN.md (P*-A* und Q*) steht in tests.json – mit Check und gültigem Status.
// Dateien, die ein Check oder Beleg nennt, müssen existieren.
import { existsSync, readFileSync } from 'node:fs';

const plan = readFileSync(new URL('../PLAN.md', import.meta.url), 'utf8');
const tests = JSON.parse(readFileSync(new URL('../tests.json', import.meta.url), 'utf8'));
const STATUS = ['offen', 'erfuellt', 'vom-auftraggeber-zu-pruefen'];
// Pfade im Repo, wie sie in Checks und Belegen stehen (ohne Platzhalter wie de|vi oder *).
const FILE = /(?:e2e|tests|worker|scripts|src|\.github)\/[\w./-]+\.(?:ts|mjs|yml|svelte|json|sql)\b|\b[A-Z]+\.md\b/g;

const planned = new Set([...plan.matchAll(/^- (P\d-A\d+|Q\d)(?: \([^)]*\))?:/gm)].map((match) => match[1]));
const listed = new Map(tests.kriterien.map((entry) => [entry.id, entry]));
const problems = [];

for (const id of planned) {
  const entry = listed.get(id);
  if (!entry) {
    problems.push(`${id}: fehlt in tests.json`);
    continue;
  }
  if (!STATUS.includes(entry.status)) problems.push(`${id}: unbekannter Status „${entry.status}“`);
  if (!entry.check) problems.push(`${id}: kein Check angegeben`);
  if (entry.status === 'erfuellt' && !entry.evidence) problems.push(`${id}: erfüllt ohne Beleg`);
  for (const [file] of `${entry.check} ${entry.evidence}`.matchAll(FILE)) {
    if (!existsSync(new URL(`../${file}`, import.meta.url))) problems.push(`${id}: nennt ${file}, die Datei gibt es nicht`);
  }
}
for (const id of listed.keys()) {
  if (!planned.has(id)) problems.push(`${id}: steht in tests.json, aber nicht in PLAN.md`);
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const count = (status) => tests.kriterien.filter((entry) => entry.status === status).length;
console.log(
  `${planned.size} Kriterien: ${count('erfuellt')} erfüllt, ${count('offen')} offen, ${count('vom-auftraggeber-zu-pruefen')} vom Auftraggeber zu prüfen`,
);
