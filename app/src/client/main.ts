import { mount } from 'svelte';
import App from './App.svelte';
import './fonts.css';
import './app.css';

mount(App, { target: document.getElementById('app')! });

if (import.meta.env.DEV) {
  // Inspect sync state from the browser console during development.
  void import('./lib/store.svelte.ts').then((m) => ((window as any).__cantional = m.store));
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Service worker not registered', e));
  });
}
