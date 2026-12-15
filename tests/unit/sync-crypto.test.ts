// Die Ableitung aus dem Code und das Format der Umschläge sind ab der ersten Installation
// eingefroren. Geprüft wird deshalb gegen eine zweite, unabhängige Implementierung (node:crypto).
import { createDecipheriv, createHmac, hkdfSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { GuestRecord } from '../../src/lib/model/types';
import { generateCode, secretPart } from '../../src/lib/sync/code';
import {
  blindId,
  DecryptError,
  derivePairing,
  ENVELOPE_VERSION,
  open,
  seal,
  UnknownEnvelopeError,
} from '../../src/lib/sync/crypto';

const guest: GuestRecord = {
  id: 'g-1',
  type: 'guest',
  updatedAt: 1_800_000_000_000,
  deleted: false,
  name: 'Mẫu Nguyễn Thị Ắng – Gast Ễ',
  side: 'bride',
  household: 'Haushalt Süd',
  status: 'yes',
  companions: 2,
  note: 'Tiếng Việt có dấu: ơ ư ạ ễ',
  fromGermany: false,
};

function reference(code: string, info: string): Buffer {
  return Buffer.from(hkdfSync('sha256', Buffer.from(secretPart(code), 'ascii'), Buffer.from('double-joy/v1'), info, 32));
}

describe('Ableitung aus dem Code', () => {
  it('leitet den Raum nach HKDF-SHA-256 ab (Gegenprobe mit node:crypto)', async () => {
    const code = generateCode();
    const pairing = await derivePairing(code);
    expect(pairing.roomId).toBe(reference(code, 'room').toString('hex'));
    expect(pairing.roomId).toMatch(/^[0-9a-f]{64}$/);
  });

  it('bleibt für einen festen Code unverändert (eingefrorenes Format)', async () => {
    const pairing = await derivePairing('0123456789ABCDEFGHJKMN00');
    expect(pairing.roomId).toBe(reference('0123456789ABCDEFGHJKMN00', 'room').toString('hex'));
    expect(pairing.roomId).toBe('ae72d89d38a87cab2040bbc83c51f412db455036e003c3cef219eae94e81ff20');
    expect(await blindId(pairing.keys, 'setting:wedding')).toBe('lkqqsXjPPY2T4EdTpdppri');
  });

  it('hängt nicht von den Prüfzeichen ab und trennt verschiedene Codes', async () => {
    const a = await derivePairing(generateCode());
    const b = await derivePairing(generateCode());
    expect(a.roomId).not.toBe(b.roomId);
    expect(await blindId(a.keys, 'g-1')).not.toBe(await blindId(b.keys, 'g-1'));
  });

  it('gibt Schlüssel heraus, die sich nicht exportieren lassen', async () => {
    const pairing = await derivePairing(generateCode());
    expect(pairing.keys.enc.extractable).toBe(false);
    expect(pairing.keys.id.extractable).toBe(false);
    await expect(crypto.subtle.exportKey('raw', pairing.keys.enc)).rejects.toThrow();
  });
});

describe('Blinde Kennungen', () => {
  it('sind 22 Zeichen HMAC-SHA-256 in Base64url (Gegenprobe)', async () => {
    const code = generateCode();
    const pairing = await derivePairing(code);
    for (const id of ['seat:g-1', 'tpl:task:venue', 'setting:wedding', guest.id]) {
      const expected = createHmac('sha256', reference(code, 'id')).update(id).digest('base64url').slice(0, 22);
      const sid = await blindId(pairing.keys, id);
      expect(sid).toBe(expected);
      expect(sid).toMatch(/^[A-Za-z0-9_-]{22}$/);
      expect(sid).not.toContain(id);
    }
  });
});

describe('Umschlag', () => {
  it('verschlüsselt und öffnet einen Datensatz mit vietnamesischem Text unverändert', async () => {
    const pairing = await derivePairing(generateCode());
    const sid = await blindId(pairing.keys, guest.id);
    const data = await seal(pairing, sid, { v: 1, r: guest });
    expect(await open(pairing, sid, guest.updatedAt, data)).toEqual({ v: 1, r: guest });
  });

  it('hat das Format Fassung ‖ Nonce ‖ AES-GCM mit Raum|Kennung|Zeitstempel als Zusatzdaten (Gegenprobe)', async () => {
    const code = generateCode();
    const pairing = await derivePairing(code);
    const sid = await blindId(pairing.keys, guest.id);
    const raw = Buffer.from(await seal(pairing, sid, { v: 1, r: guest }), 'base64');
    expect(raw[0]).toBe(ENVELOPE_VERSION);
    const decipher = createDecipheriv('aes-256-gcm', reference(code, 'enc'), raw.subarray(1, 13));
    decipher.setAAD(Buffer.from(`${pairing.roomId}|${sid}|${guest.updatedAt}`));
    decipher.setAuthTag(raw.subarray(raw.length - 16));
    const plain = Buffer.concat([decipher.update(raw.subarray(13, raw.length - 16)), decipher.final()]);
    expect(JSON.parse(plain.toString('utf8'))).toEqual({ v: 1, r: guest });
  });

  it('enthält weder Inhalte noch Typ noch Kennung im Klartext', async () => {
    const pairing = await derivePairing(generateCode());
    const sid = await blindId(pairing.keys, guest.id);
    const data = await seal(pairing, sid, { v: 1, r: guest });
    const visible = Buffer.from(data, 'base64').toString('latin1') + data + sid;
    for (const secret of ['guest', 'g-1', 'Nguy', 'Haushalt', 'bride', 'updatedAt']) {
      expect(visible).not.toContain(secret);
    }
  });

  it('nimmt für jede Verschlüsselung neue Zufallsbytes', async () => {
    const pairing = await derivePairing(generateCode());
    const sid = await blindId(pairing.keys, guest.id);
    const first = await seal(pairing, sid, { v: 1, r: guest });
    const second = await seal(pairing, sid, { v: 1, r: guest });
    expect(first).not.toBe(second);
    expect(Buffer.from(first, 'base64').subarray(1, 13)).not.toEqual(Buffer.from(second, 'base64').subarray(1, 13));
  });

  it('lehnt veränderte Zusatzdaten, verändertes Chiffrat und fremde Schlüssel ab', async () => {
    const pairing = await derivePairing(generateCode());
    const other = await derivePairing(generateCode());
    const sid = await blindId(pairing.keys, guest.id);
    const data = await seal(pairing, sid, { v: 1, r: guest });

    await expect(open(pairing, sid, guest.updatedAt + 1, data)).rejects.toBeInstanceOf(DecryptError);
    await expect(open(pairing, await blindId(pairing.keys, 'g-2'), guest.updatedAt, data)).rejects.toBeInstanceOf(DecryptError);
    await expect(open({ ...pairing, roomId: other.roomId }, sid, guest.updatedAt, data)).rejects.toBeInstanceOf(DecryptError);
    await expect(open(other, sid, guest.updatedAt, data)).rejects.toBeInstanceOf(DecryptError);

    const raw = Buffer.from(data, 'base64');
    raw[20] = raw[20]! ^ 1;
    await expect(open(pairing, sid, guest.updatedAt, raw.toString('base64'))).rejects.toBeInstanceOf(DecryptError);
    await expect(open(pairing, sid, guest.updatedAt, 'kein base64 !!')).rejects.toBeInstanceOf(DecryptError);
    await expect(open(pairing, sid, guest.updatedAt, 'AQ==')).rejects.toBeInstanceOf(DecryptError);
  });

  it('meldet eine unbekannte Umschlag-Fassung eigens (Update nötig)', async () => {
    const pairing = await derivePairing(generateCode());
    const sid = await blindId(pairing.keys, guest.id);
    const raw = Buffer.from(await seal(pairing, sid, { v: 1, r: guest }), 'base64');
    raw[0] = ENVELOPE_VERSION + 1;
    await expect(open(pairing, sid, guest.updatedAt, raw.toString('base64'))).rejects.toBeInstanceOf(UnknownEnvelopeError);
  });
});
