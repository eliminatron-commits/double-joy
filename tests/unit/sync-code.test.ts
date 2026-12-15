import { describe, expect, it } from 'vitest';
import { CODE_LENGTH, formatCode, generateCode, parseCode, secretPart } from '../../src/lib/sync/code';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

describe('Paar-Code', () => {
  it('erzeugt 24 Zeichen aus dem Alphabet, die die eigene Prüfung bestehen', () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateCode();
      expect(code).toHaveLength(CODE_LENGTH);
      expect([...code].every((char) => ALPHABET.includes(char))).toBe(true);
      expect(parseCode(code)).toEqual({ code });
    }
  });

  it('erzeugt jedes Mal einen anderen Code', () => {
    const codes = new Set(Array.from({ length: 500 }, generateCode));
    expect(codes.size).toBe(500);
  });

  it('verzeiht Kleinbuchstaben, Trennzeichen und verwechselbare Zeichen', () => {
    const code = generateCode();
    const sloppy = formatCode(code).toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l').replace(/-/g, ' – ');
    expect(parseCode(`  ${sloppy} `)).toEqual({ code });
    expect(parseCode(code.replace(/1/g, 'I'))).toEqual({ code });
  });

  it('zeigt den Code in Vierergruppen', () => {
    const code = generateCode();
    expect(formatCode(code)).toMatch(/^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);
    expect(formatCode(code).replace(/-/g, '')).toBe(code);
  });

  it('meldet falsche Länge und fremde Zeichen', () => {
    const code = generateCode();
    expect(parseCode(code.slice(1))).toEqual({ problem: 'length' });
    expect(parseCode(`${code}0`)).toEqual({ problem: 'length' });
    expect(parseCode(`${code.slice(0, 5)}U${code.slice(6)}`)).toEqual({ problem: 'characters' });
    expect(parseCode(`${code.slice(0, 5)}?${code.slice(6)}`)).toEqual({ problem: 'characters' });
  });

  it('erkennt jede Verwechslung eines einzelnen Zeichens', () => {
    const code = generateCode();
    for (let position = 0; position < CODE_LENGTH; position += 1) {
      for (const replacement of ALPHABET) {
        if (replacement === code[position]) continue;
        const wrong = code.slice(0, position) + replacement + code.slice(position + 1);
        expect(parseCode(wrong), `Stelle ${position} → ${replacement}`).toEqual({ problem: 'checksum' });
      }
    }
  });

  it('erkennt jeden Tausch zweier benachbarter Zufallszeichen', () => {
    for (let round = 0; round < 50; round += 1) {
      const code = generateCode();
      for (let position = 0; position < secretPart(code).length - 1; position += 1) {
        if (code[position] === code[position + 1]) continue;
        const swapped =
          code.slice(0, position) + code[position + 1] + code[position] + code.slice(position + 2);
        expect(parseCode(swapped), `Stellen ${position}/${position + 1}`).toEqual({ problem: 'checksum' });
      }
    }
  });

  it('gibt nur die 22 Zufallszeichen in die Ableitung', () => {
    const code = generateCode();
    expect(secretPart(code)).toBe(code.slice(0, 22));
  });
});
