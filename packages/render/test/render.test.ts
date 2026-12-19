import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '@cantional/canti';
import { describe, expect, it } from 'vitest';
import { TEXTS_DE, TEXTS_EN, beatsHtml, profileCss, renderSong, sanitizeProfile, stageProfile, type RenderNote } from '../src/index.ts';

const example = (f: string) => readFileSync(join(import.meta.dirname, '../../../spec/examples', f), 'utf8');

describe('renderSong', () => {
  it('renders chords above words and keeps words with inner chords together', () => {
    const { html } = renderSong(parse('{title: T}\nA[G]mazing [C]grace'));
    expect(html).toContain('<span class="ct-w">A<span class="ct-c"><span class="ct-ch">G</span>mazing</span></span> ');
    expect(html).toContain('<span class="ct-c"><span class="ct-ch">C</span>grace</span>');
  });

  it('keeps the line breaks of a comment over several lines', () => {
    const { html } = renderSong(parse('{title: T}\n{comment: Jes 53,4\n<b>durch</b> seine Wunden}'));
    expect(html).toContain('>Jes 53,4<br>&lt;b&gt;durch&lt;/b&gt; seine Wunden</div>');
  });

  it('escapes everything that comes from the song', () => {
    const { html } = renderSong(parse('{title: <script>x</script>}\n[G]<b>bold</b>'));
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('follows the default flow and localizes labels', () => {
    const r = renderSong(parse(example('grosser-gott.canti')), { flow: '', texts: TEXTS_DE, notation: 'german' });
    expect(r.steps).toEqual(['I', 'V1', 'V2', 'V1']);
    expect(r.html).toContain('Strophe 1');
    expect(r.html).toContain('Tonart F');
    expect(r.html).toContain('<span class="ct-ch">B</span>preisen');
  });

  it('shows translations and filters instrument cues', () => {
    const song = parse(example('grosser-gott.canti'));
    const both = renderSong(song, { languages: ['', 'en'], instrument: 'bass' }).html;
    expect(both).toContain('<div class="ct-trans" lang="en">');
    expect(both).toContain('sceptre');
    expect(both).toContain('Stärke');
    expect(both).not.toContain('nur Becken');
    const en = renderSong(song, { languages: ['en'] }).html;
    expect(en).toContain('sceptre');
    expect(en).not.toContain('Stärke');
  });

  it('shows a cue for several instruments to each of them', () => {
    const song = parse('{title: T}\n{cue-drums+bass: Einstieg}\n{cue-guitar+keys+vocals: leise}\n{cue-band: alle raus}\n{cue-piano: allein}\nLa');
    const de = renderSong(song, { texts: TEXTS_DE }).html;
    expect(de).toContain('<span class="ct-cue-inst">Schlagzeug und Bass</span> Einstieg');
    expect(de).toContain('<span class="ct-cue-inst">Gitarre, Keys und Gesang</span> leise');
    expect(renderSong(song).html).toContain('<span class="ct-cue-inst">Drums and Bass</span> Einstieg');
    const bass = renderSong(song, { instrument: 'bass' }).html;
    expect(bass).toContain('Einstieg');
    expect(bass).not.toContain('leise');
    expect(bass).toContain('alle raus');
    expect(renderSong(song, { instrument: 'keys' }).html).toContain('allein');
    expect(renderSong(song, { instrument: 'guitar' }).html).not.toContain('Einstieg');
    expect(renderSong(song, { instrument: 'none' }).html).not.toContain('ct-cue');
  });

  it('transposes with capo and shows the shape key', () => {
    const r = renderSong(parse('{title: T}\n{key: Bb}\n[Bb]a [F]b'), { capo: 3 });
    expect(r.html).toContain('Capo 3 (shapes G)');
    expect(r.html).toContain('<span class="ct-ch">G</span>a');
  });
});

describe('profiles', () => {
  it('rejects unsafe values', () => {
    const p = sanitizeProfile({ page: { background: 'red;} body{display:none', size: 9999 }, chord: { color: 'url(x)' } }, stageProfile());
    expect(p.page.background).toBe('#000000');
    expect(p.page.size).toBe(72);
    expect(p.chord.color).toBe(stageProfile().chord.color);
    expect(profileCss(p)).not.toContain('url(');
  });
});

describe('notes', () => {
  const song = parse(example('grosser-gott.canti'));
  const render = (notes: RenderNote[], flow: string | null = '') => renderSong(song, { flow, texts: TEXTS_DE, notes }).html;

  it('shows song notes under the title and section notes above the section', () => {
    const html = render([
      { id: 'a', text: 'Langsam beginnen', color: 'blue' },
      { id: 'b', section: 'V2', text: 'Nur Klavier' },
    ]);
    expect(html.indexOf('Langsam beginnen')).toBeLessThan(html.indexOf('data-sid="I"'));
    expect(html).toContain('<aside class="ct-note ct-note-blue" data-note="a">');
    const v2 = html.indexOf('data-sid="V2"');
    expect(html.indexOf('Nur Klavier')).toBeGreaterThan(v2);
    expect(html.indexOf('Nur Klavier')).toBeLessThan(html.indexOf('data-l="0"', v2));
  });

  it('puts line notes after their line and numbers the lines', () => {
    const html = render([{ id: 'c', section: 'V1', line: 1, text: 'Hier Break', scope: 'team', by: 'Anna' }]);
    const note = html.indexOf('Hier Break');
    expect(html.lastIndexOf('data-l="1"', note)).toBeGreaterThan(html.lastIndexOf('data-l="0"', note));
    expect(html.indexOf('data-l="2"', html.indexOf('data-sid="V1"'))).toBeGreaterThan(note);
    expect(html).toContain('ct-note-team');
    expect(html).toContain('<span class="ct-note-by">Anna</span>');
  });

  it('keeps notes of sections that the order leaves out, and escapes the text', () => {
    const html = render([{ id: 'd', section: 'I', text: '<b>Intro</b>\nzweite Zeile' }], 'kurz');
    expect(html).toContain('<span class="ct-note-where">');
    expect(html).toContain('&lt;b&gt;Intro&lt;/b&gt;<br>zweite Zeile');
  });
});

describe('dynamics', () => {
  it('draws a strength with volume bars, and louder or softer as a hairpin', () => {
    const h = renderSong(parse('{title: T}\n{start_of_verse}\n{dynamics: mf nur Klavier}\na\n{dyn: p < ff}\nb\n{end_of_verse}')).html;
    expect(h).toContain('class="ct-dyn" aria-label="mezzoforte, nur Klavier"><span class="ct-dyn-mark" title="mezzoforte">mf</span><svg class="ct-dyn-meter"');
    expect((h.match(/<rect /g) ?? []).length).toBe(6);
    expect((h.match(/<rect [^>]*class="off"/g) ?? []).length).toBe(2);
    expect(h).toContain('<span class="ct-dyn-text">nur Klavier</span>');
    expect(h).toContain('title="piano">p</span><svg class="ct-dyn-hairpin" viewBox="0 0 40 14" aria-hidden="true"><path d="M2 7L38 1.6M2 7L38 12.4"/></svg><span class="ct-dyn-mark" title="fortissimo">ff</span>');
  });

  it('shows a section energy as five bars after the section name, and ignores odd values', () => {
    const song = (e: string) => parse(`{title: T}\n{start_of_verse energy=${e}}\na\n{end_of_verse}`);
    const h = renderSong(song('4'), { texts: TEXTS_DE }).html;
    expect(h).toContain('<span class="ct-energy" role="img" aria-label="Stärke 4 von 5" title="Stärke 4 von 5"><svg class="ct-energy-meter" viewBox="0 0 19.6 16"');
    expect((h.match(/<rect /g) ?? []).length).toBe(5);
    expect((h.match(/<rect [^>]*class="off"/g) ?? []).length).toBe(1);
    for (const odd of ['0', '6', 'hoch', '2.5']) expect(renderSong(song(odd)).html).not.toContain('ct-energy');
  });
});

describe('versions of a song', () => {
  const src = '{title: O du fröhliche}\n{version: Akustisch}\n{artist: Johannes Falk}\n{key: G}\n[G]O du';
  it('shows the version name at the start of the line under the title', () => {
    expect(renderSong(parse(src)).html).toContain('<div class="ct-sub"><span class="ct-version">Akustisch</span>Johannes Falk</div>');
    expect(renderSong(parse('{title: T}\n{version: Jugend}\n[G]O')).html).toContain('<div class="ct-sub"><span class="ct-version">Jugend</span></div>');
  });
  it('leaves it out with lyrics only, which is for the words', () => {
    const h = renderSong(parse(src), { mode: 'lyrics' }).html;
    expect(h).not.toContain('ct-version');
    expect(h).toContain('Johannes Falk');
  });
});

describe('lyrics only', () => {
  const src = [
    '{title: Lied}',
    '{artist: Jemand}',
    '{key: G}',
    '{tempo: 80}',
    '{copyright: Public Domain}',
    '{start_of_intro}',
    '[G] [C] [D]',
    '{cue-guitar: gezupft}',
    '{end_of_intro}',
    '{start_of_verse energy=3}',
    '{voice: Frauen}',
    '{dynamics: mf nur Klavier}',
    '{comment: Leise beginnen}',
    '{cue-drums: nur Becken}',
    '[G]Erste [C]Zeile',
    '{end_of_verse}',
    '{start_of_tab: Solo}',
    'e|--3--|',
    '{end_of_tab}',
  ].join('\n');
  const full = renderSong(parse(src)).html;
  const words = renderSong(parse(src), { mode: 'lyrics', map: true, notes: [{ id: 'n1', text: 'Gitarre fängt an', section: 'I' }] }).html;

  it('shows every direction with chords and lyrics', () => {
    for (const cls of ['ct-cue', 'ct-voice', 'ct-dyn', 'ct-comment', 'ct-energy', 'ct-meta', 'ct-raw']) expect(full).toContain(cls);
  });

  it('keeps only the words: no cues, voices, dynamics, comments, strength, key or tempo', () => {
    for (const cls of ['ct-cue', 'ct-voice', 'ct-dyn', 'ct-comment', 'ct-energy', 'ct-meta', 'ct-ch']) expect(words).not.toContain(cls);
    expect(words).toContain('Erste Zeile');
    expect(words).toContain('class="ct-title"');
    expect(words).toContain('Jemand');
    expect(words).toContain('class="ct-foot"');
  });

  it('leaves out single kinds of directions on request and keeps the others', () => {
    const cls = { dynamics: 'ct-dyn', energy: 'ct-energy', voices: 'ct-voice', comments: 'ct-comment' } as const;
    for (const [kind, c] of Object.entries(cls)) {
      const h = renderSong(parse(src), { hide: { [kind]: true } }).html;
      expect(h).not.toContain(c);
      for (const other of Object.values(cls)) if (other !== c) expect(h).toContain(other);
      expect(h).toContain('ct-cue');
    }
  });

  it('joins syllables split for chords and leaves out the room made for chords', () => {
    const lyrics = (line: string) => renderSong(parse(`{start_of_verse}\n${line}\n{end_of_verse}`), { mode: 'lyrics' }).html.match(/<div[^>]* class="ct-line">(.*?)<\/div>/)?.[1];
    expect(lyrics('Den [G]Kö - [A] [D]nig,    [C]Hal - le - [D]lu - ja')).toBe('Den König, Halleluja');
    expect(lyrics('[G]Kö-[A]nig   Herr - du')).toBe('König Herr - du');
    expect(lyrics('captive [Em]Is [Bm/F#]- [F#m]ra - [Bm]el')).toBe('captive Israel');
    // Without chords too: only the words, one space apart.
    expect(lyrics('  Herr,    du bist gut  ')).toBe('Herr, du bist gut');
  });

  it('leaves out parts without words, also on the map, and keeps their notes under the title', () => {
    expect(words).not.toContain('ct-t-intro');
    expect(words).not.toContain('ct-t-tab');
    expect(words).not.toContain('ct-map');
    expect(words).toContain('class="ct-notes"');
    expect(words).toContain('Gitarre fängt an');
  });
});

describe('song map', () => {
  // Like a SongSelect import: a cue before the first verse, the chorus written out after each verse.
  const src =
    '{title: Du großer Gott}\n{cue-guitar: Intro gezupft}\n\n' +
    [1, 2, 3].map((n) => `{start_of_verse: Vers ${n}}\n[A]Strophe ${n}\n{end_of_verse}\n\n{start_of_chorus: Chorus}\n[A]Dann jauchzt mein Herz\n{end_of_chorus}\n`).join('\n');
  const items = (texts = TEXTS_DE) =>
    [...renderSong(parse(src), { texts, map: true }).html.matchAll(/class="ct-map-item[^"]*" data-step="\d+" title="([^"]*)">([^<]*)</g)].map((m) => [m[2], m[1]]);

  it('names the parts as the chart does, in German S for Strophe and R for Refrain', () => {
    expect(items()).toEqual([
      ['S1', 'Strophe 1'],
      ['R', 'Refrain'],
      ['S2', 'Strophe 2'],
      ['R', 'Refrain'],
      ['S3', 'Strophe 3'],
      ['R', 'Refrain'],
    ]);
  });

  it('uses V and C in English and leaves out the unnamed part with only a cue', () => {
    expect(items(TEXTS_EN).map(([s]) => s)).toEqual(['V1', 'C', 'V2', 'C', 'V3', 'C']);
  });

  it('shows the short names in the short label style too', () => {
    const h = renderSong(parse(src), { texts: TEXTS_DE }).html;
    expect(h).toContain('<span class="ct-label-full">Strophe 2</span><span class="ct-label-short">S2</span>');
  });
});

describe('chord lengths', () => {
  it('counts the chord as the first beat: [C:2] is C and one dot, a new group after the first bar', () => {
    const h = renderSong(parse('{title: T}\n{start_of_intro}\n[C:2] [Am] [G:6] [F:16] [D:1.5]\n{end_of_intro}\n{start_of_verse}\n[F:4]Herr aller [G]Zeit\n{end_of_verse}')).html;
    const dot = '<span class="ct-dot">•</span>';
    expect(h).toContain(`C<span class="ct-beats" title="2 beats" aria-label="2 beats">${dot}</span>`);
    expect(beatsHtml(1)).toBe('');
    expect(h).toMatch(/>Am<\/span>/);
    // Each dot on its own; the second bar starts with a wider gap.
    expect(h).toContain(`aria-label="6 beats">${dot.repeat(3)}<span class="ct-dot ct-dot-bar">•</span>${dot}</span>`);
    expect(h).toContain('class="ct-beats ct-beats-n" title="16 beats" aria-label="16 beats">16</span>');
    expect(h).toContain('>1.5</span>');
    // Chords over no syllable are marked, so they are spaced like a chord line; a chord over a word is not.
    // A chord with beats keeps a beat's room before the next chord.
    const bare = renderSong(parse('{title: T}\n[G:4] [C2:4] For - [D]ever')).html;
    expect(bare).toContain('<span class="ct-c ct-bare ct-beat"><span class="ct-ch">G');
    expect(bare).toContain('<span class="ct-c ct-bare ct-beat"><span class="ct-ch">C2');
    expect(bare).toContain('<span class="ct-c"><span class="ct-ch">D</span>ever');
    expect(renderSong(parse('{title: T}\n[G:2]Herr [D]du')).html).toContain('<span class="ct-c ct-beat"><span class="ct-ch">G');
    // Above the lyrics as well.
    expect(h).toContain(`<span class="ct-ch">F<span class="ct-beats" title="4 beats" aria-label="4 beats">${dot.repeat(3)}</span></span>Herr`);
  });

  it('groups the dots like the beats of the time signature', () => {
    const dot = '<span class="ct-dot">•</span>';
    const gap = '<span class="ct-dot ct-dot-bar">•</span>';
    const dots = (time: string, chord: string) => {
      const h = renderSong(parse(`{title: T}\n{time: ${time}}\n${chord}`)).html;
      return /class="ct-beats"[^>]*>((?:<span class="ct-dot[^"]*">•<\/span>)*)/.exec(h)?.[1];
    };
    // 6/8: three and three, the chord counting as the first of its group (Em ••  •••).
    expect(dots('6/8', '[|] [Em:6] [|]')).toBe(dot.repeat(2) + gap + dot.repeat(2));
    expect(dots('3/4', '[G:6]')).toBe(dot.repeat(2) + gap + dot.repeat(2));
    expect(dots('7/8:2+2+3', '[C:7]')).toBe(dot + gap + dot + gap + dot.repeat(2));
    expect(dots('4/4', '[G:8]')).toBe(dot.repeat(3) + gap + dot.repeat(3));
    // A whole bar of 12/8 still as dots, two bars of 6/8 as a number.
    expect(dots('12/8', '[D:12]')).toBe((dot.repeat(2) + gap).repeat(3) + dot.repeat(2));
    expect(renderSong(parse('{title: T}\n{time: 6/8}\n[D:12]')).html).toContain('ct-beats-n');
    // Over the words as well.
    expect(dots('6/8', '[Em:6]Stille')).toBe(dot.repeat(2) + gap + dot.repeat(2));
  });
});

describe('syllables written apart with a hyphen', () => {
  const line = (src: string, anchors = false) => renderSong(parse(`{title: T}\n${src}`), { anchors }).html;
  const dash = (sp = true) => `<span class="ct-hy${sp ? ' ct-hy-sp' : ''}">-</span>`;

  it('puts a hyphen under a chord between the syllables, in one word', () => {
    const h = line('Den [G]Kö - [A] [D]nig');
    expect(h).toContain(
      `<span class="ct-w"><span class="ct-c"><span class="ct-ch">G</span>Kö</span><span class="ct-c ct-mid"><span class="ct-ch">A</span><span class="ct-syl">${dash()}</span></span><span class="ct-c"><span class="ct-ch">D</span>nig</span></span>`,
    );
  });

  it('lets the hyphen fill the room under a chord wider than its syllable', () => {
    const h = line('O [Bm]lasset [A]uns an - [D/F#]be - [G]ten');
    expect(h).toContain(`<span class="ct-c ct-join"><span class="ct-ch">D/F#</span><span class="ct-syl">be${dash()}</span></span><span class="ct-c"><span class="ct-ch">G</span>ten</span>`);
    // "an - be" belongs together too, so the line never breaks inside the word.
    expect(h).toContain(`<span class="ct-w">an${dash()}<span class="ct-c ct-join">`);
  });

  it('puts a chord written on the hyphen over a hyphen of its own, in one word', () => {
    // `[Bm/F#]- ` is what chords above the words become when a chord stands over the hyphen.
    const h = line('captive [Em]Is [Bm/F#]- [F#m]ra - [Bm]el');
    expect(h).toContain(
      `<span class="ct-w"><span class="ct-c"><span class="ct-ch">Em</span>Is</span><span class="ct-c ct-mid"><span class="ct-ch">Bm/F#</span><span class="ct-syl">${dash()}</span></span><span class="ct-c ct-join"><span class="ct-ch">F#m</span>`,
    );
  });

  it('keeps a hyphen written without spaces tight', () => {
    expect(line('[G]Kö-[A]nig')).toContain(`<span class="ct-c ct-join"><span class="ct-ch">G</span><span class="ct-syl">Kö${dash(false)}</span></span>`);
  });

  it('centres a chord between two words in their gap, but not one before the words', () => {
    const h = line('[A/E]Preis [E7] und [A]Ruhm');
    expect(h).toContain('<span class="ct-c ct-bare ct-gap"><span class="ct-ch">E7</span> </span>und');
    const intro = line('[G:4] [C2:4] For [D]ever');
    expect(intro).toContain('<span class="ct-c ct-bare ct-beat"><span class="ct-ch">G');
    expect(intro).not.toContain('ct-gap');
  });

  it('leaves a dash without any chord as written', () => {
    expect(line('[G]Herr, du bist - so gut')).toContain(' - so gut');
  });

  it('keeps the word numbers, so annotations stay where they were put', () => {
    const h = line('Den [G]Kö - [A] [D]nig', true);
    // As written: Den (0), Kö (1), - (2), the chord A (3), nig (4).
    expect(h).toContain('<span data-a="S1~1~0~1"><span class="ct-c"><span class="ct-ch">G</span>Kö</span></span>');
    expect(h).toContain('<span data-a="S1~1~0~3"><span class="ct-c ct-mid"><span class="ct-ch">A</span><span class="ct-syl"><span class="ct-hy ct-hy-sp" data-a="S1~1~0~2">-</span>');
    expect(h).toContain('<span data-a="S1~1~0~4"><span class="ct-c"><span class="ct-ch">D</span>nig</span></span>');
  });
});

describe('anchors', () => {
  const html = (src: string, mode?: 'lyrics' | 'chords') => renderSong(parse(src), { anchors: true, mode }).html;

  it('marks the title, labels, words and chords', () => {
    const h = html('{title: T}\n{start_of_verse}\nA[G]mazing [C]grace, how sweet\n{end_of_verse}');
    expect(h).toContain('data-a="T"');
    expect(h).toContain('data-a="V1~1~L"');
    // The end of the section name, after the visible label, for marks placed beside it.
    expect(h).toMatch(/<span class="ct-label-short">V1<\/span><span class="ct-label-end" data-a="V1~1~Le"><\/span><\/div>/);
    expect(renderSong(parse('{title: T}\n{start_of_verse}\nx\n{end_of_verse}')).html).not.toContain('ct-label-end');
    expect(h).toContain('<span class="ct-w" data-a="V1~1~0~0">A<span class="ct-c">');
    expect(h).toContain('<span data-a="V1~1~0~3">sweet</span>');
  });

  it('keeps the same word numbers without chords and counts repeated sections', () => {
    const lyrics = html('{start_of_verse}\nA[G]mazing [C]grace, how sweet\n{end_of_verse}', 'lyrics');
    expect(lyrics).toContain('<span data-a="V1~1~0~3">sweet</span>');
    // Syllables joined in "lyrics only" keep the words they were written as, like with chords; so does
    // a word after a chord between two words.
    const split = '{start_of_verse}\nDen [G]Kö - [A] [D]nig, Preis [E7] und Dank\n{end_of_verse}';
    expect(html(split, 'lyrics')).toContain('<span data-a="V1~1~0~1">Kö</span><span data-a="V1~1~0~4">nig,</span> <span data-a="V1~1~0~5">Preis</span> <span data-a="V1~1~0~7">und</span>');
    for (const key of ['V1~1~0~1', 'V1~1~0~4', 'V1~1~0~7']) expect(html(split)).toContain(`data-a="${key}"`);
    const repeated = renderSong(parse('{flow: V1 V1}\n{start_of_verse}\n[G]Hallo\n{end_of_verse}'), { anchors: true, flow: '' }).html;
    expect(repeated).toContain('data-a="V1~2~0~0"');
  });

  it('adds nothing without the option', () => {
    expect(renderSong(parse('{title: T}\n[G]Hallo')).html).not.toContain('data-a=');
  });
});
