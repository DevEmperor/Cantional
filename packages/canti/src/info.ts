import { sungText } from './syllables.ts';
import type { Song } from './types.ts';

export interface SongInfo {
  title: string;
  subtitle?: string;
  /** Name of this version of the song ({version: Akustisch}); the title is the same for all its versions. */
  version?: string;
  artists: string[];
  authors: string[];
  key?: string;
  tempo?: number;
  time?: string;
  capo?: number;
  duration?: string;
  ccli?: string;
  ccliLicense?: string;
  copyright?: string;
  language?: string;
  year?: string;
  tags: string[];
  themes: string[];
  scripture: string[];
  links: string[];
  firstLine: string;
}

export function metaValue(song: Song, name: string): string | undefined {
  const v = song.meta.find((m) => m.name === name && !m.selector)?.value;
  return v === undefined || v === '' ? undefined : v;
}

export function metaValues(song: Song, name: string): string[] {
  return song.meta.filter((m) => m.name === name && !m.selector && m.value).map((m) => m.value);
}

function splitList(values: string[]): string[] {
  return values.flatMap((v) => v.split(/\s*[,;]\s*/)).filter(Boolean);
}

export function firstLyricLine(song: Song): string {
  for (const s of song.sections) {
    if (s.lang || s.ref !== undefined) continue;
    for (const l of s.lines) {
      if (l.kind !== 'lyrics') continue;
      const t = sungText(l.segments);
      if (t) return t;
    }
  }
  return '';
}

/**
 * Beats per minute from a tempo value as people write it: "84", "84 BPM", "72,5",
 * "♩ = 120", "60-64" (the first number counts). Undefined when there is no usable number.
 */
export function parseTempo(value: string | undefined): number | undefined {
  const m = /(\d{1,3}(?:[.,]\d+)?)/.exec(value ?? '');
  if (!m) return undefined;
  const n = Number(m[1].replace(',', '.'));
  return n >= 10 && n <= 400 ? n : undefined;
}

export function songInfo(song: Song): SongInfo {
  const tempo = parseTempo(metaValue(song, 'tempo'));
  const capo = Number(metaValue(song, 'capo'));
  return {
    title: metaValue(song, 'title') ?? '',
    subtitle: metaValue(song, 'subtitle'),
    version: metaValue(song, 'version'),
    artists: metaValues(song, 'artist'),
    authors: [
      ...metaValues(song, 'author'),
      ...metaValues(song, 'lyricist'),
      ...metaValues(song, 'composer'),
    ].filter((v, i, a) => a.indexOf(v) === i),
    key: metaValue(song, 'key'),
    tempo,
    time: metaValue(song, 'time'),
    capo: Number.isFinite(capo) && capo > 0 ? capo : undefined,
    duration: metaValue(song, 'duration'),
    ccli: metaValue(song, 'ccli'),
    ccliLicense: metaValue(song, 'ccli_license'),
    copyright: metaValue(song, 'copyright'),
    language: metaValue(song, 'language'),
    year: metaValue(song, 'year'),
    tags: splitList(metaValues(song, 'tag')),
    themes: splitList(metaValues(song, 'theme')),
    scripture: metaValues(song, 'scripture'),
    links: metaValues(song, 'link'),
    firstLine: firstLyricLine(song),
  };
}

/** Lowercase, without accents and punctuation – for accent-tolerant search. */
export function foldText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Text used for full-text search: title, authors, all lyrics as sung (all languages), so "König" finds `Kö - [A]nig`. */
export function searchText(song: Song): string {
  const parts: string[] = [];
  for (const m of song.meta) if (['title', 'subtitle', 'version', 'artist', 'author', 'lyricist', 'composer', 'tag', 'theme', 'ccli'].includes(m.name)) parts.push(m.value);
  for (const s of song.sections) {
    for (const l of s.lines) {
      if (l.kind === 'lyrics') parts.push(sungText(l.segments));
    }
  }
  return foldText(parts.join(' '));
}
