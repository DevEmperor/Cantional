import { describe, expect, it } from 'vitest';
import { estimateKey, makeDisplay, parse, parseChord, suggestCapo, type Segment } from '../src/index.ts';

const seg = (chord: string, german = false): Segment => ({ chord, parsed: parseChord(chord, german), text: '' });

describe('transposition', () => {
  it('keeps the scale degree when changing key', () => {
    const d = makeDisplay({ songKey: 'G', targetKey: 'A' });
    expect(['G', 'C', 'D', 'Em', 'F#m7', 'F', 'D/F#', 'Bb'].map((c) => d.chord(seg(c)))).toEqual([
      'A',
      'D',
      'E',
      'F#m',
      'G#m7',
      'G',
      'E/G#',
      'C',
    ]);
    expect(d.semitones).toBe(2);
  });

  it('uses flats in flat keys', () => {
    const d = makeDisplay({ songKey: 'G', targetKey: 'Bb' });
    expect(['G', 'D/F#', 'Em', 'C'].map((c) => d.chord(seg(c)))).toEqual(['Bb', 'F/A', 'Gm', 'Eb']);
  });

  it('transposes by semitones and picks a conventional key', () => {
    const d = makeDisplay({ songKey: 'E', semitones: -1 });
    expect(d.key(d.soundingKey)).toBe('Eb');
    expect(d.chord(seg('B7'))).toBe('Bb7');
  });

  it('shows capo shapes', () => {
    const d = makeDisplay({ songKey: 'Bb', capo: 3 });
    expect(d.key(d.shapeKey)).toBe('G');
    expect(['Bb', 'Eb', 'F', 'Gm'].map((c) => d.chord(seg(c)))).toEqual(['G', 'C', 'D', 'Em']);
  });

  it('works without a key', () => {
    const d = makeDisplay({ semitones: 1 });
    expect(d.chord(seg('Bb'))).toBe('B');
    expect(d.chord(seg('C#'))).toBe('D');
  });
});

describe('notations', () => {
  it('writes German notation', () => {
    const d = makeDisplay({ songKey: 'F', notation: 'german' });
    expect(['Bb', 'B', 'Bbm', 'C/Bb', 'F'].map((c) => d.chord(seg(c)))).toEqual(['B', 'H', 'Bm', 'C/B', 'F']);
  });

  it('writes Nashville numbers and roman numerals', () => {
    const n = makeDisplay({ songKey: 'G', notation: 'nashville' });
    expect(['G', 'Am7', 'D/F#', 'F', 'Em'].map((c) => n.chord(seg(c)))).toEqual(['1', '2m7', '5/7', 'b7', '6m']);
    const r = makeDisplay({ songKey: 'G', notation: 'roman' });
    expect(['G', 'Am7', 'D', 'F#dim', 'Em'].map((c) => r.chord(seg(c)))).toEqual(['I', 'ii7', 'V', 'vii°', 'vi']);
  });

  it('simplifies chords', () => {
    const d = makeDisplay({ songKey: 'C', simplify: true });
    expect(['Cmaj7', 'Am7', 'G/B', 'Dsus4', 'Fadd9'].map((c) => d.chord(seg(c)))).toEqual(['C', 'Am', 'G', 'D', 'F']);
  });

  it('leaves annotations and markers alone', () => {
    const d = makeDisplay({ songKey: 'C', semitones: 2 });
    expect(d.chord({ chord: 'Coda', annotation: true, text: '' })).toBe('Coda');
    expect(d.chord({ chord: 'N.C.', text: '' })).toBe('N.C.');
  });
});

describe('key helpers', () => {
  it('estimates the key from chords', () => {
    expect(estimateKey(parse('[G]a [C]b [D]c [Em]d [C]e [D]f [G]g'))).toBe('G');
    expect(estimateKey(parse('[Am]a [F]b [C]c [G]d [E]e [Am]f'))).toBe('Am');
  });

  it('suggests a capo for open shapes', () => {
    const song = parse('{key: Bb}\n[Bb]a [Eb]b [F]c [Gm]d [Bb]e');
    expect(suggestCapo(song, 'Bb')).toBe(3);
  });
});
