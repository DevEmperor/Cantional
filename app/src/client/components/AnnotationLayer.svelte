<script lang="ts">
  import type { Annotation, InkAnnotation, TextAnnotation } from '@cantional/sync';
  import { tick } from 'svelte';
  import {
    annotationColor,
    MARKER_WIDTH,
    distToPolyline,
    findAnchor,
    inLasso,
    nearestAnchor,
    simplify,
    smoothPath,
    type AnnotationEditor,
    type Layer,
    type Point,
  } from '../lib/annotations.svelte.ts';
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
  } = $props();
  const markerOpacity = $derived(dark ? 0.5 : 0.36);

  type Placed = {
    key: string;
    layer: Layer;
    item: Annotation;
    /** Anchor position in px (relative to the flow). */
    ax: number;
    ay: number;
    pts?: Point[];
    d?: string;
    box: { x: number; y: number; w: number; h: number };
  };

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
        const key = `${layer}|${item.id}`;
        if (item.type === 'ink') {
          const pts: Point[] = [];
          for (let i = 0; i < item.points.length; i += 2) pts.push({ x: ax + item.points[i] * em, y: ay + item.points[i + 1] * em });
          const xs = pts.map((p) => p.x);
          const ys = pts.map((p) => p.y);
          const pad = (item.width * em) / 2;
          out.push({
            key,
            layer,
            item,
            ax,
            ay,
            pts,
            d: smoothPath(pts),
            box: { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad },
          });
        } else {
          const x = ax + item.x * em;
          const y = ay + item.y * em;
          const t = texts[key];
          out.push({ key, layer, item, ax, ay, box: { x, y, w: t?.offsetWidth ?? em * 4, h: t?.offsetHeight ?? em } });
        }
      }
    }
    placed = out;
  }

  $effect(() => {
    layoutKey;
    layers;
    em;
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

  function local(e: PointerEvent): Point {
    const f = flow!.getBoundingClientRect();
    return { x: e.clientX - f.left, y: e.clientY - f.top };
  }

  const items = (layer: Layer) => layers[layer];
  const active = $derived(editable[editor.layer] ? editor.layer : null);

  function hit(p: Point, onlyActive = true): Placed | null {
    let best: Placed | null = null;
    let bestD = Infinity;
    for (const pl of placed) {
      if (onlyActive && pl.layer !== active) continue;
      let d: number;
      if (pl.item.type === 'ink' && pl.pts) d = distToPolyline(p, pl.pts) - ((pl.item as InkAnnotation).width * em) / 2;
      else {
        const b = pl.box;
        const dx = p.x < b.x ? b.x - p.x : p.x > b.x + b.w ? p.x - b.x - b.w : 0;
        const dy = p.y < b.y ? b.y - p.y : p.y > b.y + b.h ? p.y - b.y - b.h : 0;
        d = Math.hypot(dx, dy);
      }
      if (d < bestD) {
        bestD = d;
        best = pl;
      }
    }
    return best && bestD <= 10 ? best : null;
  }

  function onDown(e: PointerEvent) {
    if (!editing || !flow) return;
    if (e.pointerType === 'pen') penSeen = true;
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        // Two fingers: no drawing, but scrolling in scroll mode.
        live = null;
        drag = null;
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
    const tool = editor.tool;
    if (!active && tool !== 'select') return;
    if (tool === 'pen' || tool === 'marker') live = [p];
    else if (tool === 'eraser') {
      erasing = new Set();
      eraseAt(p);
    } else if (tool === 'select') {
      const h = hit(p);
      if (h) {
        // Shift adds or removes an item; grabbing a selected item moves the whole selection.
        if (e.shiftKey) editor.selected = editor.selected.includes(h.key) ? editor.selected.filter((k) => k !== h.key) : [...editor.selected, h.key];
        else if (!editor.selected.includes(h.key)) editor.selected = [h.key];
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
    } else if (lasso) lasso = [...lasso, local(e)];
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
    else if (tool === 'eraser' && erasing.size && active) {
      const gone = erasing;
      editor.commit(active, items(active).filter((it) => !gone.has(`${active}|${it.id}`)));
    } else if (tool === 'select' && lasso) {
      const caught = placed.filter((pl) => pl.layer === active && inLasso(lasso!, pl.box, pl.pts)).map((pl) => pl.key);
      editor.selected = e.shiftKey ? [...new Set([...editor.selected, ...caught])] : caught;
    } else if (tool === 'select' && drag) {
      if (Math.hypot(drag.dx, drag.dy) > 3) moveItems(editor.selected, drag.dx, drag.dy);
      else {
        const pl = placed.find((x) => x.key === drag!.key);
        // A second tap on a selected text opens it for editing.
        if (pl?.item.type === 'text' && editor.selected.length === 1 && wasSelected === pl.key) openText(pl);
      }
    } else if (tool === 'text' && downAt && Math.hypot(p.x - downAt.x, p.y - downAt.y) < 8 && active) {
      const h = hit(p);
      if (h?.item.type === 'text') openText(h);
      else void startText(p);
    }
    wasSelected = editor.selected.length === 1 ? editor.selected[0] : null;
    live = null;
    lasso = null;
    drag = null;
    erasing = new Set();
    downAt = null;
  }
  let wasSelected: string | null = null;

  function onCancel(e: PointerEvent) {
    touches.delete(e.pointerId);
    pan = null;
    live = null;
    lasso = null;
    drag = null;
    erasing = new Set();
    downAt = null;
  }

  function eraseAt(p: Point) {
    const h = hit(p);
    if (h && h.layer === active && !erasing.has(h.key)) erasing = new Set([...erasing, h.key]);
  }

  /** Stroke done: anchor it to the word or chord at its centre and store em offsets. */
  function finishStroke(pts: Point[]) {
    if (!flow || !active) return;
    const marker = editor.tool === 'marker';
    const thin = simplify(pts, 0.6);
    const xs = thin.map((p) => p.x);
    const ys = thin.map((p) => p.y);
    const center = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    const a = nearestAnchor(flow, center);
    if (!a) return;
    const r = (n: number) => Math.round(n * 100) / 100;
    const points: number[] = [];
    for (const p of thin) points.push(r((p.x - a.x) / em), r((p.y - a.y) / em));
    if (points.length === 2) points.push(points[0] + 0.01, points[1]);
    const item: InkAnnotation = {
      id: uid(10),
      type: 'ink',
      tool: marker ? 'marker' : 'pen',
      color: editor.color,
      width: marker ? MARKER_WIDTH : editor.penWidth,
      anchor: a.key,
      points,
    };
    editor.commit(active, [...items(active), item]);
  }

  /** Moved with the select tool: each item is anchored anew where it now sits (one undo step). */
  function moveItems(keys: string[], dx: number, dy: number) {
    if (!flow || !active) return;
    const r = (n: number) => Math.round(n * 100) / 100;
    const moved = new Map<string, Annotation>();
    for (const key of keys) {
      const pl = placed.find((x) => x.key === key);
      if (!pl || pl.layer !== active) continue;
      const center = { x: pl.box.x + pl.box.w / 2 + dx, y: pl.box.y + pl.box.h / 2 + dy };
      const a = nearestAnchor(flow, center);
      if (!a) continue;
      if (pl.item.type === 'ink') {
        const points = pl.pts!.flatMap((p) => [r((p.x + dx - a.x) / em), r((p.y + dy - a.y) / em)]);
        moved.set(pl.item.id, { ...pl.item, anchor: a.key, points });
      } else {
        moved.set(pl.item.id, { ...pl.item, anchor: a.key, x: r((pl.box.x + dx - a.x) / em), y: r((pl.box.y + dy - a.y) / em) });
      }
    }
    if (moved.size) editor.commit(active, items(active).map((it) => moved.get(it.id) ?? it));
  }

  // The chart moves by transform: the browser must not scroll it to the input field.
  async function startText(p: Point) {
    edit = { key: null, x: p.x, y: p.y - em * 0.5 };
    editText = '';
    await tick();
    input?.focus({ preventScroll: true });
  }

  async function openText(pl: Placed) {
    const t = pl.item as TextAnnotation;
    edit = { key: pl.key, x: pl.box.x, y: pl.box.y };
    editText = t.text;
    editor.selected = [pl.key];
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
    const r = (n: number) => Math.round(n * 100) / 100;
    const item: TextAnnotation = { id: uid(10), type: 'text', color: editor.color, anchor: a.key, x: r((e.x - a.x) / em), y: r((e.y - a.y) / em), text };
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
    {#each placed as p (p.key)}
      {#if p.d && p.item.type === 'ink'}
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
      {#each placed as p (p.key)}
        {#if chosen.has(p.key)}
          <rect
            x={p.box.x - 4 + (drag?.dx ?? 0)}
            y={p.box.y - 4 + (drag?.dy ?? 0)}
            width={p.box.w + 8}
            height={p.box.h + 8}
            rx="4"
            fill="none"
            class="sel"
          />
        {/if}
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
