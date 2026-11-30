import { settings } from './settings.svelte.ts';

/** Accent colours as [light, dark, soft light, soft dark]. Surfaces stay neutral grey. */
export const ACCENTS: Record<string, [string, string, string, string]> = {
  red: ['#c62828', '#ff6b6b', '#fbe9e9', '#3b1e20'],
  blue: ['#1f5fbf', '#6ea8fe', '#e8f0fc', '#1c2a42'],
  emerald: ['#1f7a4d', '#5ccf95', '#e6f4ec', '#183228'],
  violet: ['#6741b8', '#b197fc', '#efe9fb', '#2c2442'],
  orange: ['#b35400', '#ffa04d', '#fcf0e3', '#3b2816'],
  graphite: ['#3f3f46', '#d4d4d8', '#ececee', '#2e2e33'],
};

export const DEFAULT_ACCENT = 'red';

const darkQuery = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null;

/** Follows the system setting live, so "system" switches without reload. */
export const system = $state({ dark: darkQuery?.matches ?? false });
darkQuery?.addEventListener?.('change', (e) => (system.dark = e.matches));

export function isDark(): boolean {
  return settings.theme === 'dark' || (settings.theme === 'system' && system.dark);
}

export function accentName(): string {
  return settings.accent in ACCENTS ? settings.accent : DEFAULT_ACCENT;
}

/** Current accent colour for the active light/dark mode. */
export function accentColor(): string {
  const [light, dark] = ACCENTS[accentName()];
  return isDark() ? dark : light;
}

export function applyTheme() {
  const root = document.documentElement;
  if (settings.theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = settings.theme;
  const [light, dark, softLight, softDark] = ACCENTS[accentName()];
  const d = isDark();
  root.style.setProperty('--accent', d ? dark : light);
  root.style.setProperty('--accent-ink', d ? '#111113' : '#ffffff');
  root.style.setProperty('--accent-soft', d ? softDark : softLight);
  root.style.setProperty('--ui', String(settings.uiScale));
  root.classList.toggle('reduce-motion', settings.reduceMotion);
  root.lang = settings.locale;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', d ? '#18181b' : '#ffffff');
}
