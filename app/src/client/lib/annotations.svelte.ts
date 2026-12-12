import { esc } from '@cantional/render';
import type { ANNOTATION_COLORS, Annotation, AnnotationColor } from '@cantional/sync';

export type Tool = 'select' | 'pen' | 'marker' | 'text' | 'eraser';
export type Layer = 'me' | 'team';

/** Colours on the chart. "ink" follows the text colour of the style (black or white). */
export const ANNOTATION_HEX: Record<(typeof ANNOTATION_COLORS)[number], string> = {
  ink: 'var(--ct-fg)',
  red: '#e53935',
  blue: '#1e6fd9',
  green: '#2e9e4f',
  yellow: '#f6c000',
  orange: '#f57c00',
  purple: '#8e44ad',
};

/** CSS colour of a named or own ("#rrggbb") annotation colour; red for anything unknown. */
export function annotationColor(c: string): string {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  return ANNOTATION_HEX[c as keyof typeof ANNOTATION_HEX] ?? ANNOTATION_HEX.red;
}

/** True for dark colours such as "#111113" (relative luminance below 0.35). */
export function isDarkColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.35;
}

/** Line widths in em. */
export const PEN_WIDTHS = [0.07, 0.12, 0.2] as const;
export const MARKER_WIDTH = 0.95;

/**
 * State of the annotation tools and the undo history while drawing on one song.
 * Layers are read and written through the callbacks, so the store stays the only truth.
 */
export class AnnotationEditor {
  tool = $state<Tool>('pen');
  colors = $state<Record<'pen' | 'marker' | 'text', AnnotationColor>>({ pen: 'red', marker: 'yellow', text: 'blue' });
  penWidth = $state<number>(PEN_WIDTHS[1]);
  layer = $state<Layer>('me');
  /** Selected items: "<layer>|<id>". */
  selected = $state<string[]>([]);
  canUndo = $state(false);
  canRedo = $state(false);
  /**
   * Joining the selected notes into one and splitting one into its strokes: the drawing layer knows where
   * everything stands, so it tells whether either is possible and does it (see AnnotationLayer).
   */
  canMerge = $state(false);
  canSplit = $state(false);
  merge: () => void = () => {};
  split: () => void = () => {};

  private undoStack: Array<{ layer: Layer; items: Annotation[] }> = [];
  private redoStack: Array<{ layer: Layer; items: Annotation[] }> = [];

  constructor(
    private read: (layer: Layer) => Annotation[],
    private write: (layer: Layer, items: Annotation[]) => void,
  ) {}

  /** Colour of the current tool (select and eraser show the pen colour). */
  get color(): AnnotationColor {
    const t = this.tool === 'marker' || this.tool === 'text' ? this.tool : 'pen';
    return this.colors[t];
  }

  set color(c: AnnotationColor) {
    const t = this.tool === 'marker' || this.tool === 'text' ? this.tool : 'pen';
    this.colors[t] = c;
  }

  /** Another tool: a selection only stays with the select tool. */
  setTool(t: Tool) {
    this.tool = t;
    if (t !== 'select') this.selected = [];
  }

  /** The selected ids, grouped by layer. */
  private selection(): Map<Layer, Set<string>> {
    const out = new Map<Layer, Set<string>>();
    for (const key of this.selected) {
      const [layer, id] = key.split('|') as [Layer, string];
      if (!out.has(layer)) out.set(layer, new Set());
      out.get(layer)!.add(id);
    }
    return out;
  }

  /** Replace the items of a layer, remembering the previous state for undo. */
  commit(layer: Layer, items: Annotation[]) {
    this.undoStack.push({ layer, items: this.read(layer) });
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
    this.write(layer, items);
    this.update();
  }

  /** Replace the items of a layer without an undo step (notes from an older version taken over once). */
  adopt(layer: Layer, items: Annotation[]) {
    this.write(layer, items);
  }

  undo() {
    const s = this.undoStack.pop();
    if (!s) return;
    this.redoStack.push({ layer: s.layer, items: this.read(s.layer) });
    this.write(s.layer, s.items);
    this.selected = [];
    this.update();
  }

  redo() {
    const s = this.redoStack.pop();
    if (!s) return;
    this.undoStack.push({ layer: s.layer, items: this.read(s.layer) });
    this.write(s.layer, s.items);
    this.selected = [];
    this.update();
  }

  deleteSelected() {
    for (const [layer, ids] of this.selection()) this.commit(layer, this.read(layer).filter((i) => !ids.has(i.id)));
    this.selected = [];
  }

  /** Select everything on the active layer. */
  selectAll() {
    this.tool = 'select';
    this.selected = this.read(this.layer).map((i) => `${this.layer}|${i.id}`);
  }

  /** Pick a colour; selected items take it at once. */
  recolor(c: AnnotationColor) {
    this.color = c;
    for (const [layer, ids] of this.selection()) {
      const list = this.read(layer);
      if (list.some((i) => ids.has(i.id) && i.color !== c)) this.commit(layer, list.map((i) => (ids.has(i.id) ? { ...i, color: c } : i)));
    }
  }

  /** Remove everything on the active layer (undoable). */
  clear(): boolean {
    if (!this.read(this.layer).length) return false;
    this.commit(this.layer, []);
    this.selected = [];
    return true;
  }

  /** Another song: the history belongs to the previous one. */
  reset() {
    this.undoStack = [];
    this.redoStack = [];
    this.selected = [];
    this.update();
  }

  private update() {
    this.canUndo = this.undoStack.length > 0;
    this.canRedo = this.redoStack.length > 0;
  }
}

// ---------- Geometry ----------

export interface Point {
  x: number;
  y: number;
}

/** Fewer points along nearly straight parts (Ramer–Douglas–Peucker). */
export function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let max = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distToSegment(points[i], points[a], points[b]);
      if (d > max) {
        max = d;
        at = i;
      }
    }
    if (at >= 0 && max > tolerance) {
      keep[at] = true;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distToPolyline(p: Point, pts: Point[]): number {
  if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) best = Math.min(best, distToSegment(p, pts[i - 1], pts[i]));
  return best;
}

/** True if the point lies inside the (closed) polygon. */
export function pointInPolygon(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Caught by a lasso: the centre of the item, or at least half of a stroke, lies inside. */
export function inLasso(lasso: Point[], box: { x: number; y: number; w: number; h: number }, pts?: Point[]): boolean {
  if (lasso.length < 3) return false;
  if (pointInPolygon({ x: box.x + box.w / 2, y: box.y + box.h / 2 }, lasso)) return true;
  if (!pts?.length) return false;
  return pts.filter((p) => pointInPolygon(p, lasso)).length * 2 >= pts.length;
}

/** Smooth SVG path through the points (quadratic curves between midpoints). */
export function smoothPath(pts: Point[]): string {
  if (!pts.length) return '';
  const f = (n: number) => Math.round(n * 10) / 10;
  if (pts.length === 1) return `M${f(pts[0].x)} ${f(pts[0].y)}l0.01 0`;
  if (pts.length === 2) return `M${f(pts[0].x)} ${f(pts[0].y)}L${f(pts[1].x)} ${f(pts[1].y)}`;
  let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    d += `Q${f(pts[i].x)} ${f(pts[i].y)} ${f(mx)} ${f(my)}`;
  }
  const last = pts[pts.length - 1];
  return d + `L${f(last.x)} ${f(last.y)}`;
}

// ---------- Anchors ----------

/** Position of an anchor relative to `flow`, with fallbacks when the song changed. */
export function findAnchor(flow: HTMLElement, key: string): HTMLElement | null {
  const q = (k: string) => flow.querySelector<HTMLElement>(`[data-a="${CSS.escape(k)}"]`);
  const exact = q(key);
  if (exact) return exact;
  const parts = key.split('~');
  if (parts.length < 3) return q('T');
  const [sid, occ, line, word] = parts;
  // The section is shown fewer times now: use its first appearance.
  if (occ !== '1') {
    const first = findAnchor(flow, [sid, '1', ...parts.slice(2)].join('~'));
    if (first) return first;
  }
  // The word is gone: the nearest earlier word of the line, then any word of the line.
  const w = Number(word);
  if (Number.isFinite(w)) for (let i = w - 1; i >= 0; i--) {
    const el = q(`${sid}~${occ}~${line}~${i}`);
    if (el) return el;
  }
  return flow.querySelector<HTMLElement>(`[data-a^="${CSS.escape(`${sid}~${occ}~${line}~`)}"]`) ?? q(`${sid}~${occ}~L`) ?? null;
}

type Extent = { left: number; top: number; right: number; bottom: number };

function extentOf(parts: Element[]): Extent | null {
  const rs = parts.map((p) => p.getBoundingClientRect()).filter((r) => r.width || r.height);
  if (!rs.length) return null;
  return { left: Math.min(...rs.map((r) => r.left)), top: Math.min(...rs.map((r) => r.top)), right: Math.max(...rs.map((r) => r.right)), bottom: Math.max(...rs.map((r) => r.bottom)) };
}

/**
 * What a word takes up on screen: with the chord above it, which belongs to it (a mark written over the
 * chords is about the word below them). A section name takes up just its name, not the whole width of
 * its row: a mark close beside the name hangs on it, one high over the words of the first line on them.
 */
function reachOf(el: HTMLElement): Extent | null {
  if (el.matches('.ct-label')) return extentOf([...el.children].filter((c) => !c.classList.contains('ct-label-end')));
  return extentOf(el.matches('.ct-label-end') ? [el] : [el, ...el.querySelectorAll('.ct-c')]);
}

/** What a note hangs on, as shown while drawing: the word with its chord, or the section name as written. */
export function shownExtent(el: HTMLElement): Extent | null {
  const label = el.closest('.ct-label');
  return label ? extentOf([...label.querySelectorAll('.ct-label-full, .ct-label-short')]) : reachOf(el);
}

/** The anchor (word, chord, label, title) closest to a point in flow coordinates. */
export function nearestAnchor(flow: HTMLElement, p: Point): { key: string; x: number; y: number } | null {
  const f = flow.getBoundingClientRect();
  let best: { key: string; x: number; y: number } | null = null;
  let bestD = Infinity;
  for (const el of flow.querySelectorAll<HTMLElement>('[data-a]')) {
    const e = reachOf(el);
    if (!e) continue;
    // Offsets count from the anchored element itself; the distance from all it takes up.
    const r = el.getBoundingClientRect();
    const x = r.left - f.left;
    const y = r.top - f.top;
    const x0 = e.left - f.left;
    const y0 = e.top - f.top;
    const dx = p.x < x0 ? x0 - p.x : p.x > e.right - f.left ? p.x - (e.right - f.left) : 0;
    const dy = p.y < y0 ? y0 - p.y : p.y > e.bottom - f.top ? p.y - (e.bottom - f.top) : 0;
    // Words on the same line win over a slightly closer line above or below.
    const d = Math.hypot(dx, dy * 1.5);
    if (d < bestD) {
      bestD = d;
      best = { key: el.dataset.a!, x, y };
    }
  }
  // Right of a section name, whose length depends on the reader's language: count from its end.
  if (best?.key.endsWith('~L')) {
    const end = flow.querySelector<HTMLElement>(`[data-a="${CSS.escape(best.key + 'e')}"]`)?.getBoundingClientRect();
    if (end && (end.width || end.height) && p.x >= end.left - f.left) best = { key: best.key + 'e', x: end.left - f.left, y: end.top - f.top };
  }
  return best;
}

// ---------- Notes and highlighted words ----------

/** The note an item belongs to: its group, or for an item from before 0.33 the item alone. */
export const noteOf = (item: Annotation): string => item.group ?? item.id;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The box around all of `boxes`. */
export function unionBox(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

/** How far apart two boxes are (0 when they touch or overlap). */
export function boxGap(a: Box, b: Box): number {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

export const centreOf = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** A word's anchor key in its parts: the line ("<section>~<occurrence>~<line>") and the word's number. */
function wordKey(key: string): { line: string; w: number } | null {
  const i = key.lastIndexOf('~');
  const w = Number(key.slice(i + 1));
  return i > 0 && Number.isInteger(w) ? { line: key.slice(0, i), w } : null;
}

/** The anchored words from the first to the last key of `span` (one line), as far as they are still there. */
function spanWords(root: HTMLElement, span: readonly [string, string]): HTMLElement[] {
  const a = wordKey(span[0]);
  const b = wordKey(span[1]);
  if (!a || !b || a.line !== b.line) return [];
  const lo = Math.min(a.w, b.w);
  const hi = Math.max(a.w, b.w);
  const els = [...root.querySelectorAll<HTMLElement>(`[data-a^="${CSS.escape(a.line + '~')}"]`)].filter((el) => {
    const k = wordKey(el.dataset.a ?? '');
    return !!k && k.line === a.line && k.w >= lo && k.w <= hi;
  });
  // A hyphen anchored inside its word counts with the word.
  return els.filter((el) => !els.some((o) => o !== el && o.contains(el)));
}

/** The lyrics in `el` (not the chords above them); the chords where there is nothing else. */
function wordTexts(el: Node, range?: Range): Text[] {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const all: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent && (!range || range.intersectsNode(n))) all.push(n as Text);
  const words = all.filter((n) => !n.parentElement?.closest('.ct-ch'));
  return words.some((n) => n.textContent!.trim()) ? words : all;
}

/**
 * The text a highlight over `span` covers: the words with the spaces between them, without the chords
 * above them (a line of chords only: the chords).
 */
export function spanTexts(root: HTMLElement, span: readonly [string, string]): Text[] {
  const els = spanWords(root, span);
  if (!els.length) return [];
  const range = document.createRange();
  range.setStartBefore(els[0]);
  range.setEndAfter(els[els.length - 1]);
  return wordTexts(range.commonAncestorContainer, range);
}

/** Boxes of text nodes on screen, one per screen line (a line can wrap between two words), relative to `origin`. */
function lineBands(texts: Text[], origin: { left: number; top: number }): Box[] {
  const rects: DOMRect[] = [];
  const range = document.createRange();
  // The spaces between words are covered anyway (a band runs from its first word to its last); one left
  // over at the end of a wrapped line would only stick out.
  for (const n of texts) {
    const t = n.textContent!;
    const start = t.length - t.trimStart().length;
    const end = t.trimEnd().length;
    if (end <= start) continue;
    range.setStart(n, start);
    range.setEnd(n, end);
    for (const r of range.getClientRects()) if (r.width > 0.5 && r.height > 0) rects.push(r);
  }
  rects.sort((a, b) => a.top - b.top || a.left - b.left);
  const bands: Array<{ l: number; r: number; t: number; b: number }> = [];
  for (const r of rects) {
    const mid = (r.top + r.bottom) / 2;
    const band = bands.find((b) => mid > b.t && mid < b.b);
    if (band) {
      band.l = Math.min(band.l, r.left);
      band.r = Math.max(band.r, r.right);
      band.t = Math.min(band.t, r.top);
      band.b = Math.max(band.b, r.bottom);
    } else bands.push({ l: r.left, r: r.right, t: r.top, b: r.bottom });
  }
  return bands.map((b) => ({ x: b.l - origin.left, y: b.t - origin.top, w: b.r - b.l, h: b.b - b.t }));
}

/** Where a highlight over `span` stands, one box per screen line, relative to `origin` (empty: the words are gone). */
export function spanBands(root: HTMLElement, span: readonly [string, string], origin: { left: number; top: number }): Box[] {
  const texts = spanTexts(root, span);
  return texts.some((n) => n.textContent!.trim()) ? lineBands(texts, origin) : [];
}

/**
 * The words a highlighter stroke runs along (points relative to `root`): those of one screen line it
 * covers at least half of, or the one word it lies within. Null for a stroke that does not run along
 * text (up and down, around something, in the margin): it stays a drawn stroke.
 */
export function snapSpan(root: HTMLElement, pts: Point[]): [string, string] | null {
  if (!pts.length) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  if (x1 - x0 < 1.5 * (Math.max(...ys) - Math.min(...ys))) return null;
  const midY = ys.reduce((a, b) => a + b, 0) / ys.length;
  const o = root.getBoundingClientRect();
  const hits = new Map<string, Array<{ w: number; cover: number }>>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-a]')) {
    const k = wordKey(el.dataset.a ?? '');
    if (!k) continue;
    for (const b of lineBands(wordTexts(el), o)) {
      if (midY < b.y - 2 || midY > b.y + b.h + 2) continue;
      const cover = Math.min(b.x + b.w, x1) - Math.max(b.x, x0);
      if (cover > 0 && (cover >= b.w / 2 || (x0 >= b.x && x1 <= b.x + b.w))) {
        const list = hits.get(k.line) ?? [];
        list.push({ w: k.w, cover });
        hits.set(k.line, list);
      }
    }
  }
  let best: [string, Array<{ w: number; cover: number }>] | null = null;
  for (const entry of hits) {
    const sum = (l: Array<{ cover: number }>) => l.reduce((a, h) => a + h.cover, 0);
    if (!best || sum(entry[1]) > sum(best[1])) best = entry;
  }
  if (!best) return null;
  const ws = best[1].map((h) => h.w);
  return [`${best[0]}~${Math.min(...ws)}`, `${best[0]}~${Math.max(...ws)}`];
}

// ---------- Without measuring (print) ----------

/** Path units per em: keeps the rounding of smoothPath fine enough. */
const UNITS = 100;
const num = (n: number) => Math.round(n * 1000) / 1000;
const em = (n: number) => `calc(var(--ct-size) * ${num(n)})`;

/**
 * One annotation as HTML that goes inside its anchor (which gets `position: relative`).
 * Offsets are in units of the chart's font size (--ct-size), so it follows any layout,
 * including the printed page, without measuring anything.
 */
export function annotationHtml(item: Annotation, markerOpacity = 0.36): string {
  const color = annotationColor(item.color);
  if (item.type === 'ink') {
    const pts: Point[] = [];
    for (let i = 0; i + 1 < item.points.length; i += 2) {
      const x = Number(item.points[i]);
      const y = Number(item.points[i + 1]);
      if (Number.isFinite(x) && Number.isFinite(y)) pts.push({ x, y });
    }
    const w = Number(item.width);
    if (!pts.length || !(w > 0)) return '';
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const x0 = Math.min(...xs) - w / 2;
    const y0 = Math.min(...ys) - w / 2;
    const bw = Math.max(...xs) - Math.min(...xs) + w;
    const bh = Math.max(...ys) - Math.min(...ys) + w;
    const d = smoothPath(pts.map((p) => ({ x: p.x * UNITS, y: p.y * UNITS })));
    return (
      `<svg class="ct-ann" viewBox="${num(x0 * UNITS)} ${num(y0 * UNITS)} ${num(bw * UNITS)} ${num(bh * UNITS)}" ` +
      `style="left:${em(x0)};top:${em(y0)};width:${em(bw)};height:${em(bh)}" aria-hidden="true">` +
      `<path d="${d}" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${num(w * UNITS)}" style="stroke:${color}"` +
      `${item.tool === 'marker' ? ` opacity="${markerOpacity}"` : ''}/></svg>`
    );
  }
  const x = Number(item.x);
  const y = Number(item.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !item.text) return '';
  const size = Number(item.size) > 0 ? Number(item.size) : 0.8;
  return `<span class="ct-ann-text" style="left:${em(x)};top:${em(y)};font-size:${em(size)};color:${color}">${esc(item.text)}</span>`;
}

/** Put annotations into a rendered chart (rendered with anchors). */
export function paintAnnotations(root: HTMLElement, items: Annotation[], markerOpacity = 0.36) {
  for (const item of items) {
    // A highlight lies on its words: their text is marked, wherever the printed line wraps.
    if (item.type === 'ink' && item.span) {
      const texts = spanTexts(root, item.span);
      if (texts.some((n) => n.textContent!.trim())) {
        for (const n of texts) {
          const mark = document.createElement('mark');
          mark.className = 'ct-ann-hl';
          mark.style.setProperty('--hl', annotationColor(item.color));
          mark.style.setProperty('--hl-a', String(markerOpacity));
          n.replaceWith(mark);
          mark.append(n);
        }
        continue;
      }
    }
    const el = findAnchor(root, item.anchor);
    if (!el) continue;
    el.classList.add('ct-ann-at');
    el.insertAdjacentHTML('beforeend', annotationHtml(item, markerOpacity));
  }
}
