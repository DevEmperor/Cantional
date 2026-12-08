import { isFormatMarker, parseDirective } from './parse.ts';

/**
 * Songs written before the format was renamed begin with `{cantio: 1}`: the same marker under the new
 * name, `{canti: 1}`, and everything else as written. The text stays the same when there is nothing to rename.
 */
export function renameFormatMarker(text: string): string {
  return text.replace(/^([ \t]*)\{([ \t]*)cantio([ \t]*[:}])/m, '$1{$2canti$3');
}

/**
 * Sets a metadata directive (e.g. `title`) in Canti or ChordPro source text and keeps
 * everything else exactly as written. The first directive with that name (or an alias
 * such as `{t: …}`) and no selector is replaced; without one, the directive is inserted
 * after the title (`{version: …}` belongs beside it), else after a leading `{canti: …}` marker,
 * or at the very top.
 */
export function setMetaInText(text: string, name: string, value: string): string {
  // Braces would end the directive early.
  const clean = value.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed.startsWith('{')) continue;
    const d = parseDirective(trimmed);
    if (d && d.name === name && !d.selector) {
      const indent = lines[i].slice(0, lines[i].length - lines[i].trimStart().length);
      lines[i] = `${indent}{${name}: ${clean}}`;
      return lines.join('\n');
    }
  }
  const title = name === 'title' ? -1 : lines.findIndex((l) => {
    const d = l.trim().startsWith('{') ? parseDirective(l.trim()) : null;
    return d?.name === 'title' && !d.selector;
  });
  let at = title + 1;
  if (title < 0) while (at < lines.length && isFormatMarker(parseDirective(lines[at].trim())?.name ?? '')) at++;
  lines.splice(at, 0, `{${name}: ${clean}}`);
  return lines.join('\n');
}
