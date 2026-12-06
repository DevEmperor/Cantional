import { mount } from 'svelte';
import App from './App.svelte';
import './fonts.css';
import './app.css';
// Listens for the browser's install offer from the first moment on.
import './lib/install.svelte.ts';
import { checkVersion } from './lib/update.svelte.ts';

// A page left open over an update still runs the old version and may ask for a part of it (the editor,
// the settings …) that the server no longer has. Then load the new version instead – once, and only
// online; offline the page says so.
addEventListener('vite:preloadError', (e) => {
  if (!navigator.onLine) return;
  try {
    const last = Number(sessionStorage.getItem('cantional.reloadedAt') || 0);
    if (Date.now() - last < 30000) return;
    sessionStorage.setItem('cantional.reloadedAt', String(Date.now()));
  } catch {
    // Without session storage a reload loop cannot be ruled out: leave the message on the page.
    return;
  }
  e.preventDefault();
  location.reload();
});

mount(App, { target: document.getElementById('app')! });

if (import.meta.env.DEV) {
  // Inspect sync state from the browser console during development.
  void import('./lib/store.svelte.ts').then((m) => ((window as any).__cantional = m.store));
}

if (import.meta.env.PROD) {
  // A page that stays open (on a stand, for hours) would keep running the old version. Connected
  // devices hear of a new one from the sync socket (lib/update); every page also asks when it comes
  // back to the screen or online, and every five minutes while it is on screen.
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void checkVersion());
  addEventListener('online', () => void checkVersion());
  setInterval(() => document.visibilityState === 'visible' && void checkVersion(), 5 * 60 * 1000);
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', async () => {
    // The service worker keeps the app working offline and updates itself in the background. It does
    // not announce the new version: a page reloaded after an update already runs it, and a notice then
    // would only ask for a second reload.
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void reg.update().catch(() => {}));
    } catch (e) {
      console.warn('Service worker not registered', e);
    }
  });
}
