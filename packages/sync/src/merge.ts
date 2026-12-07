/**
 * Three-way merge for song texts and set records.
 * The server merges an edit made on an older base with everything that happened since,
 * so nobody has to accept or reject anything.
 */
import type { SetData, SetItem } from './protocol.ts';

interface Hunk {
  /** Range in the base text [s, e). */
  s: number;
  e: number;
  /** Replacement lines from the other text. */
  lines: string[];
}

/** Line diff via LCS after trimming the common prefix and suffix. */
export function diffLines(a: string[], b: string[]): Hunk[] {
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const A = a.slice(pre, a.length - suf);
  const B = b.slice(pre, b.length - suf);
  const n = A.length;
  const m = B.length;
  if (n === 0 && m === 0) return [];
  if (n === 0 || m === 0) return [{ s: pre, e: pre + n, lines: B }];
  // LCS table (songs are short; a few hundred lines at most).
  const w = m + 1;
  const dp = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = A[i] === B[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  const hunks: Hunk[] = [];
  let i = 0;
  let j = 0;
  let cur: Hunk | null = null;
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) {
      if (cur) hunks.push(cur);
      cur = null;
      i++;
      j++;
    } else if (j < m && (i === n || dp[i * w + j + 1] >= dp[(i + 1) * w + j])) {
      cur ??= { s: pre + i, e: pre + i, lines: [] };
      cur.lines.push(B[j]);
      j++;
    } else {
      cur ??= { s: pre + i, e: pre + i, lines: [] };
      i++;
      cur.e = pre + i;
    }
  }
  if (cur) hunks.push(cur);
  return hunks;
}

interface SideHunk extends Hunk {
  side: 0 | 1;
}

function splitText(t: string): { lines: string[]; nl: boolean } {
  const nl = t.endsWith('\n');
  const body = nl ? t.slice(0, -1) : t;
  return { lines: body === '' && nl ? [''] : body.split('\n'), nl };
}

/**
 * Merge `ours` (current server text) and `theirs` (incoming edit), both derived from `base`.
 * Changes to different lines are combined. When both changed the same lines, `theirs`
 * (the later edit) wins. Lines inserted by both at the same place are all kept.
 */
export function merge3(base: string, ours: string, theirs: string): string {
  if (ours === theirs) return ours;
  if (base === ours) return theirs;
  if (base === theirs) return ours;
  const B = splitText(base).lines;
  const O = splitText(ours);
  const T = splitText(theirs);
  const events: SideHunk[] = [
    ...diffLines(B, O.lines).map((h) => ({ ...h, side: 0 as const })),
    ...diffLines(B, T.lines).map((h) => ({ ...h, side: 1 as const })),
  ].sort((x, y) => x.s - y.s || x.e - y.e || x.side - y.side);

  const groups: { s: number; e: number; hunks: SideHunk[] }[] = [];
  for (const h of events) {
    const g = groups[groups.length - 1];
    const overlaps = g && (h.s < g.e || (h.s === g.e && g.s === g.e && h.s === h.e) || (h.s === g.s && h.s === h.e && g.s === g.e));
    if (g && overlaps) {
      g.e = Math.max(g.e, h.e);
      g.hunks.push(h);
    } else {
      groups.push({ s: h.s, e: h.e, hunks: [h] });
    }
  }

  const apply = (g: { s: number; e: number }, hunks: SideHunk[]): string[] => {
    const out: string[] = [];
    let pos = g.s;
    for (const h of hunks) {
      out.push(...B.slice(pos, h.s), ...h.lines);
      pos = h.e;
    }
    out.push(...B.slice(pos, g.e));
    return out;
  };

  const result: string[] = [];
  let pos = 0;
  for (const g of groups) {
    result.push(...B.slice(pos, g.s));
    const mine = g.hunks.filter((h) => h.side === 0);
    const yours = g.hunks.filter((h) => h.side === 1);
    if (!yours.length) result.push(...apply(g, mine));
    else if (!mine.length) result.push(...apply(g, yours));
    else {
      const a = apply(g, mine);
      const b = apply(g, yours);
      if (a.join('\n') === b.join('\n')) result.push(...a);
      else if (g.s === g.e) result.push(...a, ...b);
      else result.push(...b);
    }
    pos = g.e;
  }
  result.push(...B.slice(pos));
  return result.join('\n') + (T.nl || O.nl ? '\n' : '');
}

function equal(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Field-wise merge of records (sets, profiles): a field changed in `theirs` relative to
 * `base` takes `theirs`, otherwise the current value in `ours` is kept.
 */
export function mergeRecord<T extends Record<string, unknown>>(base: T | null | undefined, ours: T, theirs: T): T {
  if (!base) return theirs;
  const out: Record<string, unknown> = { ...ours };
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(base)])) {
    if (!equal(theirs[k], base[k])) {
      if (theirs[k] === undefined) delete out[k];
      else out[k] = theirs[k];
    }
  }
  return out as T;
}

/** Fields of a set entry that hold running text: merged line by line, like a song. */
const TEXT_FIELDS = ['body'] as const;

/**
 * Three-way merge of a set. The set's own fields (title, date, notes) as in `mergeRecord`; its entries one
 * by one, so a planner reordering the songs and someone writing a text page at the same time both keep
 * their work. `ours` is what is stored now, `theirs` the incoming change made on top of `base`.
 *
 * - Order: `theirs` when it moved entries, otherwise `ours`; entries the other side added stay after the
 *   entry they followed there.
 * - An entry removed on one side stays removed, unless the other side changed it meanwhile.
 * - An entry changed on both sides: field by field, and the text of a text page line by line.
 */
export function mergeSet(base: SetData | null | undefined, ours: SetData, theirs: SetData): SetData {
  if (!base) return theirs;
  const { items: baseItems = [], ...baseRest } = base;
  const { items: ourItems = [], ...ourRest } = ours;
  const { items: theirItems = [], ...theirRest } = theirs;
  const out = mergeRecord(baseRest as Record<string, unknown>, ourRest as Record<string, unknown>, theirRest as Record<string, unknown>) as Omit<SetData, 'items'>;

  const inBase = new Map(baseItems.map((x) => [x.id, x]));
  const inOurs = new Map(ourItems.map((x) => [x.id, x]));
  const inTheirs = new Map(theirItems.map((x) => [x.id, x]));

  // Did `theirs` move entries? Compare the order of the entries both it and the base have.
  const baseOrder = baseItems.filter((x) => inTheirs.has(x.id)).map((x) => x.id);
  const theirOrder = theirItems.filter((x) => inBase.has(x.id)).map((x) => x.id);
  const theyMoved = !equal(baseOrder, theirOrder);
  const [first, second] = theyMoved ? [theirItems, ourItems] : [ourItems, theirItems];

  /** The merged entry, or null when it is gone. */
  const resolve = (id: string): SetItem | null => {
    const b = inBase.get(id);
    const o = inOurs.get(id);
    const t = inTheirs.get(id);
    if (!b) return (t ?? o)!;
    if (!o) return t && !equal(t, b) ? t : null;
    if (!t) return !equal(o, b) ? o : null;
    const merged = mergeRecord(b as unknown as Record<string, unknown>, o as unknown as Record<string, unknown>, t as unknown as Record<string, unknown>) as unknown as SetItem;
    for (const f of TEXT_FIELDS) {
      const [bt, ot, tt] = [b[f], o[f], t[f]];
      if (typeof bt === 'string' && typeof ot === 'string' && typeof tt === 'string' && ot !== bt && tt !== bt) merged[f] = merge3(bt, ot, tt);
    }
    return merged;
  };

  const items: SetItem[] = [];
  const placed = new Set<string>();
  for (const x of first) {
    const it = resolve(x.id);
    placed.add(x.id);
    if (it) items.push(it);
  }
  // Entries only the other side has: new ones (or ones the leading side removed but this side changed),
  // after the entry they followed there.
  second.forEach((x, i) => {
    if (placed.has(x.id)) return;
    placed.add(x.id);
    const it = resolve(x.id);
    if (!it) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = items.findIndex((y) => y.id === second[j].id);
      if (k >= 0) {
        at = k + 1;
        break;
      }
    }
    items.splice(at, 0, it);
  });
  return { ...out, items } as SetData;
}

/**
 * Three-way merge of lists of items with ids (annotation layers): items added on either
 * side are kept, items removed on either side stay removed, and an item changed by
 * `theirs` takes that version. Without a base, `theirs` wins.
 */
export function mergeItems<T extends { id: string }>(base: readonly T[] | null | undefined, ours: readonly T[], theirs: readonly T[]): T[] {
  if (!base) return [...theirs];
  const inBase = new Map(base.map((x) => [x.id, x]));
  const inOurs = new Set(ours.map((x) => x.id));
  const inTheirs = new Set(theirs.map((x) => x.id));
  const out: T[] = [];
  for (const x of theirs) {
    const before = inBase.get(x.id);
    // Removed by the other side and left untouched here: stays removed.
    if (before && !inOurs.has(x.id) && equal(before, x)) continue;
    out.push(x);
  }
  // Added by the other side meanwhile.
  for (const x of ours) if (!inTheirs.has(x.id) && !inBase.has(x.id)) out.push(x);
  return out;
}
