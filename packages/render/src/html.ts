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
import { TEXTS_EN, sectionLabel, type RenderTexts } from './labels.ts';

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
  text: string;
}

function isBlank(t: string): boolean {
  return t.trim() === '';
}

/** Render one lyrics line with chords above the words. */
function renderLyrics(segments: Segment[], d: Display, mode: RenderMode): string {
  const hasChords = segments.some((s) => s.chord !== undefined);
  if (mode === 'lyrics' || !hasChords) {
    const text = segments.map((s) => s.text).join('');
    if (isBlank(text)) return '';
    return `<div class="ct-line">${esc(text)}</div>`;
  }
  const chordOnly = segments.every((s) => isBlank(s.text));
  if (mode === 'chords' || chordOnly) {
    const chords = segments.filter((s) => s.chord !== undefined).map((s) => `<span class="ct-ch">${esc(d.chord(s))}</span>`);
    return `<div class="ct-line ct-chordline">${chords.join('')}</div>`;
  }
  // Split segment texts into pieces at whitespace; only the first piece carries the chord.
  const pieces: Piece[] = [];
  for (const s of segments) {
    const chord = s.chord !== undefined ? d.chord(s) : undefined;
    if (s.text === '') {
      pieces.push({ chord, text: '' });
      continue;
    }
    const parts = s.text.split(/(\s+)/).filter((p) => p !== '');
    parts.forEach((p, i) => pieces.push(i === 0 ? { chord, text: p } : { text: p }));
  }
  // Group pieces that belong to one word, so a word with a chord inside never breaks.
  let html = '';
  let word: Piece[] = [];
  const flush = () => {
    if (!word.length) return;
    const inner = word
      .map((p) =>
        p.chord !== undefined
          ? `<span class="ct-c"><span class="ct-ch">${esc(p.chord) || '&nbsp;'}</span>${esc(p.text) || '&#8203;'}</span>`
          : esc(p.text),
      )
      .join('');
    html += word.length > 1 && word.some((p) => p.chord !== undefined) ? `<span class="ct-w">${inner}</span>` : inner;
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

function renderLine(l: Line, d: Display, opts: RenderOptions, texts: RenderTexts): string {
  const mode = opts.mode ?? 'full';
  switch (l.kind) {
    case 'lyrics':
      return renderLyrics(l.segments, d, mode);
    case 'comment': {
      if (l.selector && opts.instrument && opts.instrument !== l.selector) return '';
      return `<div class="ct-comment ct-comment-${l.style}">${esc(l.text)}</div>`;
    }
    case 'cue': {
      const inst = opts.instrument;
      if (inst === 'none') return '';
      if (inst && l.selector && l.selector !== inst) return '';
      const name = l.selector ? texts.instruments[l.selector] ?? l.selector : '';
      return `<div class="ct-cue"${l.selector ? ` data-inst="${esc(l.selector)}"` : ''}>${name ? `<span class="ct-cue-inst">${esc(name)}</span> ` : ''}${esc(l.text)}</div>`;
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

function renderLines(s: Section, d: Display, opts: RenderOptions, texts: RenderTexts): string {
  if (s.type === 'tab' || s.type === 'grid' || s.type === 'abc' || s.type === 'ly' || s.type === 'svg' || s.type === 'textblock') {
    const raw = s.lines.map((l) => (l.kind === 'raw' ? l.text : '')).join('\n');
    return `<pre class="ct-raw">${esc(raw)}</pre>`;
  }
  return s.lines.map((l) => renderLine(l, d, opts, texts)).join('');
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
      `<header class="ct-head"><h1 class="ct-title">${esc(info.title)}</h1>` +
        (sub ? `<div class="ct-sub">${esc(sub)}</div>` : '') +
        (meta.length ? `<div class="ct-meta">${meta.join('')}</div>` : '') +
        `</header>`,
    );
  }

  if (opts.map && steps.length > 1) {
    const items = steps.map(
      (st, i) =>
        `<button type="button" class="ct-map-item ct-t-${st.section.type}" data-step="${i}">${esc(st.section.id)}${st.repeat > 1 ? `×${st.repeat}` : ''}</button>`,
    );
    parts.push(`<nav class="ct-map">${items.join('')}</nav>`);
  }

  const body: string[] = [];
  steps.forEach((st, i) => {
    const s = st.section;
    const full = sectionLabel(s, texts, opts.localizeLabels ?? true);
    const repeat = st.repeat > 1 ? `<span class="ct-repeat">${esc(texts.repeat)}${st.repeat}</span>` : '';
    const changed = opts.changed?.has(s.id) ? ' ct-changed' : '';
    const energy = s.attrs.energy ? ` data-energy="${esc(s.attrs.energy)}"` : '';
    const label =
      full || repeat
        ? `<div class="ct-label"><span class="ct-label-full">${esc(full)}</span><span class="ct-label-short">${esc(s.id)}</span>${repeat}</div>`
        : '';
    const compact = !expand && st.occurrence > 1;
    let inner = '';
    if (compact || (st.recall && !expand)) {
      inner = `<div class="ct-again">${esc(texts.again)}</div>`;
    } else {
      const variants: string[] = [];
      const trans = translationsOf(song, s.id);
      const wanted = langs.length ? langs : [''];
      for (const lang of wanted) {
        if (lang === '') variants.push(renderLines(s, d, opts, texts));
        else {
          const t = trans.find((x) => x.lang === lang);
          if (t) variants.push(`<div class="ct-trans" lang="${esc(lang)}">${renderLines(t, d, opts, texts)}</div>`);
          else if (!wanted.includes('')) variants.push(renderLines(s, d, opts, texts));
        }
      }
      inner = variants.join('');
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
