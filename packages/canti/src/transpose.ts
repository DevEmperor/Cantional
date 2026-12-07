import {
  LETTERS,
  LETTER_PC,
  isMinorQuality,
  keyToString,
  letterIndex,
  mod12,
  noteToString,
  parseChord,
  parseKey,
  pitchClass,
  spellPc,
} from './chord.ts';
import type { Chord, Note, Segment, Song } from './types.ts';

export type Notation = 'english' | 'german' | 'nashville' | 'roman' | 'solfege';

export interface Key {
  tonic: Note;
  minor: boolean;
}

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const COMMON_MAJOR = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const COMMON_MINOR = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

function mod7(n: number): number {
  return ((n % 7) + 7) % 7;
}

/** Whether chords in this key are usually written with flats. */
export function prefersFlats(key: Key | null | undefined): boolean {
  if (!key) return false;
  if (key.tonic.acc > 0) return false;
  if (key.tonic.acc < 0) return true;
  const l = key.tonic.letter;
  return key.minor ? l === 'D' || l === 'G' || l === 'C' || l === 'F' : l === 'F';
}

/** The conventional spelling of the key `semitones` above `key`. */
export function transposeKey(key: Key, semitones: number): Key {
  if (mod12(semitones) === 0) return key;
  const pc = mod12(pitchClass(key.tonic) + semitones);
  return parseKey((key.minor ? COMMON_MINOR : COMMON_MAJOR)[pc])!;
}

/** Semitones from one key to another (0–11). */
export function interval(from: Key, to: Key): number {
  return mod12(pitchClass(to.tonic) - pitchClass(from.tonic));
}

/** Keys offered when choosing a target key, in the mode of `minor`. */
export function keyChoices(minor: boolean): string[] {
  return [...(minor ? COMMON_MINOR : COMMON_MAJOR)];
}

/**
 * Move a note by the interval between two keys, keeping the scale degree:
 * the 7th of G (F#) becomes the 7th of A (G#), and a flat 7 (F in G) becomes G in A.
 */
export function transposeNote(note: Note, from: Key | null, to: Key | null, semitones: number): Note {
  const pc = mod12(pitchClass(note) + semitones);
  if (from && to) {
    const deg = mod7(letterIndex(note.letter) - letterIndex(from.tonic.letter));
    const letter = LETTERS[mod7(letterIndex(to.tonic.letter) + deg)];
    let acc = mod12(pc - LETTER_PC[letter]);
    if (acc > 6) acc -= 12;
    if (Math.abs(acc) <= 1) return { letter, acc };
  }
  return spellPc(pc, to ? prefersFlats(to) : note.acc < 0);
}

export function transposeChord(chord: Chord, from: Key | null, to: Key | null, semitones: number): Chord {
  if (mod12(semitones) === 0 && (!from || !to || interval(from, to) === 0) && sameSpelling(from, to)) return chord;
  return {
    ...chord,
    root: transposeNote(chord.root, from, to, semitones),
    bass: chord.bass ? transposeNote(chord.bass, from, to, semitones) : undefined,
  };
}

function sameSpelling(a: Key | null, b: Key | null): boolean {
  if (!a || !b) return true;
  return a.tonic.letter === b.tonic.letter && a.tonic.acc === b.tonic.acc;
}

export function simplifyQuality(q: string): string {
  if (/^(?:dim|°|o(?!m))/.test(q)) return 'dim';
  if (/^(?:aug|\+)/.test(q)) return 'aug';
  return isMinorQuality(q) ? 'm' : '';
}

const SOLFEGE: Record<string, string> = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function accidental(acc: number, unicode: boolean): string {
  if (acc > 0) return (unicode ? '♯' : '#').repeat(acc);
  if (acc < 0) return (unicode ? '♭' : 'b').repeat(-acc);
  return '';
}

export function formatNote(n: Note, notation: Notation, unicode = false): string {
  if (notation === 'german' && n.letter === 'B') {
    if (n.acc === 0) return 'H';
    if (n.acc === -1) return 'B';
    return n.acc > 0 ? 'H' + accidental(n.acc, unicode) : 'B' + accidental(n.acc + 1, unicode);
  }
  if (notation === 'solfege') return SOLFEGE[n.letter] + accidental(n.acc, unicode);
  return noteToString(n, unicode);
}

/** Scale degree of a note relative to a key tonic: "1", "b3", "#4". */
export function degreeOf(n: Note, key: Key, unicode = false): { degree: number; prefix: string } {
  const deg = mod7(letterIndex(n.letter) - letterIndex(key.tonic.letter));
  const expected = mod12(pitchClass(key.tonic) + MAJOR_STEPS[deg]);
  let acc = mod12(pitchClass(n) - expected);
  if (acc > 6) acc -= 12;
  return { degree: deg + 1, prefix: accidental(acc, unicode) };
}

export function formatChord(c: Chord, notation: Notation, key: Key | null, unicode = false, simplify = false): string {
  const quality = simplify ? simplifyQuality(c.quality) : c.quality;
  const bass = simplify ? undefined : c.bass;
  let s: string;
  if ((notation === 'nashville' || notation === 'roman') && key) {
    const d = degreeOf(c.root, key, unicode);
    if (notation === 'nashville') {
      s = d.prefix + d.degree + quality;
    } else {
      const minor = isMinorQuality(quality);
      const dim = /^(?:dim|°)/.test(quality);
      let numeral = ROMAN[d.degree - 1];
      let rest = quality;
      if (minor) {
        numeral = numeral.toLowerCase();
        rest = rest.replace(/^(?:min|mi|m|-)/, '');
      } else if (dim) {
        numeral = numeral.toLowerCase();
        rest = '°' + rest.replace(/^(?:dim|°)/, '');
      }
      s = d.prefix + numeral + rest;
    }
    if (bass) {
      const b = degreeOf(bass, key, unicode);
      s += '/' + b.prefix + b.degree;
    }
  } else {
    const nn = notation === 'nashville' || notation === 'roman' ? 'english' : notation;
    s = formatNote(c.root, nn, unicode) + quality;
    if (bass) s += '/' + formatNote(bass, nn, unicode);
  }
  return c.optional ? `(${s})` : s;
}

export interface DisplayOptions {
  /** Key written in the song. */
  songKey?: string;
  /** Key to show (sounding). Takes precedence over `semitones`. */
  targetKey?: string;
  semitones?: number;
  capo?: number;
  notation?: Notation;
  unicode?: boolean;
  simplify?: boolean;
  /** Read chords in German notation. */
  german?: boolean;
}

export interface Display {
  /** Sounding key after transposition. */
  soundingKey: Key | null;
  /** Key of the shapes played with the capo. */
  shapeKey: Key | null;
  semitones: number;
  capo: number;
  /** Format the chord of a segment for display ('' when the segment has no chord). */
  chord(seg: Segment): string;
  key(k: Key | null): string;
}

/** Prepare chord formatting for one song view: transposition, capo, notation. */
export function makeDisplay(opts: DisplayOptions): Display {
  const notation = opts.notation ?? 'english';
  const unicode = opts.unicode ?? false;
  const capo = Math.max(0, Math.min(11, opts.capo ?? 0));
  const songKey = parseKey(opts.songKey, opts.german) as Key | null;
  const target = parseKey(opts.targetKey) as Key | null;
  let semitones: number;
  let sounding: Key | null;
  if (songKey && target) {
    semitones = interval(songKey, target);
    if (semitones > 6) semitones -= 12;
    sounding = { tonic: target.tonic, minor: songKey.minor };
  } else {
    semitones = opts.semitones ?? 0;
    sounding = songKey ? transposeKey(songKey, semitones) : null;
  }
  const shape = sounding && capo ? transposeKey(sounding, -capo) : sounding;
  const shift = semitones - capo;
  const cache = new Map<string, string>();
  const fmtKey = (k: Key | null) => {
    if (!k) return '';
    if (notation === 'english' || notation === 'nashville' || notation === 'roman') return keyToString(k, unicode);
    return formatNote(k.tonic, notation, unicode) + (k.minor ? 'm' : '');
  };
  return {
    soundingKey: sounding,
    shapeKey: shape,
    semitones,
    capo,
    key: fmtKey,
    chord(seg: Segment): string {
      if (seg.chord === undefined) return '';
      if (seg.annotation || !seg.parsed) return seg.chord;
      const cached = cache.get(seg.chord);
      if (cached !== undefined) return cached;
      const moved = transposeChord(seg.parsed, songKey, shape, shift);
      const out = formatChord(moved, notation, shape, unicode, opts.simplify ?? false);
      cache.set(seg.chord, out);
      return out;
    },
  };
}

const EASY_SHAPES = new Set(['C', 'D', 'E', 'G', 'A', 'Am', 'Em', 'Dm']);

/** All parsed chords of a song in order. */
export function songChords(song: Song): Chord[] {
  const out: Chord[] = [];
  for (const s of song.sections) {
    if (s.lang) continue;
    for (const l of s.lines) {
      if (l.kind !== 'lyrics') continue;
      for (const seg of l.segments) if (seg.parsed) out.push(seg.parsed);
    }
  }
  return out;
}

/** Suggest a capo position (0–7) that gives the most open-position shapes. */
export function suggestCapo(song: Song, soundingKey: string | undefined, semitones = 0): number {
  const chords = songChords(song);
  if (!chords.length) return 0;
  const songKey = parseKey(song.meta.find((m) => m.name === 'key')?.value) as Key | null;
  let best = 0;
  let bestScore = -Infinity;
  for (let capo = 0; capo <= 7; capo++) {
    const d = makeDisplay({ songKey: songKey ? keyToString(songKey) : undefined, targetKey: soundingKey, semitones, capo });
    let score = -capo * 0.25;
    for (const c of chords) {
      const moved = transposeChord(c, songKey, d.shapeKey, d.semitones - capo);
      const name = noteToString(moved.root) + (isMinorQuality(moved.quality) ? 'm' : '');
      if (EASY_SHAPES.has(name)) score += 1;
    }
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = capo;
    }
  }
  return best;
}

/** Guess the key from the chords when the song does not name one. */
export function estimateKey(song: Song): string | undefined {
  const chords = songChords(song);
  if (!chords.length) return undefined;
  const first = chords[0];
  const last = chords[chords.length - 1];
  let best: { score: number; key: string } | null = null;
  for (let pc = 0; pc < 12; pc++) {
    for (const minor of [false, true]) {
      // Diatonic triads: quality per scale step (true = minor).
      const steps = minor ? [0, 2, 3, 5, 7, 8, 10] : MAJOR_STEPS;
      const minorAt = minor ? [true, false, false, true, true, false, false] : [false, true, true, false, false, true, false];
      let score = 0;
      const tonicMatches = (c: Chord) => pitchClass(c.root) === pc && isMinorQuality(c.quality) === minor;
      for (const c of chords) {
        const rel = mod12(pitchClass(c.root) - pc);
        const idx = steps.indexOf(rel);
        if (idx >= 0 && isMinorQuality(c.quality) === minorAt[idx]) score += 1;
        // Major V in minor keys is common.
        else if (minor && rel === 7 && !isMinorQuality(c.quality)) score += 0.5;
        if (tonicMatches(c)) score += 0.5;
      }
      if (tonicMatches(first)) score += 2;
      if (tonicMatches(last)) score += 2;
      if (minor) score -= 0.5;
      const name = (minor ? COMMON_MINOR : COMMON_MAJOR)[pc];
      if (!best || score > best.score) best = { score, key: name };
    }
  }
  return best?.key;
}

/** Transpose chord names inside a free text (used for `{key}` values and similar). */
export function transposeChordText(text: string, semitones: number, from: Key | null, to: Key | null, german = false): string {
  const c = parseChord(text, german);
  if (!c) return text;
  return formatChord(transposeChord(c, from, to, semitones), german ? 'german' : 'english', to);
}
