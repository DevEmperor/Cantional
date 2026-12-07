import {
  expandFlow,
  getFlow,
  makeDisplay,
  metaValue,
  parseMeter,
  songInfo,
  translationsOf,
  type Display,
  type DisplayOptions,
  type DynamicLevel,
  type Dynamics,
  type Line,
  type Section,
  type Segment,
  type Song,
} from '@cantional/cantio';
import { TEXTS_EN, sectionLabel, shortLabel, type RenderTexts } from './labels.ts';

export type RenderMode = 'full' | 'lyrics' | 'chords';

export interface RenderOptions extends Omit<DisplayOptions, 'songKey'> {
  /**
   * Order of sections: null/undefined = as written, "" = the song's default flow (if any),
   * a flow name ("kurz"), or a flow text ("V1 C V2 C").
   */
  flow?: string | null;
  /** Show repeated sections in full (default) or as a short reference. */
  expandRepeats?: boolean;
  mode?: RenderMode;
  /**
   * Languages to show. [] (default) = original only; ["en"] = the English translation where
   * available; ["", "en"] = original with translation below.
   */
  languages?: string[];
  /** Which instrument cues to show: undefined = all, "none" = none, or an instrument name. */
  instrument?: string;
  /** Other directions to leave out (all are shown by default; "lyrics only" leaves out every one). */
  hide?: { dynamics?: boolean; energy?: boolean; voices?: boolean; comments?: boolean };
  texts?: RenderTexts;
  localizeLabels?: boolean;
  header?: boolean;
  map?: boolean;
  /** Section ids to highlight as just changed. */
  changed?: ReadonlySet<string>;
  /** Notes to show in the chart (personal and team notes). */
  notes?: RenderNote[];
  /** Mark every word and chord with `data-a` so annotations can stick to it. */
  anchors?: boolean;
  /** How the beat dots of a chord are grouped ([3, 3] in 6/8); by default from the song's {time}. */
  beatGroups?: number[];
}

export interface RenderNote {
  id: string;
  /** Section id; missing = the whole song (shown under the title). */
  section?: string;
  /** Line of the section (0-based, as written) the note follows; missing = above the section. */
  line?: number;
  text: string;
  color?: string;
  /** Small caption, e.g. the author of a team note. */
  by?: string;
  scope?: 'me' | 'team';
}

const NOTE_COLORS = new Set(['yellow', 'red', 'blue', 'green']);

function noteHtml(n: RenderNote, where = ''): string {
  const color = n.color && NOTE_COLORS.has(n.color) ? n.color : 'yellow';
  const text = esc(n.text.trim()).replace(/\n/g, '<br>');
  return (
    `<aside class="ct-note ct-note-${color}${n.scope === 'team' ? ' ct-note-team' : ''}" data-note="${esc(n.id)}">` +
    (where ? `<span class="ct-note-where">${esc(where)}</span>` : '') +
    `<span class="ct-note-text">${text}</span>` +
    (n.by ? `<span class="ct-note-by">${esc(n.by)}</span>` : '') +
    `</aside>`
  );
}

export interface RenderResult {
  html: string;
  display: Display;
  /** Section ids in display order (for navigation and reading position). */
  steps: string[];
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESC[c]);
}

interface Piece {
  chord?: string;
  beats?: number;
  text: string;
  /** Number of the word this piece belonged to as written (anchors stay put when syllables are joined). */
  w?: number;
  /** The word goes on after a hyphen: the hyphen (as written) fills the room up to the next syllable. */
  hy?: { text: string; spaced: boolean; w?: number };
  /** A chord between two syllables of a word, over a hyphen of its own. */
  mid?: { text: string; w?: number };
  /** The word goes on after this piece. */
  join?: boolean;
  /** A chord over no syllable between two words ("Preis [E7] und"): it stands in the middle of the gap. */
  gap?: boolean;
}

const DASH = /^[-‐–]$/;
const isSpace = (p?: Piece) => !!p && p.chord === undefined && isBlank(p.text);
const isSyllable = (p?: Piece) => !!p && !isBlank(p.text) && !DASH.test(p.text);

/**
 * Numbers the words as written: a run of pieces up to a space is one word, as the lyrics-only view counts
 * them, so annotations find their word in every view.
 */
function numberWords(pieces: Piece[]) {
  let w = 0;
  let open = false;
  for (const p of pieces) {
    if (isSpace(p)) {
      if (open) w++;
      open = false;
      p.w = -1;
      continue;
    }
    p.w = w;
    open = true;
    if (/\s$/.test(p.text)) {
      w++;
      open = false;
    }
  }
}

/**
 * Syllables written apart with a hyphen ("Kö - [A] [D]nig", "an - [D/F#]be - [G]ten", "[G]Kö-[A]nig") become
 * one word again, wherever a chord is involved. The hyphen then fills the room up to the next syllable and
 * stands in its middle, also when the chord above is wider than its syllable; a chord between the syllables
 * gets a hyphen of its own under it, as in printed songbooks. The word no longer breaks at the hyphen.
 */
function joinHyphens(pieces: Piece[]): Piece[] {
  const out = [...pieces];
  for (let i = 0; i < out.length; i++) {
    const p = out[i];
    if (!isSyllable(p)) continue;
    let j = i + 1;
    let hy: { text: string; spaced: boolean; w?: number } | null = null;
    if (isSpace(out[j]) && out[j + 1]?.chord === undefined && DASH.test(out[j + 1]?.text ?? '') && isSpace(out[j + 2])) {
      hy = { text: out[j + 1].text, spaced: true, w: out[j + 1].w };
      j += 3;
    } else if (p.chord !== undefined && /[^\s\-‐–][-‐–]$/.test(p.text)) {
      hy = { text: p.text.slice(-1), spaced: false };
    }
    if (!hy) continue;
    // Chords between the syllables, then the next syllable.
    let k = j;
    while (out[k] && out[k].chord !== undefined && isBlank(out[k].text)) k++;
    if (!isSyllable(out[k])) continue;
    // A plain "Herr - du" without any chord stays as written.
    if (p.chord === undefined && k === j && out[k].chord === undefined) continue;
    const syllable = hy.spaced ? p.text : p.text.slice(0, -1);
    if (k > j) {
      for (let m = j; m < k; m++) out[m] = { ...out[m], text: '', join: true, mid: { text: hy.text, w: m === j ? hy.w : undefined } };
      out[i] = { ...p, text: syllable, join: true };
    } else out[i] = { ...p, text: syllable, join: true, hy };
    if (hy.spaced) out.splice(i + 1, 3);
  }
  return out;
}

/**
 * How long a chord lasts (`[G:4]`), so it can be counted: the chord itself is the first beat and every
 * further beat is a dot (`[C:2]` → C •, `[C:4]` → C •••). The dots are grouped like the beats of the
 * song's time signature (`groups`, from {time}): in 4/4 a new group starts after a bar of four, in 6/8
 * after every three (`[Em:6]` → Em ••  •••), in 7/8:2+2+3 after two, two and three.
 * A number for long or uneven lengths; nothing for one beat or when the song does not say.
 */
export function beatsHtml(n: number | undefined, texts?: Pick<RenderTexts, 'beats'>, groups: number[] = [4]): string {
  if (n === undefined || !(n > 0)) return '';
  const label = esc((texts?.beats ?? '{n} beats').replace('{n}', String(n)));
  const parts = groups.filter((g) => Number.isInteger(g) && g > 0);
  if (!parts.length) parts.push(4);
  const bar = parts.reduce((s, g) => s + g, 0);
  // Up to two bars of four, or one longer bar (12/8).
  if (Number.isInteger(n) && n <= Math.max(8, bar)) {
    if (n === 1) return '';
    // Beats (counted from 0, the chord) on which a group begins.
    const starts = new Set<number>();
    for (let at = 0, k = 0; at < n; at += parts[k++ % parts.length]) starts.add(at);
    // One element per dot, so each stands apart like a chord of its own; the first of a group gets more room.
    const dots = Array.from({ length: n - 1 }, (_, i) => `<span class="ct-dot${starts.has(i + 1) ? ' ct-dot-bar' : ''}">•</span>`).join('');
    return `<span class="ct-beats" title="${label}" aria-label="${label}">${dots}</span>`;
  }
  return `<span class="ct-beats ct-beats-n" title="${label}" aria-label="${label}">${esc(String(n))}</span>`;
}

const DYN_NAMES: Record<DynamicLevel, string> = {
  ppp: 'pianississimo',
  pp: 'pianissimo',
  p: 'piano',
  mp: 'mezzopiano',
  mf: 'mezzoforte',
  f: 'forte',
  ff: 'fortissimo',
  fff: 'fortississimo',
};
/** Bars of the volume display, 1 (very soft) to 6 (very loud). */
const DYN_STEP: Record<DynamicLevel, number> = { ppp: 1, pp: 1, p: 2, mp: 3, mf: 4, f: 5, ff: 6, fff: 6 };

/** Bars rising like a volume display, from 4 to 16 units high; the first `filled` are solid. */
function meterSvg(cls: string, filled: number, total: number): string {
  const step = 12 / (total - 1);
  const bars = Array.from({ length: total }, (_, i) => {
    const h = 4 + i * step;
    return `<rect x="${(i * 4.2).toFixed(1)}" y="${(16 - h).toFixed(1)}" width="2.8" height="${h.toFixed(1)}" rx="0.9"${i < filled ? '' : ' class="off"'}/>`;
  }).join('');
  return `<svg class="${cls}" viewBox="0 0 ${(total * 4.2 - 1.4).toFixed(1)} 16" aria-hidden="true">${bars}</svg>`;
}

function dynMeter(level: DynamicLevel): string {
  return meterSvg('ct-dyn-meter', DYN_STEP[level], 6);
}

/** energy=1…5 at a section start, as five small bars after the section name. */
function energyHtml(value: string | undefined, texts: RenderTexts): string {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 5) return '';
  const label = esc((texts.energy ?? 'Energy {n} of 5').replace('{n}', String(n)));
  return `<span class="ct-energy" role="img" aria-label="${label}" title="${label}">${meterSvg('ct-energy-meter', n, 5)}</span>`;
}

/** The hairpin of sheet music: opening for louder, closing for softer. */
function dynHairpin(change: 'cresc' | 'decresc'): string {
  const d = change === 'cresc' ? 'M2 7L38 1.6M2 7L38 12.4' : 'M2 1.6L38 7M2 12.4L38 7';
  return `<svg class="ct-dyn-hairpin" viewBox="0 0 40 14" aria-hidden="true"><path d="${d}"/></svg>`;
}

/** `{dynamics: p < ff Band baut auf}` → p ◁ ff "Band baut auf"; a single strength with its volume bars. */
function dynamicsHtml(l: Dynamics & { raw: string }, anchor: string): string {
  const mark = (lv: DynamicLevel) => `<span class="ct-dyn-mark" title="${DYN_NAMES[lv]}">${lv}</span>`;
  const parts: string[] = [];
  if (l.from) parts.push(mark(l.from));
  if (l.from && !l.change) parts.push(dynMeter(l.from));
  if (l.change) parts.push(dynHairpin(l.change));
  if (l.to) parts.push(mark(l.to));
  if (l.text) parts.push(`<span class="ct-dyn-text">${esc(l.text)}</span>`);
  if (!parts.length) return '';
  const words = [l.from && DYN_NAMES[l.from], l.change && (l.change === 'cresc' ? 'crescendo' : 'decrescendo'), l.to && DYN_NAMES[l.to], l.text].filter(Boolean).join(', ');
  return `<div class="ct-dyn"${anchor} aria-label="${esc(words)}">${parts.join('')}</div>`;
}

function isBlank(t: string): boolean {
  return t.trim() === '';
}

/**
 * Anchors: every word and chord gets `data-a="<section>~<occurrence>~<line>~<word>"`, so
 * annotations stick to it whatever the style, size or column layout.
 */
const anchorAttr = (a: string | undefined, i: number | string) => (a === undefined ? '' : ` data-a="${esc(`${a}~${i}`)}"`);
// The end of a section name ("Verse 1" or "Strophe 1", depending on the reader's language): marks placed
// beside the name are anchored here, so they keep their distance to it in every language.
const labelEnd = (a: string | undefined) => (a === undefined ? '' : `<span class="ct-label-end"${anchorAttr(a, 'Le')}></span>`);

function wrapWords(text: string, a: string | undefined): string {
  if (a === undefined) return esc(text);
  let i = 0;
  return text
    .split(/(\s+)/)
    .map((p) => (p === '' || isBlank(p) ? esc(p) : `<span${anchorAttr(a, i++)}>${esc(p)}</span>`))
    .join('');
}

/** Render one lyrics line with chords above the words. */
function renderLyrics(segments: Segment[], d: Display, mode: RenderMode, a?: string, texts?: RenderTexts, groups?: number[]): string {
  const hasChords = segments.some((s) => s.chord !== undefined);
  if (mode === 'lyrics' || !hasChords) {
    const text = segments.map((s) => s.text).join('');
    if (isBlank(text)) return '';
    return `<div class="ct-line">${wrapWords(text, a)}</div>`;
  }
  const chordOnly = segments.every((s) => isBlank(s.text));
  if (mode === 'chords' || chordOnly) {
    const chords = segments.filter((s) => s.chord !== undefined).map((s, i) => `<span class="ct-ch"${anchorAttr(a, i)}>${esc(d.chord(s))}${beatsHtml(s.beats, texts, groups)}</span>`);
    return `<div class="ct-line ct-chordline">${chords.join('')}</div>`;
  }
  // Split segment texts into pieces at whitespace; only the first piece carries the chord.
  const pieces: Piece[] = [];
  for (const s of segments) {
    const chord = s.chord !== undefined ? d.chord(s) : undefined;
    if (s.text === '') {
      pieces.push({ chord, beats: s.beats, text: '' });
      continue;
    }
    const parts = s.text.split(/(\s+)/).filter((p) => p !== '');
    parts.forEach((p, i) => pieces.push(i === 0 ? { chord, beats: s.beats, text: p } : { text: p }));
  }
  numberWords(pieces);
  const joined = joinHyphens(pieces);
  // Chords over no syllable with words on both sides stand in the gap between them, centred; those at the
  // start of a line (an intro of chords before the words) keep their place at the left.
  const firstText = joined.findIndex((p) => !isBlank(p.text));
  let lastText = -1;
  joined.forEach((p, i) => {
    if (!isBlank(p.text)) lastText = i;
  });
  joined.forEach((p, i) => {
    if (p.chord !== undefined && !p.mid && isBlank(p.text) && i > firstText && i < lastText && firstText >= 0) p.gap = true;
  });

  /** A hyphen that fills the room it gets and stands in its middle (anchored where it was a word of its own). */
  const dash = (h: { text: string; spaced?: boolean; w?: number }) =>
    `<span class="ct-hy${h.spaced !== false ? ' ct-hy-sp' : ''}"${h.w !== undefined && h.w >= 0 ? anchorAttr(a, h.w) : ''}>${esc(h.text)}</span>`;
  const pieceHtml = (p: Piece): string => {
    if (p.chord === undefined) return esc(p.text) + (p.hy ? dash(p.hy) : '');
    const beats = beatsHtml(p.beats, texts, groups);
    const ch = `<span class="ct-ch">${esc(p.chord) || '&nbsp;'}${beats}</span>`;
    // A chord with beats keeps a beat's room before the next chord, so its last dot does not touch it.
    const b = beats ? ' ct-beat' : '';
    if (p.mid) return `<span class="ct-c ct-mid${b}">${ch}<span class="ct-syl">${dash(p.mid)}</span></span>`;
    if (p.hy) return `<span class="ct-c ct-join${b}">${ch}<span class="ct-syl">${esc(p.text)}${dash(p.hy)}</span></span>`;
    // A chord over no syllable ("[G:4] [C:4] For…") is spaced like one of a chord line.
    return `<span class="ct-c${isBlank(p.text) ? ' ct-bare' : ''}${p.gap ? ' ct-gap' : ''}${b}">${ch}${esc(p.text) || '&#8203;'}</span>`;
  };

  // Group pieces that belong to one word, so a word with a chord inside never breaks.
  let html = '';
  let word: Piece[] = [];
  const flush = () => {
    if (!word.length) return;
    const grouped = word.length > 1 && word.some((p) => p.chord !== undefined);
    const first = word[0].w ?? 0;
    if (a === undefined || word.every((p) => p.w === first)) {
      const inner = word.map(pieceHtml).join('');
      html += a === undefined ? (grouped ? `<span class="ct-w">${inner}</span>` : inner) : `<span${grouped ? ' class="ct-w"' : ''}${anchorAttr(a, first)}>${inner}</span>`;
    } else {
      // Syllables joined across a hyphen keep the anchors of the words they were written as.
      let inner = '';
      for (let i = 0; i < word.length; ) {
        let j = i;
        while (j < word.length && word[j].w === word[i].w) j++;
        inner += `<span${anchorAttr(a, word[i].w ?? 0)}>${word.slice(i, j).map(pieceHtml).join('')}</span>`;
        i = j;
      }
      html += `<span class="ct-w">${inner}</span>`;
    }
    word = [];
  };
  for (const p of joined) {
    if (isSpace(p)) {
      flush();
      html += esc(p.text);
    } else {
      word.push(p);
      if (!p.join && /\s$/.test(p.text)) flush();
    }
  }
  flush();
  return `<div class="ct-line ct-has-chords">${html}</div>`;
}

/** The instruments a selector names, as written: `drums+bass` → drums, bass. */
function selectorParts(selector: string): string[] {
  return selector.split('+').map((s) => s.trim()).filter(Boolean);
}

/** Names that mean the same part as an instrument of the Display choice. */
const SAME_PART: Record<string, string> = { keyboard: 'keys', piano: 'keys' };

/**
 * Whether a cue or comment written for some instruments is shown to someone who chose `inst` under
 * Display: when it names their instrument among others, or the whole band.
 */
function forInstrument(selector: string | undefined, inst: string | undefined): boolean {
  if (!selector || !inst) return true;
  if (inst === 'none') return false;
  return selectorParts(selector).some((s) => {
    const k = s.toLowerCase();
    return k === 'band' || (SAME_PART[k] ?? k) === inst;
  });
}

/** "Schlagzeug", "Schlagzeug und Bass", "Schlagzeug, Bass und Gitarre". */
function instrumentNames(selector: string, texts: RenderTexts): string {
  const names = [...new Set(selectorParts(selector).map((s) => texts.instruments[s.toLowerCase()] ?? s))];
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${texts.and ?? 'and'} ${names[names.length - 1]}`;
}

function renderLine(l: Line, d: Display, opts: RenderOptions, texts: RenderTexts, a?: string): string {
  const mode = opts.mode ?? 'full';
  // "Lyrics only" is the words alone: no cues for instruments, comments, voices or dynamics.
  if (mode === 'lyrics' && (l.kind === 'comment' || l.kind === 'cue' || l.kind === 'voice' || l.kind === 'dynamics')) return '';
  // Directions the reader chose not to see.
  const hide = opts.hide ?? {};
  if ((l.kind === 'comment' && hide.comments) || (l.kind === 'voice' && hide.voices) || (l.kind === 'dynamics' && hide.dynamics)) return '';
  switch (l.kind) {
    case 'lyrics':
      return renderLyrics(l.segments, d, mode, a, texts, opts.beatGroups);
    case 'comment': {
      if (!forInstrument(l.selector, opts.instrument)) return '';
      return `<div class="ct-comment ct-comment-${l.style}"${anchorAttr(a, 0)}>${esc(l.text)}</div>`;
    }
    case 'cue': {
      if (opts.instrument === 'none' || !forInstrument(l.selector, opts.instrument)) return '';
      const name = l.selector ? instrumentNames(l.selector, texts) : '';
      return `<div class="ct-cue"${l.selector ? ` data-inst="${esc(l.selector)}"` : ''}${anchorAttr(a, 0)}>${name ? `<span class="ct-cue-inst">${esc(name)}</span> ` : ''}${esc(l.text)}</div>`;
    }
    case 'voice':
      return l.voice ? `<div class="ct-voice">${esc(l.voice)}</div>` : '';
    case 'dynamics':
      return dynamicsHtml(l, anchorAttr(a, 0));
    case 'empty':
      return '<div class="ct-gap"></div>';
    case 'raw':
      return '';
    case 'slide':
      return '<hr class="ct-slide">';
    default:
      return '';
  }
}

/**
 * Lines of a section. With `lineNotes` (original language only) every line gets its index
 * (`data-l`, for attaching notes) and the notes follow their line.
 */
/** Sections kept as written: tabs, grids, music notation and plain text blocks. */
const RAW_TYPES = new Set(['tab', 'grid', 'abc', 'ly', 'svg', 'textblock']);

/** Whether a section has words in it; "lyrics only" leaves out the others (intro, interlude, tabs …). */
function hasWords(s: Section): boolean {
  if (s.type === 'textblock') return s.lines.some((l) => l.kind === 'raw' && !isBlank(l.text));
  if (RAW_TYPES.has(s.type)) return false;
  return s.lines.some((l) => l.kind === 'lyrics' && l.segments.some((g) => !isBlank(g.text)));
}

function renderLines(s: Section, d: Display, opts: RenderOptions, texts: RenderTexts, lineNotes?: Map<number, RenderNote[]>, base?: string): string {
  if (RAW_TYPES.has(s.type)) {
    const raw = s.lines.map((l) => (l.kind === 'raw' ? l.text : '')).join('\n');
    const notes = lineNotes ? [...lineNotes.values()].flat().map((n) => noteHtml(n)).join('') : '';
    return `<pre class="ct-raw"${anchorAttr(base, 'raw')}>${esc(raw)}</pre>${notes}`;
  }
  let html = '';
  s.lines.forEach((l, i) => {
    const line = renderLine(l, d, opts, texts, base === undefined ? undefined : `${base}~${i}`);
    html += lineNotes ? line.replace(/^<(div|hr)/, `<$1 data-l="${i}"`) : line;
    const after = lineNotes?.get(i);
    if (after) html += after.map((n) => noteHtml(n)).join('');
  });
  // Notes after a line that no longer exists go to the end of the section.
  if (lineNotes) for (const [i, ns] of lineNotes) if (i >= s.lines.length) html += ns.map((n) => noteHtml(n)).join('');
  return html;
}

export function renderSong(song: Song, opts: RenderOptions = {}): RenderResult {
  const texts = opts.texts ?? TEXTS_EN;
  const info = songInfo(song);
  const german = song.meta.some((m) => m.name === 'notation' && m.value.toLowerCase() === 'german');
  const d = makeDisplay({ ...opts, songKey: info.key, german });
  opts = { ...opts, beatGroups: opts.beatGroups ?? parseMeter(info.time).groups };

  let flowSpec: Parameters<typeof expandFlow>[1] = null;
  if (opts.flow === '') flowSpec = getFlow(song, '') ?? null;
  else if (typeof opts.flow === 'string') flowSpec = getFlow(song, opts.flow) ?? opts.flow;
  let steps = expandFlow(song, flowSpec);
  if (!steps.length) steps = expandFlow(song, null);

  const langs = opts.languages ?? [];
  const expand = opts.expandRepeats ?? true;
  const lyricsOnly = opts.mode === 'lyrics';
  // In "lyrics only" a part without words is no part of the song at all, also not on the map.
  const visible = (s: Section) => !lyricsOnly || hasWords(s);
  const parts: string[] = [];

  if (opts.header !== false) {
    const meta: string[] = [];
    const sounding = d.key(d.soundingKey);
    if (sounding) meta.push(`<span class="ct-m-key">${esc(texts.key)} ${esc(sounding)}</span>`);
    if (d.capo) {
      const shape = d.key(d.shapeKey);
      meta.push(`<span class="ct-m-capo">${esc(texts.capo)} ${d.capo}${shape ? ` (${esc(texts.shapes)} ${esc(shape)})` : ''}</span>`);
    }
    if (info.tempo) meta.push(`<span class="ct-m-tempo">${info.tempo} ${esc(texts.tempo)}</span>`);
    if (info.time) meta.push(`<span class="ct-m-time">${esc(info.time)}</span>`);
    const sub = [info.subtitle, info.artists.join(', ')].filter(Boolean).join(', ');
    parts.push(
      `<header class="ct-head"><h1 class="ct-title"${opts.anchors ? ' data-a="T"' : ''}>${esc(info.title)}</h1>` +
        (sub ? `<div class="ct-sub">${esc(sub)}</div>` : '') +
        // Key, capo, tempo and time are for the band, not for the words.
        (meta.length && !lyricsOnly ? `<div class="ct-meta">${meta.join('')}</div>` : '') +
        `</header>`,
    );
  }

  // Notes: per section (above it or after one of its lines), the rest under the title.
  const shown = new Set(steps.filter((st) => visible(st.section)).map((st) => st.section.id));
  const songNotes: string[] = [];
  const top = new Map<string, RenderNote[]>();
  const atLine = new Map<string, Map<number, RenderNote[]>>();
  for (const n of opts.notes ?? []) {
    if (!n.text.trim()) continue;
    if (!n.section) songNotes.push(noteHtml(n));
    else if (!shown.has(n.section)) {
      // Its section is not part of the current order: keep the note visible anyway.
      const sec = song.sections.find((s) => s.id === n.section && !s.lang);
      songNotes.push(noteHtml(n, sec ? sectionLabel(sec, texts, opts.localizeLabels ?? true) || sec.id : n.section));
    } else if (n.line === undefined) top.set(n.section, [...(top.get(n.section) ?? []), n]);
    else {
      const m = atLine.get(n.section) ?? new Map<number, RenderNote[]>();
      m.set(n.line, [...(m.get(n.line) ?? []), n]);
      atLine.set(n.section, m);
    }
  }
  if (songNotes.length) parts.push(`<div class="ct-notes">${songNotes.join('')}</div>`);

  if (opts.map && steps.length > 1) {
    // Short names as in the chart ("S1", "R" in German), the full name on hover. Unnamed parts without
    // lyrics (a cue or comment before the first verse) are no stop on the way.
    const localize = opts.localizeLabels ?? true;
    const items: string[] = [];
    steps.forEach((st, i) => {
      const s = st.section;
      if (!visible(s)) return;
      let short = shortLabel(s, texts, localize);
      if (!short) {
        const sung = s.lines.some((l) => l.kind === 'lyrics' && l.segments.some((g) => g.chord !== undefined || !isBlank(g.text)));
        if (!sung) return;
        short = '•';
      }
      const full = sectionLabel(s, texts, localize) || short;
      items.push(
        `<button type="button" class="ct-map-item ct-t-${s.type}" data-step="${i}" title="${esc(full)}">${esc(short)}${st.repeat > 1 ? `×${st.repeat}` : ''}</button>`,
      );
    });
    if (items.length > 1) parts.push(`<nav class="ct-map">${items.join('')}</nav>`);
  }

  const body: string[] = [];
  steps.forEach((st, i) => {
    const s = st.section;
    if (!visible(s)) return;
    const full = sectionLabel(s, texts, opts.localizeLabels ?? true);
    const repeat = st.repeat > 1 ? `<span class="ct-repeat">${esc(texts.repeat)}${st.repeat}</span>` : '';
    const changed = opts.changed?.has(s.id) ? ' ct-changed' : '';
    const noEnergy = lyricsOnly || !!opts.hide?.energy;
    const energy = s.attrs.energy && !noEnergy ? ` data-energy="${esc(s.attrs.energy)}"` : '';
    const meter = noEnergy ? '' : energyHtml(s.attrs.energy, texts);
    const base = opts.anchors ? `${s.id}~${st.occurrence}` : undefined;
    const label =
      full || repeat || meter
        ? `<div class="ct-label"${anchorAttr(base, 'L')}><span class="ct-label-full">${esc(full)}</span><span class="ct-label-short">${esc(shortLabel(s, texts, opts.localizeLabels ?? true) || full)}</span>${repeat}${meter}${labelEnd(base)}</div>`
        : '';
    const compact = !expand && st.occurrence > 1;
    const lineNotes = atLine.get(s.id) ?? new Map<number, RenderNote[]>();
    let inner = (top.get(s.id) ?? []).map((n) => noteHtml(n)).join('');
    if (compact || (st.recall && !expand)) {
      inner += `<div class="ct-again">${esc(texts.again)}</div>` + [...lineNotes.values()].flat().map((n) => noteHtml(n)).join('');
    } else {
      const variants: string[] = [];
      const trans = translationsOf(song, s.id);
      const wanted = langs.length ? langs : [''];
      let original = false;
      for (const lang of wanted) {
        if (lang === '') {
          variants.push(renderLines(s, d, opts, texts, lineNotes, base));
          original = true;
        } else {
          const t = trans.find((x) => x.lang === lang);
          if (t) variants.push(`<div class="ct-trans" lang="${esc(lang)}">${renderLines(t, d, opts, texts, undefined, opts.anchors ? `${s.id}-${lang}~${st.occurrence}` : undefined)}</div>`);
          else if (!wanted.includes('')) {
            variants.push(renderLines(s, d, opts, texts, lineNotes, base));
            original = true;
          }
        }
      }
      // Only a translation is shown: its lines differ, so the line notes go above.
      if (!original) inner += [...lineNotes.values()].flat().map((n) => noteHtml(n)).join('');
      inner += variants.join('');
    }
    body.push(
      `<section class="ct-sec ct-t-${s.type}${compact ? ' ct-ref' : ''}${changed}" data-sid="${esc(s.id)}" data-step="${i}"${energy}>${label}<div class="ct-lines">${inner}</div></section>`,
    );
  });
  parts.push(`<div class="ct-body">${body.join('')}</div>`);

  const copyright = metaValue(song, 'copyright');
  const ccli = info.ccli;
  if (opts.header !== false && (copyright || ccli || info.authors.length)) {
    const pd = copyright && /public domain|gemeinfrei/i.test(copyright);
    const foot = [info.authors.join(', '), copyright ? (pd ? copyright : `© ${copyright.replace(/^©\s*/, '')}`) : '', ccli ? `CCLI ${ccli}` : '']
      .filter(Boolean)
      .map((s) => `<span>${esc(s)}</span>`)
      .join('');
    parts.push(`<footer class="ct-foot">${foot}</footer>`);
  }

  return { html: parts.join(''), display: d, steps: steps.map((s) => s.section.id) };
}
