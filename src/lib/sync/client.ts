// Die zwei Anfragen an den Sync-Server. Jeder Fehlschlag – kein Netz, Fehlerstatus, unlesbare
// Antwort (Fehlerseiten von Cloudflare tragen keine CORS-Kopfzeilen) – gilt einheitlich als
// „nicht erreichbar“.

export interface RemoteChange {
  id: string;
  seq: number;
  updatedAt: number;
  data: string;
}

export interface PullPage {
  changes: RemoteChange[];
  /** Marke der letzten gelieferten Zeile (oder die angefragte Marke). */
  seq: number;
  more: boolean;
  /** Höchste Marke des Raums. */
  head: number;
  /** Serverzeit in Millisekunden. */
  now: number;
}

export interface OutgoingChange {
  id: string;
  updatedAt: number;
  data: string;
}

export type PushResult =
  | { id: string; status: 'stored'; seq: number }
  | { id: string; status: 'stale'; seq: number; updatedAt: number }
  | { id: string; status: 'rejected'; reason: 'future' | 'too_large' };

export interface PushResponse {
  results: PushResult[];
  head: number;
  now: number;
}

export interface SyncServer {
  pull(roomId: string, since: number): Promise<PullPage>;
  push(roomId: string, changes: readonly OutgoingChange[], keepalive?: boolean): Promise<PushResponse>;
}

export class UnreachableError extends Error {
  constructor(
    message: string,
    /** Vom Server verlangte Wartezeit in Millisekunden (Mengenbegrenzung). */
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'UnreachableError';
  }
}

/** Größte Datenmenge je Datensatz (Base64-Zeichen), die der Server annimmt. */
export const MAX_RECORD_CHARS = 65_536;
/** Der Server nimmt je Anfrage höchstens 100 Datensätze und 256 KiB an; der Client bleibt darunter. */
export const MAX_PUSH_RECORDS = 100;
export const MAX_PUSH_CHARS = 200_000;

async function request<T>(url: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch {
    throw new UnreachableError('keine Verbindung');
  }
  if (!response.ok) {
    const seconds = Number(response.headers.get('Retry-After'));
    throw new UnreachableError(
      `Status ${response.status}`,
      response.status === 429 && Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined,
    );
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new UnreachableError('unlesbare Antwort');
  }
}

/** Der echte Server. Die Raum-Kennung steht im Pfad; der Paar-Code erscheint nirgends. */
export function httpServer(baseUrl: string): SyncServer {
  const base = baseUrl.replace(/\/+$/, '');
  return {
    pull: (roomId, since) => request<PullPage>(`${base}/v1/rooms/${roomId}/changes?since=${since}`, { method: 'GET' }),
    push: (roomId, changes, keepalive = false) =>
      request<PushResponse>(`${base}/v1/rooms/${roomId}/changes`, {
        method: 'POST',
        // Als Text gesendet: So schickt der Browser keine Vorabanfrage.
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ changes }),
        keepalive,
      }),
  };
}
