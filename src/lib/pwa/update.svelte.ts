// Update-Ablauf von Hand: iOS holt eine Home-Bildschirm-App aus dem Hintergrund zurück, ohne sie
// neu zu laden – der Browser fragt dann nie von sich aus nach einer neuen Version.
//
// 1. Bei jeder Rückkehr in die App wird gesucht, höchstens einmal pro Minute.
// 2. Wartet eine neue Version, erscheint ein Hinweis; übernommen wird erst auf Tippen.
// 3. Nach der Übernahme lädt die Seite genau einmal neu.

export type UpdateCheck = 'idle' | 'checking' | 'current' | 'available' | 'error' | 'unsupported';

export const update = $state({
  /** Eine neue Version ist geladen und wartet auf die Übernahme. */
  available: false,
  /** Ergebnis der letzten Suche. */
  check: 'idle' as UpdateCheck,
});

export const MIN_CHECK_INTERVAL_MS = 60_000;

/** Sucht WebKit ohne Netz gerade selbst, bleibt unser `update()` für immer offen. */
export const CHECK_TIMEOUT_MS = 10_000;

let registration: ServiceWorkerRegistration | undefined;
let lastCheck = 0;
let reloading = false;

function refresh(): void {
  // „Wartend UND eine aktive ältere Version“ ist ein echtes Update. Bei der allerersten
  // Installation durchläuft der Worker den Wartezustand ohne aktive Version: kein Hinweis.
  update.available = !!registration?.waiting && !!registration.active;
}

function track(worker: ServiceWorker | null | undefined): void {
  worker?.addEventListener('statechange', refresh);
}

export interface UpdateOptions {
  /** Nur im Produktions-Build gibt es eine sw.js; der Dev-Server lieferte dafür index.html. */
  enabled?: boolean;
  /** Adresse der sw.js und ihr Geltungsbereich. */
  base?: string;
  reload?: () => void;
}

export async function initUpdates(options: UpdateOptions = {}): Promise<void> {
  const enabled = options.enabled ?? import.meta.env.PROD;
  const base = options.base ?? import.meta.env.BASE_URL;
  const reload = options.reload ?? (() => window.location.reload());

  if (!('serviceWorker' in navigator)) {
    update.check = 'unsupported';
    return;
  }
  if (!enabled) return;

  // Erster Start: Es gibt noch keine steuernde Version. Der Worker übernimmt die Seite nach seiner
  // ersten Aktivierung, was `controllerchange` auslöst, obwohl nichts neu zu laden ist. Neu geladen
  // wird nur, wenn eine steuernde Version ERSETZT wurde.
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true;
      refresh();
      return;
    }
    if (reloading) return;
    reloading = true;
    reload();
  });

  try {
    registration = await navigator.serviceWorker.register(`${base}sw.js`, {
      scope: base,
      type: 'classic',
      // `none`: Die Suche fragt den Server, auch wenn dieser lange Cache-Zeiten sendet.
      updateViaCache: 'none',
    });
  } catch {
    update.check = 'error';
    return;
  }
  // Manche Umgebungen (gesperrte Service Worker) liefern keine Registrierung.
  if (!registration) {
    update.check = 'unsupported';
    return;
  }
  const current = registration;
  track(current.installing);
  track(current.waiting);
  current.addEventListener('updatefound', () => {
    track(current.installing);
    refresh();
  });
  refresh();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkForUpdate(false);
  });
}

/**
 * Sucht nach einer neuen Version. `manual` ist der Knopf „Nach Updates suchen“ (nicht gedrosselt);
 * die Suche bei Rückkehr in die App läuft höchstens einmal pro Minute.
 */
export async function checkForUpdate(manual: boolean): Promise<UpdateCheck> {
  const current = registration;
  if (!current) return update.check;
  const now = Date.now();
  if (!manual && now - lastCheck < MIN_CHECK_INTERVAL_MS) return update.check;
  lastCheck = now;
  update.check = 'checking';
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Zeitüberschreitung')), CHECK_TIMEOUT_MS);
    });
    await Promise.race([current.update(), timeout]).finally(() => clearTimeout(timer));
    // update() ist nach dem Byte-Vergleich fertig; hat sich die sw.js geändert, steht die neue
    // Version jetzt unter `installing` oder schon unter `waiting`.
    update.check = current.installing || current.waiting ? 'available' : 'current';
  } catch {
    update.check = 'error'; // offline oder Serverfehler: Die laufende Version bleibt.
  }
  refresh();
  return update.check;
}

/** Tippen auf „Aktualisieren“: Die wartende Version übernimmt; `controllerchange` lädt einmal neu. */
export function applyUpdate(): void {
  const waiting = registration?.waiting;
  if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
  else window.location.reload();
}

/** Nur für Tests: setzt den Zustand des Moduls zurück. */
export function resetUpdatesForTest(): void {
  registration = undefined;
  lastCheck = 0;
  reloading = false;
  update.available = false;
  update.check = 'idle';
}
