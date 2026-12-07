import { describe, expect, it } from 'vitest';
import { markdown } from '../src/client/lib/markdown.ts';

describe('markdown (legal texts)', () => {
  it('joins the lines of a paragraph and breaks after a backslash', () => {
    expect(markdown('Jannis Zahn\\\nTalstraße 84\nmore')).toBe('<p>Jannis Zahn<br>Talstraße 84 more</p>');
  });

  it('turns links between the files into pages of the app', () => {
    expect(markdown('See [privacy](datenschutz.md#rechte).')).toBe('<p>See <a href="/datenschutz#rechte">privacy</a>.</p>');
  });
});

describe('markdown (text pages)', () => {
  const page = (s: string) => markdown(s, { breaks: true, shift: 1 });

  it('keeps every typed line and starts a paragraph after an empty line', () => {
    expect(page('Welcome\nto our evening\n\nLet us sing')).toBe('<p>Welcome<br>to our evening</p>\n<p>Let us sing</p>');
  });

  it('formats bold, italics and stage directions', () => {
    expect(page('**Joy** to *all* ((dim the lights))')).toBe('<p><strong>Joy</strong> to <em>all</em> <span class="dir">dim the lights</span></p>');
  });

  it('puts headings below the page title, and knows quotes and both kinds of list', () => {
    expect(page('## Luke 2')).toBe('<h3>Luke 2</h3>');
    expect(page('> For unto you\n> is born')).toBe('<blockquote>For unto you<br>is born</blockquote>');
    expect(page('- one\n- two')).toBe('<ul><li>one</li><li>two</li></ul>');
    expect(page('1. one\n2. two')).toBe('<ol><li>one</li><li>two</li></ol>');
  });

  it('escapes HTML and keeps only safe links', () => {
    expect(page('<script>alert(1)</script>')).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
    expect(page('[click](javascript:alert(1))')).not.toContain('href');
    expect(page('[site](https://example.org)')).toContain('href="https://example.org" target="_blank" rel="noopener"');
    expect(page('[mail](mailto:contact@devemperor.net)')).toContain('href="mailto:contact@devemperor.net"');
    expect(page('[x](//evil.example)')).not.toContain('href');
  });

  it('leaves a lone asterisk alone', () => {
    expect(page('2 * 3 = 6')).toBe('<p>2 * 3 = 6</p>');
  });
});
