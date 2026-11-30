import { describe, expect, it } from 'vitest';
import { parse, setMetaInText } from '../src/index.ts';

const title = (text: string) => parse(text).meta.find((m) => m.name === 'title')?.value;

describe('setMetaInText', () => {
  it('replaces the title and keeps the rest', () => {
    const text = '{cantio: 1}\n{title: Großer Gott}\n{key: F}\n\n[F]Großer Gott, wir loben dich';
    const out = setMetaInText(text, 'title', 'Großer Gott (Kurzfassung)');
    expect(title(out)).toBe('Großer Gott (Kurzfassung)');
    expect(out).toBe('{cantio: 1}\n{title: Großer Gott (Kurzfassung)}\n{key: F}\n\n[F]Großer Gott, wir loben dich');
  });

  it('understands the short alias', () => {
    expect(setMetaInText('{t: Alt}\n[C]La', 'title', 'Neu')).toBe('{title: Neu}\n[C]La');
  });

  it('leaves titles with a language selector alone', () => {
    const out = setMetaInText('{title-en: Holy God}\n{title: Großer Gott}', 'title', 'Neu');
    expect(out).toBe('{title-en: Holy God}\n{title: Neu}');
  });

  it('inserts the directive after the marker when missing', () => {
    expect(setMetaInText('{cantio: 1}\n[C]La', 'title', 'Neu')).toBe('{cantio: 1}\n{title: Neu}\n[C]La');
    expect(setMetaInText('[C]La', 'title', 'Neu')).toBe('{title: Neu}\n[C]La');
  });

  it('drops braces from the value', () => {
    expect(title(setMetaInText('{title: A}', 'title', 'B {x}'))).toBe('B x');
  });
});
