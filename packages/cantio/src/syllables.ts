import type { Segment } from './types.ts';

/**
 * A lyrics line cut into pieces at whitespace: words, syllables, spaces and chords over no syllable.
 * Only the first piece of a segment carries its chord. Readers use them to keep words together,
 * place hyphens and count words.
 */
export interface LyricPiece {
  /** The chord as shown (transposed, in the reader's notation); undefined when the piece has none. */
  chord?: string;
  beats?: number;
  text: string;
  /** Number of the word this piece belonged to as written (anchors stay put when syllables are joined). */
  w?: number;
  /** The word goes on after a hyphen: the hyphen (as written) fills the room up to the next syllable. */
  hy?: { text: string; spaced: boolean; w?: number };
  /** A chord between two syllables of a word, over a hyphen of its own. */
  mid?: { text: string; w?: number };
  /** The word goes on after this piece. */
  join?: boolean;
  /** A chord over no syllable between two words ("Preis [E7] und"): it stands in the middle of the gap. */
  gap?: boolean;
}

const DASH = /^[-‐–]$/;
const isBlank = (t: string) => t.trim() === '';
const isSpace = (p?: LyricPiece) => !!p && p.chord === undefined && isBlank(p.text);
const isSyllable = (p?: LyricPiece) => !!p && !isBlank(p.text) && !DASH.test(p.text);

/**
 * The pieces of a lyrics line, numbered by word. `chordName` gives the chord as shown (by default
 * as written).
 */
export function lyricPieces(segments: Segment[], chordName: (s: Segment) => string = (s) => s.chord ?? ''): LyricPiece[] {
  const pieces: LyricPiece[] = [];
  for (const s of segments) {
    const chord = s.chord !== undefined ? chordName(s) : undefined;
    if (s.text === '') {
      pieces.push({ chord, beats: s.beats, text: '' });
      continue;
    }
    const parts = s.text.split(/(\s+)/).filter((p) => p !== '');
    parts.forEach((p, i) => pieces.push(i === 0 ? { chord, beats: s.beats, text: p } : { text: p }));
  }
  numberWords(pieces);
  return pieces;
}

/**
 * Numbers the words as written: a run of pieces up to a space is one word, the same in every view
 * (with chords, lyrics only), so annotations find their word in each of them.
 */
export function numberWords(pieces: LyricPiece[]) {
  let w = 0;
  let open = false;
  for (const p of pieces) {
    if (isSpace(p)) {
      if (open) w++;
      open = false;
      p.w = -1;
      continue;
    }
    p.w = w;
    open = true;
    if (/\s$/.test(p.text)) {
      w++;
      open = false;
    }
  }
}

/** A capital after the hyphen starts a word of its own ("Herr - [G]Jesus", "[G]Jesus-[A]Christus"), unless all is in capitals. */
const newWord = (before: string, after: string) => /^\p{Lu}/u.test(after) && /\p{Ll}/u.test(before);

/**
 * Syllables written apart with a hyphen ("Kö - [A] [D]nig", "an - [D/F#]be - [G]ten", "[G]Kö-[A]nig") become
 * one word again, wherever a chord is involved. The hyphen then fills the room up to the next syllable and
 * stands in its middle, also when the chord above is wider than its syllable; a chord between the syllables
 * gets a hyphen of its own under it, as in printed songbooks. The word no longer breaks at the hyphen.
 *
 * `sung` is for the words as sung (lyrics only): a capital after the hyphen then starts a word of its own,
 * and the plain hyphens next to a joined word belong to it as well ("Hal - le - [D]lu - ja").
 */
export function joinHyphens(pieces: LyricPiece[], sung = false): LyricPiece[] {
  const out = [...pieces];
  for (let i = 0; i < out.length; i++) {
    const p = out[i];
    if (!isSyllable(p)) continue;
    let j = i + 1;
    let hy: { text: string; spaced: boolean; w?: number } | null = null;
    if (isSpace(out[j]) && out[j + 1]?.chord === undefined && DASH.test(out[j + 1]?.text ?? '') && isSpace(out[j + 2])) {
      hy = { text: out[j + 1].text, spaced: true, w: out[j + 1].w };
      j += 3;
    } else if (p.chord !== undefined && /[^\s\-‐–][-‐–]$/.test(p.text)) {
      hy = { text: p.text.slice(-1), spaced: false };
    }
    if (!hy) continue;
    // Chords between the syllables, then the next syllable.
    let k = j;
    while (out[k] && out[k].chord !== undefined && isBlank(out[k].text)) k++;
    if (!isSyllable(out[k])) continue;
    // A plain "Herr - du" without any chord stays as written.
    if (p.chord === undefined && k === j && out[k].chord === undefined) continue;
    if (sung && newWord(p.text, out[k].text)) continue;
    const syllable = hy.spaced ? p.text : p.text.slice(0, -1);
    if (k > j) {
      for (let m = j; m < k; m++) out[m] = { ...out[m], text: '', join: true, mid: { text: hy.text, w: m === j ? hy.w : undefined } };
      out[i] = { ...p, text: syllable, join: true };
    } else out[i] = { ...p, text: syllable, join: true, hy };
    if (hy.spaced) out.splice(i + 1, 3);
  }
  if (sung) joinChains(out);
  return out;
}

/** "Hal - le - [D]lu - ja": a syllable written apart with a plain hyphen next to a joined word is part of it. */
function joinChains(out: LyricPiece[]) {
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i + 4 < out.length; i++) {
      const [a, s1, dash, s2, b] = out.slice(i, i + 5);
      if (!isSyllable(a) || !isSpace(s1) || dash.chord !== undefined || !DASH.test(dash.text) || !isSpace(s2) || !isSyllable(b)) continue;
      if (!(out[i - 1]?.join || b.join) || newWord(a.text, b.text)) continue;
      out[i] = { ...a, join: true };
      out.splice(i + 1, 3);
      changed = true;
    }
  }
}

/** A word as sung, made of the parts it was written as, each with its word number (for anchors). */
export type SungWord = Array<{ text: string; w: number }>;

/**
 * The words of a line as sung, for lyrics only: syllables split for chords are one word again, without
 * the hyphen (`Den [G]Kö - [A] [D]nig` → Den König), and the room left for chords is gone (one space
 * between words, none at the ends).
 */
export function sungWords(pieces: LyricPiece[]): SungWord[] {
  const words: SungWord[] = [];
  let word: SungWord = [];
  for (const p of joinHyphens(pieces, true)) {
    // A chord between syllables, or one with no text of its own.
    if (p.text === '') continue;
    if (isBlank(p.text)) {
      if (word.length) words.push(word);
      word = [];
      continue;
    }
    const last = word[word.length - 1];
    if (last && last.w === p.w) last.text += p.text;
    else word.push({ text: p.text, w: p.w ?? 0 });
  }
  if (word.length) words.push(word);
  return words;
}

/** A lyrics line as sung, as plain text: `Den [G]Kö - [A] [D]nig,   [C]Herr` → "Den König, Herr". */
export function sungText(segments: Segment[]): string {
  return sungWords(lyricPieces(segments))
    .map((w) => w.map((p) => p.text).join(''))
    .join(' ');
}
