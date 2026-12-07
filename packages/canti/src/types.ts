/** Natural note letters in scale order. */
export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

/** A spelled note: letter plus accidental (-2 = double flat … +2 = double sharp). */
export interface Note {
  letter: Letter;
  acc: number;
}

export interface Chord {
  root: Note;
  /** Everything between root and bass, e.g. "m7", "sus4", "maj7", "6/9". */
  quality: string;
  bass?: Note;
  /** Written in parentheses, e.g. "(G)". */
  optional: boolean;
}

export interface Segment {
  /** Raw chord text without brackets and beat suffix. Undefined when the segment has no chord. */
  chord?: string;
  /** Parsed chord; null when the chord could not be understood, undefined for annotations and markers. */
  parsed?: Chord | null;
  /** `[*text]` – an annotation shown in the chord row but never transposed. */
  annotation?: boolean;
  /** Canti extension `[G:4]` – number of beats the chord lasts. */
  beats?: number;
  text: string;
}

export type CommentStyle = 'normal' | 'italic' | 'box' | 'highlight';

/** Dynamic markings from very soft to very loud. */
export const DYNAMIC_LEVELS = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'] as const;
export type DynamicLevel = (typeof DYNAMIC_LEVELS)[number];

/**
 * Canti `{dynamics: p < ff Band baut auf}`: a strength, optionally getting louder (`<`, cresc.) or
 * softer (`>`, dim.) towards a second one, and a note in words.
 */
export interface Dynamics {
  from?: DynamicLevel;
  change?: 'cresc' | 'decresc';
  to?: DynamicLevel;
  text: string;
}

export type Line =
  | { kind: 'lyrics'; segments: Segment[]; src: number }
  | { kind: 'comment'; style: CommentStyle; text: string; selector?: string; src: number }
  | { kind: 'cue'; text: string; selector?: string; src: number }
  | { kind: 'voice'; voice: string; src: number }
  | ({ kind: 'dynamics'; raw: string; src: number } & Dynamics)
  | { kind: 'empty'; src: number }
  | { kind: 'raw'; text: string; src: number }
  | { kind: 'slide'; src: number }
  | { kind: 'break'; which: 'column' | 'page' | 'physical_page'; src: number }
  | { kind: 'remark'; text: string; src: number }
  | { kind: 'directive'; name: string; selector?: string; value?: string; src: number };

export type SectionType =
  | 'intro'
  | 'verse'
  | 'prechorus'
  | 'chorus'
  | 'bridge'
  | 'interlude'
  | 'instrumental'
  | 'outro'
  | 'tag'
  | 'vamp'
  | 'other'
  | 'tab'
  | 'grid'
  | 'abc'
  | 'ly'
  | 'svg'
  | 'textblock';

export interface Section {
  /** Stable anchor, e.g. "V1", "C", "B". Explicit via `id=` or derived from type and number. */
  id: string;
  type: SectionType;
  /** True when written as `{start_of_…}` … `{end_of_…}` in the source. */
  env: boolean;
  /** Environment name as written (without start_of_), only kept when it differs from the type. */
  envName?: string;
  /** Explicit label from the source. Undefined means "use the localized default". */
  label?: string;
  /** Number taken from the label ("Verse 2") – used for the id and the default label. */
  number?: number;
  /** Language of a translation variant (`{start_of_verse-de}`). */
  lang?: string;
  /** Non-language selector (instrument or user), kept for round trips. */
  selector?: string;
  /** Further attributes such as energy=, at=. */
  attrs: Record<string, string>;
  lines: Line[];
  /** For `{chorus}` recalls: id of the recalled section. */
  ref?: string;
  src: number;
}

export interface FlowItem {
  token: string;
  repeat: number;
  /** Resolved section id, undefined when the token matches no section. */
  id?: string;
}

export interface Flow {
  /** Empty string for the default flow. */
  name: string;
  items: FlowItem[];
  raw: string;
  src: number;
}

export interface MetaEntry {
  name: string;
  value: string;
  /** "directive" = `{title: …}`, "meta" = `{meta: title …}`. */
  via: 'directive' | 'meta';
  selector?: string;
  src: number;
}

export type Severity = 'error' | 'warning' | 'info';

export interface Diagnostic {
  severity: Severity;
  /** Stable code for translation, e.g. "unknown-chord". */
  code: string;
  /** English fallback text. */
  message: string;
  /** 1-based source line, 0 when not tied to a line. */
  line: number;
  params?: Record<string, string | number>;
}

export type Dialect = 'canti' | 'chordpro' | 'songselect' | 'plain';

export interface Song {
  /** Value of `{canti: N}` (formerly `{cantio: N}`) if present. */
  formatVersion?: number;
  dialect: Dialect;
  meta: MetaEntry[];
  /** Song-level directives kept for round trips (define, textsize, x_…, unknown). */
  head: Line[];
  sections: Section[];
  flows: Flow[];
  diagnostics: Diagnostic[];
}
