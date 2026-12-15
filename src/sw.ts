/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare let self: ServiceWorkerGlobalScope;

// Der Build-Stempel sorgt dafür, dass jeder Deploy eine byte-verschiedene sw.js erzeugt.
export const SW_BUILD = `${__APP_VERSION__}+${__COMMIT__}@${__BUILD_TIME__}`;

// App-Shell, Schriften und Medien (siehe injectManifest.globPatterns in vite.config.ts).
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Offline-Rückfall: jede Navigation innerhalb des Scopes erhält die vorab gespeicherte index.html.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// Kein skipWaiting beim Installieren: Die neue Version wartet, bis der Nutzer „Aktualisieren“ tippt.
self.addEventListener('message', (event) => {
  const data = event.data as { type?: string } | null;
  if (data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

// Die Seite der allerersten Installation übernehmen, damit spätere Updates immer über den
// Wartezustand laufen.
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
