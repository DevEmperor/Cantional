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
  instruments: Record<string, string>;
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
  short: {},
  key: 'Key',
  capo: 'Capo',
  shapes: 'shapes',
  tempo: 'BPM',
  repeat: '×',
  again: 'again',
  beats: '{n} beats',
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
  short: {},
  key: 'Tonart',
  capo: 'Capo',
  shapes: 'Griffe',
  tempo: 'BPM',
  repeat: '×',
  again: 'Wdh.',
  beats: '{n} Schläge',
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
};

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
