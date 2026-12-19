import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  expandFlow,
  importText,
  parse,
  parseChord,
  parseDynamics,
  parseSectionLabel,
  serialize,
  songInfo,
  toChordPro,
} from '../src/index.ts';

const examples = join(import.meta.dirname, '../../../spec/examples');
const read = (f: string) => readFileSync(join(examples, f), 'utf8');

describe('chords', () => {
  it('parses common chord names', () => {
    expect(parseChord('F#m7/C#')).toEqual({ root: { letter: 'F', acc: 1 }, quality: 'm7', bass: { letter: 'C', acc: 1 }, optional: false });
    expect(parseChord('Bbsus4')?.quality).toBe('sus4');
    expect(parseChord('C6/9')).toMatchObject({ quality: '6/9', bass: undefined });
    expect(parseChord('(G)')?.optional).toBe(true);
    expect(parseChord('Esus4')?.root).toEqual({ letter: 'E', acc: 0 });
    expect(parseChord('Hello')).toBeNull();
    expect(parseChord('H7')).toBeNull();
  });

  it('reads German notation when asked', () => {
    expect(parseChord('H7', true)?.root).toEqual({ letter: 'B', acc: 0 });
    expect(parseChord('B', true)?.root).toEqual({ letter: 'B', acc: -1 });
    expect(parseChord('Fis', true)?.root).toEqual({ letter: 'F', acc: 1 });
    expect(parseChord('Esus4', true)?.root).toEqual({ letter: 'E', acc: 0 });
  });
});

describe('section labels', () => {
  it('recognizes labels in several languages', () => {
    expect(parseSectionLabel('Verse 1')).toEqual({ type: 'verse', number: 1 });
    expect(parseSectionLabel('Chorus')).toEqual({ type: 'chorus', number: undefined });
    expect(parseSectionLabel('Pre-Chorus 2')).toEqual({ type: 'prechorus', number: 2 });
    expect(parseSectionLabel('Strophe 3:')).toEqual({ type: 'verse', number: 3 });
    expect(parseSectionLabel('[Refrain]')).toEqual({ type: 'chorus', number: undefined });
    expect(parseSectionLabel('Repeat Chorus')).toBeNull();
    expect(parseSectionLabel('Chorus 2x')).toBeNull();
    expect(parseSectionLabel('Capo 2')).toBeNull();
  });
});

describe('parser', () => {
  it('parses lyrics with inline chords, beats and annotations', () => {
    const song = parse('{title: T}\n[G:4]Hello [*Coda]there [N.C.]now');
    const line = song.sections[0].lines[0];
    expect(line.kind).toBe('lyrics');
    if (line.kind !== 'lyrics') return;
    expect(line.segments).toEqual([
      { chord: 'G', parsed: { root: { letter: 'G', acc: 0 }, quality: '', bass: undefined, optional: false }, beats: 4, text: 'Hello ' },
      { chord: 'Coda', annotation: true, text: 'there ' },
      { chord: 'N.C.', text: 'now' },
    ]);
  });

  it('reports unknown chords', () => {
    const song = parse('{title: T}\n[Xyz]la');
    expect(song.diagnostics.some((d) => d.code === 'unknown-chord')).toBe(true);
  });

  it('assigns stable section ids', () => {
    const song = parse(
      '{title: T}\n{sov}\na\n{eov}\n{soc}\nb\n{eoc}\n{sov}\nc\n{eov}\n{sob}\nd\n{eob}\n{chorus}\n',
    );
    expect(song.sections.map((s) => s.id)).toEqual(['V1', 'C', 'V2', 'B', 'C']);
    expect(song.sections[4].ref).toBe('C');
  });

  it('keeps explicit ids, attributes and translations', () => {
    const song = parse(read('grosser-gott.canti'));
    expect(song.dialect).toBe('canti');
    const ids = song.sections.map((s) => `${s.id}${s.lang ? '-' + s.lang : ''}`);
    expect(ids).toEqual(['I', 'V1', 'V1-en', 'V2']);
    expect(song.sections[1].attrs).toEqual({ id: 'V1', energy: '2' });
    expect(song.sections[1].label).toBe('Strophe 1');
    expect(song.flows.map((f) => f.name)).toEqual(['', 'kurz']);
    expect(song.flows[0].items.map((i) => i.id)).toEqual(['I', 'V1', 'V2', 'V1']);
    const cue = song.sections[1].lines.find((l) => l.kind === 'cue');
    expect(cue).toMatchObject({ kind: 'cue', selector: 'drums', text: 'nur Becken' });
    expect(song.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
  });

  it('reads a cue for several instruments joined by +', () => {
    const song = parse('{title: T}\n{cue-drums+bass: Einstieg}\nLa');
    const cue = song.sections[0].lines.find((l) => l.kind === 'cue');
    expect(cue).toMatchObject({ kind: 'cue', selector: 'drums+bass', text: 'Einstieg' });
    expect(serialize(song)).toContain('{cue-drums+bass: Einstieg}');
  });

  it('reads the SongSelect dialect', () => {
    const song = parse(read('amazing-grace.songselect.cho'));
    expect(song.dialect).toBe('songselect');
    expect(song.sections.map((s) => [s.id, s.type, s.label])).toEqual([
      ['V1', 'verse', 'Verse 1'],
      ['V2', 'verse', 'Verse 2'],
      ['V3', 'verse', 'Verse 3'],
    ]);
    const info = songInfo(song);
    expect(info.ccli).toBe('0000001');
    expect(info.ccliLicense).toBe('0000002');
    expect(info.copyright).toBe('Public Domain');
    expect(info.authors).toEqual(['John Newton']);
    // The footer must not end up in the last verse.
    expect(song.sections[2].lines).toHaveLength(4);
  });

  it('reads dynamics: a strength, louder or softer towards another, and a note', () => {
    expect(parseDynamics('mf')).toEqual({ from: 'mf', text: '' });
    expect(parseDynamics('p < ff Band baut auf')).toEqual({ from: 'p', change: 'cresc', to: 'ff', text: 'Band baut auf' });
    expect(parseDynamics('f>p')).toEqual({ from: 'f', change: 'decresc', to: 'p', text: '' });
    expect(parseDynamics('cresc. bis zum Refrain')).toEqual({ change: 'cresc', text: 'bis zum Refrain' });
    expect(parseDynamics('dim.')).toEqual({ change: 'decresc', text: '' });
    expect(parseDynamics('ruhig, nur Klavier')).toEqual({ text: 'ruhig, nur Klavier' });
    const song = parse('{title: T}\n{start_of_verse}\n{dyn: pp nur Klavier}\na\n{end_of_verse}');
    expect(song.sections[0].lines[0]).toMatchObject({ kind: 'dynamics', from: 'pp', text: 'nur Klavier', raw: 'pp nur Klavier' });
    expect(serialize(song)).toContain('{dynamics: pp nur Klavier}');
    expect(toChordPro(serialize(song))).toContain('{comment_italic: pp nur Klavier}');
  });

  it('reads a comment over several lines, up to the line with its closing brace', () => {
    const text = [
      '{title: T}',
      '{start_of_verse}',
      '{comment: "Fürwahr, er hat [unsere] Krankheit getragen',
      '  auf sich geladen; ...',
      'seine Wunden sind wir geheilt worden."}',
      '[G]Herr, wir [C]preisen dich',
      '{end_of_verse}',
    ].join('\n');
    const song = parse(text);
    const lines = song.sections[0].lines;
    expect(lines).toHaveLength(2);
    // Line breaks as written, each line trimmed; brackets inside are text, not chords.
    expect(lines[0]).toEqual({ kind: 'comment', style: 'normal', text: '"Fürwahr, er hat [unsere] Krankheit getragen\nauf sich geladen; ...\nseine Wunden sind wir geheilt worden."', selector: undefined, src: 3 });
    expect(lines[1]).toMatchObject({ kind: 'lyrics', src: 6 });
    expect(song.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    // Written back as it was; ChordPro knows one-line comments only.
    expect(serialize(song)).toContain('{comment: "Fürwahr, er hat [unsere] Krankheit getragen\nauf sich geladen; ...\nseine Wunden sind wir geheilt worden."}');
    const cp = toChordPro(text);
    expect(cp).toContain('{comment: "Fürwahr, er hat [unsere] Krankheit getragen}\n{comment: auf sich geladen; ...}\n{comment: seine Wunden sind wir geheilt worden."}');
    // Every style and short name, with a selector too.
    expect(parse('{ci-drums: erst\nleise}\n{cb: a\nb}').sections[0].lines.map((l) => l.kind === 'comment' && [l.style, l.selector, l.text])).toEqual([
      ['italic', 'drums', 'erst\nleise'],
      ['box', undefined, 'a\nb'],
    ]);
  });

  it('never lets a comment without its closing brace swallow the song', () => {
    for (const stop of ['', '{end_of_verse}']) {
      const song = parse(['{title: T}', '{start_of_verse}', '{comment: ohne Ende', 'Zeile zwei', stop, '[G]Herr, wir [C]preisen dich', '{end_of_verse}'].join('\n'));
      const lines = song.sections.flatMap((s) => s.lines).filter((l) => l.kind !== 'empty');
      // As before: the line without "}" is a line of the song, and so is everything after it.
      expect(lines[0]).toMatchObject({ kind: 'lyrics', src: 3 });
      expect(lines.some((l) => l.kind === 'lyrics' && l.segments.some((g) => g.chord === 'G'))).toBe(true);
      expect(song.diagnostics).toContainEqual(expect.objectContaining({ code: 'unclosed-comment', line: 3 }));
    }
    // A comment written on one line, or another directive, is untouched.
    expect(parse('{comment: eins}\n{title: T}').diagnostics.some((d) => d.code === 'unclosed-comment')).toBe(false);
  });

  it('reads German short names in a song order (S = Strophe, R = Refrain, Z = Zwischenspiel)', () => {
    // The unnamed first paragraph gets the id S1, but "S1" in an order means the first verse.
    const song = parse(
      '{title: T}\n{flow: S1 R Z S2 R*2}\nunbenannt\n\n{start_of_verse}\na\n{end_of_verse}\n{start_of_chorus}\nb\n{end_of_chorus}\n{start_of_interlude}\n[G]\n{end_of_interlude}\n{start_of_verse}\nc\n{end_of_verse}',
    );
    expect(song.sections[0].id).toBe('S1');
    expect(song.flows[0].items.map((i) => [i.id, i.repeat])).toEqual([
      ['V1', 1],
      ['C', 1],
      ['IL', 1],
      ['V2', 1],
      ['C', 2],
    ]);
  });

  it('reads flow items that name sections by labels with a number', () => {
    const src =
      '{title: T}\n{flow: Intro Verse 1 Chorus Verse 2 (2x) Pre-Chorus 2*2 Bridge Strophe 3, V1 x2}\n' +
      '{start_of_intro}\ni\n{end_of_intro}\n{sov}\na\n{eov}\n{sop}\np1\n{eop}\n{soc}\nb\n{eoc}\n{sov}\nc\n{eov}\n{sop}\np2\n{eop}\n{sob}\nd\n{eob}\n{sov}\ne\n{eov}';
    const song = parse(src.replace(/\{sop\}/g, '{start_of_prechorus}').replace(/\{eop\}/g, '{end_of_prechorus}'));
    const flow = song.flows[0];
    expect(flow.items.map((i) => [i.token, i.id, i.repeat])).toEqual([
      ['Intro', 'I', 1],
      ['Verse 1', 'V1', 1],
      ['Chorus', 'C', 1],
      ['Verse 2', 'V2', 2],
      ['Pre-Chorus 2', 'PC2', 2],
      ['Bridge', 'B', 1],
      ['Strophe 3', 'V3', 1],
      ['V1', 'V1', 2],
    ]);
    expect(song.diagnostics.filter((d) => d.code === 'unknown-flow-section')).toEqual([]);
  });

  it('expands flows with repeats', () => {
    const song = parse('{title: T}\n{flow: V1 C V2 C*2}\n{sov}\na\n{eov}\n{soc}\nb\n{eoc}\n{sov}\nc\n{eov}');
    const steps = expandFlow(song, song.flows[0]);
    expect(steps.map((s) => [s.section.id, s.repeat, s.occurrence])).toEqual([
      ['V1', 1, 1],
      ['C', 1, 1],
      ['V2', 1, 1],
      ['C', 2, 2],
    ]);
    expect(expandFlow(song, 'v2 Chorus C×2').map((s) => [s.section.id, s.repeat])).toEqual([
      ['V2', 1],
      ['C', 1],
      ['C', 2],
    ]);
  });
});

describe('serializer', () => {
  it('turns SongSelect comment labels into sections', () => {
    const { text, song, diagnostics } = importText(read('amazing-grace.songselect.cho'));
    expect(text).toContain('{start_of_verse: Verse 1}');
    expect(text).toContain('{ccli: 0000001}');
    expect(text).toContain('{meta: author John Newton}');
    expect(text).not.toContain('CCLI Song #');
    expect(song.sections.map((s) => s.id)).toEqual(['V1', 'V2', 'V3']);
    expect(diagnostics.some((d) => d.code === 'songselect-footer')).toBe(true);
  });

  it('is idempotent for every example', () => {
    for (const f of readdirSync(examples)) {
      const once = importText(read(f)).text;
      const twice = importText(once).text;
      expect(twice, f).toBe(once);
    }
  });

  it('keeps the meaning of every example through a round trip', () => {
    for (const f of readdirSync(examples)) {
      if (f.endsWith('.txt')) continue;
      const a = parse(read(f));
      const b = parse(serialize(a));
      const strip = (s: typeof a) =>
        s.sections.map((x) => ({ id: x.id, type: x.type, lang: x.lang, lines: x.lines.map(({ src, ...l }) => l) }));
      expect(strip(b), f).toEqual(strip(a));
      expect(songInfo(b), f).toEqual(songInfo(a));
    }
  });

  it('writes plain ChordPro without extensions', () => {
    const cp = toChordPro(read('grosser-gott.canti'));
    expect(cp).not.toContain('{canti');
    expect(cp).not.toContain('[F:4]');
    expect(cp).toContain('{x_flow: I V1 V2 V1}');
    expect(cp).toContain('{start_of_verse: Intro}');
    expect(cp).toContain('{comment_italic-drums: nur Becken}');
    expect(cp).toContain('{start_of_verse-en}');
  });
});

describe('plain text import', () => {
  it('converts chords over lyrics in German notation', () => {
    const { text, song } = importText(read('lobe-den-herren.txt'));
    expect(text).toContain('{title: Lobe den Herren}');
    expect(text).toContain('{meta: notation german}');
    expect(text).toContain('{start_of_verse: Strophe 1}');
    expect(text).toContain('[G]Lobe den [D]Herren, den [Em]mächtigen [C]König der [D]Ehren;');
    expect(text).toContain('[G]lob ihn, o [D]Seele, [Em]vereint mit den [H7]himmlischen [Em]Chören.');
    expect(text).toContain('[C]lasset [G]den [D]Lobgesang [G]hören!');
    expect(song.diagnostics.filter((d) => d.code === 'unknown-chord')).toEqual([]);
  });
});
