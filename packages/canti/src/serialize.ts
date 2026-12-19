import { CANTI_META, META_DIRECTIVES } from './parse.ts';
import { parseSectionLabel } from './sections.ts';
import type { FlowItem, Line, Section, SectionType, Segment, Song } from './types.ts';

export interface SerializeOptions {
  /** "canti" (default) keeps all extensions; "chordpro" writes plain ChordPro 6. */
  target?: 'canti' | 'chordpro';
  /** Write the `{canti: 1}` marker (default true for the canti target). */
  marker?: boolean;
}

const META_ORDER = [
  'title',
  'sorttitle',
  'subtitle',
  'version',
  'artist',
  'composer',
  'lyricist',
  'author',
  'translator',
  'arranger',
  'copyright',
  'album',
  'year',
  'key',
  'time',
  'tempo',
  'duration',
  'capo',
  'ccli',
  'ccli_license',
];

/** Section environments that ChordPro 6 knows by name. */
const CHORDPRO_ENVS: ReadonlySet<SectionType> = new Set(['verse', 'chorus', 'bridge', 'tab', 'grid', 'abc', 'ly', 'svg', 'textblock']);

const ENGLISH_LABELS: Record<SectionType, string> = {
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
  other: 'Section',
  tab: 'Tab',
  grid: 'Grid',
  abc: 'ABC',
  ly: 'LilyPond',
  svg: 'SVG',
  textblock: 'Text',
};

function metaRank(name: string): number {
  const i = META_ORDER.indexOf(name);
  return i < 0 ? META_ORDER.length : i;
}

export function escapeLyrics(text: string): string {
  return text.replace(/[\[\]\\]/g, (c) => '\\' + c);
}

export function serializeSegments(segments: Segment[], target: 'canti' | 'chordpro' = 'canti'): string {
  let out = '';
  for (const s of segments) {
    if (s.chord !== undefined) {
      const beats = s.beats !== undefined && target === 'canti' ? `:${s.beats}` : '';
      out += `[${s.annotation ? '*' : ''}${s.chord}${beats}]`;
    }
    out += escapeLyrics(s.text);
  }
  return out;
}

function sel(selector: string | undefined): string {
  return selector ? `-${selector}` : '';
}

export function serializeLine(l: Line, target: 'canti' | 'chordpro' = 'canti'): string {
  const cp = target === 'chordpro';
  switch (l.kind) {
    case 'lyrics':
      return serializeSegments(l.segments, target);
    case 'comment': {
      const name = l.style === 'normal' ? 'comment' : l.style === 'italic' ? 'comment_italic' : l.style === 'box' ? 'comment_box' : 'highlight';
      // ChordPro knows comments of one line only: one comment per line there.
      if (cp && l.text.includes('\n')) return l.text.split('\n').map((t) => `{${name}${sel(l.selector)}: ${t}}`).join('\n');
      return `{${name}${sel(l.selector)}: ${l.text}}`;
    }
    case 'cue':
      return cp ? `{comment_italic${sel(l.selector)}: ${l.text}}` : `{cue${sel(l.selector)}: ${l.text}}`;
    case 'voice':
      return cp ? `{x_voice: ${l.voice}}` : l.voice ? `{voice: ${l.voice}}` : '{voice}';
    case 'dynamics':
      // Other programs show it as an italic comment ("p < ff Band baut auf").
      return cp ? `{comment_italic: ${l.raw}}` : `{dynamics: ${l.raw}}`;
    case 'empty':
      return '';
    case 'raw':
      return l.text;
    case 'slide':
      return cp ? '{x_slide_break}' : '{slide_break}';
    case 'break':
      return l.which === 'column' ? '{column_break}' : l.which === 'page' ? '{new_page}' : '{new_physical_page}';
    case 'remark':
      return `#${l.text}`;
    case 'directive':
      return `{${l.name}${sel(l.selector)}${l.value !== undefined ? `: ${l.value}` : ''}}`;
  }
}

function quoteAttr(v: string): string {
  return /^[^\s"']+$/.test(v) ? v : `"${v.replace(/"/g, "'")}"`;
}

/** True when the label just names the type and number ("Verse 2" for verse 2). */
export function isDefaultLabel(s: Section): boolean {
  if (s.label === undefined) return true;
  const lab = parseSectionLabel(s.label);
  return lab !== null && lab.type === s.type;
}

export function serializeFlowItems(items: FlowItem[]): string {
  return items.map((i) => (i.repeat > 1 ? `${i.token}*${i.repeat}` : i.token)).join(' ');
}

export function serializeSection(s: Section, target: 'canti' | 'chordpro' = 'canti'): string[] {
  const cp = target === 'chordpro';
  const out: string[] = [];
  if (s.ref !== undefined) {
    out.push(s.label ? `{chorus: ${s.label}}` : '{chorus}');
    return out;
  }
  const body = s.lines.map((l) => serializeLine(l, target));
  // Unlabelled paragraphs stay paragraphs.
  if (!s.env && s.label === undefined && s.type === 'other' && !s.lang) return body;
  // A labelled block of unknown type keeps its comment label.
  if (!s.env && s.type === 'other' && !s.lang) return [`{comment: ${s.label}}`, ...body];

  let env: string;
  let label = s.label;
  if (s.type === 'other') env = s.envName ?? 'verse';
  else if (cp && !CHORDPRO_ENVS.has(s.type)) {
    env = 'verse';
    label ??= ENGLISH_LABELS[s.type] + (s.number !== undefined ? ` ${s.number}` : '');
  } else env = s.type;
  const suffix = sel(s.lang ?? s.selector);

  const attrs: Array<[string, string]> = [];
  if (!cp) {
    if (s.attrs.id) attrs.push(['id', s.attrs.id]);
    for (const [k, v] of Object.entries(s.attrs)) if (k !== 'id') attrs.push([k, v]);
  }
  let open: string;
  if (attrs.length) {
    const all = label !== undefined ? [['label', label] as [string, string], ...attrs] : attrs;
    open = `{start_of_${env}${suffix} ${all.map(([k, v]) => `${k}=${quoteAttr(v)}`).join(' ')}}`;
  } else if (label !== undefined) {
    open = `{start_of_${env}${suffix}: ${label}}`;
  } else {
    open = `{start_of_${env}${suffix}}`;
  }
  out.push(open, ...body, `{end_of_${env}${suffix}}`);
  return out;
}

export function serialize(song: Song, opts: SerializeOptions = {}): string {
  const target = opts.target ?? 'canti';
  const cp = target === 'chordpro';
  const out: string[] = [];
  if (!cp && opts.marker !== false) out.push(`{canti: ${song.formatVersion ?? 1}}`);

  const meta = [...song.meta].sort((a, b) => metaRank(a.name) - metaRank(b.name));
  for (const m of meta) {
    if (m.via === 'directive' && META_DIRECTIVES.has(m.name) && !(cp && CANTI_META.has(m.name))) out.push(`{${m.name}${sel(m.selector)}: ${m.value}}`);
    else out.push(`{meta${sel(m.selector)}: ${m.name} ${m.value}}`);
  }
  for (const l of song.head) out.push(serializeLine(l, target));

  const blocks: string[][] = [];
  if (song.flows.length) {
    blocks.push(
      song.flows.map((f) => {
        const name = cp ? 'x_flow' : 'flow';
        return `{${name}${sel(f.name || undefined)}: ${f.items.length ? serializeFlowItems(f.items) : f.raw}}`;
      }),
    );
  }
  for (const s of song.sections) blocks.push(serializeSection(s, target));

  const parts: string[] = [];
  if (out.length) parts.push(out.join('\n'));
  for (const b of blocks) parts.push(b.join('\n'));
  return parts.join('\n\n') + '\n';
}
