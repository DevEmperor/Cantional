import { isMarker, parseChord } from './chord.ts';
import { ALWAYS_NUMBERED, ID_PREFIX, RAW_TYPES, parseSectionLabel, typeFromEnv } from './sections.ts';
import { DYNAMIC_LEVELS } from './types.ts';
import type {
  CommentStyle,
  Diagnostic,
  DynamicLevel,
  Dynamics,
  Flow,
  FlowItem,
  Line,
  Section,
  SectionType,
  Segment,
  Severity,
  Song,
} from './types.ts';

export interface ParseOptions {
  /** Read chord roots in German notation (H = B, B = Bb). Also enabled by `{meta: notation german}`. */
  german?: boolean;
}

const ALIASES: Record<string, string> = {
  t: 'title',
  st: 'subtitle',
  c: 'comment',
  ci: 'comment_italic',
  cb: 'comment_box',
  soc: 'start_of_chorus',
  eoc: 'end_of_chorus',
  sov: 'start_of_verse',
  eov: 'end_of_verse',
  sob: 'start_of_bridge',
  eob: 'end_of_bridge',
  sot: 'start_of_tab',
  eot: 'end_of_tab',
  sog: 'start_of_grid',
  eog: 'end_of_grid',
  np: 'new_page',
  npp: 'new_physical_page',
  colb: 'column_break',
  col: 'columns',
  ns: 'new_song',
  g: 'grid',
  ng: 'no_grid',
  tf: 'textfont',
  ts: 'textsize',
  cf: 'chordfont',
  cs: 'chordsize',
  textcolor: 'textcolour',
  chordcolor: 'chordcolour',
  sb: 'slide_break',
};

/** Directives that carry song metadata. */
export const META_DIRECTIVES: ReadonlySet<string> = new Set([
  'title',
  'sorttitle',
  'subtitle',
  'artist',
  'composer',
  'lyricist',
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
  // Canti: the name of one version of a song ({version: Akustisch}), beside the title, which stays the same.
  'version',
]);

/** Metadata directives of Canti that ChordPro does not know: written as `{meta: name value}` there. */
export const CANTI_META: ReadonlySet<string> = new Set(['version']);

const COMMENT_STYLES: Record<string, CommentStyle> = {
  comment: 'normal',
  comment_italic: 'italic',
  comment_box: 'box',
  highlight: 'highlight',
};

/** The start of a comment of any style (also with a selector) whose "}" may come on a later line. */
const COMMENT_START = /^\{\s*(?:comment|comment_italic|comment_box|highlight|c|ci|cb)(?:-[\w!+-]+)?\s*[:\s]/i;

/**
 * Canti: a comment runs over several lines, up to the line that ends with its "}" (a Bible verse to read
 * out, say), and keeps its line breaks. Returns that line, or -1 when an empty line, another directive or
 * the end comes first: then the first line stays what it was without its "}", nothing is swallowed.
 */
export function commentEnd(lines: readonly string[], start: number): number {
  if (!COMMENT_START.test(lines[start].trim()) || lines[start].trim().endsWith('}')) return -1;
  for (let j = start + 1; j < lines.length; j++) {
    const t = lines[j].trim();
    if (!t || t.startsWith('{')) return -1;
    if (t.endsWith('}') && !t.endsWith('\\}')) return j;
  }
  return -1;
}

const BREAKS: Record<string, 'column' | 'page' | 'physical_page'> = {
  column_break: 'column',
  new_page: 'page',
  new_physical_page: 'physical_page',
};

/** `{canti: 1}` marks a Canti file; `{cantio: 1}` is the same marker from before the format was renamed. */
export function isFormatMarker(name: string): boolean {
  return name === 'canti' || name === 'cantio';
}

const OTHER_KNOWN = new Set([
  'meta',
  'canti',
  'cantio',
  'chorus',
  'flow',
  'cue',
  'voice',
  'dynamics',
  'dynamic',
  'dyn',
  'slide_break',
  'define',
  'chord',
  'columns',
  'new_song',
  'grid',
  'no_grid',
  'transpose',
  'image',
  'diagrams',
  'pagetype',
  'titles',
  'textfont',
  'textsize',
  'textcolour',
  'chordfont',
  'chordsize',
  'chordcolour',
  'tabfont',
  'tabsize',
  'tabcolour',
]);

const INSTRUMENTS = new Set([
  'guitar',
  'ukulele',
  'uke',
  'keyboard',
  'keys',
  'piano',
  'bass',
  'drums',
  'mandolin',
  'banjo',
  'vocals',
  'voice',
  'strings',
  'brass',
  'sax',
  'violin',
  'cello',
  'flute',
  'organ',
  'synth',
  'band',
  'lead',
  'all',
]);

function isKnownExact(name: string): boolean {
  if (META_DIRECTIVES.has(name) || name in COMMENT_STYLES || name in BREAKS || OTHER_KNOWN.has(name)) return true;
  const m = /^(?:start|end)_of_(.+)$/.exec(name);
  return m !== null && typeFromEnv(m[1]) !== 'other';
}

export function isLanguageSelector(sel: string): boolean {
  const s = sel.toLowerCase();
  return !INSTRUMENTS.has(s) && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(s);
}

interface RawDirective {
  name: string;
  selector?: string;
  value?: string;
}

// A selector may name several instruments joined by "+": {cue-drums+bass: …}.
const DIRECTIVE_RE = /^\{\s*([A-Za-z_][\w!+-]*)\s*(?::\s*([\s\S]*?)|\s+([\s\S]*?))?\s*\}$/;

export function parseDirective(trimmed: string): RawDirective | null {
  const m = DIRECTIVE_RE.exec(trimmed);
  if (!m) return null;
  const written = m[1];
  let name = written.toLowerCase();
  const value = m[2] ?? m[3];
  let selector: string | undefined;
  name = ALIASES[name] ?? name;
  if (!name.startsWith('x_') && !isKnownExact(name)) {
    const i = name.lastIndexOf('-');
    if (i > 0 && i < name.length - 1) {
      const base = ALIASES[name.slice(0, i)] ?? name.slice(0, i);
      if (isKnownExact(base) || /^(?:start|end)_of_/.test(base)) {
        name = base;
        selector = written.slice(i + 1);
      }
    }
  }
  return { name, selector, value };
}

const ATTR_RE = /([A-Za-z_][\w-]*)=(?:"([^"]*)"|'([^']*)'|([^\s"']+))/g;

/** Parse `key="value" key2=value2`. Returns null unless the whole string consists of attributes. */
export function parseAttrs(value: string): Record<string, string> | null {
  const attrs: Record<string, string> = {};
  let rest = value;
  let found = false;
  for (const m of value.matchAll(ATTR_RE)) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
    rest = rest.replace(m[0], '');
    found = true;
  }
  return found && rest.trim() === '' ? attrs : null;
}

function parseEnvArgs(value: string | undefined): { label?: string; attrs: Record<string, string> } {
  if (value === undefined || value.trim() === '') return { attrs: {} };
  const attrs = parseAttrs(value);
  if (attrs) {
    const label = attrs.label;
    delete attrs.label;
    return { label, attrs };
  }
  return { label: value.trim(), attrs: {} };
}

const CRESC = /^(?:<|cresc\.?|crescendo)$/i;
const DECRESC = /^(?:>|decresc\.?|decrescendo|dim\.?|diminuendo)$/i;

/**
 * Reads `{dynamics: …}`: "mf", "p < ff", "f > p", "< Steigern", "mf nur Klavier", "cresc. bis zum Refrain".
 * Words that are no marking become the note.
 */
export function parseDynamics(value: string): Dynamics {
  const tokens = value.replace(/([<>])/g, ' $1 ').trim().split(/\s+/).filter(Boolean);
  const out: Dynamics = { text: '' };
  const isLevel = (t: string | undefined): t is DynamicLevel => !!t && (DYNAMIC_LEVELS as readonly string[]).includes(t);
  let i = 0;
  if (isLevel(tokens[i])) out.from = tokens[i++] as DynamicLevel;
  if (tokens[i] !== undefined && (CRESC.test(tokens[i]) || DECRESC.test(tokens[i]))) {
    out.change = CRESC.test(tokens[i++]) ? 'cresc' : 'decresc';
    if (isLevel(tokens[i])) out.to = tokens[i++] as DynamicLevel;
  }
  out.text = tokens.slice(i).join(' ');
  return out;
}

export function parseFlowItems(value: string | undefined): FlowItem[] {
  const items: FlowItem[] = [];
  for (const tok of (value ?? '').split(/[\s,;]+/).filter(Boolean)) {
    const rep = /^(?:[x×*](\d+)|(\d+)[x×]|\((\d+)x?\))$/i.exec(tok);
    if (rep) {
      if (items.length) items[items.length - 1].repeat = Number(rep[1] ?? rep[2] ?? rep[3]);
      continue;
    }
    const m = /^(.+?)(?:[*×](\d+)|\((\d+)x?\))$/.exec(tok);
    const item = m ? { token: m[1], repeat: Number(m[2] ?? m[3]) } : { token: tok, repeat: 1 };
    // A label with a number ("Verse 2", "Pre-Chorus 2") is split at the space: join it again.
    const prev = items[items.length - 1];
    if (/^\d+$/.test(item.token) && prev && prev.repeat === 1 && /^\p{L}[\p{L}-]*$/u.test(prev.token)) {
      prev.token += ' ' + item.token;
      prev.repeat = item.repeat;
      continue;
    }
    items.push(item);
  }
  return items;
}

// English and German (CCLI-Liednummer, CCLI-Lizenznummer, "Nutzung ausschließlich im Rahmen der SongSelect®-Nutzungsbedingungen").
const FOOTER_HINT = /^(?:CCLI[-\s]+(?:Song|Songnummer|Liednummer|Licen[cs]e|Lizenz|Lizenznummer)\b|For use solely with the SongSelect|.*SongSelect®?\s*(?:Terms of Use|-?Nutzungsbedingungen))/i;

interface Footer {
  ccli?: string;
  license?: string;
  copyright?: string;
  authors: string[];
}

/** Split off the SongSelect footer (last paragraph with "CCLI Song #" …). */
function splitFooter(lines: string[], title: string | undefined): { body: string[]; footer: Footer | null; start: number } {
  let end = lines.length;
  while (end > 0 && lines[end - 1].trim() === '') end--;
  let start = end;
  while (start > 0 && lines[start - 1].trim() !== '' && !lines[start - 1].trim().startsWith('{')) start--;
  const para = lines.slice(start, end).map((l) => l.trim());
  const k = para.findIndex((l) => FOOTER_HINT.test(l));
  if (k < 0) return { body: lines, footer: null, start: -1 };
  // Lines before the first footer line are still lyrics (no blank line before the footer).
  start += k;
  const footer: Footer = { authors: [] };
  for (const l of para.slice(k)) {
    let m: RegExpExecArray | null;
    if ((m = /^CCLI[-\s]+(?:Song|Songnummer|Liednummer)\s*(?:#|Nr\.?|No\.?)?\s*:?\s*(\d+)/i.exec(l))) footer.ccli = m[1];
    else if ((m = /^CCLI[-\s]+(?:Licen[cs]e|Lizenz|Lizenznummer)\s*(?:#|Nr\.?|No\.?)?\s*:?\s*(\d+)/i.exec(l))) footer.license = m[1];
    else if (/^(?:©|\(c\)|copyright\b)/i.test(l)) footer.copyright = l.replace(/^(?:©|\(c\)|copyright)\s*/i, '').trim();
    else if (/^(?:public domain|gemeinfrei|words: public domain.*)$/i.test(l)) footer.copyright = l;
    else if (/For use solely|SongSelect|www\.ccli\.com|All rights reserved|Alle Rechte vorbehalten/i.test(l)) continue;
    else if (title && l.toLowerCase() === title.toLowerCase()) continue;
    else footer.authors.push(...l.split(/\s*\|\s*/).map((a) => a.trim()).filter(Boolean));
  }
  return { body: lines.slice(0, start), footer, start };
}

export function parse(text: string, opts: ParseOptions = {}): Song {
  const song: Song = { dialect: 'chordpro', meta: [], head: [], sections: [], flows: [], diagnostics: [] };
  const diag = (severity: Severity, code: string, message: string, line: number, params?: Diagnostic['params']) =>
    song.diagnostics.push({ severity, code, message, line, params });

  let source = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const german = opts.german ?? /\{\s*meta\s*[:\s]\s*notation\s+german\s*\}/i.test(source);
  const allLines = source.split('\n');
  const titleMatch = /\{\s*(?:title|t)\s*:\s*([^}]*)\}/i.exec(source);
  const { body: lines, footer, start: footerStart } = splitFooter(allLines, titleMatch?.[1]?.trim());

  // Written this way so TypeScript does not narrow `cur` to null (it is reassigned inside closures).
  let cur = null as Section | null;
  let rawEnd: string | null = null;
  let labelComments = 0;

  const close = () => {
    if (!cur) return;
    while (cur.lines.length && cur.lines[cur.lines.length - 1].kind === 'empty') cur.lines.pop();
    if (cur.lines.length || cur.env || cur.label !== undefined || cur.ref !== undefined) song.sections.push(cur);
    cur = null;
  };
  const open = (s: Partial<Section> & { type: SectionType; src: number }) => {
    close();
    cur = { id: '', env: false, attrs: {}, lines: [], ...s };
  };
  const pushLine = (l: Line) => {
    if (!cur) open({ type: 'other', src: l.src });
    cur!.lines.push(l);
  };
  const pushHeadOrLine = (l: Line) => {
    if (cur) cur.lines.push(l);
    else song.head.push(l);
  };

  const parseChordToken = (token: string, n: number): Omit<Segment, 'text'> => {
    if (token.startsWith('*')) return { chord: token.slice(1), annotation: true };
    let t = token;
    let beats: number | undefined;
    const bm = /^(.*\S):(\d{1,2}(?:\.\d+)?)$/.exec(t);
    if (bm) {
      t = bm[1];
      beats = Number(bm[2]);
    }
    if (isMarker(t)) return beats === undefined ? { chord: t } : { chord: t, beats };
    const parsed = parseChord(t, german);
    if (!parsed) diag('warning', 'unknown-chord', `Unknown chord "${t}"`, n, { chord: t });
    return beats === undefined ? { chord: t, parsed } : { chord: t, parsed, beats };
  };

  const parseLyrics = (line: string, n: number): Segment[] => {
    const segs: Segment[] = [];
    let pending: Omit<Segment, 'text'> | null = null;
    let text = '';
    const flush = () => {
      if (pending || text) segs.push({ ...(pending ?? {}), text });
      pending = null;
      text = '';
    };
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      if (ch === '\\' && i + 1 < line.length && '[]{}\\'.includes(line[i + 1])) {
        text += line[i + 1];
        i += 2;
        continue;
      }
      if (ch === '[') {
        const end = line.indexOf(']', i + 1);
        if (end > i + 1) {
          flush();
          pending = parseChordToken(line.slice(i + 1, end), n);
          i = end + 1;
          continue;
        }
      }
      text += ch;
      i++;
    }
    flush();
    return segs;
  };

  for (let i = 0; i < lines.length; i++) {
    const n = i + 1;
    const line = lines[i];
    let trimmed = line.trim();

    if (rawEnd) {
      const d = trimmed.startsWith('{') ? parseDirective(trimmed) : null;
      if (d && d.name === rawEnd) {
        close();
        rawEnd = null;
      } else {
        cur!.lines.push({ kind: 'raw', text: line, src: n });
      }
      continue;
    }

    if (trimmed === '') {
      if (cur && (cur as Section).env) (cur as Section).lines.push({ kind: 'empty', src: n });
      else close();
      continue;
    }

    if (trimmed.startsWith('#')) {
      pushHeadOrLine({ kind: 'remark', text: trimmed.slice(1), src: n });
      continue;
    }

    // A comment over several lines is read as one directive (see commentEnd).
    if (trimmed.startsWith('{') && !trimmed.endsWith('}') && COMMENT_START.test(trimmed)) {
      const end = commentEnd(lines, i);
      if (end > i) {
        trimmed = [trimmed, ...lines.slice(i + 1, end + 1).map((l) => l.trim())].join('\n');
        i = end;
      } else diag('warning', 'unclosed-comment', 'Comment without its closing "}"', n);
    }

    const d = trimmed.startsWith('{') && trimmed.endsWith('}') ? parseDirective(trimmed) : null;
    if (d) {
      const { name, selector, value } = d;
      if (isFormatMarker(name)) {
        song.formatVersion = Number(value) || 1;
        continue;
      }
      if (name.startsWith('start_of_')) {
        const envName = name.slice(9);
        const type = typeFromEnv(envName);
        if (cur && (cur as Section).env) {
          diag('warning', 'nested-section', 'Section started before the previous one was closed', n);
        }
        const { label, attrs } = parseEnvArgs(value);
        const lab = label ? parseSectionLabel(label) : null;
        const lang = selector && isLanguageSelector(selector) ? selector.toLowerCase() : undefined;
        open({
          type,
          env: true,
          envName: type === 'other' ? envName : undefined,
          label,
          number: lab && (lab.type === type || type === 'other') ? lab.number : undefined,
          lang,
          selector: lang ? undefined : selector,
          attrs,
          src: n,
        });
        if (RAW_TYPES.has(type)) rawEnd = 'end_of_' + envName;
        continue;
      }
      if (name.startsWith('end_of_')) {
        const c = cur as Section | null;
        if (!c || !c.env) {
          diag('warning', 'unexpected-end', `"{${name}}" without a matching start`, n);
        } else {
          const envName = name.slice(7);
          if (envName !== c.envName && typeFromEnv(envName) !== c.type) {
            diag('warning', 'mismatched-end', `"{${name}}" closes a different section`, n);
          }
        }
        close();
        continue;
      }
      if (name === 'chorus') {
        close();
        song.sections.push({
          id: '',
          type: 'chorus',
          env: false,
          label: value?.trim() || undefined,
          attrs: {},
          lines: [],
          ref: '',
          src: n,
        });
        continue;
      }
      if (name in COMMENT_STYLES) {
        const text = value ?? '';
        const c = cur as Section | null;
        const lab = selector || text.includes('\n') ? null : parseSectionLabel(text);
        if (lab && (!c || !c.env)) {
          labelComments++;
          open({ type: lab.type, number: lab.number, label: text.trim(), src: n });
          continue;
        }
        if (lab && c && c.env && c.lines.length === 0 && c.label === undefined && (lab.type === c.type || c.type === 'other')) {
          c.label = text.trim();
          c.number ??= lab.number;
          continue;
        }
        pushLine({ kind: 'comment', style: COMMENT_STYLES[name], text, selector, src: n });
        continue;
      }
      if (META_DIRECTIVES.has(name)) {
        song.meta.push({ name, value: (value ?? '').trim(), via: 'directive', selector, src: n });
        continue;
      }
      if (name === 'meta') {
        const m = /^(\S+)\s*([\s\S]*)$/.exec((value ?? '').trim());
        if (m) song.meta.push({ name: m[1].toLowerCase(), value: m[2].trim(), via: 'meta', selector, src: n });
        continue;
      }
      if (name === 'flow') {
        song.flows.push({ name: selector ?? '', raw: (value ?? '').trim(), items: parseFlowItems(value), src: n });
        continue;
      }
      if (name === 'cue') {
        pushLine({ kind: 'cue', text: (value ?? '').trim(), selector, src: n });
        continue;
      }
      if (name === 'voice') {
        pushLine({ kind: 'voice', voice: (value ?? '').trim(), src: n });
        continue;
      }
      if (name === 'dynamics' || name === 'dynamic' || name === 'dyn') {
        const raw = (value ?? '').trim();
        pushLine({ kind: 'dynamics', raw, ...parseDynamics(raw), src: n });
        continue;
      }
      if (name === 'slide_break') {
        if (cur) (cur as Section).lines.push({ kind: 'slide', src: n });
        continue;
      }
      if (name in BREAKS) {
        pushHeadOrLine({ kind: 'break', which: BREAKS[name], src: n });
        continue;
      }
      if (name === 'new_song') diag('warning', 'multiple-songs', 'Only the first song of a file is supported', n);
      pushHeadOrLine({ kind: 'directive', name, selector, value, src: n });
      continue;
    }

    // A plain label line ("Verse 1", "Chorus:") at the start of a paragraph.
    if (!line.includes('[')) {
      const lab = parseSectionLabel(trimmed);
      const c = cur as Section | null;
      if (lab && !c) {
        labelComments++;
        open({ type: lab.type, number: lab.number, label: trimmed.replace(/^\[|\]$|:$/g, '').trim(), src: n });
        continue;
      }
      if (lab && c && c.env && c.lines.length === 0 && c.label === undefined && lab.type === c.type) {
        c.label = trimmed.replace(/^\[|\]$|:$/g, '').trim();
        c.number ??= lab.number;
        continue;
      }
    }

    pushLine({ kind: 'lyrics', segments: parseLyrics(line, n), src: n });
  }

  if (rawEnd || (cur && (cur as Section).env)) diag('warning', 'unclosed-section', 'Section is not closed at the end of the file', lines.length);
  close();

  if (footer) {
    const has = (name: string) => song.meta.some((m) => m.name === name);
    const src = footerStart + 1;
    if (footer.ccli && !has('ccli')) song.meta.push({ name: 'ccli', value: footer.ccli, via: 'directive', src });
    if (footer.license && !has('ccli_license')) song.meta.push({ name: 'ccli_license', value: footer.license, via: 'directive', src });
    if (footer.copyright && !has('copyright')) song.meta.push({ name: 'copyright', value: footer.copyright, via: 'directive', src });
    if (!has('author') && !has('composer') && !has('lyricist')) {
      for (const a of footer.authors) song.meta.push({ name: 'author', value: a, via: 'meta', src });
    }
    diag('info', 'songselect-footer', 'SongSelect footer moved into metadata fields', src);
  }

  assignIds(song, diag);
  resolveFlows(song, diag);

  if (footer || (labelComments > 0 && song.meta.some((m) => m.name === 'ccli'))) song.dialect = 'songselect';
  else if (song.formatVersion !== undefined) song.dialect = 'canti';
  else song.dialect = 'chordpro';

  if (!song.meta.some((m) => m.name === 'title' && m.value)) diag('warning', 'missing-title', 'The song has no title', 0);
  if (!song.meta.some((m) => m.name === 'key' && m.value)) diag('info', 'missing-key', 'The song has no key', 0);
  return song;
}

function assignIds(song: Song, diag: (s: Severity, code: string, msg: string, line: number, p?: Diagnostic['params']) => void) {
  const groups = new Map<string, Section[]>();
  for (const s of song.sections) {
    if (s.ref !== undefined) continue;
    const key = s.lang ?? '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(s);
  }
  const order = ['', ...[...groups.keys()].filter((k) => k !== '')];
  for (const lang of order) {
    const list = groups.get(lang);
    if (!list) continue;
    const counts = new Map<SectionType, number>();
    for (const s of list) counts.set(s.type, (counts.get(s.type) ?? 0) + 1);
    const ordinal = new Map<SectionType, number>();
    const used = new Set<string>();
    for (const s of list) {
      ordinal.set(s.type, (ordinal.get(s.type) ?? 0) + 1);
      let id: string;
      if (s.attrs.id) {
        id = s.attrs.id;
      } else {
        const num = s.number ?? ordinal.get(s.type)!;
        const numbered = ALWAYS_NUMBERED.has(s.type) || (counts.get(s.type) ?? 0) > 1 || s.number !== undefined;
        id = ID_PREFIX[s.type] + (numbered ? String(num) : '');
      }
      if (used.has(id)) {
        if (s.attrs.id) diag('warning', 'duplicate-id', `Section id "${id}" is used twice`, s.src, { id });
        let k = 2;
        while (used.has(`${id}_${k}`)) k++;
        id = `${id}_${k}`;
      }
      used.add(id);
      s.id = id;
    }
    if (lang) {
      const baseIds = new Set((groups.get('') ?? []).map((s) => s.id));
      for (const s of list) {
        if (!baseIds.has(s.id)) {
          diag('info', 'translation-without-original', `Translation "${s.id}" (${lang}) has no original section`, s.src, { id: s.id, lang });
        }
      }
    }
  }
  let lastChorus: Section | null = null;
  for (const s of song.sections) {
    if (s.ref !== undefined) {
      if (lastChorus) {
        s.ref = lastChorus.id;
        s.id = lastChorus.id;
      } else {
        diag('warning', 'chorus-recall-without-chorus', '{chorus} used before any chorus', s.src);
      }
    } else if (s.type === 'chorus' && !s.lang) {
      lastChorus = s;
    }
  }
}

/** German short names in a song order: S = Strophe, R = Refrain, Z = Zwischenspiel ("S2", "R"). */
const GERMAN_SHORT: Record<string, SectionType> = { s: 'verse', r: 'chorus', z: 'interlude' };

/** Find the section a flow token refers to ("C", "V2", "Chorus", "Bridge 2", German "S2", "R"). */
export function resolveFlowToken(token: string, sections: Section[]): string | undefined {
  const base = sections.filter((s) => s.ref === undefined && !s.lang);
  const t = token.toLowerCase();
  // German short names win over the ids of unnamed parts ("S1"), which nobody writes by hand.
  const de = /^([srz])(\d+)?$/.exec(t);
  if (de) {
    const ofType = base.filter((s) => s.type === GERMAN_SHORT[de[1]]);
    const num = de[2] === undefined ? undefined : Number(de[2]);
    const hit = num === undefined ? ofType[0] : (ofType.find((s) => s.number === num) ?? (ofType.length > 1 ? ofType[num - 1] : num === 1 ? ofType[0] : undefined));
    if (hit) return hit.id;
  }
  const exact = base.find((s) => s.id.toLowerCase() === t);
  if (exact) return exact.id;
  // "C1" when the only chorus is "C"; "V" when there is exactly one verse.
  const m = /^([a-z]+)(\d+)?$/i.exec(token);
  if (m) {
    const prefix = m[1].toUpperCase();
    const num = m[2];
    const candidates = base.filter((s) => s.id.toUpperCase().replace(/\d+(?:_\d+)?$/, '') === prefix);
    if (candidates.length === 1 && (!num || num === '1')) return candidates[0].id;
  }
  const lab = parseSectionLabel(token);
  if (lab) {
    const ofType = base.filter((s) => s.type === lab.type);
    if (lab.number !== undefined) {
      const byNum = ofType.find((s) => s.number === lab.number) ?? ofType[lab.number - 1];
      if (byNum) return byNum.id;
    } else if (ofType.length >= 1) {
      return ofType[0].id;
    }
  }
  return undefined;
}

function resolveFlows(song: Song, diag: (s: Severity, code: string, msg: string, line: number, p?: Diagnostic['params']) => void) {
  for (const f of song.flows) {
    for (const item of f.items) {
      item.id = resolveFlowToken(item.token, song.sections);
      if (!item.id) diag('warning', 'unknown-flow-section', `Flow refers to unknown section "${item.token}"`, f.src, { token: item.token });
    }
  }
}

export function getFlow(song: Song, name = ''): Flow | undefined {
  return song.flows.find((f) => f.name.toLowerCase() === name.toLowerCase());
}
