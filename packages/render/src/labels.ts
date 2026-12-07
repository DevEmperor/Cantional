import { parseSectionLabel, type Section, type SectionType } from '@cantional/cantio';

export interface RenderTexts {
  types: Record<SectionType, string>;
  short: Partial<Record<SectionType, string>>;
  key: string;
  capo: string;
  shapes: string;
  tempo: string;
  repeat: string;
  again: string;
  /** How long a chord lasts ([G:4]), "{n}" is the number of beats. */
  beats?: string;
  /** How strong a section is played (energy=1…5), "{n}" is the level. */
  energy?: string;
  instruments: Record<string, string>;
  /** Joins the last two instruments of a cue for several ("Drums and Bass"). */
  and?: string;
}

const TYPES_EN: Record<SectionType, string> = {
  intro: 'Intro',
  verse: 'Verse',
  prechorus: 'Pre-Chorus',
  chorus: 'Chorus',
  bridge: 'Bridge',
  interlude: 'Interlude',
  instrumental: 'Instrumental',
  outro: 'Outro',
  tag: 'Tag',
  vamp: 'Vamp',
  other: '',
  tab: 'Tab',
  grid: 'Grid',
  abc: 'ABC',
  ly: 'LilyPond',
  svg: 'SVG',
  textblock: 'Text',
};

export const TEXTS_EN: RenderTexts = {
  types: TYPES_EN,
  // As in the Cantio ids, so the song map and the song order use the same names.
  short: { intro: 'I', verse: 'V', prechorus: 'PC', chorus: 'C', bridge: 'B', interlude: 'IL', instrumental: 'INS', outro: 'O', tag: 'T', vamp: 'VA' },
  key: 'Key',
  capo: 'Capo',
  shapes: 'shapes',
  tempo: 'BPM',
  repeat: '×',
  again: 'again',
  beats: '{n} beats',
  energy: 'Energy {n} of 5',
  instruments: {
    drums: 'Drums',
    bass: 'Bass',
    guitar: 'Guitar',
    keyboard: 'Keys',
    keys: 'Keys',
    piano: 'Piano',
    vocals: 'Vocals',
    band: 'Band',
    tech: 'Tech',
  },
  and: 'and',
};

export const TEXTS_DE: RenderTexts = {
  types: {
    ...TYPES_EN,
    verse: 'Strophe',
    prechorus: 'Pre-Chorus',
    chorus: 'Refrain',
    bridge: 'Bridge',
    interlude: 'Zwischenspiel',
    instrumental: 'Instrumental',
    outro: 'Schluss',
  },
  // S = Strophe, R = Refrain, Z = Zwischenspiel; a song order understands these too.
  short: { intro: 'I', verse: 'S', prechorus: 'PC', chorus: 'R', bridge: 'B', interlude: 'Z', instrumental: 'INS', outro: 'O', tag: 'T', vamp: 'VA' },
  key: 'Tonart',
  capo: 'Capo',
  shapes: 'Griffe',
  tempo: 'BPM',
  repeat: '×',
  again: 'Wdh.',
  beats: '{n} Schläge',
  energy: 'Stärke {n} von 5',
  instruments: {
    drums: 'Schlagzeug',
    bass: 'Bass',
    guitar: 'Gitarre',
    keyboard: 'Keys',
    keys: 'Keys',
    piano: 'Klavier',
    vocals: 'Gesang',
    band: 'Band',
    tech: 'Technik',
  },
  and: 'und',
};

/**
 * Short name of a section for the song map and the short label style: "V1", "C", "B" in English,
 * "S1", "R", "B" in German, with the number its full label has (four times the same "Refrain" stays
 * "R"). Custom labels up to 12 characters are shown as written. Empty for unnamed parts.
 */
export function shortLabel(s: Section, texts: RenderTexts, localize = true): string {
  const full = sectionLabel(s, texts, localize);
  if (!full || s.type === 'other') return '';
  const lab = s.label !== undefined ? parseSectionLabel(s.label) : null;
  if (s.label !== undefined && (!lab || lab.type !== s.type)) return full.length <= 12 ? full : texts.short[s.type] ?? full.slice(0, 12);
  const abbr = (localize ? texts.short[s.type] : undefined) ?? s.id.replace(/\d+(?:_\d+)?$/, '');
  const num = /(\d+)$/.exec(full)?.[1];
  return num ? `${abbr}${num}` : abbr;
}

/**
 * The label shown for a section. Labels that only name type and number ("Verse 2") are
 * shown in the reader's language ("Strophe 2"); custom labels are shown as written.
 */
export function sectionLabel(s: Section, texts: RenderTexts, localize = true): string {
  if (s.label !== undefined) {
    const lab = parseSectionLabel(s.label);
    if (!localize || !lab || lab.type !== s.type) return s.label;
    const name = texts.types[s.type];
    return lab.number !== undefined ? `${name} ${lab.number}` : name;
  }
  const name = texts.types[s.type];
  const num = /\d+$/.exec(s.id.replace(/_\d+$/, ''))?.[0];
  if (!name) return '';
  return num && s.type !== 'other' ? `${name} ${num}` : name;
}
