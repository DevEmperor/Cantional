// Handwritten notes and highlights, drawn with the mouse like a user on a temporary song in the test team:
// strokes written in one go become one note on one word and keep their shape when the words move
// (text size, key, a narrow screen); a stroke written later or elsewhere is a note of its own; the word a
// note hangs on is shown, and its dot moves the note to another word; a note is selected, joined and split
// as a whole; a highlighter stroke lies on its words, also when the line wraps between them, and on paper;
// notes from before 0.33 are taken over once; a note carried onto the next column's text is moved back,
// one over empty room is not. The song and its notes are deleted again at the end.
// Development server only (reads the app's store).
//
//   node app/scripts/checks/notes.mjs
import { browser, report, signIn, sleep } from './cdp.mjs';

const { cookie, team } = await signIn();
const b = await browser('notes', { cookie });
const { evaluate, send } = b;
const r = report();
const SONG = 'CheckNotesSong01';

// Made-up words only: a long first line (it wraps on a phone) and enough for one and a half columns.
const fill = (n) =>
  `{start_of_verse: Strophe ${n}}\n` +
  [1, 2, 3, 4].map((i) => `[G]Zeile ${n}.${i} mit [C]ein paar [D]Wörtern zum [G]Füllen`).join('\n') +
  '\n{end_of_verse}';
const TEXT = [
  '{title: Prüflied Notizen}',
  '{key: G}',
  '{start_of_verse: Strophe 1}',
  '[G]Hier steht eine [C]lange Zeile mit [D]vielen kleinen [G]Wörtern zum [Em]Prüfen der [C]Notizen am [D]Rand',
  '[Em]Noch eine [C]Zeile, die ru[D]hig bleibt',
  '{end_of_verse}',
  fill(2),
  fill(3),
  fill(4),
].join('\n');

await b.size(1180, 820, false);
await b.go('/', 3500);
await b.settings({ pageMode: 'pages', reduceMotion: true, locale: 'de', showNotes: true, setListPinned: false, keepColumn: false, profileId: 'auto', theme: 'light' });

const STORE = `(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')))).store)()`;
const ITEMS = `(async () => { const s = await ${STORE}; return s.get(s.prefRoom, 'note', 'a_${SONG}')?.data?.items ?? []; })()`;
const PUT = (items) => `(async () => { const s = await ${STORE}; s.put(s.prefRoom, 'note', 'a_${SONG}', { songId: '${SONG}', items: ${JSON.stringify(items)} }); })()`;
const PREF = (p) => `(async () => { const s = await ${STORE}; s.put(s.prefRoom, 'pref', '${SONG}', ${JSON.stringify(p)}); await new Promise((r) => setTimeout(r, 700)); })()`;
await b.go('/library', 2500);
await evaluate(`(async () => { const s = await ${STORE}; s.put('${team}', 'song', '${SONG}', { text: ${JSON.stringify(TEXT)} }); })()`);
await evaluate(PUT([]));
await evaluate(PREF({}));

// In the page: where words, the flow and the drawn notes are.
const HELP = `(() => {
  const flow = document.querySelector('.ct-flow');
  const lyric = (el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const out = []; for (let n = w.nextNode(); n; n = w.nextNode()) if (!n.parentElement.closest('.ct-ch') && n.textContent.trim()) out.push(n); return out; };
  const rectOf = (el) => { const rg = document.createRange(); const rs = lyric(el).flatMap((n) => { rg.selectNodeContents(n); return [...rg.getClientRects()]; }).filter((q) => q.width); if (!rs.length) return null; return { l: Math.min(...rs.map((q) => q.left)), t: Math.min(...rs.map((q) => q.top)), r: Math.max(...rs.map((q) => q.right)), b: Math.max(...rs.map((q) => q.bottom)) }; };
  // A word: its lyric's box, and (ex, ey) the top left corner of the anchored element, which notes count from.
  const word = (el) => { const e = el.getBoundingClientRect(); return { key: el.dataset.a, ...rectOf(el), ex: e.left, ey: e.top }; };
  window.__w = (text, nth = 0) => { const els = [...flow.querySelectorAll('[data-a]')].filter((el) => lyric(el).map((n) => n.textContent).join('').trim() === text); const el = els[nth]; return el ? word(el) : null; };
  window.__k = (key) => { const el = flow.querySelector('[data-a="' + CSS.escape(key) + '"]'); return el ? word(el) : null; };
  window.__words = () => [...flow.querySelectorAll('[data-a]')].filter((el) => /~\\d+$/.test(el.dataset.a) && lyric(el).length).map((el) => ({ key: el.dataset.a, text: lyric(el).map((n) => n.textContent).join('').trim(), ...rectOf(el) }));
  window.__em = () => parseFloat(getComputedStyle(document.querySelector('.ct-view')).getPropertyValue('--ct-size'));
  window.__flow = () => { const f = flow.getBoundingClientRect(); return { l: f.left, t: f.top }; };
  window.__paths = () => [...document.querySelectorAll('.ann svg path[stroke-width]')].map((p) => { const q = p.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, stroke: getComputedStyle(p).stroke }; });
  window.__bands = () => [...document.querySelectorAll('.ann svg rect.hl')].map((p) => { const q = p.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; });
  window.__pins = () => [...document.querySelectorAll('.ann svg .pin')].map((p) => { const q = p.getBoundingClientRect(); return { x: (q.left + q.right) / 2, y: (q.top + q.bottom) / 2 }; });
  window.__words2 = () => document.querySelectorAll('.ann svg rect.word').length;
  window.__frames = () => document.querySelectorAll('.ann svg rect.sel').length;
  window.__tool = (label) => [...document.querySelectorAll('.annbar button')].find((x) => (x.getAttribute('aria-label') ?? '').startsWith(label));
  return true;
})()`;
const open = async (wait = 2200) => {
  await b.go(`/song/${team}/${SONG}`, wait);
  await evaluate(HELP);
};
const noteMode = async (on) => {
  const now = await evaluate(`!!document.querySelector('.annbar')`);
  if (now !== on) await evaluate(`document.querySelector('header.bar .tool[aria-label="Notizen"]').click()`);
  await sleep(500);
};
const tool = (label) => evaluate(`window.__tool(${JSON.stringify(label)})?.click()`);

// The mouse, as the browser gets it from a real one.
const mouse = (type, x, y, down = true) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: down ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
async function stroke(pts) {
  await mouse('mousePressed', pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) await mouse('mouseMoved', p.x, p.y);
  await mouse('mouseReleased', pts[pts.length - 1].x, pts[pts.length - 1].y, false);
  await sleep(60);
}
const line = (x0, y0, x1, y1, n = 12) => Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n }));
/** A handwritten letter: a zigzag 16 px wide. */
const letter = (x, y) => [0, 1, 2, 3, 4].flatMap((i) => line(x + i * 4, y + (i % 2 ? -8 : 8), x + (i + 1) * 4, y + (i % 2 ? 8 : -8), 3).slice(i ? 1 : 0));
async function word(x, y, letters) {
  for (let i = 0; i < letters; i++) await stroke(letter(x + i * 22, y));
}
const notesOf = (items) => [...new Set(items.map((i) => i.group ?? i.id))];
/** The drawn strokes relative to the first one, in em: the shape of a note. */
const shape = (paths, em) => paths.map((p) => [Math.round(((p.l - paths[0].l) / em) * 100) / 100, Math.round(((p.t - paths[0].t) / em) * 100) / 100]);
const sameShape = (a, b) => a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i][0]) <= 0.06 && Math.abs(p[1] - b[i][1]) <= 0.06);

// ---- One note written in one go ----
await open();
await noteMode(true);
const zeile = await evaluate(`window.__w('Zeile,') ?? window.__w('Zeile')`);
const lange = await evaluate(`window.__w('lange')`);
r.check('The song is open with its words anchored', !!lange && !!zeile, JSON.stringify({ lange, zeile }));
// Four letters over "lange Zeile", among the chords above the words, as one would write "leis".
const y1 = lange.t - 12;
await word(lange.l, y1, 4);
let items = await evaluate(ITEMS);
r.check('Four strokes written in one go are one note', items.length === 4 && notesOf(items).length === 1, `${items.length} strokes, ${notesOf(items).length} notes`);
r.check('All strokes of the note hang on the same word', new Set(items.map((i) => i.anchor)).size === 1, [...new Set(items.map((i) => i.anchor))].join(' '));
// Written over the chords of the first line: a word of that line, not the section name above it.
r.check('… a word of the line it was written over (the chords belong to their words)', items[0]?.anchor.startsWith(lange.key.replace(/~\d+$/, '~')), items[0]?.anchor);
r.check('The word the note hangs on is shown while writing, with its dot', (await evaluate(`window.__words2()`)) === 1 && (await evaluate(`window.__pins().length`)) === 1);

// Later and elsewhere: a note of its own.
await sleep(1800);
const ruhig = await evaluate(`window.__w('ru') ?? window.__w('Noch')`);
await word(ruhig.l, ruhig.t - 26, 2);
items = await evaluate(ITEMS);
r.check('Strokes written later elsewhere are another note', items.length === 6 && notesOf(items).length === 2, `${items.length} strokes, ${notesOf(items).length} notes`);
const firstGroup = items[0].group;
const firstIds = items.filter((i) => i.group === firstGroup).map((i) => i.id);

// ---- The note keeps its shape when the words move ----
await noteMode(false);
const pathsOf = async () => (await evaluate(`window.__paths()`)).slice(0, 4);
let em = await evaluate(`window.__em()`);
const before = shape(await pathsOf(), em);
for (const [what, pref, size] of [
  ['a larger text size', { fontScale: 1.4 }, null],
  ['another key (other chords, other gaps)', { key: 'Bb' }, null],
  ['a phone (the line wraps)', {}, [390, 844]],
]) {
  if (size) await b.size(size[0], size[1], true);
  await evaluate(PREF(pref));
  await open(1800);
  em = await evaluate(`window.__em()`);
  const now = shape(await pathsOf(), em);
  r.check(`The note keeps its shape with ${what}`, sameShape(before, now), JSON.stringify({ before, now }));
}
await b.size(1180, 820, false);
await evaluate(PREF({}));
await open();

// ---- Selecting, the dot, joining and splitting ----
await noteMode(true);
await tool('Auswählen');
const p0 = (await evaluate(`window.__paths()`))[1];
await mouse('mousePressed', (p0.l + p0.r) / 2, (p0.t + p0.b) / 2);
await mouse('mouseReleased', (p0.l + p0.r) / 2, (p0.t + p0.b) / 2, false);
await sleep(300);
r.check('A tap on one stroke selects its whole note: one frame, its word and dot', (await evaluate(`window.__frames()`)) === 1 && (await evaluate(`window.__pins().length`)) === 1 && (await evaluate(`window.__words2()`)) === 1);
r.check('For a note of several strokes the bar offers "split"', await evaluate(`!!window.__tool('Notiz in einzelne Striche trennen')`));

// The dot dragged onto "Noch": the note hangs there and stays where it is.
const pin = (await evaluate(`window.__pins()`))[0];
const noch = await evaluate(`window.__w('Noch')`);
const stay = await evaluate(`window.__paths()`);
await mouse('mousePressed', pin.x, pin.y);
for (const p of line(pin.x, pin.y, (noch.l + noch.r) / 2, (noch.t + noch.b) / 2, 10)) await mouse('mouseMoved', p.x, p.y);
await mouse('mouseReleased', (noch.l + noch.r) / 2, (noch.t + noch.b) / 2, false);
await sleep(500);
items = await evaluate(ITEMS);
const moved = items.filter((i) => firstIds.includes(i.id));
const after = await evaluate(`window.__paths()`);
r.check('Dragging the dot onto another word hangs the note there', moved.length === 4 && moved.every((i) => i.anchor === noch.key), moved.map((i) => i.anchor).join(' '));
r.check('… and the note stays where it was drawn', stay.every((p, i) => Math.abs(p.l - after[i].l) < 1.5 && Math.abs(p.t - after[i].t) < 1.5));

await evaluate(`window.__tool('Notiz in einzelne Striche trennen')?.click()`);
await sleep(400);
items = await evaluate(ITEMS);
r.check('"Split" makes a note of every stroke', notesOf(items).length === 5, `${notesOf(items).length} notes`);
// A line drawn around all strokes selects them all; "join" makes them one note. (Esc first: the dots of
// the selected notes would be grabbed where the line begins.)
await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await sleep(300);
const all = await evaluate(`window.__paths()`);
const box = { l: Math.min(...all.map((p) => p.l)) - 14, t: Math.min(...all.map((p) => p.t)) - 14, r: Math.max(...all.map((p) => p.r)) + 14, b: Math.max(...all.map((p) => p.b)) + 14 };
await stroke([...line(box.l, box.t, box.r, box.t, 6), ...line(box.r, box.t, box.r, box.b, 6), ...line(box.r, box.b, box.l, box.b, 6), ...line(box.l, box.b, box.l, box.t, 6)]);
await sleep(300);
r.check(
  'A line around several notes selects them all and offers "join"',
  (await evaluate(`window.__frames()`)) === 5 && (await evaluate(`!!window.__tool('Zu einer Notiz zusammenfassen')`)),
  `${await evaluate(`window.__frames()`)} frames, ${all.length} strokes, notes before: ${notesOf(items).length}`,
);
if (process.env.DEBUG) await b.shot('notes-lasso.png');
await evaluate(`window.__tool('Zu einer Notiz zusammenfassen')?.click()`);
await sleep(400);
items = await evaluate(ITEMS);
r.check('"Join" makes them one note on one word', notesOf(items).length === 1 && new Set(items.map((i) => i.anchor)).size === 1, `${notesOf(items).length} notes`);
await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 });
await sleep(400);
r.check('Undo takes the joining back', notesOf(await evaluate(ITEMS)).length === 5);

// ---- A highlight lies on its words ----
await evaluate(PUT([]));
await sleep(500);
await tool('Marker');
const row = await evaluate(`(() => { const ws = window.__words().filter((w) => w.key.includes('~0~')); const top = ws[0].t; return ws.filter((w) => Math.abs(w.t - top) < 4); })()`);
const from = row[2];
const to = row[row.length - 1];
const mid = (from.t + from.b) / 2;
await stroke(line(from.l + 2, mid, to.r - 2, mid + 1, 16));
items = await evaluate(ITEMS);
const hl = items[0];
r.check('A highlighter stroke along a line lies on its words', items.length === 1 && hl?.span?.[0] === from.key && hl?.span?.[1] === to.key, JSON.stringify(hl?.span) + ` (expected ${from.key} … ${to.key})`);
r.check('… shown over them as one band', (await evaluate(`window.__bands().length`)) === 1);
const spanKeys = row.slice(2).map((w) => w.key);
await noteMode(false);
await b.size(390, 844, true);
await open(1800);
const covered = await evaluate(`(() => { const bands = window.__bands(); const keys = ${JSON.stringify(spanKeys)}; const ws = window.__words().filter((w) => keys.includes(w.key)); return { bands: bands.length, words: ws.length, all: ws.every((w) => bands.some((q) => (w.l + w.r) / 2 > q.l && (w.l + w.r) / 2 < q.r && (w.t + w.b) / 2 > q.t && (w.t + w.b) / 2 < q.b)) }; })()`);
r.check('On a phone the line wraps between the words: the highlight follows over two lines', covered.bands >= 2 && covered.all && covered.words === spanKeys.length, JSON.stringify(covered));
await b.shot('notes-highlight-phone.png');
// On paper the words themselves are marked.
const paper = await evaluate(`(async () => {
  const { paintAnnotations } = await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/annotations.svelte.ts')));
  const copy = document.querySelector('.ct-flow').cloneNode(true);
  copy.querySelectorAll('.ann').forEach((e) => e.remove());
  document.body.append(copy);
  paintAnnotations(copy, ${JSON.stringify([hl])});
  const text = [...copy.querySelectorAll('mark.ct-ann-hl')].map((m) => m.textContent).join('').replace(/\\s+/g, ' ').trim();
  copy.remove();
  return text;
})()`);
const expected = row.slice(2).map((w) => w.text).join(' ');
r.check('Printed, exactly these words are marked', paper === expected, `"${paper}" / "${expected}"`);
await b.size(1180, 820, false);

// ---- Notes from before 0.33 ----
await open();
const w1 = await evaluate(`window.__w('kleinen')`);
const w2 = await evaluate(`window.__w('Wörtern')`);
const w3 = await evaluate(`window.__w('Noch')`);
const w3b = await evaluate(`window.__k(${JSON.stringify(w3.key.replace(/~\d+$/, '~1'))})`);
em = await evaluate(`window.__em()`);
// Points on screen, stored relative to a word as 0.32 did: each stroke on a word of its own.
const relTo = (w, pts) => pts.flatMap(([x, y]) => [Math.round(((x - w.ex) / em) * 100) / 100, Math.round(((y - w.ey) / em) * 100) / 100]);
const hy = (w3.t + w3.b) / 2;
const old = [
  // Two strokes that meet among the chords over "kleinen Wörtern", hung on two different words.
  { id: 'old1', type: 'ink', tool: 'pen', color: 'red', width: 0.12, anchor: w1.key, points: relTo(w1, [[w1.r - 10, w1.t - 6], [w1.r + 6, w1.t - 16]]) },
  { id: 'old2', type: 'ink', tool: 'pen', color: 'red', width: 0.12, anchor: w2.key, points: relTo(w2, [[w1.r + 6, w1.t - 16], [w1.r + 20, w1.t - 6]]) },
  // A highlighter stroke along "Noch eine".
  { id: 'old3', type: 'ink', tool: 'marker', color: 'yellow', width: 0.95, anchor: w3.key, points: relTo(w3, [[w3.l + 2, hy], [w3b.r - 2, hy]]) },
];
await evaluate(PUT(old));
await open();
await noteMode(true);
await sleep(800);
items = await evaluate(ITEMS);
const g = Object.fromEntries(items.map((i) => [i.id, i]));
r.check(
  'Older strokes that touch become one note on one word of their line',
  !!g.old1?.group && g.old1.group === g.old2?.group && g.old1.anchor === g.old2.anchor && g.old1.anchor.startsWith(w1.key.replace(/~\d+$/, '~')),
  JSON.stringify([g.old1?.group, g.old2?.group, g.old1?.anchor, g.old2?.anchor]),
);
r.check('An older highlighter stroke along a line lies on its words now', g.old3?.span?.[0] === w3.key && g.old3?.span?.[1] === w3b.key && !!g.old3?.group, JSON.stringify(g.old3?.span));
r.check('A notice says so', await evaluate(`[...document.querySelectorAll('.toast, [role=status]')].some((e) => e.textContent.includes('Ältere Notizen übernommen'))`));
await noteMode(false);

// ---- A note carried onto the next column's text goes back into its own ----
await evaluate(PUT([]));
await open();
const cols = await evaluate(`(() => { const flow = document.querySelector('.ct-flow'); return { n: +flow.style.columnCount, w: (flow.getBoundingClientRect().width + 32) / +flow.style.columnCount - 32 }; })()`);
const layoutInfo = await evaluate(`(() => {
  const f = window.__flow();
  const step = ${cols.w} + 32;
  const secs = [...document.querySelectorAll('.ct-flow .ct-sec')].flatMap((s) => [...s.getClientRects()]).map((q) => ({ l: q.left - f.l, t: q.top - f.t, b: q.bottom - f.t }));
  const col1 = secs.filter((s) => Math.floor((s.l + 1) / step) === 1);
  const end1 = Math.max(...col1.map((s) => s.b));
  const ws = window.__words().map((w) => window.__k(w.key)).map((w) => ({ ...w, x: w.ex - f.l, y: w.t - f.t })).filter((w) => Math.floor((w.x + 1) / step) === 0);
  return { end1, high: ws.find((w) => w.y > 40 && w.y < end1 - 80), low: [...ws].reverse().find((w) => w.y > end1 + 20) };
})()`);
r.check('The test song fills one column and part of the next', cols.n === 2 && !!layoutInfo.high && !!layoutInfo.low, JSON.stringify({ cols, end1: layoutInfo.end1, high: layoutInfo.high?.key, low: layoutInfo.low?.key }));
if (layoutInfo.high && layoutInfo.low) {
  // From each word, a stroke that reaches 3 em into the next column.
  const reach = (w) => [((cols.w - w.x + 32 + 3 * em - 10) / em).toFixed(2) * 1, 0.4, ((cols.w - w.x + 32 + 3 * em) / em).toFixed(2) * 1, 0.4];
  await evaluate(
    PUT([
      { id: 'c1', type: 'ink', tool: 'pen', color: '#123456', width: 0.2, group: 'gc1', anchor: layoutInfo.high.key, points: reach(layoutInfo.high) },
      { id: 'c2', type: 'ink', tool: 'pen', color: '#654321', width: 0.2, group: 'gc2', anchor: layoutInfo.low.key, points: reach(layoutInfo.low) },
    ]),
  );
  await sleep(900);
  const ps = await evaluate(`(() => { const f = window.__flow(); return window.__paths().map((p) => ({ ...p, r: p.r - f.l })); })()`);
  const over = ps.find((p) => p.stroke === 'rgb(18, 52, 86)');
  const empty = ps.find((p) => p.stroke === 'rgb(101, 67, 33)');
  r.check('A note that would stand over the next column\'s text is moved back into its own', !!over && over.r <= cols.w + 16 + 3, JSON.stringify({ right: over?.r, column: cols.w }));
  r.check('A note over empty room stays where it was drawn', !!empty && empty.r > cols.w + 32 + 2 * em, JSON.stringify({ right: empty?.r, column: cols.w }));
  await b.shot('notes-columns.png');
}

// ---- Beside the section name, or high over the first line ----
await evaluate(PUT([]));
await open();
await noteMode(true);
await tool('Stift');
const label = await evaluate(`(() => { const l = document.querySelector('.ct-flow .ct-label'); const n = [...l.children].filter((c) => !c.classList.contains('ct-label-end')).map((c) => c.getBoundingClientRect()).filter((q) => q.width); return { r: Math.max(...n.map((q) => q.right)), t: Math.min(...n.map((q) => q.top)), b: Math.max(...n.map((q) => q.bottom)) }; })()`);
const zeile1 = await evaluate(`window.__w('Zeile')`);
// A short word close beside "Strophe 1".
await word(label.r + 10, (label.t + label.b) / 2, 2);
await sleep(1800);
// "leise" as high as the name, but over "Zeile mit", far from the name.
await word(zeile1.l, (label.t + label.b) / 2 + 4, 4);
items = await evaluate(ITEMS);
const byNote = [...new Set(items.map((i) => i.group))].map((gr) => items.find((i) => i.group === gr).anchor);
r.check('A note close beside a section name hangs at the end of the name', byNote[0]?.endsWith('~Le'), byNote[0]);
r.check('A note as high as the name but over the words of the first line hangs on a word of that line', !!byNote[1] && byNote[1].startsWith(zeile1.key.replace(/~\d+$/, '~')), byNote[1]);
await noteMode(false);

// ---- Clean up ----
await evaluate(`(async () => { const s = await ${STORE}; s.remove(s.prefRoom, 'note', 'a_${SONG}'); s.remove(s.prefRoom, 'pref', '${SONG}'); s.remove('${team}', 'song', '${SONG}'); })()`);
await sleep(2000);
b.close();
r.done('notes.txt');
