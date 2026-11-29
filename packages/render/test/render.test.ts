import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '@cantional/cantio';
import { describe, expect, it } from 'vitest';
import { TEXTS_DE, profileCss, renderSong, sanitizeProfile, stageProfile } from '../src/index.ts';

const example = (f: string) => readFileSync(join(import.meta.dirname, '../../../spec/examples', f), 'utf8');

describe('renderSong', () => {
  it('renders chords above words and keeps words with inner chords together', () => {
    const { html } = renderSong(parse('{title: T}\nA[G]mazing [C]grace'));
    expect(html).toContain('<span class="ct-w">A<span class="ct-c"><span class="ct-ch">G</span>mazing</span></span> ');
    expect(html).toContain('<span class="ct-c"><span class="ct-ch">C</span>grace</span>');
  });

  it('escapes everything that comes from the song', () => {
    const { html } = renderSong(parse('{title: <script>x</script>}\n[G]<b>bold</b>'));
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('follows the default flow and localizes labels', () => {
    const r = renderSong(parse(example('grosser-gott.cantio')), { flow: '', texts: TEXTS_DE, notation: 'german' });
    expect(r.steps).toEqual(['I', 'V1', 'V2', 'V1']);
    expect(r.html).toContain('Strophe 1');
    expect(r.html).toContain('Tonart F');
    expect(r.html).toContain('<span class="ct-ch">B</span>preisen');
  });

  it('shows translations and filters instrument cues', () => {
    const song = parse(example('grosser-gott.cantio'));
    const both = renderSong(song, { languages: ['', 'en'], instrument: 'bass' }).html;
    expect(both).toContain('<div class="ct-trans" lang="en">');
    expect(both).toContain('sceptre');
    expect(both).toContain('Stärke');
    expect(both).not.toContain('nur Becken');
    const en = renderSong(song, { languages: ['en'] }).html;
    expect(en).toContain('sceptre');
    expect(en).not.toContain('Stärke');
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
