/**
 * A small Markdown reader for Cantional's own texts (the legal pages in legal/). It knows just what they
 * use: headings, paragraphs, lists, bold, italics, code and links, and a backslash at the end of a line for
 * a line break. Everything is escaped first, so the result is safe to show with {@html}.
 */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Links between the files ("datenschutz.md#…") become the app's own pages ("/datenschutz#…"). */
function href(url: string): { url: string; external: boolean } {
  const file = /^([a-z]+)\.md(#.*)?$/.exec(url);
  if (file) return { url: '/' + file[1] + (file[2] ?? ''), external: false };
  return { url, external: /^https?:/.test(url) };
}

function inline(text: string): string {
  return esc(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
      const h = href(url.replace(/&amp;/g, '&'));
      return `<a href="${esc(h.url)}"${h.external ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

/** Lines of one paragraph or list item: joined with spaces, or a line break after a trailing backslash. */
function lines(parts: string[]): string {
  return parts.map((l, i) => (l.endsWith('\\') ? inline(l.slice(0, -1)) + '<br>' : inline(l) + (i < parts.length - 1 ? ' ' : ''))).join('');
}

export function markdown(src: string): string {
  const out: string[] = [];
  let para: string[] = [];
  let items: string[][] | null = null;
  const flush = () => {
    if (para.length) out.push(`<p>${lines(para)}</p>`);
    if (items) out.push(`<ul>${items.map((it) => `<li>${lines(it)}</li>`).join('')}</ul>`);
    para = [];
    items = null;
  };
  for (const raw of src.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    const heading = /^(#{1,3}) (.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (heading) {
      flush();
      out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    } else if (line.startsWith('- ')) {
      if (para.length) flush();
      (items ??= []).push([line.slice(2)]);
    } else if (items && /^\s+/.test(line)) items[items.length - 1].push(line.trim());
    else {
      if (items) flush();
      para.push(line.trim());
    }
  }
  flush();
  return out.join('\n');
}
