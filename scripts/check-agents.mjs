// Prüft die Kopfdaten der Subagenten gegen die Zuordnung aus PLAN.md und die Werte, die die
// Claude-Code-Doku erlaubt (model: Kurzname oder volle Kennung; effort: low | medium | high | xhigh | max).
import { readFileSync } from 'node:fs';

const EXPECTED = {
  explorer: { model: 'haiku', effort: 'medium' },
  fliessband: { model: 'haiku', effort: 'high' },
  zusammenfasser: { model: 'haiku', effort: 'medium' },
  pruefer: { model: 'opus', effort: 'medium' },
  builder: { model: 'sonnet', effort: 'high' },
};
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const problems = [];

for (const [name, expected] of Object.entries(EXPECTED)) {
  let text;
  try {
    text = readFileSync(new URL(`../.claude/agents/${name}.md`, import.meta.url), 'utf8');
  } catch {
    problems.push(`${name}: Datei fehlt`);
    continue;
  }
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) {
    problems.push(`${name}: Kopfdaten fehlen`);
    continue;
  }
  const head = Object.fromEntries(
    match[1].split('\n').map((line) => {
      const at = line.indexOf(':');
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
    }),
  );
  if (head.name !== name) problems.push(`${name}: name ist „${head.name}“`);
  if (!head.description) problems.push(`${name}: description fehlt`);
  if (head.model !== expected.model) problems.push(`${name}: model ${head.model}, erwartet ${expected.model}`);
  if (!EFFORTS.includes(head.effort)) problems.push(`${name}: effort „${head.effort}“ ist kein erlaubter Wert`);
  if (head.effort !== expected.effort) problems.push(`${name}: effort ${head.effort}, erwartet ${expected.effort}`);
  const tools = (head.tools ?? '').split(',').map((tool) => tool.trim());
  if (tools.includes('Agent') || tools.includes('Task')) problems.push(`${name}: darf keine weiteren Agenten aufrufen`);
  if (!head.tools) problems.push(`${name}: tools fehlt (ohne Angabe würde der Agent alle Werkzeuge erben)`);
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Subagenten in Ordnung: ${Object.keys(EXPECTED).join(', ')}`);
