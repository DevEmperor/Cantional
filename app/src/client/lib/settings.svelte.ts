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
  /** Show personal and team notes in the chart. */
  showNotes: boolean;
  /** Print notes and annotations with the songs. */
  printNotes: boolean;
  /** Metronome: audible click and flashing beat. */
  metroSound: boolean;
  metroFlash: boolean;
  /** Version of the stored settings, for one-time adjustments. */
  v: number;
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
  // Pages and songs are turned by swiping; tapping the edges is optional.
  tapZones: false,
  instrument: '',
  reduceMotion: false,
  toolbar: 'top',
  showNotes: true,
  printNotes: true,
  metroSound: true,
  metroFlash: true,
  v: 0,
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
// 0.2: swiping replaces tapping; tap zones were on by default before.
if (settings.v < 2) {
  settings.tapZones = false;
  settings.v = 2;
}

/** Light or dark, after resolving "system". */
export function effectiveTheme(): 'light' | 'dark' {
  if (settings.theme !== 'system') return settings.theme;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
