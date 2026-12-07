import type { Chord, Letter, Note } from './types.ts';

export const LETTERS: readonly Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const LETTER_PC: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export function mod12(n: number): number {
  return ((n % 12) + 12) % 12;
}

export function letterIndex(l: Letter): number {
  return LETTERS.indexOf(l);
}

export function pitchClass(n: Note): number {
  return mod12(LETTER_PC[n.letter] + n.acc);
}

/** Spell a pitch class with sharps or flats. */
export function spellPc(pc: number, flats: boolean): Note {
  const name = (flats ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)];
  return parseNote(name)!.note;
}

function accFromText(t: string): number {
  let acc = 0;
  for (const ch of t) {
    if (ch === '#' || ch === '♯') acc += 1;
    else if (ch === 'b' || ch === '♭') acc -= 1;
  }
  return acc;
}

/**
 * Parse a note name at the start of `s`. Accepts English names (C, F#, Bb) and,
 * with `german`, H (= B) and B (= Bb).
 */
export function parseNote(s: string, german = false): { note: Note; length: number } | null {
  const m = /^([A-Ha-h])(##|bb|#|b|♯|♭|is|es|s)?/.exec(s);
  if (!m) return null;
  let letterText = m[1].toUpperCase();
  let accText = m[2] ?? '';
  if (!german && letterText === 'H') return null;
  // German suffixes only in German mode; "s" alone only after A/E (As, Es).
  if (!german && (accText === 'is' || accText === 'es' || accText === 's')) accText = '';
  if (german && accText === 's' && letterText !== 'A' && letterText !== 'E') accText = '';
  // "Esus4" is E sus4, not Es (E flat) + "us4".
  if (german && (accText === 's' || accText === 'es' || accText === 'is') && s.slice(1).startsWith('sus')) accText = '';
  let acc = 0;
  if (accText === 'is') acc = 1;
  else if (accText === 'es' || accText === 's') acc = -1;
  else acc = accFromText(accText);
  let letter = letterText as Letter;
  if (german) {
    if (letterText === 'H') letter = 'B';
    // German "B" is B flat. An explicit "Bb" is read as B flat as well, not B double flat.
    else if (letterText === 'B' && acc === 0) acc = -1;
  }
  return { note: { letter, acc }, length: m[1].length + accText.length };
}

const MARKERS = new Set(['N.C.', 'NC', 'N.C', 'n.c.', 'x', 'X', '-', '|', '||', '%', '/', '.']);

export function isMarker(token: string): boolean {
  return MARKERS.has(token.trim());
}

/**
 * Parse a chord name such as "F#m7/C#", "Bbsus4", "(G)", "C6/9".
 * Returns null when the text is not a chord.
 */
export function parseChord(text: string, german = false): Chord | null {
  let t = text.trim();
  let optional = false;
  if (t.startsWith('(') && t.endsWith(')') && t.length > 2) {
    optional = true;
    t = t.slice(1, -1).trim();
  }
  if (!t) return null;
  const root = parseNote(t, german);
  if (!root) return null;
  // A lowercase root letter is not accepted (avoids treating words as chords).
  if (t[0] !== t[0].toUpperCase()) return null;
  let rest = t.slice(root.length);
  let bass: Note | undefined;
  const slash = rest.lastIndexOf('/');
  if (slash >= 0) {
    const after = rest.slice(slash + 1);
    const b = parseNote(after, german);
    if (b && b.length === after.length && after[0] === after[0].toUpperCase()) {
      bass = b.note;
      rest = rest.slice(0, slash);
    }
  }
  if (!isPlausibleQuality(rest)) return null;
  return { root: root.note, quality: rest, bass, optional };
}

const QUALITY_RE =
  /^(?:maj|ma|min|mi|m|M|dim|aug|sus|add|no|omit|alt|o|ø|Δ|\+|-|°|\d|#|b|♯|♭|\(|\)|,|\/|\.|\s)*$/;

function isPlausibleQuality(q: string): boolean {
  return q.length <= 16 && QUALITY_RE.test(q);
}

/** True when the quality describes a minor chord (m, min, mi, -) but not maj. */
export function isMinorQuality(q: string): boolean {
  return /^(m(?!a)|min|mi(?!n)|-)/.test(q) && !/^maj/.test(q);
}

export function noteToString(n: Note, unicode = false): string {
  const sharp = unicode ? '♯' : '#';
  const flat = unicode ? '♭' : 'b';
  let acc = '';
  if (n.acc > 0) acc = sharp.repeat(n.acc);
  else if (n.acc < 0) acc = flat.repeat(-n.acc);
  return n.letter + acc;
}

export function chordToString(c: Chord, unicode = false): string {
  let s = noteToString(c.root, unicode) + c.quality;
  if (c.bass) s += '/' + noteToString(c.bass, unicode);
  return c.optional ? `(${s})` : s;
}

/** Parse a key such as "G", "F#m", "Bb", "Ebm", "A minor". */
export function parseKey(text: string | undefined, german = false): { tonic: Note; minor: boolean } | null {
  if (!text) return null;
  const t = text.trim();
  const n = parseNote(t, german);
  if (!n) return null;
  const rest = t.slice(n.length).trim().toLowerCase();
  if (rest === '' || rest === 'maj' || rest === 'major' || rest === 'dur') return { tonic: n.note, minor: false };
  if (rest === 'm' || rest === 'min' || rest === 'minor' || rest === 'moll' || rest === '-') return { tonic: n.note, minor: true };
  return null;
}

export function keyToString(k: { tonic: Note; minor: boolean }, unicode = false): string {
  return noteToString(k.tonic, unicode) + (k.minor ? 'm' : '');
}
