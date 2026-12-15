// Sucht im Arbeitsstand und in der gesamten Historie nach Zugangsdaten und nach personenbezogenen
// Angaben, die in einem öffentlichen Repo nichts verloren haben. Die Muster sind allgemein gehalten:
// Das Skript enthält selbst keine der Zeichenketten, nach denen es sucht.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const PATTERNS = [
  ['Cloudflare-API-Token', /\b[A-Za-z0-9_-]{40}\b(?=.*cloudflare)/i],
  ['Token-Zuweisung', /(api[_-]?token|secret|password|passwort)\s*[:=]\s*['"][^'"\s${}]{12,}['"]/i],
  ['GitHub-Token', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/],
  // Zuweisungen in jeder Schreibweise (.env, export, YAML, JSON), deren Wert wie ein Schlüssel aussieht.
  ['Schlüssel-Zuweisung', /\b[A-Z0-9_]*(TOKEN|SECRET|PASSWORD|API_KEY|PRIVATE_KEY)[A-Z0-9_]*["']?\s*[:=]\s*["']?[A-Za-z0-9_\-]{24,}/],
  ['Privater Schlüssel', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  // Reservierte Beispiel-Domains (RFC 2606) sind erkennbar erfunden und erlaubt.
  ['E-Mail-Adresse', /\b[A-Za-z0-9._%+-]+@(?!example\.(org|com|net|invalid)\b|[A-Za-z0-9.-]+\.(invalid|example|test)\b|anthropic\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/],
  ['workers.dev-Adresse', /\b[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\b/i],
];
/** Dateien, die naturgemäß Treffer enthalten und geprüft unbedenklich sind. */
const SKIP = [/^package-lock\.json$/, /^src\/assets\/fonts\/OFL\.txt$/, /^scripts\/check-secrets\.mjs$/, /\.(png|ttf)$/];

function scan(label, text, findings) {
  for (const line of text.split('\n')) {
    for (const [name, pattern] of PATTERNS) {
      if (pattern.test(line)) findings.push(`${label}: ${name}: ${line.trim().slice(0, 120)}`);
    }
  }
}

const findings = [];
const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
for (const file of tracked) {
  if (SKIP.some((skip) => skip.test(file))) continue;
  if (existsSync(file)) scan(file, readFileSync(file, 'utf8'), findings);
}
// Historie: alle jemals hinzugefügten Zeilen.
const history = execFileSync('git', ['log', '--all', '-p', '--no-color', '--unified=0', '--', '.', ':!package-lock.json', ':!*.png', ':!*.ttf', ':!src/assets/fonts/OFL.txt', ':!scripts/check-secrets.mjs'], {
  encoding: 'utf8',
  maxBuffer: 512 * 1024 * 1024,
});
scan('Historie', history.split('\n').filter((line) => line.startsWith('+') && !line.startsWith('+++')).join('\n'), findings);

if (findings.length > 0) {
  console.error([...new Set(findings)].join('\n'));
  process.exit(1);
}
console.log(`Keine Zugangsdaten oder personenbezogenen Angaben in ${tracked.length} Dateien und der Historie.`);
