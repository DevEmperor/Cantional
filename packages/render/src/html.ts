import {
  expandFlow,
  getFlow,
  makeDisplay,
  metaValue,
  songInfo,
  translationsOf,
  type Display,
  type DisplayOptions,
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
}

/**
 * How long a chord lasts (`[G:4]`), so it can be counted: one dot per beat, grouped by four; a number
 * for long or uneven lengths. Empty when the song does not say.
 */
export function beatsHtml(n: number | undefined, texts?: Pick<RenderTexts, 'beats'>): string {
  if (n === undefined || !(n > 0)) return '';
  const label = esc((texts?.beats ?? '{n} beats').replace('{n}', String(n)));
  if (Number.isInteger(n) && n <= 8) {
    const dots = '•'.repeat(n).replace(/^(•{4})(?=•)/, '$1 ');
    return `<span class="ct-beats" title="${label}" aria-label="${label}">${dots}</span>`;
  }
  return `<span class="ct-beats ct-beats-n" title="${label}" aria-label="${label}">${esc(String(n))}</span>`;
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
function renderLyrics(segments: Segment[], d: Display, mode: RenderMode, a?: string, texts?: RenderTexts): string {
  const hasChords = segments.some((s) => s.chord !== undefined);
  if (mode === 'lyrics' || !hasChords) {
    const text = segments.map((s) => s.text).join('');
    if (isBlank(text)) return '';
    return `<div class="ct-line">${wrapWords(text, a)}</div>`;
  }
  const chordOnly = segments.every((s) => isBlank(s.text));
  if (mode === 'chords' || chordOnly) {
    const chords = segments.filter((s) => s.chord !== undefined).map((s, i) => `<span class="ct-ch"${anchorAttr(a, i)}>${esc(d.chord(s))}${beatsHtml(s.beats, texts)}</span>`);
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
  // Group pieces that belong to one word, so a word with a chord inside never breaks.
  let html = '';
  let word: Piece[] = [];
  let wi = 0;
  const flush = () => {
    if (!word.length) return;
    const inner = word
      .map((p) =>
        p.chord !== undefined
          ? `<span class="ct-c"><span class="ct-ch">${esc(p.chord) || '&nbsp;'}${beatsHtml(p.beats, texts)}</span>${esc(p.text) || '&#8203;'}</span>`
          : esc(p.text),
      )
      .join('');
    const grouped = word.length > 1 && word.some((p) => p.chord !== undefined);
    html += a === undefined ? (grouped ? `<span class="ct-w">${inner}</span>` : inner) : `<span${grouped ? ' class="ct-w"' : ''}${anchorAttr(a, wi++)}>${inner}</span>`;
    word = [];
  };
  for (const p of pieces) {
    if (isBlank(p.text) && p.chord === undefined) {
      flush();
      html += esc(p.text);
    } else {
      word.push(p);
      if (/\s$/.test(p.text)) flush();
    }
  }
  flush();
  return `<div class="ct-line ct-has-chords">${html}</div>`;
}

function renderLine(l: Line, d: Display, opts: RenderOptions, texts: RenderTexts, a?: string): string {
  const mode = opts.mode ?? 'full';
  switch (l.kind) {
    case 'lyrics':
      return renderLyrics(l.segments, d, mode, a, texts);
    case 'comment': {
      if (l.selector && opts.instrument && opts.instrument !== l.selector) return '';
      return `<div class="ct-comment ct-comment-${l.style}"${anchorAttr(a, 0)}>${esc(l.text)}</div>`;
    }
    case 'cue': {
      const inst = opts.instrument;
      if (inst === 'none') return '';
      if (inst && l.selector && l.selector !== inst) return '';
      const name = l.selector ? texts.instruments[l.selector] ?? l.selector : '';
      return `<div class="ct-cue"${l.selector ? ` data-inst="${esc(l.selector)}"` : ''}${anchorAttr(a, 0)}>${name ? `<span class="ct-cue-inst">${esc(name)}</span> ` : ''}${esc(l.text)}</div>`;
    }
    case 'voice':
      return l.voice ? `<div class="ct-voice">${esc(l.voice)}</div>` : '';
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
function renderLines(s: Section, d: Display, opts: RenderOptions, texts: RenderTexts, lineNotes?: Map<number, RenderNote[]>, base?: string): string {
  if (s.type === 'tab' || s.type === 'grid' || s.type === 'abc' || s.type === 'ly' || s.type === 'svg' || s.type === 'textblock') {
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

  let flowSpec: Parameters<typeof expandFlow>[1] = null;
  if (opts.flow === '') flowSpec = getFlow(song, '') ?? null;
  else if (typeof opts.flow === 'string') flowSpec = getFlow(song, opts.flow) ?? opts.flow;
  let steps = expandFlow(song, flowSpec);
  if (!steps.length) steps = expandFlow(song, null);

  const langs = opts.languages ?? [];
  const expand = opts.expandRepeats ?? true;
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
        (meta.length ? `<div class="ct-meta">${meta.join('')}</div>` : '') +
        `</header>`,
    );
  }

  // Notes: per section (above it or after one of its lines), the rest under the title.
  const shown = new Set(steps.map((st) => st.section.id));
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
    const full = sectionLabel(s, texts, opts.localizeLabels ?? true);
    const repeat = st.repeat > 1 ? `<span class="ct-repeat">${esc(texts.repeat)}${st.repeat}</span>` : '';
    const changed = opts.changed?.has(s.id) ? ' ct-changed' : '';
    const energy = s.attrs.energy ? ` data-energy="${esc(s.attrs.energy)}"` : '';
    const base = opts.anchors ? `${s.id}~${st.occurrence}` : undefined;
    const label =
      full || repeat
        ? `<div class="ct-label"${anchorAttr(base, 'L')}><span class="ct-label-full">${esc(full)}</span><span class="ct-label-short">${esc(shortLabel(s, texts, opts.localizeLabels ?? true) || full)}</span>${repeat}${labelEnd(base)}</div>`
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
