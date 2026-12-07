import type { SectionType } from './types.ts';

/** Section types whose lines are kept verbatim (no chord parsing). */
export const RAW_TYPES: ReadonlySet<SectionType> = new Set(['tab', 'grid', 'abc', 'ly', 'svg', 'textblock']);

/** Environment names understood as section types. */
const ENV_TYPES: Record<string, SectionType> = {
  verse: 'verse',
  chorus: 'chorus',
  bridge: 'bridge',
  prechorus: 'prechorus',
  pre_chorus: 'prechorus',
  'pre-chorus': 'prechorus',
  intro: 'intro',
  interlude: 'interlude',
  instrumental: 'instrumental',
  outro: 'outro',
  ending: 'outro',
  tag: 'tag',
  vamp: 'vamp',
  tab: 'tab',
  grid: 'grid',
  abc: 'abc',
  ly: 'ly',
  svg: 'svg',
  textblock: 'textblock',
};

export function typeFromEnv(name: string): SectionType {
  return ENV_TYPES[name.toLowerCase()] ?? 'other';
}

/** The environment name used when writing a section of this type. */
export function envForType(type: SectionType): string {
  return type === 'other' ? 'verse' : type;
}

/** Id prefixes, following the abbreviations common in planning tools. */
export const ID_PREFIX: Record<SectionType, string> = {
  intro: 'I',
  verse: 'V',
  prechorus: 'PC',
  chorus: 'C',
  bridge: 'B',
  interlude: 'IL',
  instrumental: 'INS',
  outro: 'O',
  tag: 'T',
  vamp: 'VA',
  other: 'S',
  tab: 'TAB',
  grid: 'GRID',
  abc: 'ABC',
  ly: 'LY',
  svg: 'SVG',
  textblock: 'TXT',
};

/** Types that always carry a number in their id (V1, S1), even when there is only one. */
export const ALWAYS_NUMBERED: ReadonlySet<SectionType> = new Set(['verse', 'other', 'tab', 'grid', 'abc', 'ly', 'svg', 'textblock']);

const LABEL_PATTERNS: Array<[RegExp, SectionType]> = [
  [/^(?:pre[- ]?chorus|pre[- ]?refrain|vorrefrain|channel|lift)$/i, 'prechorus'],
  [/^(?:verse|vers|strophe|str\.?|v)$/i, 'verse'],
  [/^(?:chorus|refrain|ref\.?|kehrvers|c)$/i, 'chorus'],
  [/^(?:bridge|brücke|b)$/i, 'bridge'],
  [/^(?:intro|vorspiel|i)$/i, 'intro'],
  [/^(?:interlude|zwischenspiel|turnaround|turn)$/i, 'interlude'],
  [/^(?:instrumental|instr\.?|solo)$/i, 'instrumental'],
  [/^(?:outro|ending|end|schluss|coda|nachspiel)$/i, 'outro'],
  [/^(?:tag)$/i, 'tag'],
  [/^(?:vamp)$/i, 'vamp'],
  [/^(?:misc|section|teil)$/i, 'other'],
];

/**
 * Recognize section labels such as "Verse 1", "Chorus", "Pre-Chorus 2", "Strophe 3:", "[Bridge]".
 * Returns null for anything else ("Repeat Chorus", "Chorus 2x", "Capo 2").
 */
export function parseSectionLabel(text: string): { type: SectionType; number?: number } | null {
  let t = text.trim();
  if (t.startsWith('[') && t.endsWith(']')) t = t.slice(1, -1).trim();
  if (t.endsWith(':')) t = t.slice(0, -1).trim();
  if (!t || t.length > 24) return null;
  const m = /^(.*?)(?:\s*(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const word = m[1].trim();
  const num = m[2] ? Number(m[2]) : undefined;
  if (!word) return null;
  // Single letters only count with a number ("V1", "C2") to avoid false positives.
  if (word.length === 1 && num === undefined) return null;
  for (const [re, type] of LABEL_PATTERNS) {
    if (re.test(word)) return { type, number: num };
  }
  return null;
}
