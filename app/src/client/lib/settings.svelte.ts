import type { Notation } from '@cantional/canti';
import { storageGet, storageSet } from './util.ts';

export interface DeviceSettings {
  theme: 'system' | 'light' | 'dark';
  accent: string;
  /** Style profile used on this device. */
  profileId: string;
  /** Style profile for paper and PDF ("print" is the built-in black-and-white one). */
  printProfileId: string;
  notation: Notation;
  unicode: boolean;
  locale: 'de' | 'en';
  /** Size of buttons and texts of the interface (not the chart). */
  uiScale: number;
  pageMode: 'scroll' | 'pages';
  /** Pages with two or more columns: turning on moves only so far that the last column stays in front. */
  keepColumn: boolean;
  leftHanded: boolean;
  startPage: 'home' | 'library' | 'sets';
  keepAwake: boolean;
  tapZones: boolean;
  /** Two-finger swipes on a trackpad turn the other way round. */
  trackpadInvert: boolean;
  /** Show cues for this instrument only ('' = all, 'none' = none). */
  instrument: string;
  /** Other directions in the chart, each on or off: dynamics, section strength, voices, comments. */
  hintDynamics: boolean;
  hintEnergy: boolean;
  hintVoices: boolean;
  hintComments: boolean;
  reduceMotion: boolean;
  toolbar: 'top' | 'bottom';
  /** Show personal and team notes in the chart. */
  showNotes: boolean;
  /** Print notes and annotations with the songs. */
  printNotes: boolean;
  /** The print window (see lib/print.ts): for a set, the running order, the songs or both. */
  printWhat: 'all' | 'songs' | 'overview';
  printMode: 'full' | 'lyrics' | 'chords';
  /** Shrink a song that is longer than a page until it fits one. */
  printFit: boolean;
  /** Text size on paper, relative to the style. */
  printScale: number;
  /** Columns per page; 0 = as the style says. */
  printColumns: number;
  printMargin: 'narrow' | 'normal' | 'wide';
  printPaper: 'a4' | 'letter';
  /** Songs one after another instead of each on a new page. */
  printContinuous: boolean;
  /** Set name and date at the top, page numbers at the bottom. */
  printHeader: boolean;
  /** Printing a set: its text pages in full between the songs. */
  printTextPages: boolean;
  /** Text pages of a set while playing: the whole text, a short card (who, how long, music), or not at all. */
  textPages: 'full' | 'card' | 'skip';
  /** Text size of text pages, relative to the style. */
  textScale: number;
  /** Metronome: audible click and flashing beat. */
  metroSound: boolean;
  metroFlash: boolean;
  /** Own colours picked last ("#rrggbb"), newest first, offered again in the colour window. */
  recentColors: string[];
  /** Playing a set on a wide screen: the list of its songs stays open beside the song instead of over it. */
  setListPinned: boolean;
  /** Whether the pinned list was showing last time, so it comes back hidden or shown as it was left. */
  setListShown: boolean;
  /** Version of the stored settings, for one-time adjustments. */
  v: number;
}

const browserLocale = typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en';
/** US Letter where it is the usual paper (USA, Canada, Mexico, the Philippines), A4 everywhere else. */
const letter = typeof navigator !== 'undefined' && /^(en-(us|ca|ph)|es-(us|mx)|fr-ca|fil)\b/i.test(navigator.language ?? '');

/**
 * A phone, by the short side of its screen (or a window just as narrow). There a page holds so little
 * that a long verse leaves the page before it nearly empty, so songs scroll by default; tablets and
 * computers turn pages.
 */
const phone = typeof screen !== 'undefined' && (Math.min(screen.width, screen.height) < 600 || (typeof innerWidth === 'number' && innerWidth < 600));

export const DEFAULT_SETTINGS: DeviceSettings = {
  theme: 'system',
  accent: 'red',
  profileId: 'auto',
  printProfileId: 'print',
  notation: 'english',
  unicode: true,
  locale: browserLocale,
  uiScale: 1,
  pageMode: phone ? 'scroll' : 'pages',
  keepColumn: false,
  leftHanded: false,
  startPage: 'home',
  keepAwake: true,
  // Pages and songs are turned by swiping; tapping the edges is optional.
  tapZones: false,
  trackpadInvert: true,
  instrument: '',
  hintDynamics: true,
  hintEnergy: true,
  hintVoices: true,
  hintComments: true,
  reduceMotion: false,
  toolbar: 'top',
  showNotes: true,
  printNotes: true,
  printWhat: 'all',
  printMode: 'full',
  printFit: false,
  printScale: 1,
  printColumns: 0,
  printMargin: 'normal',
  printPaper: letter ? 'letter' : 'a4',
  printContinuous: false,
  printHeader: true,
  printTextPages: true,
  textPages: 'full',
  textScale: 1,
  metroSound: true,
  metroFlash: true,
  recentColors: [],
  setListPinned: false,
  setListShown: true,
  v: 0,
};

const KEY = 'cantional.settings';

export const settings = $state<DeviceSettings>(storageGet(KEY, DEFAULT_SETTINGS));

$effect.root(() => {
  $effect(() => {
    storageSet(KEY, $state.snapshot(settings));
  });
});

// 0.2: swiping replaces tapping; tap zones were on by default before. Versions before that stored the
// accent as a colour value or the former default green (own colours "#rrggbb" are back since 0.9).
if (settings.v < 2) {
  if (settings.accent.startsWith('#') || settings.accent === 'green') settings.accent = 'red';
  settings.tapZones = false;
  settings.v = 2;
}
// 0.17: phones scroll by default. "Pages" was the default everywhere before, so a stored "pages" on a
// phone says nothing about a choice; it is switched once and can be set back under Display.
if (settings.v < 3) {
  if (phone) settings.pageMode = 'scroll';
  settings.v = 3;
}

/** Light or dark, after resolving "system". */
export function effectiveTheme(): 'light' | 'dark' {
  if (settings.theme !== 'system') return settings.theme;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
