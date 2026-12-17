import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { start } from './lib/app';

declare global {
  interface Window {
    /** Sagt dem Rückfall in index.html, dass die App läuft. */
    __doubleJoyStarted?: boolean;
  }
}

const app = mount(App, { target: document.getElementById('app')! });
// Scheitert der Start (etwa eine Migration), bleibt das Kennzeichen aus und index.html zeigt den Rückfall.
void start().then(() => {
  window.__doubleJoyStarted = true;
  // Kam der Start nur spät (langsames Netz beim ersten Öffnen), steht der Rückfall schon da – und
  // läge sonst deckend über der laufenden App.
  const fallback = document.getElementById('boot-fallback');
  if (fallback) fallback.hidden = true;
});

export default app;
