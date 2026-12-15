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
