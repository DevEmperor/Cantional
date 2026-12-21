import { isMarker, parseChord, parseKey } from './chord.ts';
import { parseTempo } from './info.ts';
import { parseSectionLabel } from './sections.ts';

const META_PART = /^(tempo|bpm|time(?:\s+signature)?|takt(?:art)?|key|tonart|capo)\s*(?:[:=\-–]\s*|\s+)(.+)$/i;

/**
 * Song details written as text in the head of a file: "Tempo: 84", "84 BPM",
 * "Takt: 3/4", "Tonart: G" or several at once ("Key - G | Tempo - 64 | Time - 3/4").
 * Returns the matching directives, or null when the line is something else.
 */
export function metaFromLine(line: string, german = false): string[] | null {
  const parts = line.trim().split(/\s*[|·•]\s*/).filter(Boolean);
  if (!parts.length) return null;
  const out: string[] = [];
  // A key alone ("F | 76 BPM in 4/4") only beside other details: alone it could be anything.
  let key: string | null = null;
  for (const part of parts) {
    const bpm = /^(\d{2,3}(?:[.,]\d+)?)\s*bpm(?:\s+(?:in|im)\s+(\d{1,2})\s*\/\s*(\d{1,2}))?$/i.exec(part);
    if (bpm) {
      out.push(`{tempo: ${bpm[1].replace(',', '.')}}`);
      if (bpm[2]) out.push(`{time: ${bpm[2]}/${bpm[3]}}`);
      continue;
    }
    if (!key && parts.length > 1 && /^[A-H][#b]?m?$/.test(part) && parseKey(part, german)) {
      key = part;
      continue;
    }
    // A time alone ("Dm | 4/4") likewise only beside other details.
    const bare = parts.length > 1 ? /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(part) : null;
    if (bare) {
      out.push(`{time: ${bare[1]}/${bare[2]}}`);
      continue;
    }
    const m = META_PART.exec(part);
    if (!m) return null;
    const name = m[1].toLowerCase();
    const value = m[2].trim();
    if (name === 'tempo' || name === 'bpm') {
      const n = parseTempo(value);
      if (n === undefined) return null;
      out.push(`{tempo: ${n}}`);
    } else if (name === 'key' || name === 'tonart') {
      if (!parseKey(value, german)) return null;
      out.push(`{key: ${value}}`);
    } else if (name === 'capo') {
      // "Capo: 2", "Capo - 2nd fret", "Capo: 3. Bund".
      const fret = /^(\d{1,2})\b/.exec(value);
      if (!fret) return null;
      out.push(`{capo: ${fret[1]}}`);
    } else {
      // A song that changes its time ("3/2 + 2/2") begins in the first.
      const time = /^(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*[+,&]\s*\d{1,2}\s*\/\s*\d{1,2})*$/.exec(value);
      if (!time) return null;
      out.push(`{time: ${time[1]}/${time[2]}}`);
    }
  }
  if (key) {
    if (!out.length) return null;
    out.unshift(`{key: ${key}}`);
  }
  return out;
}

/** True when the text uses ChordPro syntax (directives or inline chords). */
export function looksLikeChordPro(text: string): boolean {
  return /^\s*\{[A-Za-z_][\w-]*\s*[:}\s]/m.test(text) || /\[[A-H][^\]\n]{0,12}\]/.test(text);
}

const REPEAT_TOKEN = /^(?:\(?\d+x\)?|x\d+|\(x\d+\)|\|+:?|:?\|+|\/)$/i;

function chordTokens(line: string): Array<{ text: string; col: number }> {
  const out: Array<{ text: string; col: number }> = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push({ text: m[0], col: m.index });
  return out;
}

/** A line that consists only of chords (and bar lines, repeat marks, N.C.). */
export function isChordLine(line: string, german = false): boolean {
  const toks = chordTokens(line);
  if (!toks.length) return false;
  let chords = 0;
  for (const t of toks) {
    if (parseChord(t.text, german)) chords++;
    else if (!isMarker(t.text) && !REPEAT_TOKEN.test(t.text)) return false;
  }
  return chords > 0;
}

function chordToken(t: string, german: boolean): string {
  return parseChord(t, german) || isMarker(t) ? `[${t}]` : t;
}

/** Put the chords of a chord line into the lyric line below at their columns. */
export function mergeChordLine(chords: string, lyrics: string, german = false): string {
  const toks = chordTokens(chords);
  let text = lyrics;
  const maxCol = toks.length ? toks[toks.length - 1].col : 0;
  if (text.length < maxCol) text = text.padEnd(maxCol, ' ');
  for (let i = toks.length - 1; i >= 0; i--) {
    const t = toks[i];
    if (REPEAT_TOKEN.test(t.text) && !parseChord(t.text, german)) continue;
    text = text.slice(0, t.col) + chordToken(t.text, german) + text.slice(t.col);
  }
  return text.replace(/\s+$/, '');
}

function chordsOnly(line: string, german: boolean): string {
  return chordTokens(line)
    .map((t) => chordToken(t.text, german))
    .join(' ');
}

/**
 * Convert "chords over lyrics" text (copied from a PDF or website) into ChordPro.
 * Section headings ("Verse 1", "[Chorus]") become comment labels; the first line becomes
 * the title when it is followed by an empty line or a short second line.
 */
export function plainToChordPro(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const german = lines.some((l) => isChordLine(l, true) && /(^|\s)H/.test(l)) && !lines.some((l) => isChordLine(l) && /(^|\s)Bb/.test(l));
  const out: string[] = [];
  let i = 0;
  while (i < lines.length && lines[i].trim() === '') i++;
  const first = lines[i]?.trim() ?? '';
  if (first && !isChordLine(first, german) && !parseSectionLabel(first) && !metaFromLine(first, german)) {
    const next = lines[i + 1]?.trim() ?? '';
    const after = lines[i + 2]?.trim() ?? '';
    if (next === '' || metaFromLine(next, german)) {
      out.push(`{title: ${first}}`);
      i += 1;
    } else if (next.length < 60 && !isChordLine(next, german) && after === '' && !parseSectionLabel(next)) {
      out.push(`{title: ${first}}`, `{artist: ${next}}`);
      i += 2;
    }
  }
  if (german) out.push('{meta: notation german}');
  // Details such as "Tempo: 84" count only in the head, before the first chords or section.
  let head = true;
  for (; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed === '') {
      out.push('');
      continue;
    }
    if (head) {
      const meta = metaFromLine(trimmed, german);
      if (meta) {
        out.push(...meta);
        continue;
      }
      head = false;
    }
    if (isChordLine(line, german)) {
      const next = lines[i + 1];
      if (next !== undefined && next.trim() !== '' && !isChordLine(next, german) && !parseSectionLabel(next.trim())) {
        out.push(mergeChordLine(line, next, german));
        i++;
      } else {
        out.push(chordsOnly(line, german));
      }
      continue;
    }
    const lab = parseSectionLabel(trimmed);
    if (lab) {
      if (out.length && out[out.length - 1] !== '') out.push('');
      out.push(`{comment: ${trimmed.replace(/^\[|\]$|:$/g, '').trim()}}`);
      continue;
    }
    out.push(line.replace(/[\[\]]/g, (c) => '\\' + c));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
