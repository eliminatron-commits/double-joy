// Alle Texte liegen in Sprachdateien: Dieser Test findet Klartext in Komponenten.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from 'svelte/compiler';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../../src');

/** Attribute, deren Wert ein Mensch zu sehen oder zu hören bekommt. */
const TEXT_ATTRIBUTES = new Set(['aria-label', 'placeholder', 'title', 'alt', 'label']);

/** Zeichenketten, die keine Übersetzung brauchen. */
const ALLOWED = new Set(['Double Joy', 'EUR', 'VND']);

function svelteFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return svelteFiles(path);
    return name.endsWith('.svelte') ? [path] : [];
  });
}

function hasWords(text: string): boolean {
  const trimmed = text.trim();
  return /\p{L}{2,}/u.test(trimmed) && !ALLOWED.has(trimmed);
}

interface Finding {
  file: string;
  text: string;
}

function findPlainText(file: string): Finding[] {
  const source = readFileSync(file, 'utf8');
  const ast = parse(source, { modern: true, filename: file });
  const findings: Finding[] = [];
  const name = relative(ROOT, file);

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (node === null || typeof node !== 'object') return;
    const current = node as Record<string, unknown>;

    if (current.type === 'Text' && typeof current.data === 'string' && hasWords(current.data)) {
      findings.push({ file: name, text: current.data.trim() });
    }
    if (current.type === 'Attribute' && TEXT_ATTRIBUTES.has(String(current.name))) {
      const value = current.value;
      const parts = Array.isArray(value) ? value : [value];
      for (const part of parts) {
        const text = (part as { type?: string; data?: string } | undefined);
        if (text?.type === 'Text' && typeof text.data === 'string' && hasWords(text.data)) {
          findings.push({ file: name, text: `${String(current.name)}="${text.data}"` });
        }
      }
      return;
    }
    if (current.type === 'Attribute') return; // übrige Attribute (class, type, …) sind kein Text
    if (current.type === 'StyleDirective') return; // style:breite="{n}px" ist CSS
    if (current.type === 'Comment') return;
    for (const [key, value] of Object.entries(current)) {
      if (key === 'parent' || key === 'expression') continue;
      visit(value);
    }
  };

  visit(ast.fragment);
  return findings;
}

describe('Texte außerhalb der Sprachdateien', () => {
  const files = svelteFiles(ROOT);

  it('findet Komponenten', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('erkennt Klartext zuverlässig (Gegenprobe)', () => {
    const probe = join(import.meta.dirname, 'fixtures/PlainText.svelte');
    const found = findPlainText(probe).map((finding) => finding.text);
    expect(found).toContain('Hallo Welt');
    expect(found).toContain('placeholder="Bitte tippen"');
    expect(found).toContain('aria-label="Schließen"');
    expect(found).toHaveLength(3);
  });

  it('gibt es in keiner Komponente', () => {
    const findings = files.flatMap(findPlainText);
    expect(findings).toEqual([]);
  });
});

// ───────────── Texte in Skripten und Modulen (CSV-Köpfe, PDF-Überschriften, Meldungen) ─────────────

import ts from 'typescript';

/** Zeichenketten in Modulen, die bewusst nicht übersetzt werden. */
const MODULE_ALLOWED = new Set([
  'Double Joy',
  // Pflichtnennung der Kursquelle, im Wortlaut der Quelle.
  'Rates By Exchange Rate API',
]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'i18n' ? [] : sourceFiles(path);
    return /\.(ts|svelte)$/.test(name) && !name.endsWith('.d.ts') ? [path] : [];
  });
}

/** Ein Satz oder ein Wort mit Umlaut bzw. Tonzeichen: Das liest ein Mensch, kein Programm. */
function readsLikeProse(text: string): boolean {
  const trimmed = text.trim();
  if (MODULE_ALLOWED.has(trimmed)) return false;
  if (/\p{L}{2,}\s+\p{L}{2,}/u.test(trimmed)) return true;
  return /[äöüßÄÖÜÀ-ỹ]/u.test(trimmed) && /\p{L}{3,}/u.test(trimmed);
}

/** Meldungen für Entwickler (geworfene Fehler) erscheinen nicht auf der Oberfläche. */
function isDeveloperMessage(node: ts.Node): boolean {
  for (let current: ts.Node | undefined = node.parent; current; current = current.parent) {
    if (ts.isNewExpression(current) && /Error$/.test(current.expression.getText())) return true;
    if (ts.isCallExpression(current) && /^(console\.|super$)/.test(current.expression.getText())) return true;
    if (ts.isStatement(current)) return false;
  }
  return false;
}

function findProseInScript(file: string, code: string): Finding[] {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const findings: Finding[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    const text = ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
      ? node.text
      : ts.isTemplateExpression(node)
        ? [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(' ')
        : undefined;
    if (text !== undefined && readsLikeProse(text) && !isDeveloperMessage(node)) {
      // CSS in Vorlagen-Zeichenketten und Selektoren sind kein Text für Menschen.
      if (!/[{};]|^\s*[.#[]/.test(text)) findings.push({ file: relative(ROOT, file), text: text.trim() });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return findings;
}

function findProse(file: string): Finding[] {
  const content = readFileSync(file, 'utf8');
  if (!file.endsWith('.svelte')) return findProseInScript(file, content);
  return [...content.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].flatMap((match) => findProseInScript(file, match[1]!));
}

describe('Texte in Skripten und Modulen', () => {
  it('erkennt Sätze und Wörter mit Umlaut oder Tonzeichen (Gegenprobe)', () => {
    const probe = `
      import { x } from './nicht geprüft';
      const header = 'Geplanter Betrag';
      const word = 'Gäste';
      const vi = \`Khách mời \${1}\`;
      const key = t('budget.item.plan');
      const css = 'display: none; color: red';
      throw new Error('nur für Entwickler lesbar');
    `;
    expect(findProseInScript('probe.ts', probe).map((finding) => finding.text)).toEqual(['Geplanter Betrag', 'Gäste', 'Khách mời']);
  });

  it('gibt es außerhalb der Sprachdateien nicht', () => {
    const findings = sourceFiles(ROOT).flatMap(findProse);
    expect(findings).toEqual([]);
  });
});
