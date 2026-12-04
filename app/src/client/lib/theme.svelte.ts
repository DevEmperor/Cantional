import { HEX_COLOR, contrast, mix, withContrast } from './color.ts';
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

/** A built-in accent, "custom" for an own colour, or the default. */
export function accentName(): string {
  if (settings.accent in ACCENTS) return settings.accent;
  return HEX_COLOR.test(settings.accent) ? 'custom' : DEFAULT_ACCENT;
}

/**
 * The four shades of the accent. An own colour is darkened for light mode and lightened for dark mode
 * just enough that buttons and links stay readable on the neutral surfaces.
 */
export function accentPalette(): [string, string, string, string] {
  const name = accentName();
  if (name !== 'custom') return ACCENTS[name];
  const c = settings.accent.toLowerCase();
  const light = withContrast(c, '#ffffff', '#000000', 4.5);
  const dark = withContrast(c, '#18181b', '#ffffff', 4.5);
  return [light, dark, mix(light, '#ffffff', 0.88), mix(dark, '#18181b', 0.8)];
}

/** Current accent colour for the active light/dark mode. */
export function accentColor(): string {
  const [light, dark] = accentPalette();
  return isDark() ? dark : light;
}

/**
 * Fill of main buttons and the text colour on it. The light tint of dark mode is meant for text and
 * icons; as a fill it turns red into salmon. So buttons keep the strong colour in both modes, unless
 * it would sink into the dark surface (graphite, a very dark own colour): then the tint fills them.
 */
export function accentFill(): [fill: string, ink: string] {
  const [light, dark] = accentPalette();
  if (!isDark() || contrast(light, '#1a1a1d') >= 2) return [light, '#ffffff'];
  return [dark, '#111113'];
}

export function applyTheme() {
  const root = document.documentElement;
  if (settings.theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = settings.theme;
  const [light, dark, softLight, softDark] = accentPalette();
  const d = isDark();
  const [fill, ink] = accentFill();
  root.style.setProperty('--accent', d ? dark : light);
  root.style.setProperty('--accent-fill', fill);
  root.style.setProperty('--accent-ink', ink);
  root.style.setProperty('--accent-soft', d ? softDark : softLight);
  root.style.setProperty('--ui', String(settings.uiScale));
  root.classList.toggle('reduce-motion', settings.reduceMotion);
  root.lang = settings.locale;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', d ? '#18181b' : '#ffffff');
}
