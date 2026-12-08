import { describe, expect, it } from 'vitest';
import { importText, parse, renameFormatMarker, searchText, serialize, setMetaInText, songInfo } from '../src/index.ts';

const title = (text: string) => parse(text).meta.find((m) => m.name === 'title')?.value;

describe('setMetaInText', () => {
  it('replaces the title and keeps the rest', () => {
    const text = '{canti: 1}\n{title: Großer Gott}\n{key: F}\n\n[F]Großer Gott, wir loben dich';
    const out = setMetaInText(text, 'title', 'Großer Gott (Kurzfassung)');
    expect(title(out)).toBe('Großer Gott (Kurzfassung)');
    expect(out).toBe('{canti: 1}\n{title: Großer Gott (Kurzfassung)}\n{key: F}\n\n[F]Großer Gott, wir loben dich');
  });

  it('understands the short alias', () => {
    expect(setMetaInText('{t: Alt}\n[C]La', 'title', 'Neu')).toBe('{title: Neu}\n[C]La');
  });

  it('leaves titles with a language selector alone', () => {
    const out = setMetaInText('{title-en: Holy God}\n{title: Großer Gott}', 'title', 'Neu');
    expect(out).toBe('{title-en: Holy God}\n{title: Neu}');
  });

  it('inserts the directive after the marker when missing', () => {
    expect(setMetaInText('{canti: 1}\n[C]La', 'title', 'Neu')).toBe('{canti: 1}\n{title: Neu}\n[C]La');
    expect(setMetaInText('{cantio: 1}\n[C]La', 'title', 'Neu')).toBe('{cantio: 1}\n{title: Neu}\n[C]La');
    expect(setMetaInText('[C]La', 'title', 'Neu')).toBe('{title: Neu}\n[C]La');
  });

  it('drops braces from the value', () => {
    expect(title(setMetaInText('{title: A}', 'title', 'B {x}'))).toBe('B x');
  });
});

describe('versions of a song', () => {
  it('reads {version: …} beside the title and writes it back', () => {
    const song = parse('{canti: 1}\n{title: O du fröhliche}\n{version: Akustisch}\n[C]La');
    expect(songInfo(song).title).toBe('O du fröhliche');
    expect(songInfo(song).version).toBe('Akustisch');
    expect(song.diagnostics.filter((d) => d.code === 'unknown-directive')).toEqual([]);
    expect(serialize(song)).toContain('{title: O du fröhliche}\n{version: Akustisch}\n');
    // ChordPro does not know it: there it is a meta value.
    expect(serialize(song, { target: 'chordpro' })).toContain('{meta: version Akustisch}');
    expect(searchText(song)).toContain('akustisch');
  });

  it('puts a new version name under the title', () => {
    expect(setMetaInText('{canti: 1}\n{title: T}\n{key: G}\n[C]La', 'version', 'Jugend')).toBe('{canti: 1}\n{title: T}\n{version: Jugend}\n{key: G}\n[C]La');
    expect(setMetaInText('{canti: 1}\n{title: T}\n{version: Alt}', 'version', 'Neu')).toBe('{canti: 1}\n{title: T}\n{version: Neu}');
  });
});

describe('the format marker', () => {
  it('writes {canti: 1} and reads the earlier {cantio: 1} the same way', () => {
    expect(serialize(parse('{title: T}\n[C]La'))).toMatch(/^\{canti: 1\}\n/);
    const old = parse('{cantio: 1}\n{title: T}\n[C]La');
    expect(old.dialect).toBe('canti');
    expect(old.formatVersion).toBe(1);
    expect(old.diagnostics.filter((d) => d.level !== 'info' && d.code !== 'missing-key')).toEqual([]);
    expect(importText('{cantio: 1}\n{title: T}\n[C]La').text).toMatch(/^\{canti: 1\}\n/);
  });

  it('renames the old marker of a song and keeps everything else', () => {
    expect(renameFormatMarker('{cantio: 1}\n{title: T}\n\n[C]La {cantio} la')).toBe('{canti: 1}\n{title: T}\n\n[C]La {cantio} la');
    expect(renameFormatMarker('  { cantio : 2 }\n{title: T}')).toBe('  { canti : 2 }\n{title: T}');
    expect(renameFormatMarker('{title: T}\n{cantio: 1}')).toBe('{title: T}\n{canti: 1}');
    const fresh = '{canti: 1}\n{title: T}';
    expect(renameFormatMarker(fresh)).toBe(fresh);
    expect(renameFormatMarker('{title: Cantional}\n{cantional: x}')).toBe('{title: Cantional}\n{cantional: x}');
  });
});
