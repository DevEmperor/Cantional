import { describe, expect, it } from 'vitest';
import { parse, searchText, songInfo, sungText, type Line } from '../src/index.ts';

/** The first lyrics line of a one-line song, as sung. */
const sung = (src: string) => {
  const line = parse(src).sections.flatMap((s) => s.lines).find((l): l is Extract<Line, { kind: 'lyrics' }> => l.kind === 'lyrics');
  return line ? sungText(line.segments) : '';
};

describe('words as sung', () => {
  it('joins syllables split with a hyphen for chords', () => {
    expect(sung('Den [G]Kö - [A] [D]nig')).toBe('Den König');
    expect(sung('an - [D/F#]be - [G]ten')).toBe('anbeten');
    expect(sung('[G]Kö-[A]nig der Welt')).toBe('König der Welt');
    expect(sung('[D]Glo - [A] [D]ri - [G]a')).toBe('Gloria');
  });

  it('joins syllables when the chord stands on the hyphen or before it', () => {
    // As chords above the words come in when a chord stands over the hyphen.
    expect(sung('And ransom captive [Em]Is [Bm/F#]- [F#m]ra - [Bm]el')).toBe('And ransom captive Israel');
    expect(sung('O come O come Em - [G]man [D/F#]- [A]u - [D]el')).toBe('O come O come Emmanuel');
    expect(sung('That mourns in lonely [Bm]ex [F#m]- [G]ile [A]here')).toBe('That mourns in lonely exile here');
    expect(sung('Den Kö [A] - [D]nig')).toBe('Den König');
  });

  it('joins the plain hyphens of a word that is split for a chord elsewhere', () => {
    expect(sung('Hal - le - [D]lu - ja')).toBe('Halleluja');
    expect(sung('[D]Hal - le - lu - ja, Herr')).toBe('Halleluja, Herr');
    expect(sung('Ho - [G]san - na in der Hö - he')).toBe('Hosanna in der Hö - he');
  });

  it('keeps a dash without chords and before a capital as it is', () => {
    expect(sung('Herr - du bist gut')).toBe('Herr - du bist gut');
    expect(sung('Herr - [G]Jesus')).toBe('Herr - Jesus');
    expect(sung('[G]Jesus-[A]Christus')).toBe('Jesus-Christus');
    expect(sung('[G]HAL - LE - [D]LU - JA')).toBe('HALLELUJA');
  });

  it('leaves out the room made for chords', () => {
    expect(sung('   [G]Herr,     [C]du bist   [D]  gut   ')).toBe('Herr, du bist gut');
    expect(sung('Preis [E7] und Dank')).toBe('Preis und Dank');
    expect(sung('[G] [C]')).toBe('');
  });

  it('uses the words as sung for the first line and for the search', () => {
    const song = parse('{title: T}\n{start_of_verse}\nDen [G]Kö - [A] [D]nig   [C]loben\n{end_of_verse}');
    expect(songInfo(song).firstLine).toBe('Den König loben');
    expect(searchText(song)).toContain('den konig loben');
  });
});
