import type { Notation } from '@cantional/cantio';
import { storageGet, storageSet } from './util.ts';

export interface DeviceSettings {
  theme: 'system' | 'light' | 'dark';
  accent: string;
  /** Style profile used on this device. */
  profileId: string;
  notation: Notation;
  unicode: boolean;
  locale: 'de' | 'en';
  /** Size of buttons and texts of the interface (not the chart). */
  uiScale: number;
  pageMode: 'scroll' | 'pages';
  leftHanded: boolean;
  startPage: 'home' | 'library' | 'sets';
  keepAwake: boolean;
  tapZones: boolean;
  /** Show cues for this instrument only ('' = all, 'none' = none). */
  instrument: string;
  reduceMotion: boolean;
  toolbar: 'top' | 'bottom';
}

const browserLocale = typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en';

export const DEFAULT_SETTINGS: DeviceSettings = {
  theme: 'system',
  accent: 'red',
  profileId: 'auto',
  notation: 'english',
  unicode: true,
  locale: browserLocale,
  uiScale: 1,
  pageMode: 'pages',
  leftHanded: false,
  startPage: 'home',
  keepAwake: true,
  tapZones: true,
  instrument: '',
  reduceMotion: false,
  toolbar: 'top',
};

const KEY = 'cantional.settings';

export const settings = $state<DeviceSettings>(storageGet(KEY, DEFAULT_SETTINGS));

$effect.root(() => {
  $effect(() => {
    storageSet(KEY, $state.snapshot(settings));
  });
});

// Older versions stored a colour value or the former default green.
if (settings.accent.startsWith('#') || settings.accent === 'green') settings.accent = 'red';

/** Light or dark, after resolving "system". */
export function effectiveTheme(): 'light' | 'dark' {
  if (settings.theme !== 'system') return settings.theme;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
