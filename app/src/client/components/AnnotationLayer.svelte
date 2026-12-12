<script lang="ts">
  import type { Annotation, InkAnnotation, TextAnnotation } from '@cantional/sync';
  import { tick, untrack } from 'svelte';
  import {
    annotationColor,
    MARKER_WIDTH,
    boxGap,
    centreOf,
    distToPolyline,
    findAnchor,
    inLasso,
    nearestAnchor,
    noteOf,
    shownExtent,
    simplify,
    smoothPath,
    snapSpan,
    spanBands,
    unionBox,
    type AnnotationEditor,
    type Box,
    type Layer,
    type Point,
  } from '../lib/annotations.svelte.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import { uid } from '../lib/util.ts';

  let {
    flow,
    layers,
    editable,
    editor,
    editing,
    em,
    layoutKey,
    scrollMode,
    dark = false,
    pageClip = null,
    column = null,
  }: {
    /** The element that holds the chart (and moves with the pages). */
    flow: HTMLElement | undefined;
    layers: Record<Layer, Annotation[]>;
    editable: Record<Layer, boolean>;
    editor: AnnotationEditor;
    editing: boolean;
    /** Font size of the chart in px: all offsets are stored in em. */
    em: number;
    /** Changes whenever the chart is laid out anew. */
    layoutKey: unknown;
    /** Scroll mode: two fingers scroll while drawing. */
    scrollMode: boolean;
    /** Dark page: the highlighter needs more colour to show. */
    dark?: boolean;
    /**
     * Pages mode: the page on screen, the distance from one page to the next, the width of a page's
     * columns, and how far a mark may reach beyond them without showing on the neighbouring page.
     */
    pageClip?: { index: number; count: number; step: number; width: number; over: number } | null;
    /**
     * Where the columns stand on the flow (the first begins at its left edge), so a note that its word
     * has carried onto the next column's text can be moved back into its own (see keepInColumns).
     */
    column?: { step: number; width: number } | null;
  } = $props();
  const markerOpacity = $derived(dark ? 0.5 : 0.36);

  type Placed = {
    key: string;
    layer: Layer;
    item: Annotation;
    /** "<layer>|<note>": the same for every item of one note (see noteOf). */
    note: string;
    /** Anchor position in px (relative to the flow), and the anchored word's box. */
    ax: number;
    ay: number;
    abox: Box;
    pts?: Point[];
    d?: string;
    /** A highlight lying on words: one box per screen line. */
    bands?: Box[];
    box: Box;
  };
  type At = { key: string; x: number; y: number };

  let size = $state({ w: 0, h: 0 });
  let placed = $state<Placed[]>([]);
  // State, so that binding the text boxes into it is a tracked write (elements themselves are not proxied).
  let texts = $state<Record<string, HTMLElement>>({});

  // A mark hangs on a word, but it may reach beyond its page: a circle around the first word of the
  // next page would show at the edge of this one. So marks of the pages not on screen are cut off
  // where the neighbouring page begins; those of the page on screen stay whole.
  // With "keep the last column" the screen does not move by whole pages: then the pieces are columns,
  // `count` of them on screen from `index` on.
  const pageOf = (p: Placed) => (pageClip ? Math.floor((p.ax + 1) / pageClip.step) : 0);
  const onScreen = (n: number) => !pageClip || (n >= pageClip.index && n < pageClip.index + pageClip.count);
  const clipPages = $derived(pageClip ? [...new Set(placed.map(pageOf))].filter((n) => !onScreen(n)) : []);
  const clipId = (n: number) => `ann-page-${n}`;
  const clipOf = (p: Placed) => (onScreen(pageOf(p)) ? undefined : `url(#${clipId(pageOf(p))})`);
  /** The same cut for a text box, as CSS (texts are elements, not part of the drawing). */
  function textClip(p: Placed): string | undefined {
    if (!pageClip || onScreen(pageOf(p))) return undefined;
    const from = pageOf(p) * pageClip.step - pageClip.over;
    const to = from + pageClip.width + 2 * pageClip.over;
    const left = Math.max(0, from - p.box.x);
    const right = Math.max(0, p.box.x + p.box.w - to);
    return left || right ? `inset(0 ${right}px 0 ${left}px)` : undefined;
  }

  // ---------- Layout ----------
  function layout() {
    if (!flow) return;
    size = { w: flow.scrollWidth, h: flow.scrollHeight };
    const f = flow.getBoundingClientRect();
    const out: Placed[] = [];
    for (const layer of ['team', 'me'] as Layer[]) {
      for (const item of layers[layer]) {
        const el = findAnchor(flow, item.anchor);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const ax = r.left - f.left;
        const ay = r.top - f.top;
        const base = { key: `${layer}|${item.id}`, layer, item, note: `${layer}|${noteOf(item)}`, ax, ay, abox: shownBox(el, f) };
        if (item.type === 'ink') {
          // A highlight on words covers them wherever they stand now; its stroke as drawn only when they are gone.
          const bands = item.span ? spanBands(flow, item.span, f) : [];
          if (bands.length) {
            const pts = bands.flatMap((b) => [
              { x: b.x, y: b.y + b.h / 2 },
              { x: b.x + b.w, y: b.y + b.h / 2 },
            ]);
            out.push({ ...base, pts, bands, box: unionBox(bands) });
            continue;
          }
          const pts: Point[] = [];
          for (let i = 0; i < item.points.length; i += 2) pts.push({ x: ax + item.points[i] * em, y: ay + item.points[i + 1] * em });
          out.push({ ...base, pts, d: smoothPath(pts), box: inkBox(pts, item.width * em) });
        } else {
          const x = ax + item.x * em;
          const y = ay + item.y * em;
          const tx = texts[base.key];
          out.push({ ...base, box: { x, y, w: tx?.offsetWidth ?? em * 4, h: tx?.offsetHeight ?? em } });
        }
      }
    }
    keepInColumns(out, f);
    placed = out;
  }

  function inkBox(pts: Point[], width: number): Box {
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const pad = width / 2;
    return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
  }

  /**
   * A note hangs on one word. When the words move (another key, text size or column width), a note
   * written beside a line can come to stand over the text of the next column, or run onto the next page.
   * Then it is moved back towards its own column, just as far as needed. Over empty room (an empty
   * column, the margin) it stays as drawn; highlights lie on their words and never move.
   */
  function keepInColumns(list: Placed[], f: DOMRect) {
    if (!column || !flow || !list.length) return;
    const { step, width } = column;
    const over = Math.max(0, (step - width) / 2);
    const colOf = (x: number) => Math.floor((x + 1) / step);
    // The song's text, piece by piece (a section can run over into the next column).
    const blocks: Box[] = [];
    for (const el of flow.querySelectorAll<HTMLElement>('.ct-head, .ct-sec, .ct-foot, .tp-body > *'))
      for (const r of el.getClientRects()) if (r.width && r.height) blocks.push({ x: r.left - f.left, y: r.top - f.top, w: r.width, h: r.height });
    const notes = new Map<string, Placed[]>();
    for (const p of list) if (!p.bands) notes.set(p.note, [...(notes.get(p.note) ?? []), p]);
    for (const members of notes.values()) {
      const box = unionBox(members.map((p) => p.box));
      const col = colOf(members[0].ax);
      const left = col * step - over;
      const right = col * step + width + over;
      const onText = (x0: number, x1: number) => blocks.some((b) => colOf(b.x) !== col && b.x < x1 && b.x + b.w > x0 && b.y < box.y + box.h && b.y + b.h > box.y);
      let dx = 0;
      if (box.x + box.w > right && onText(right, box.x + box.w)) dx = right - (box.x + box.w);
      // Wider than the column: it starts where the column starts.
      if (box.x + dx < left && (dx || onText(box.x, left))) dx = left - box.x;
      if (!dx) continue;
      for (const p of members) {
        p.box = { ...p.box, x: p.box.x + dx };
        if (p.pts) p.pts = p.pts.map((q) => ({ x: q.x + dx, y: q.y }));
        if (p.d) p.d = smoothPath(p.pts!);
      }
    }
  }

  $effect(() => {
    layoutKey;
    layers;
    em;
    column;
    if (!flow) return;
    const f = flow;
    let raf = requestAnimationFrame(() => {
      layout();
      // Text boxes know their size only once drawn.
      raf = requestAnimationFrame(layout);
    });
    const ro = new ResizeObserver(() => requestAnimationFrame(layout));
    ro.observe(f);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  });

  // ---------- Anchors ----------
  const r2 = (n: number) => Math.round(n * 100) / 100;

  /** Points relative to an anchor, in em (a single point becomes a dot). */
  function rel(pts: Point[], a: { x: number; y: number }): number[] {
    const out = pts.flatMap((p) => [r2((p.x - a.x) / em), r2((p.y - a.y) / em)]);
    if (out.length === 2) out.push(out[0] + 0.01, out[1]);
    return out;
  }

  /** Where an anchor stands (relative to the flow), with the key of the word actually found. */
  function anchorAt(key: string): At | null {
    const el = flow && findAnchor(flow, key);
    if (!el) return null;
    const f = flow!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { key: el.dataset.a ?? key, x: r.left - f.left, y: r.top - f.top };
  }

  /** What an anchored element shows as the word a note hangs on (with its chord; a section's name). */
  function shownBox(el: HTMLElement, f: DOMRect): Box {
    const e = shownExtent(el);
    const r = e ?? el.getBoundingClientRect();
    return { x: r.left - f.left, y: r.top - f.top, w: r.right - r.left, h: r.bottom - r.top };
  }

  /** The same for an anchor key (relative to the flow). */
  function wordBox(key: string): Box | null {
    const el = flow && findAnchor(flow, key);
    return el ? shownBox(el, flow!.getBoundingClientRect()) : null;
  }

  /** An item as it stands now (moved by dx, dy), hung on another anchor; with `group` in another note. */
  function reanchor(p: Placed, a: At, dx = 0, dy = 0, group?: string): Annotation {
    const g = group === undefined ? {} : { group };
    if (p.item.type === 'ink') return { ...p.item, ...g, anchor: a.key, points: rel(p.pts!.map((q) => ({ x: q.x + dx, y: q.y + dy })), a) };
    return { ...p.item, ...g, anchor: a.key, x: r2((p.box.x + dx - a.x) / em), y: r2((p.box.y + dy - a.y) / em) };
  }

  // ---------- Input ----------
  let live = $state<Point[] | null>(null);
  let erasing = $state<Set<string>>(new Set());
  /** Moving the selection; `key` is the item that was grabbed. */
  let drag = $state<{ key: string; from: Point; dx: number; dy: number } | null>(null);
  /** Line drawn around items to select them. */
  let lasso = $state<Point[] | null>(null);
  const chosen = $derived(new Set(editor.selected));
  let edit = $state<{ key: string | null; x: number; y: number } | null>(null);
  /** Kept apart from `edit`, so the field never reads from a closed edit. */
  let editText = $state('');
  let input: HTMLTextAreaElement | undefined = $state();
  let penSeen = false;
  const touches = new Map<number, Point>();
  let pan: { y: number } | null = null;
  let downAt: Point | null = null;
  /**
   * The note being written. A stroke begun soon after the last one and close to it belongs to the same
   * note: the letters of a word, an arrow and its text.
   */
  let writing = $state<{ note: string; at: number } | null>(null);
  const JOIN_MS = 1500;
  const JOIN_EM = 1.5;
  let downTime = 0;
  /** The dot on a note's word being dragged onto another word. */
  let pinDrag = $state<{ note: string; x: number; y: number } | null>(null);

  function local(e: PointerEvent): Point {
    const f = flow!.getBoundingClientRect();
    return { x: e.clientX - f.left, y: e.clientY - f.top };
  }

  const items = (layer: Layer) => layers[layer];
  const active = $derived(editable[editor.layer] ? editor.layer : null);

  function hit(p: Point, onlyActive = true): Placed | null {
    let best: Placed | null = null;
    let bestD = Infinity;
    const toBox = (b: Box) => Math.hypot(p.x < b.x ? b.x - p.x : p.x > b.x + b.w ? p.x - b.x - b.w : 0, p.y < b.y ? b.y - p.y : p.y > b.y + b.h ? p.y - b.y - b.h : 0);
    for (const pl of placed) {
      if (onlyActive && pl.layer !== active) continue;
      let d: number;
      if (pl.bands) d = Math.min(...pl.bands.map(toBox));
      else if (pl.item.type === 'ink' && pl.pts) d = distToPolyline(p, pl.pts) - ((pl.item as InkAnnotation).width * em) / 2;
      else d = toBox(pl.box);
      if (d < bestD) {
        bestD = d;
        best = pl;
      }
    }
    return best && bestD <= 10 ? best : null;
  }

  /** The keys of every item of the notes these items belong to. */
  const wholeNotes = (keys: Iterable<string>) => {
    const notes = new Set(placed.filter((p) => [...keys].includes(p.key)).map((p) => p.note));
    return placed.filter((p) => notes.has(p.note)).map((p) => p.key);
  };

  function onDown(e: PointerEvent) {
    if (!editing || !flow) return;
    if (e.pointerType === 'pen') penSeen = true;
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        // Two fingers: no drawing, but scrolling in scroll mode.
        live = null;
        drag = null;
        pinDrag = null;
        pan = scrollMode ? { y: midY() } : null;
        return;
      }
      // With a pencil, fingers do not draw (palm on the screen).
      if (penSeen) return;
    }
    if (touches.size > 1) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Pointer already gone.
    }
    const p = local(e);
    downAt = p;
    downTime = performance.now();
    const tool = editor.tool;
    if (!active && tool !== 'select') return;
    if (tool === 'pen' || tool === 'marker') live = [p];
    else if (tool === 'eraser') {
      erasing = new Set();
      eraseAt(p);
    } else if (tool === 'select') {
      // The dot on the word a note hangs on: dragged onto another word, the note hangs there.
      const pin = shown.find((s) => s.pin && Math.hypot(p.x - s.pin.x, p.y - s.pin.y) < 18);
      if (pin) {
        pinDrag = { note: pin.note, x: p.x, y: p.y };
        return;
      }
      const h = hit(p);
      if (h) {
        // A note is chosen as a whole. Shift adds or removes one; grabbing a selected note moves the whole selection.
        const keys = wholeNotes([h.key]);
        const on = editor.selected.includes(h.key);
        if (e.shiftKey) editor.selected = on ? editor.selected.filter((k) => !keys.includes(k)) : [...new Set([...editor.selected, ...keys])];
        else if (!on) editor.selected = keys;
        if (editor.selected.includes(h.key)) drag = { key: h.key, from: p, dx: 0, dy: 0 };
      } else {
        if (!e.shiftKey) editor.selected = [];
        lasso = [p];
      }
    }
  }

  function midY(): number {
    const ys = [...touches.values()].map((t) => t.y);
    return ys.reduce((a, b) => a + b, 0) / ys.length;
  }

  function onMove(e: PointerEvent) {
    if (!editing || !flow) return;
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pan && touches.size === 2) {
        const y = midY();
        window.scrollBy(0, pan.y - y);
        pan.y = y;
        return;
      }
    }
    if (live) {
      const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
      const next = [...live];
      for (const ev of evs.length ? evs : [e]) next.push(local(ev));
      live = next;
    } else if (pinDrag) pinDrag = { ...pinDrag, ...local(e) };
    else if (lasso) lasso = [...lasso, local(e)];
    else if (editor.tool === 'eraser' && downAt) eraseAt(local(e));
    else if (drag) {
      const p = local(e);
      drag = { ...drag, dx: p.x - drag.from.x, dy: p.y - drag.from.y };
    }
  }

  function onUp(e: PointerEvent) {
    if (e.pointerType === 'touch') {
      touches.delete(e.pointerId);
      if (touches.size < 2) pan = null;
    }
    if (!editing || !flow) return;
    const p = local(e);
    const tool = editor.tool;
    if (live && active) finishStroke(live);
    else if (pinDrag && active) dropPin(pinDrag.note, p);
    else if (tool === 'eraser' && erasing.size && active) {
      const gone = erasing;
      editor.commit(active, items(active).filter((it) => !gone.has(`${active}|${it.id}`)));
    } else if (tool === 'select' && lasso) {
      const caught = wholeNotes(placed.filter((pl) => pl.layer === active && inLasso(lasso!, pl.box, pl.pts)).map((pl) => pl.key));
      editor.selected = e.shiftKey ? [...new Set([...editor.selected, ...caught])] : caught;
    } else if (tool === 'select' && drag) {
      if (Math.hypot(drag.dx, drag.dy) > 3) moveItems(editor.selected, drag.dx, drag.dy);
      else {
        const pl = placed.find((x) => x.key === drag!.key);
        // A second tap on a selected text opens it for editing.
        if (pl?.item.type === 'text' && wasSelected.has(pl.key)) openText(pl);
      }
    } else if (tool === 'text' && downAt && Math.hypot(p.x - downAt.x, p.y - downAt.y) < 8 && active) {
      const h = hit(p);
      if (h?.item.type === 'text') openText(h);
      else void startText(p);
    }
    wasSelected = new Set(editor.selected);
    live = null;
    lasso = null;
    drag = null;
    pinDrag = null;
    erasing = new Set();
    downAt = null;
  }
  let wasSelected = new Set<string>();

  function onCancel(e: PointerEvent) {
    touches.delete(e.pointerId);
    pan = null;
    live = null;
    lasso = null;
    drag = null;
    pinDrag = null;
    erasing = new Set();
    downAt = null;
  }

  function eraseAt(p: Point) {
    const h = hit(p);
    if (h && h.layer === active && !erasing.has(h.key)) erasing = new Set([...erasing, h.key]);
  }

  /**
   * Stroke done. A highlighter stroke along a line lies on its words. Any other stroke joins the note
   * being written when it began soon after the last stroke and close to it, or begins a note of its own.
   * A note hangs on the word nearest its middle, all its strokes on the same one, so it moves as one piece.
   */
  function finishStroke(pts: Point[]) {
    if (!flow || !active) return;
    const marker = editor.tool === 'marker';
    const width = marker ? MARKER_WIDTH : editor.penWidth;
    const thin = simplify(pts, 0.6);
    const box = inkBox(thin, width * em);
    const base = { id: uid(10), type: 'ink' as const, tool: marker ? ('marker' as const) : ('pen' as const), color: editor.color, width };
    const span = marker ? snapSpan(flow, thin) : null;
    const at = span && anchorAt(span[0]);
    if (span && at) {
      editor.commit(active, [...items(active), { ...base, anchor: span[0], points: rel(thin, at), group: uid(10), span }]);
      writing = null;
      return;
    }
    const open = writing && writing.note.startsWith(active + '|') && downTime - writing.at < JOIN_MS ? writing : null;
    const members = open ? placed.filter((m) => m.note === open.note && !m.bands) : [];
    const join = members.length > 0 && boxGap(unionBox(members.map((m) => m.box)), box) < JOIN_EM * em;
    const group = join ? open!.note.slice(active.length + 1) : uid(10);
    const a = nearestAnchor(flow, centreOf(join ? unionBox([...members.map((m) => m.box), box]) : box));
    if (!a) return;
    const moved = new Map(join ? members.map((m) => [m.item.id, reanchor(m, a)]) : []);
    const item: InkAnnotation = { ...base, anchor: a.key, points: rel(thin, a), group };
    editor.commit(active, [...items(active).map((it) => moved.get(it.id) ?? it), item]);
    writing = { note: `${active}|${group}`, at: performance.now() };
  }

  /** Moved with the select tool: each note hangs on the word nearest its new middle (one undo step). */
  function moveItems(keys: string[], dx: number, dy: number) {
    if (!flow || !active) return;
    const moved = new Map<string, Annotation>();
    const notes = new Map<string, Placed[]>();
    for (const p of placed) {
      if (p.layer !== active || !keys.includes(p.key)) continue;
      if (p.bands) moved.set(p.item.id, moveSpan(p, dx, dy));
      else notes.set(p.note, [...(notes.get(p.note) ?? []), p]);
    }
    for (const members of notes.values()) {
      const c = centreOf(unionBox(members.map((m) => m.box)));
      const a = nearestAnchor(flow, { x: c.x + dx, y: c.y + dy });
      if (a) for (const m of members) moved.set(m.item.id, reanchor(m, a, dx, dy));
    }
    if (moved.size) editor.commit(active, items(active).map((it) => moved.get(it.id) ?? it));
  }

  /** A highlight moved: it lies on the words under it now, or becomes a drawn stroke where there are none. */
  function moveSpan(p: Placed, dx: number, dy: number): Annotation {
    const b = p.bands![0];
    const y = b.y + b.h / 2 + dy;
    const line = [
      { x: b.x + dx, y },
      { x: b.x + b.w + dx, y },
    ];
    const span = snapSpan(flow!, line);
    const a = (span && anchorAt(span[0])) || nearestAnchor(flow!, line[0]);
    if (!a) return p.item;
    const item = { ...(p.item as InkAnnotation), anchor: a.key, points: rel(line, a) };
    if (span) item.span = span;
    else delete item.span;
    return item;
  }

  /** The dot dropped on another word: the note hangs there now and stays where it is. */
  function dropPin(note: string, p: Point) {
    const a = flow && nearestAnchor(flow, p);
    const members = placed.filter((m) => m.note === note && m.layer === active);
    if (!a || !active || !members.length || members.every((m) => m.item.anchor === a.key)) return;
    const moved = new Map(members.map((m) => [m.item.id, reanchor(m, a)]));
    editor.commit(active, items(active).map((it) => moved.get(it.id) ?? it));
  }

  /** The selected notes become one, hung on the word nearest the middle of them all. */
  function mergeSelected() {
    if (!flow || !active) return;
    const sel = placed.filter((p) => p.layer === active && chosen.has(p.key));
    if (new Set(sel.map((p) => p.note)).size < 2) return;
    const a = nearestAnchor(flow, centreOf(unionBox(sel.map((p) => p.box))));
    if (!a) return;
    const group = uid(10);
    const moved = new Map(sel.map((p) => [p.item.id, reanchor(p, a, 0, 0, group)]));
    editor.commit(active, items(active).map((it) => moved.get(it.id) ?? it));
  }

  /** The selected note becomes one note per stroke, each hung on the word nearest its own middle. */
  function splitSelected() {
    if (!flow || !active) return;
    const sel = placed.filter((p) => p.layer === active && chosen.has(p.key));
    if (new Set(sel.map((p) => p.note)).size !== 1 || sel.length < 2) return;
    const moved = new Map<string, Annotation>();
    for (const p of sel) {
      const a = p.bands ? anchorAt(p.item.anchor) : nearestAnchor(flow, centreOf(p.box));
      moved.set(p.item.id, a ? reanchor(p, a, 0, 0, uid(10)) : { ...p.item, group: uid(10) });
    }
    editor.commit(active, items(active).map((it) => moved.get(it.id) ?? it));
  }

  $effect(() => {
    editor.merge = mergeSelected;
    editor.split = splitSelected;
  });
  $effect(() => {
    const sel = placed.filter((p) => p.layer === active && chosen.has(p.key));
    const notes = new Set(sel.map((p) => p.note)).size;
    editor.canMerge = notes > 1;
    editor.canSplit = notes === 1 && sel.length > 1;
  });

  // Notes from before 0.33 are one stroke each. The first time they are opened for drawing, strokes that
  // touch become one note, and a highlighter stroke along a line lies on its words. Every other stroke
  // becomes a note of its own, so this happens once.
  let adopted = false;
  $effect(() => {
    if (!editing) {
      adopted = false;
      return;
    }
    const list = placed;
    if (adopted || !list.length) return;
    untrack(() => {
      adopted = true;
      adoptOld(list);
    });
  });

  function adoptOld(list: Placed[]) {
    if (!flow) return;
    let changed = 0;
    for (const layer of ['me', 'team'] as Layer[]) {
      if (!editable[layer]) continue;
      const old = list.filter((p) => p.layer === layer && !p.item.group);
      if (!old.length) continue;
      const next = new Map<string, Annotation>();
      const rest: Placed[] = [];
      for (const p of old) {
        const span = p.item.type === 'ink' && p.item.tool === 'marker' && p.pts ? snapSpan(flow, p.pts) : null;
        if (span) {
          next.set(p.item.id, { ...(p.item as InkAnnotation), group: uid(10), span });
          changed++;
        } else rest.push(p);
      }
      // Everything connected (touching, or nearly) is one note.
      const root = rest.map((_, i) => i);
      const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
      for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) if (boxGap(rest[i].box, rest[j].box) < em * 0.3) root[find(i)] = find(j);
      const sets = new Map<number, Placed[]>();
      rest.forEach((p, i) => sets.set(find(i), [...(sets.get(find(i)) ?? []), p]));
      for (const members of sets.values()) {
        const group = uid(10);
        if (members.length < 2) {
          next.set(members[0].item.id, { ...members[0].item, group });
          continue;
        }
        const a = nearestAnchor(flow, centreOf(unionBox(members.map((m) => m.box))));
        for (const m of members) next.set(m.item.id, a ? reanchor(m, a, 0, 0, group) : { ...m.item, group });
        changed++;
      }
      editor.adopt(layer, items(layer).map((it) => next.get(it.id) ?? it));
    }
    if (changed) toast(t('ann.adopted'), 'info', { ms: 7000 });
  }

  // ---------- What the notes hang on ----------

  /**
   * While drawing, the word a note hangs on is shown: tinted, with a dot that can be dragged onto another
   * word, and a dotted line to the note when it stands apart. For the selected notes, and for the note
   * just written. Highlights lie on their words and need none.
   */
  const shown = $derived.by(() => {
    if (!editing) return [];
    const notes = new Set(placed.filter((p) => chosen.has(p.key)).map((p) => p.note));
    if (writing && (editor.tool === 'pen' || editor.tool === 'marker')) notes.add(writing.note);
    const out: Array<{ note: string; box: Box; word: Box | null; pin: Point | null; tie: [Point, Point] | null }> = [];
    for (const note of notes) {
      const members = placed.filter((p) => p.note === note && !p.bands);
      if (!members.length) continue;
      let box = unionBox(members.map((m) => m.box));
      let word: Box | null = members[0].abox;
      let pin: Point | null = null;
      if (pinDrag?.note === note) {
        const a = flow && nearestAnchor(flow, pinDrag);
        word = a ? wordBox(a.key) : null;
        pin = { x: pinDrag.x, y: pinDrag.y };
      } else if (drag && members.some((m) => chosen.has(m.key))) {
        box = { ...box, x: box.x + drag.dx, y: box.y + drag.dy };
        const a = flow && nearestAnchor(flow, centreOf(box));
        word = a ? wordBox(a.key) : null;
      }
      if (word && !pin) pin = { x: word.x, y: word.y + word.h };
      const near = pin && { x: Math.max(box.x, Math.min(pin.x, box.x + box.w)), y: Math.max(box.y, Math.min(pin.y, box.y + box.h)) };
      const tie: [Point, Point] | null = pin && near && Math.hypot(near.x - pin.x, near.y - pin.y) > 8 ? [pin, near] : null;
      out.push({ note, box, word, pin, tie });
    }
    return out;
  });

  /** Frames around the selected notes. */
  const frames = $derived.by(() => {
    if (!editing) return [];
    const notes = new Map<string, Box[]>();
    for (const p of placed) if (chosen.has(p.key)) notes.set(p.note, [...(notes.get(p.note) ?? []), ...(p.bands ?? [p.box])]);
    return [...notes].map(([note, boxes]) => ({ note, box: unionBox(boxes) }));
  });

  // The chart moves by transform: the browser must not scroll it to the input field.
  async function startText(p: Point) {
    edit = { key: null, x: p.x, y: p.y - em * 0.5 };
    editText = '';
    await tick();
    input?.focus({ preventScroll: true });
  }

  async function openText(pl: Placed) {
    const tx = pl.item as TextAnnotation;
    edit = { key: pl.key, x: pl.box.x, y: pl.box.y };
    editText = tx.text;
    if (!editor.selected.includes(pl.key)) editor.selected = wholeNotes([pl.key]);
    await tick();
    input?.focus({ preventScroll: true });
  }

  function commitText() {
    const e = edit;
    edit = null;
    if (!e || !flow || !active) return;
    const text = editText.trim();
    const existing = e.key ? placed.find((x) => x.key === e.key) : undefined;
    if (existing) {
      const list = items(active);
      if (!text) editor.commit(active, list.filter((it) => it.id !== existing.item.id));
      else if (text !== (existing.item as TextAnnotation).text) editor.commit(active, list.map((it) => (it.id === existing.item.id ? { ...(it as TextAnnotation), text } : it)));
      return;
    }
    if (!text) return;
    const a = nearestAnchor(flow, { x: e.x, y: e.y + em * 0.5 });
    if (!a) return;
    const item: TextAnnotation = { id: uid(10), type: 'text', color: editor.color, group: uid(10), anchor: a.key, x: r2((e.x - a.x) / em), y: r2((e.y - a.y) / em), text };
    editor.commit(active, [...items(active), item]);
  }

  function textKey(ev: KeyboardEvent) {
    if (ev.key === 'Escape') {
      edit = null;
      ev.preventDefault();
    } else if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      commitText();
    }
  }

  const colorOf = annotationColor;
  const moving = (key: string) => !!drag && chosen.has(key);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="ann"
  class:editing
  style:width="{size.w}px"
  style:height="{size.h}px"
  onpointerdown={onDown}
  onpointermove={onMove}
  onpointerup={onUp}
  onpointercancel={onCancel}
>
  <svg width={size.w} height={size.h} aria-hidden="true">
    {#if pageClip && clipPages.length}
      <defs>
        {#each clipPages as n (n)}
          <clipPath id={clipId(n)} clipPathUnits="userSpaceOnUse">
            <rect x={n * pageClip.step - pageClip.over} y="-50" width={pageClip.width + 2 * pageClip.over} height={size.h + 100} />
          </clipPath>
        {/each}
      </defs>
    {/if}
    {#if editing}
      <!-- Under the notes: the word each shown note hangs on. -->
      {#each shown as s (s.note)}
        {#if s.word}<rect class="word" x={s.word.x - 3} y={s.word.y - 1} width={s.word.w + 6} height={s.word.h + 2} rx="4" />{/if}
      {/each}
    {/if}
    {#each placed as p (p.key)}
      {#if p.bands}
        {#each p.bands as b, i (i)}
          <rect
            class="hl"
            x={b.x - 1}
            y={b.y}
            width={b.w + 2}
            height={b.h}
            rx="2"
            style:fill={colorOf(p.item.color)}
            opacity={erasing.has(p.key) ? 0.15 * markerOpacity : markerOpacity}
            transform={moving(p.key) ? `translate(${drag!.dx} ${drag!.dy})` : undefined}
            clip-path={clipOf(p)}
          />
        {/each}
      {:else if p.d && p.item.type === 'ink'}
        <path
          d={p.d}
          fill="none"
          stroke-linecap="round"
          stroke-linejoin="round"
          style:stroke={colorOf(p.item.color)}
          stroke-width={p.item.width * em}
          opacity={erasing.has(p.key) ? 0.15 : p.item.tool === 'marker' ? markerOpacity : 1}
          transform={moving(p.key) ? `translate(${drag!.dx} ${drag!.dy})` : undefined}
          clip-path={clipOf(p)}
        />
      {/if}
    {/each}
    {#if live}
      <path
        d={smoothPath(live)}
        fill="none"
        stroke-linecap="round"
        stroke-linejoin="round"
        style:stroke={colorOf(editor.color)}
        stroke-width={(editor.tool === 'marker' ? MARKER_WIDTH : editor.penWidth) * em}
        opacity={editor.tool === 'marker' ? markerOpacity : 1}
      />
    {/if}
    {#if editing}
      {#each frames as fr (fr.note)}
        <rect
          x={fr.box.x - 4 + (drag?.dx ?? 0)}
          y={fr.box.y - 4 + (drag?.dy ?? 0)}
          width={fr.box.w + 8}
          height={fr.box.h + 8}
          rx="4"
          fill="none"
          class="sel"
        />
      {/each}
      {#each shown as s (s.note)}
        {#if s.tie}<line class="tie" x1={s.tie[0].x} y1={s.tie[0].y} x2={s.tie[1].x} y2={s.tie[1].y} />{/if}
        {#if s.pin}<circle class="pin" class:held={pinDrag?.note === s.note} cx={s.pin.x} cy={s.pin.y} r={pinDrag?.note === s.note ? 8 : 6} />{/if}
      {/each}
    {/if}
    {#if lasso && lasso.length > 1}
      <path d={'M' + lasso.map((q) => `${Math.round(q.x)} ${Math.round(q.y)}`).join('L') + 'Z'} class="lasso" />
    {/if}
  </svg>
  {#each placed as p (p.key)}
    {#if p.item.type === 'text' && edit?.key !== p.key}
      <div
        bind:this={texts[p.key]}
        class="ann-text"
        data-key={p.key}
        style:left="{p.box.x}px"
        style:top="{p.box.y}px"
        style:color={colorOf(p.item.color)}
        style:font-size="{(p.item.size ?? 0.8) * em}px"
        style:opacity={erasing.has(p.key) ? 0.15 : undefined}
        style:transform={moving(p.key) ? `translate(${drag!.dx}px, ${drag!.dy}px)` : undefined}
        style:clip-path={textClip(p)}
      >
        {p.item.text}
      </div>
    {/if}
  {/each}
  {#if edit}
    <textarea
      bind:this={input}
      bind:value={editText}
      class="ann-input"
      style:left="{edit.x}px"
      style:top="{edit.y}px"
      style:color={colorOf(editor.color)}
      style:font-size="{0.8 * em}px"
      rows="2"
      onblur={commitText}
      onkeydown={textKey}
      onpointerdown={(e) => e.stopPropagation()}
    ></textarea>
  {/if}
</div>

<style>
  .ann {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
    z-index: 2;
  }
  .ann.editing {
    pointer-events: auto;
    touch-action: none;
    cursor: crosshair;
  }
  /* The page's margin on the left and at the top takes the pen too: a line around notes often begins
     there. (Only these two sides: room beyond the right or bottom would count as content and widen the
     flow that the layer takes its size from.) */
  .ann.editing::before {
    content: '';
    position: absolute;
    left: -48px;
    top: -48px;
    right: 0;
    bottom: 0;
  }
  svg {
    position: absolute;
    left: 0;
    top: 0;
    overflow: visible;
  }
  .sel {
    stroke: var(--accent);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }
  /* The word a note hangs on, the dot to move it to another word, and the line to the note. */
  .word {
    fill: var(--accent);
    fill-opacity: 0.16;
    stroke: var(--accent);
    stroke-opacity: 0.45;
    stroke-width: 1;
  }
  .pin {
    fill: var(--accent);
    stroke: var(--ct-bg, #fff);
    stroke-width: 2;
  }
  .tie {
    stroke: var(--accent);
    stroke-width: 1.25;
    stroke-dasharray: 2 3;
    stroke-linecap: round;
  }
  .lasso {
    fill: var(--accent);
    fill-opacity: 0.08;
    stroke: var(--accent);
    stroke-width: 1.5;
    stroke-dasharray: 4 4;
    stroke-linejoin: round;
  }
  .ann-text {
    position: absolute;
    max-width: 18em;
    white-space: pre-wrap;
    line-height: 1.25;
    font-family: var(--ct-font);
    font-weight: 600;
    pointer-events: none;
  }
  .ann-input {
    position: absolute;
    min-width: 10em;
    max-width: 18em;
    padding: 0.15em 0.3em;
    border: 1.5px dashed var(--accent);
    border-radius: 4px;
    background: var(--ct-bg);
    font-family: var(--ct-font);
    font-weight: 600;
    line-height: 1.25;
    resize: none;
    outline: none;
    z-index: 3;
  }
</style>
