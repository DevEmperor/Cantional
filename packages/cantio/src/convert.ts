import { parse } from './parse.ts';
import { looksLikeChordPro, plainToChordPro } from './plaintext.ts';
import { serialize } from './serialize.ts';
import type { Diagnostic, Song } from './types.ts';

export interface ImportResult {
  /** Canonical Cantio text to store. */
  text: string;
  song: Song;
  /** Diagnostics of the original file (dialect quirks, unknown chords …). */
  diagnostics: Diagnostic[];
  dialect: Song['dialect'];
}

/**
 * Read any supported input (Cantio, ChordPro, SongSelect ChordPro, chords-over-lyrics text)
 * and return canonical Cantio text.
 */
export function importText(input: string): ImportResult {
  const isPlain = !looksLikeChordPro(input);
  const source = isPlain ? plainToChordPro(input) : input;
  const original = parse(source);
  const text = serialize(original, { target: 'cantio' });
  const song = parse(text);
  return {
    text,
    song,
    diagnostics: original.diagnostics,
    dialect: isPlain ? 'plain' : original.dialect,
  };
}

/** Export as plain ChordPro 6 for other programs. */
export function toChordPro(text: string): string {
  return serialize(parse(text), { target: 'chordpro' });
}
