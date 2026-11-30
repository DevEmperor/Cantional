import { parseDirective } from './parse.ts';

/**
 * Sets a metadata directive (e.g. `title`) in Cantio or ChordPro source text and keeps
 * everything else exactly as written. The first directive with that name (or an alias
 * such as `{t: …}`) and no selector is replaced; without one, the directive is inserted
 * after a leading `{cantio: …}` marker, or at the very top.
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
  let at = 0;
  while (at < lines.length && parseDirective(lines[at].trim())?.name === 'cantio') at++;
  lines.splice(at, 0, `{${name}: ${clean}}`);
  return lines.join('\n');
}
