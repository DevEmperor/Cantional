// Printing and PDF. Cantional lays the pages out itself instead of leaving the page breaks to the
// browser: a song (or a whole set) flows into columns of exactly one page's height, the columns run on
// sideways, and every page is a window onto that flow, one page wide. So the preview shows exactly what
// comes out of the printer, a song can be shrunk until it fits one page, and the page numbers work in
// every browser (page margin boxes do not).
import { parse } from '@cantional/canti';
import { BASE_CSS, profileCss, renderSong, type RenderMode, type RenderOptions, type StyleProfile } from '@cantional/render';
import type { Annotation, SetItem } from '@cantional/sync';
import { paintAnnotations } from './annotations.svelte.ts';
import { t, tn } from './i18n.svelte.ts';
import { paperProfile } from './profiles.ts';
import { settings } from './settings.svelte.ts';
import { renderTexts } from './songs.ts';
import { squeezeFoot } from './squeeze.ts';
import { TEXT_PAGE_CSS, textPageHtml } from './textpage.ts';

export interface PrintSong {
  text: string;
  /** Key, capo, notation, flow and notes as the song is played. */
  opts?: RenderOptions;
  annotations?: Annotation[];
  /** A text page of the set in its place among the songs, instead of a song (`text` stays empty). */
  page?: SetItem;
}

export type OverviewRow =
  | { kind: 'song'; n: number; title: string; version?: string; key?: string; original?: string; flow?: string; notes?: string }
  | { kind: 'heading'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'text'; title: string; who?: string; minutes?: number; music?: string };

export interface PrintSet {
  title: string;
  /** Date, time and place, written out. */
  when: string;
  notes?: string;
  rows: OverviewRow[];
}

export interface PrintJob {
  songs: PrintSong[];
  /** Printing a set: its running order can come first, and its name heads the pages. */
  set?: PrintSet;
  /** The team's CCLI licence number, printed at the foot of every page. */
  license?: string;
}

export type PaperSize = 'a4' | 'letter';
export type PaperMargin = 'narrow' | 'normal' | 'wide';

/** The choices of the print window, kept on the device. */
export interface PrintChoice {
  what: 'all' | 'songs' | 'overview';
  mode: RenderMode;
  fit: boolean;
  scale: number;
  columns: number;
  margin: PaperMargin;
  paper: PaperSize;
  continuous: boolean;
  header: boolean;
  notes: boolean;
  /** A set's text pages in full between its songs. */
  textPages: boolean;
}

export function currentChoice(): PrintChoice {
  return {
    what: settings.printWhat,
    mode: settings.printMode,
    fit: settings.printFit,
    scale: settings.printScale,
    columns: settings.printColumns,
    margin: settings.printMargin,
    paper: settings.printPaper,
    continuous: settings.printContinuous,
    header: settings.printHeader,
    notes: settings.printNotes,
    textPages: settings.printTextPages,
  };
}

const MM = 96 / 25.4;
export const PAPER: Record<PaperSize, [number, number]> = { a4: [210, 297], letter: [215.9, 279.4] };
/** Top and bottom, left and right, in mm. "Normal" is what Cantional printed before. */
const MARGIN: Record<PaperMargin, [number, number]> = { narrow: [8, 8], normal: [14, 12], wide: [20, 20] };
const HEAD_MM = 7;
/** Space between the header rule and the songs, so a refrain bar or a title never touches the rule. */
const HEAD_GAP_MM = 4;
const FOOT_MM = 7;
const GAP_MM = 8;
/** "Fit to one page" shrinks a song at most this far, so it stays readable from a music stand. */
const MIN_FIT = 0.7;

/** Everything the pages need, also inside #print-root where no component styles apply. */
function pageCss(profile: StyleProfile, paper: PaperSize): string {
  return (
    BASE_CSS +
    profileCss(profile, '.ct-print') +
    TEXT_PAGE_CSS +
    `
.pp-page{box-sizing:border-box;position:relative;overflow:hidden;display:flex;flex-direction:column;background:var(--ct-bg);color:var(--ct-fg);font-family:var(--ct-font);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pp-body{position:relative;overflow:hidden;flex:none}
.pp-flow{column-fill:auto;position:relative}
.pp-body .ct{padding:0;background:transparent}
.pp-flow .ct-body{columns:auto;column-count:auto;column-width:auto}
.pp-flow .ct-head{break-after:avoid}
.pp-keep{break-inside:avoid;-webkit-column-break-inside:avoid}
.pp-flow .ct-foot{break-before:avoid;-webkit-column-break-before:avoid}
.pp-song+.pp-song{margin-top:1.6em;padding-top:1.1em;border-top:1px solid rgba(128,128,128,.45)}
.pp-head,.pp-foot{flex:none;box-sizing:border-box;display:flex;justify-content:space-between;align-items:baseline;gap:4mm;font-size:8.5pt;line-height:1.2;color:var(--ct-meta-color);white-space:nowrap}
.pp-head{height:${HEAD_MM}mm;padding-bottom:2mm;margin:0 0 ${HEAD_GAP_MM}mm;border-bottom:1px solid rgba(128,128,128,.45);align-items:flex-end}
.pp-head .set{font-weight:700;color:var(--ct-fg);overflow:hidden;text-overflow:ellipsis}
.pp-foot{height:${FOOT_MM}mm;align-items:flex-end}
.pp-ov{font-family:var(--ct-font);font-size:var(--ct-size);line-height:1.4;color:var(--ct-fg)}
.pp-ov h1{font-family:var(--ct-title-font);font-weight:var(--ct-title-weight);font-size:2em;line-height:1.15;margin:0}
.pp-ov .when{margin:.35em 0 0;color:var(--ct-meta-color)}
.pp-ov .set-notes{margin:.8em 0 0;white-space:pre-wrap}
.pp-ov ol{list-style:none;margin:1.4em 0 0;padding:0;border-bottom:1px solid rgba(128,128,128,.45)}
.pp-ov li{break-inside:avoid;border-top:1px solid rgba(128,128,128,.45)}
.pp-ov .song{display:grid;grid-template-columns:1.8em minmax(0,1fr) auto;gap:.1em .6em;align-items:baseline;padding:.5em 0}
.pp-ov .n{font-weight:700;color:var(--ct-meta-color)}
.pp-ov .t{font-family:var(--ct-title-font);font-weight:var(--ct-title-weight);font-size:1.12em}
.pp-ov .t .ct-version{margin:0 0 0 .5em;font-family:var(--ct-meta-font);font-size:.72em;vertical-align:.12em}
.pp-ov .k{font-weight:700;min-width:2.4em;text-align:center;padding:0 .4em;border:1px solid rgba(128,128,128,.7);border-radius:4px}
.pp-ov .sub{grid-column:2/-1;font-size:.88em;color:var(--ct-meta-color)}
.pp-ov .heading{font-weight:700;padding:.9em 0 .35em}
.pp-ov .note{padding:.45em 0 .45em 2.4em;font-style:italic;color:var(--ct-meta-color)}
.pp-ov .text{padding:.5em 0 .5em 2.4em}
.pp-ov .text .t{font-style:italic}
.pp-ov .text .sub{display:block;font-size:.88em;color:var(--ct-meta-color)}
@media print{@page{size:${paper === 'a4' ? 'A4' : 'letter'};margin:0}.pp-page{break-after:page;page-break-after:always}.pp-page:last-child{break-after:auto;page-break-after:auto}}
`
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function overviewHtml(set: PrintSet): string {
  const rows = set.rows
    .map((r) => {
      if (r.kind === 'heading') return `<li class="heading">${esc(r.text)}</li>`;
      if (r.kind === 'note') return `<li class="note">${esc(r.text)}</li>`;
      if (r.kind === 'text') {
        const sub = [r.who, r.minutes && tn('text.minutes', r.minutes), r.music && `${t('text.musicLabel')} ${r.music}`].filter(Boolean).map((s) => esc(s as string));
        return `<li class="text"><span class="t">${esc(r.title)}</span>${sub.length ? `<span class="sub">${sub.join(', ')}</span>` : ''}</li>`;
      }
      const sub = [r.flow && t('print.ovFlow', { flow: r.flow }), r.key && r.original && r.key !== r.original && t('print.ovOriginal', { key: r.original }), r.notes]
        .filter(Boolean)
        .map((s) => `<span>${esc(s as string)}</span>`)
        .join('<br>');
      const version = r.version ? `<span class="ct-version">${esc(r.version)}</span>` : '';
      return `<li class="song"><span class="n">${r.n}</span><span class="t">${esc(r.title)}${version}</span>${r.key ? `<span class="k">${esc(r.key)}</span>` : '<span></span>'}${sub ? `<span class="sub">${sub}</span>` : ''}</li>`;
    })
    .join('');
  return (
    `<div class="pp-ov"><h1>${esc(set.title)}</h1>` +
    (set.when ? `<p class="when">${esc(set.when)}</p>` : '') +
    (set.notes ? `<p class="set-notes">${esc(set.notes)}</p>` : '') +
    `<ol>${rows}</ol></div>`
  );
}

/** One run of text that is cut into pages: the running order, one song, or all songs one after another. */
interface Unit {
  html: string;
  /** Song number in the set, for the header ("Song 2 of 4"); 0 = none. */
  n: number;
  fit: boolean;
  songs: PrintSong[];
  /** A single song: its title and details stand across the full width above the columns, on each of its pages. */
  single: boolean;
  cols: number;
}

export interface Laid {
  pages: HTMLElement[];
  css: string;
  paper: PaperSize;
}

/**
 * Lays out the pages in `host` (which must be in the document and unscaled, so they can be measured)
 * and returns them. The pages stay in `host`; clone them for the preview and for printing.
 */
export async function layOut(host: HTMLElement, job: PrintJob, choice: PrintChoice): Promise<Laid> {
  const profile = paperProfile();
  const css = pageCss(profile, choice.paper);
  host.innerHTML = `<style>${css}</style>`;
  await document.fonts?.ready;

  const [pw, ph] = PAPER[choice.paper];
  const [mv, mh] = MARGIN[choice.margin];
  const set = job.set;
  const withHead = choice.header && !!set;
  const withFoot = choice.header || !!job.license;
  const W = Math.floor((pw - 2 * mh) * MM);
  const H = Math.floor((ph - 2 * mv - (withHead ? HEAD_MM + HEAD_GAP_MM : 0) - (withFoot ? FOOT_MM : 0)) * MM) - 2;
  const G = Math.round(GAP_MM * MM);
  const stride = W + G;
  const fontPx = profile.page.size * choice.scale;
  const cols = choice.columns || profile.page.columns || Math.max(1, Math.floor((W + G) / (profile.page.columnWidth * fontPx + G)));

  const songHtml = (s: PrintSong) => {
    if (s.page) return `<div class="ct pp-song pp-text" style="--ct-size:${fontPx * settings.textScale}px">${textPageHtml(s.page)}</div>`;
    const notes = choice.notes;
    const opts: RenderOptions = { texts: renderTexts(), map: false, ...s.opts, mode: choice.mode, notes: notes ? (s.opts?.notes ?? []) : [], anchors: notes && !!s.annotations?.length };
    return `<div class="ct pp-song" style="--ct-size:${fontPx}px">${renderSong(parse(s.text), opts).html}</div>`;
  };

  // Text pages only when asked for; "Song 2 of 4" counts the songs alone.
  const items = job.songs.filter((s) => !s.page || choice.textPages);
  const songTotal = job.songs.filter((s) => !s.page).length;
  const units: Unit[] = [];
  const what = set ? choice.what : 'songs';
  if (set && what !== 'songs') units.push({ html: `<div class="ct" style="--ct-size:${fontPx * 1.08}px">${overviewHtml(set)}</div>`, n: 0, fit: false, songs: [], single: false, cols: 1 });
  if (what !== 'overview') {
    const continuous = choice.continuous && !choice.fit && items.length > 1;
    if (continuous) units.push({ html: items.map(songHtml).join(''), n: 0, fit: false, songs: items, single: false, cols });
    else {
      let n = 0;
      // A text page on its own pages reads top to bottom in one column, like a script.
      items.forEach((s) => units.push({ html: songHtml(s), n: set && !s.page ? ++n : 0, fit: choice.fit, songs: [s], single: true, cols: s.page ? 1 : cols }));
    }
  }

  const pageCount = (flow: HTMLElement): number => {
    const range = document.createRange();
    range.selectNodeContents(flow);
    const left = flow.getBoundingClientRect().left;
    let last = 0;
    for (const r of range.getClientRects()) if (r.width > 0 && r.height > 0) last = Math.max(last, Math.floor((r.left - left + 1) / stride));
    return last + 1;
  };

  const pages: HTMLElement[] = [];
  const numbers: HTMLElement[] = [];
  for (const unit of units) {
    // The measured layout: [head] above a flow of columns, in a box one page high.
    // The same classes as on the page, so the style's fonts and spacing apply while measuring.
    const box = document.createElement('div');
    box.className = 'pp-body ct-print';
    box.style.cssText = `width:${W}px;height:${H}px`;
    box.innerHTML = unit.html;
    host.append(box);
    const song = unit.single ? box.querySelector<HTMLElement>('.pp-song') : null;
    const flow = document.createElement('div');
    flow.className = 'pp-flow';
    flow.style.cssText = `width:${W}px;column-count:${unit.cols};column-gap:${G}px`;
    let head: HTMLElement | null = null;
    if (song) {
      // Everything but the title and details goes into the columns.
      head = song.querySelector<HTMLElement>(':scope > .ct-head');
      for (const el of [...song.children]) if (el !== head) flow.append(el);
      song.append(flow);
    } else {
      flow.append(...box.childNodes);
      box.append(flow);
      // Songs one after another: a title never stands alone at the foot of a column, it keeps its
      // first section with it.
      for (const s of flow.querySelectorAll<HTMLElement>('.pp-song')) {
        const top = s.querySelector<HTMLElement>(':scope > .ct-head');
        const first = s.querySelector<HTMLElement>(':scope > .ct-body > .ct-sec, :scope > .tp-body > :first-child');
        if (!top || !first) continue;
        const keep = document.createElement('div');
        keep.className = 'pp-keep';
        top.before(keep);
        keep.append(top, first);
      }
    }
    const fitHeight = () => {
      const h = H - (head ? head.getBoundingClientRect().height + parseFloat(getComputedStyle(head).marginBottom) : 0);
      flow.style.height = `${Math.floor(h)}px`;
      return h;
    };
    let flowH = fitHeight();
    let count = pageCount(flow);
    // Shrink a long song until it fits one page, but not below MIN_FIT.
    if (unit.fit && song && count > 1) {
      const size = (f: number) => {
        song.style.setProperty('--ct-size', `${fontPx * f}px`);
        flowH = fitHeight();
        return pageCount(flow);
      };
      let lo = MIN_FIT;
      let hi = 1;
      if (size(lo) > 1) hi = lo;
      else
        for (let i = 0; i < 7; i++) {
          const mid = (lo + hi) / 2;
          if (size(mid) > 1) hi = mid;
          else lo = mid;
        }
      count = size(lo);
    }
    // The source line never gets a column of its own: the song is set a little tighter instead.
    if (squeezeFoot(flow, stride / unit.cols)) count = pageCount(flow);
    // On a single page the columns share the text evenly, instead of the first one filling up while the
    // others stay empty. (Longer runs fill page after page, column by column, like a book.)
    if (count === 1 && unit.cols > 1) {
      flow.style.height = 'auto';
      flow.style.columnFill = 'balance';
      if (flow.getBoundingClientRect().height > flowH) {
        flow.style.height = `${Math.floor(flowH)}px`;
        flow.style.columnFill = '';
      }
    }
    // Marks drawn on the chart hang on their words; they are painted once, before the flow is copied.
    if (choice.notes) {
      const roots = box.querySelectorAll<HTMLElement>('.pp-song');
      unit.songs.forEach((s, i) => {
        if (s.annotations?.length && roots[i]) paintAnnotations(roots[i], s.annotations);
      });
    }
    for (let k = 0; k < count; k++) {
      const page = document.createElement('div');
      page.className = 'pp-page ct-print';
      page.style.cssText = `width:${pw}mm;height:${ph - 0.4}mm;padding:${mv}mm ${mh}mm 0`;
      if (withHead) {
        const head = document.createElement('div');
        head.className = 'pp-head';
        head.innerHTML = `<span class="set">${esc([set!.title, set!.when].filter(Boolean).join(', '))}</span><span>${unit.n ? esc(t('print.songOf', { n: unit.n, total: songTotal })) : ''}</span>`;
        page.append(head);
      }
      const body = document.createElement('div');
      body.className = 'pp-body';
      body.style.cssText = `width:${W}px;height:${H}px`;
      // A copy of the measured layout, its columns shifted so this page's ones show.
      const copy = box.cloneNode(true) as HTMLElement;
      const shifted = copy.querySelector<HTMLElement>('.pp-flow');
      if (k && shifted) shifted.style.transform = `translateX(${-k * stride}px)`;
      body.append(...copy.childNodes);
      page.append(body);
      if (withFoot) {
        const foot = document.createElement('div');
        foot.className = 'pp-foot';
        foot.innerHTML = `<span>${job.license ? esc(t('print.license', { n: job.license })) : ''}</span>`;
        const number = document.createElement('span');
        foot.append(number);
        if (choice.header) numbers.push(number);
        page.append(foot);
      }
      pages.push(page);
    }
    box.remove();
  }
  // Page numbers only when there is more than one page ("Page 1 of 1" says nothing).
  if (pages.length > 1) numbers.forEach((el, i) => (el.textContent = t('print.pageOf', { n: i + 1, total: pages.length })));
  host.append(...pages);
  return { pages, css, paper: choice.paper };
}

/** Prints laid-out pages: copies them into #print-root and opens the browser's print window. */
export function printPages(laid: Laid) {
  let root = document.getElementById('print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'print-root';
    document.body.appendChild(root);
  }
  root.innerHTML = `<style>${laid.css}</style>`;
  for (const p of laid.pages) root.append(p.cloneNode(true));
  setTimeout(() => {
    window.print();
    setTimeout(() => {
      if (root) root.innerHTML = '';
    }, 500);
  }, 50);
}
