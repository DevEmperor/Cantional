/**
 * A small Markdown reader for Cantional's own texts (the legal pages in legal/) and for the text pages of
 * sets, which people write themselves. It knows just what they use: headings, paragraphs, lists, quotes,
 * bold, italics, code, links, and ((stage directions)) in double brackets. Everything is escaped first and
 * links only lead to web pages, e-mail addresses or the app itself, so the result is safe to show with
 * {@html}.
 */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Where a link may lead: links between the legal files ("datenschutz.md#…") become the app's own pages
 * ("/datenschutz#…"); web pages and e-mail addresses stay as they are; anything else ("javascript:" …) is
 * no link at all.
 */
function href(url: string): { url: string; external: boolean } | null {
  const file = /^([a-z]+)\.md(#.*)?$/.exec(url);
  if (file) return { url: '/' + file[1] + (file[2] ?? ''), external: false };
  if (/^https?:\/\//i.test(url)) return { url, external: true };
  if (/^mailto:/i.test(url) || /^\/(?!\/)/.test(url) || url.startsWith('#')) return { url, external: false };
  return null;
}

function inline(text: string): string {
  return esc(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
      const h = href(url.replace(/&amp;/g, '&'));
      if (!h) return label;
      return `<a href="${esc(h.url)}"${h.external ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
    })
    .replace(/\(\(([^()]+)\)\)/g, '<span class="dir">$1</span>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>');
}

/**
 * Lines of one paragraph or list item. Legal texts: joined with spaces, a backslash at the end of a line
 * breaks it. Text pages (`breaks`): every line stays a line, as it was typed.
 */
function lines(parts: string[], breaks: boolean): string {
  return parts
    .map((l, i) => {
      const last = i === parts.length - 1;
      if (l.endsWith('\\')) return inline(l.slice(0, -1)) + '<br>';
      return inline(l) + (last ? '' : breaks ? '<br>' : ' ');
    })
    .join('');
}

interface Options {
  /** Keep the lines as typed (text pages) instead of joining them into flowing paragraphs. */
  breaks?: boolean;
  /** Make every heading this many levels lower (a text page has its own title as the first heading). */
  shift?: number;
}

export function markdown(src: string, { breaks = false, shift = 0 }: Options = {}): string {
  const out: string[] = [];
  let para: string[] = [];
  let quote: string[] = [];
  let items: string[][] | null = null;
  let ordered = false;
  const flush = () => {
    if (para.length) out.push(`<p>${lines(para, breaks)}</p>`);
    if (quote.length) out.push(`<blockquote>${lines(quote, true)}</blockquote>`);
    if (items) {
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map((it) => `<li>${lines(it, breaks)}</li>`).join('')}</${tag}>`);
    }
    para = [];
    quote = [];
    items = null;
  };
  for (const raw of src.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    const heading = /^(#{1,3}) (.*)$/.exec(line);
    const bullet = /^(?:[-•]) (.*)$/.exec(line);
    const number = /^\d{1,3}[.)] (.*)$/.exec(line);
    const quoted = /^> ?(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (heading) {
      flush();
      const level = Math.min(6, heading[1].length + shift);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
    } else if (quoted) {
      if (!quote.length) flush();
      quote.push(quoted[1]);
    } else if (bullet || number) {
      const isOrdered = !!number;
      if (para.length || quote.length || (items && ordered !== isOrdered)) flush();
      ordered = isOrdered;
      (items ??= []).push([(bullet ?? number)![1]]);
    } else if (items && /^\s+/.test(raw)) items[items.length - 1].push(line.trim());
    else {
      if (items || quote.length) flush();
      para.push(line.trim());
    }
  }
  flush();
  return out.join('\n');
}
