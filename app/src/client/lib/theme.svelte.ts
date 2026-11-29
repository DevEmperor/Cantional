import { settings } from './settings.svelte.ts';

/** Accent colours as [light, dark, soft light, soft dark]. */
export const ACCENTS: Record<string, [string, string, string, string]> = {
  green: ['#1d6b50', '#4cb48b', '#e2efe8', '#163128'],
  carmine: ['#a3202a', '#ef7a7e', '#f8e3e3', '#3a1b1d'],
  blue: ['#1f5fae', '#72a9ee', '#e2ebf7', '#182a40'],
  violet: ['#5b3f9a', '#ad95ea', '#ece6f6', '#2a2140'],
  ochre: ['#8a5a00', '#e2ae4c', '#f6ecd9', '#33270f'],
  slate: ['#3a4851', '#a7b6c0', '#e6eaed', '#232c31'],
};

const darkQuery = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null;

/** Follows the system setting live, so "system" switches without reload. */
export const system = $state({ dark: darkQuery?.matches ?? false });
darkQuery?.addEventListener?.('change', (e) => (system.dark = e.matches));

export function isDark(): boolean {
  return settings.theme === 'dark' || (settings.theme === 'system' && system.dark);
}

export function accentName(): string {
  return settings.accent in ACCENTS ? settings.accent : 'green';
}

export function applyTheme() {
  const root = document.documentElement;
  if (settings.theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = settings.theme;
  const [light, dark, softLight, softDark] = ACCENTS[accentName()];
  const d = isDark();
  root.style.setProperty('--accent', d ? dark : light);
  root.style.setProperty('--accent-ink', d ? '#0b1210' : '#ffffff');
  root.style.setProperty('--accent-soft', d ? softDark : softLight);
  root.style.setProperty('--ui', String(settings.uiScale));
  root.classList.toggle('reduce-motion', settings.reduceMotion);
  root.lang = settings.locale;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', d ? '#0e1412' : '#f3f5f3');
}
