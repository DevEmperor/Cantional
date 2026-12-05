/**
 * The source line under a song (authors, copyright, CCLI number) never stands alone in a column, so never
 * alone on a page either. When it would, the song is set a little tighter, step by step, until the line
 * fits under the last section: first only the space above the line, then the gaps between sections, then
 * the line spacing, and only at the end the type. Used by the pages of the song view and by printing.
 */

interface Step {
  /** Space above the source line and below the last section taken out. */
  foot: boolean;
  /** Factors for the section gap, the line spacing and the type size. */
  gap: number;
  lh: number;
  size: number;
}

const STEPS: Step[] = [
  { foot: false, gap: 1, lh: 1, size: 1 },
  { foot: true, gap: 1, lh: 1, size: 1 },
  { foot: true, gap: 0.6, lh: 1, size: 1 },
  { foot: true, gap: 0.35, lh: 0.94, size: 1 },
  { foot: true, gap: 0.35, lh: 0.94, size: 0.95 },
  { foot: true, gap: 0.35, lh: 0.94, size: 0.9 },
  { foot: true, gap: 0.35, lh: 0.94, size: 0.85 },
  { foot: true, gap: 0.35, lh: 0.94, size: 0.8 },
];

/**
 * The box of the last piece of text in `el`. Text, not the element's own box: a section that runs over a
 * page can leave just its bottom padding on the next page, without a single line.
 */
function lastTextRect(el: HTMLElement): DOMRect | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let found: Node | null = null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent?.trim()) found = n;
  let rects: DOMRectList;
  if (found) {
    const range = document.createRange();
    range.selectNodeContents(found);
    rects = range.getClientRects();
  } else rects = el.getClientRects();
  return rects[rects.length - 1] ?? null;
}

/**
 * The last source line in `root` and the end of its song above it: the last section, or whatever else
 * stands last in the song's body. (When songs are printed one after another, a short song's only section
 * sits together with the title in a wrapper, and the body is empty.)
 */
function parts(root: HTMLElement) {
  const feet = root.querySelectorAll<HTMLElement>('.ct-foot');
  const foot = feet[feet.length - 1] ?? null;
  const ends = foot?.parentElement?.querySelectorAll<HTMLElement>('.ct-sec, .ct-body > *');
  const last = ends?.length ? ends[ends.length - 1] : ((foot?.previousElementSibling as HTMLElement | null | undefined) ?? null);
  return { foot, last };
}

/**
 * Whether the last source line in `root` ends in a later column than the last line of the song above it
 * (its end: a long line wraps, and its second half could otherwise slip over alone). `root` is the element
 * the columns flow in; its left edge is where the first column begins, and each column is `column` wide
 * with the gap to the next. Pages are whole numbers of columns, so this counts across pages too.
 */
export function footAlone(root: HTMLElement, column: number): boolean {
  const { foot, last } = parts(root);
  if (!foot || !last) return false;
  const a = lastTextRect(foot);
  const b = lastTextRect(last);
  if (!a || !b) return false;
  const left = root.getBoundingClientRect().left;
  const index = (r: DOMRect) => Math.floor((r.left - left + 1) / column);
  return index(a) > index(b);
}

/** An element whose type and spacing a step changes, with its values as designed. */
interface Target {
  el: HTMLElement;
  size: number;
  lh: number;
  gap: string;
}

/**
 * What a step changes: the flow itself, or, when several songs run one after another in it, each song,
 * because every song sets its own type size and line spacing.
 */
function targets(root: HTMLElement): HTMLElement[] {
  const songs = root.querySelectorAll<HTMLElement>('.ct');
  return songs.length ? [...songs] : [root];
}

function measured(root: HTMLElement): Target[] {
  return targets(root).map((el) => {
    const cs = getComputedStyle(el);
    return { el, size: parseFloat(cs.fontSize), lh: parseFloat(cs.getPropertyValue('--ct-lh')) || 0, gap: cs.getPropertyValue('--ct-secgap').trim() };
  });
}

/** Sets the song in `root` (the element the columns flow in) to a step; 0 is the song as designed. */
function apply(root: HTMLElement, k: number, list: Target[]) {
  const s = STEPS[k];
  const { foot, last } = parts(root);
  if (foot) foot.style.marginTop = s.foot ? '.3em' : '';
  if (last) last.style.marginBottom = s.foot ? '0' : '';
  for (const t of list) {
    if (s.gap !== 1 && t.gap) t.el.style.setProperty('--ct-secgap', `calc(${t.gap} * ${s.gap})`);
    else t.el.style.removeProperty('--ct-secgap');
    if (s.lh !== 1 && t.lh) t.el.style.lineHeight = String(t.lh * s.lh);
    else t.el.style.removeProperty('line-height');
    if (s.size !== 1 && t.size) t.el.style.fontSize = `${t.size * s.size}px`;
    else t.el.style.removeProperty('font-size');
  }
}

/** Puts the song in `root` back as designed (also for scrolling, where there are no pages). */
export function unsqueeze(root: HTMLElement) {
  apply(root, 0, targets(root).map((el) => ({ el, size: 0, lh: 0, gap: '' })));
}

/**
 * Tightens the song in `root` as far as needed so its source line shares a column with the song, and
 * returns the step used (0: nothing changed). `column` is the width of a column plus the gap after it.
 * Starts from the song as designed, so it can be called after every change of size or text. Works
 * synchronously: each step is measured before the next, without a frame in between, so nothing flickers.
 */
export function squeezeFoot(root: HTMLElement, column: number): number {
  unsqueeze(root);
  if (!footAlone(root, column)) return 0;
  const list = measured(root);
  for (let k = 1; k < STEPS.length; k++) {
    apply(root, k, list);
    if (!footAlone(root, column)) return k;
  }
  return STEPS.length - 1;
}
