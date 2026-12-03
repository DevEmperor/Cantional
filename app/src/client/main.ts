import { mount } from 'svelte';
import App from './App.svelte';
import './fonts.css';
import './app.css';
import { t } from './lib/i18n.svelte.ts';
// Listens for the browser's install offer from the first moment on.
import './lib/install.svelte.ts';
import { toast } from './lib/toasts.svelte.ts';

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

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', async () => {
    // A page that stays open (on a stand, for hours) would keep running the old version.
    // Look for a new one when the app comes back to the foreground and every half hour;
    // once it has taken over, offer to reload.
    const hadController = !!navigator.serviceWorker.controller;
    let shown = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || shown) return;
      shown = true;
      toast(t('app.updated'), 'info', { ms: 60000, action: { label: t('app.reload'), run: () => location.reload() } });
    });
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      const check = () => void reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
      setInterval(check, 30 * 60 * 1000);
    } catch (e) {
      console.warn('Service worker not registered', e);
    }
  });
}
