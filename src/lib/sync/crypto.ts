// Ende-zu-Ende-Verschlüsselung des Abgleichs (WebCrypto). Aus dem Paar-Code entstehen die
// Raum-Kennung, ein AES-GCM-Schlüssel für die Inhalte und ein HMAC-Schlüssel für blinde
// Kennungen. Der Server sieht weder Inhalte noch Datensatzarten noch die Kennungen der App.

import type { AnyRecord } from '../model/types';
import { secretPart } from './code';

const SALT = 'double-joy/v1';
/** Erstes Byte jedes Umschlags; eine unbekannte Fassung hält den Abgleich an („Update nötig“). */
export const ENVELOPE_VERSION = 1;
const NONCE_LENGTH = 12;
const SID_LENGTH = 22;

export interface SyncKeys {
  enc: CryptoKey;
  id: CryptoKey;
}

export interface Pairing {
  /** 64 Hex-Zeichen; die einzige Angabe über das Paar, die der Server sieht. */
  roomId: string;
  keys: SyncKeys;
}

/** Inhalt eines Umschlags: Schema-Version und vollständiger Datensatz. */
export interface Payload {
  v: number;
  r: AnyRecord;
}

/** Der Umschlag stammt aus einer neueren App-Fassung. */
export class UnknownEnvelopeError extends Error {}
/** Der Umschlag lässt sich mit diesem Schlüssel nicht öffnen (falscher Code oder veränderte Zeile). */
export class DecryptError extends Error {}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

// Die Typen von WebCrypto verlangen ArrayBuffer-gestützte Ansichten.
function bytes(text: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(encoder.encode(text));
}

function toBase64(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) {
    binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function toHex(data: Uint8Array): string {
  return [...data].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function derive(master: CryptoKey, info: string): Promise<ArrayBuffer> {
  return crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: bytes(SALT), info: bytes(info) },
    master,
    256,
  );
}

/** Leitet Raum und Schlüssel aus dem Code ab. Die Schlüssel sind nicht exportierbar. */
export async function derivePairing(code: string): Promise<Pairing> {
  const master = await crypto.subtle.importKey('raw', bytes(secretPart(code)), 'HKDF', false, ['deriveBits']);
  const [room, enc, id] = await Promise.all([derive(master, 'room'), derive(master, 'enc'), derive(master, 'id')]);
  return {
    roomId: toHex(new Uint8Array(room)),
    keys: {
      enc: await crypto.subtle.importKey('raw', enc, 'AES-GCM', false, ['encrypt', 'decrypt']),
      id: await crypto.subtle.importKey('raw', id, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
    },
  };
}

/** Blinde Kennung: Der Server sieht statt `seat:…` oder `tpl:task:…` nur 22 Zeichen ohne Bedeutung. */
export async function blindId(keys: SyncKeys, id: string): Promise<string> {
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', keys.id, bytes(id)));
  return toBase64(mac).replace(/\+/g, '-').replace(/\//g, '_').slice(0, SID_LENGTH);
}

/** Zusatzdaten binden den Umschlag an Raum, Kennung und Zeitstempel: Der Server kann nichts umhängen. */
function aad(roomId: string, sid: string, updatedAt: number): Uint8Array<ArrayBuffer> {
  return bytes(`${roomId}|${sid}|${updatedAt}`);
}

/** Verschlüsselt einen Datensatz; jede Verschlüsselung nimmt 12 frische Zufallsbytes. */
export async function seal(pairing: Pairing, sid: string, payload: Payload): Promise<string> {
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE_LENGTH));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce, additionalData: aad(pairing.roomId, sid, payload.r.updatedAt) },
      pairing.keys.enc,
      bytes(JSON.stringify(payload)),
    ),
  );
  const out = new Uint8Array(1 + NONCE_LENGTH + cipher.length);
  out[0] = ENVELOPE_VERSION;
  out.set(nonce, 1);
  out.set(cipher, 1 + NONCE_LENGTH);
  return toBase64(out);
}

/** Öffnet einen Umschlag. Zeitstempel und Kennung der Zeile müssen zum Inhalt passen. */
export async function open(pairing: Pairing, sid: string, updatedAt: number, data: string): Promise<Payload> {
  let raw: Uint8Array<ArrayBuffer>;
  try {
    raw = fromBase64(data);
  } catch {
    throw new DecryptError('kein Base64');
  }
  if (raw.length < 1 + NONCE_LENGTH + 16) throw new DecryptError('zu kurz');
  if (raw[0] !== ENVELOPE_VERSION) throw new UnknownEnvelopeError(`Umschlag-Fassung ${raw[0]}`);
  let payload: Payload;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: raw.subarray(1, 1 + NONCE_LENGTH), additionalData: aad(pairing.roomId, sid, updatedAt) },
      pairing.keys.enc,
      raw.subarray(1 + NONCE_LENGTH),
    );
    payload = JSON.parse(decoder.decode(plain)) as Payload;
  } catch {
    throw new DecryptError('nicht zu öffnen');
  }
  if (typeof payload?.v !== 'number' || typeof payload.r !== 'object' || payload.r === null) {
    throw new DecryptError('unerwarteter Inhalt');
  }
  if (payload.r.updatedAt !== updatedAt) throw new DecryptError('Zeitstempel passt nicht');
  return payload;
}
