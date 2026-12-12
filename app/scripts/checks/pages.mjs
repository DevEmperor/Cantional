// "Pages" mode, checked independently of the code that lays it out: opens every song of the test account
// in many screen and text sizes, turns through all pages with the arrow key like a user, and checks that
// every line was fully on screen on some page, that the last page is not empty and that the source line
// never stands alone (on a page or in a column), and that the browser set as many columns as the app
// counts with. Also reports how far the source line had to be squeezed and how many columns a one-page
// song leaves empty. With KEEP ("keep the last column when turning", in Settings) also that the line read
// last before a turn is still on screen after it, wherever there are two columns or more. Development
// server only (reads the app's store).
//
//   node app/scripts/checks/pages.mjs                 every song, size and text size (takes a while)
//   MODE=lyrics node app/scripts/checks/pages.mjs     the same with "lyrics only"
//   KEEP=1 node app/scripts/checks/pages.mjs          the same with "keep the last column when turning"
//   BROWSER=firefox node app/scripts/checks/pages.mjs the same in Firefox on a screen scaled to 125 %
//                                                     (page widths with fractions; SCALE for another)
//   DEBUG=<songId>,<scale>,<width>,<height> [TO=n]    one case: picture after n page turns (default: last)
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, browser, signIn } from './cdp.mjs';

const { cookie } = await signIn();
const b = await browser('pages', { cookie });
const { evaluate } = b;
await b.go('/', 4000);
// Pages mode; no motion, so a page turn is finished at once (the count does not depend on the animation).
await b.settings({ pageMode: 'pages', keepColumn: !!process.env.KEEP, reduceMotion: true, profileId: 'auto', locale: 'de', setListPinned: false });
await b.go('/library', 2500);
const songs = await evaluate(`(async () => {
  const { store } = await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')));
  const seen = new Map();
  for (const r of store.rooms) for (const e of store.list(r.id, 'song')) if (!seen.has(e.id)) seen.set(e.id, '/song/' + r.id + '/' + e.id);
  return [...seen.values()];
})()`);
console.log('songs', songs.length);

// The song's own text size (and with MODE its display mode), kept so it can be put back.
const SET_SCALE = (sid, scale) => `(async () => {
  const mod = (n) => import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/' + n)));
  const { store } = await mod('store.svelte.ts');
  window.__before = window.__before ?? store.get(store.prefRoom, 'pref', '${sid}')?.data ?? {};
  store.put(store.prefRoom, 'pref', '${sid}', { ...window.__before, fontScale: ${scale}${process.env.MODE ? `, mode: '${process.env.MODE}'` : ''} });
  window.__restore = () => { store.put(store.prefRoom, 'pref', '${sid}', window.__before); window.__before = undefined; };
  await new Promise((r) => setTimeout(r, 600));
})()`;

if (process.env.DEBUG) {
  const [sid, scale, w, h] = process.env.DEBUG.split(',');
  await b.size(+w, +h, false);
  await b.go(songs.find((s) => s.endsWith(sid)), 1800);
  await evaluate(SET_SCALE(sid, scale));
  console.log(
    await evaluate(`(async () => {
    const pager = () => (document.querySelector('.pager')?.textContent ?? '1 / 1').split('/').map((s) => +s.trim());
    for (let i = 0; i < ${process.env.TO ?? 12} && pager()[0] < pager()[1]; i++) { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 250)); }
    const flow = document.querySelector('.ct-flow');
    return JSON.stringify({ pager: pager(), flowW: flow.getBoundingClientRect().width, cols: flow.style.columnCount, inner: innerWidth + 'x' + innerHeight });
  })()`),
  );
  console.log(await b.shot('pages-debug.png'));
  await evaluate('window.__restore()');
  process.exit(0);
}

const SIZES = [
  ['iPad portrait', 768, 1024],
  ['iPad landscape', 1024, 768],
  ['iPad Air portrait', 820, 1180],
  ['iPad Air landscape', 1180, 820],
  ['Phone', 390, 844],
  ['Desktop', 1440, 900],
  ['Wide', 1950, 1100],
  ['Full screen', 2000, 1250],
  ['Huge', 2560, 1440],
];
const SCALES = [0.8, 1, 1.3, 1.6, 2];

// Runs in the page after the size is set: back to page 1, then through every page, noting which lines
// were fully visible.
const CHECK = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pager = () => (document.querySelector('.pager')?.textContent ?? '1 / 1').split('/').map((s) => +s.trim());
  const key = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  for (let i = 0; i < 12 && pager()[0] > 1; i++) { key('ArrowLeft'); await sleep(160); }
  const startPage = pager()[0];
  const [, total] = pager();
  const lines = [...document.querySelectorAll('.ct-flow .ct-line, .ct-flow .ct-title, .ct-flow .ct-foot')];
  const seen = new Set();
  const view = document.querySelector('.ct-view') ?? document.body;
  const box = () => { const v = view.getBoundingClientRect(); return { l: Math.max(0, v.left), r: Math.min(innerWidth, v.right), t: Math.max(0, v.top), b: Math.min(innerHeight, v.bottom) }; };
  const perPage = [], songPerPage = [], shown = [];
  for (let p = 0; p < total; p++) {
    if (p > 0) { key('ArrowRight'); await sleep(160); }
    const b = box();
    let n = 0, song = 0;
    const vis = new Set();
    lines.forEach((el, i) => {
      for (const r of el.getClientRects()) {
        if (r.width && r.left >= b.l - 1 && r.right <= b.r + 1 && r.top >= b.t - 1 && r.bottom <= b.b + 1) { seen.add(i); vis.add(i); n++; if (!el.classList.contains('ct-foot')) song++; break; }
      }
    });
    perPage.push(n); songPerPage.push(song); shown.push(vis);
  }
  // The line read last on a page (the furthest in reading order) is on the next page too.
  const carried = shown.slice(1).every((vis, p) => !shown[p].size || vis.has(Math.max(...shown[p])));
  const at = pager();
  const flow = document.querySelector('.ct-flow');
  const foot = document.querySelector('.ct-flow .ct-foot');
  const level = !foot ? 0 : flow.style.fontSize ? 4 : flow.style.lineHeight ? 3 : flow.style.getPropertyValue('--ct-secgap') ? 2 : foot.style.marginTop ? 1 : 0;
  const cols = +flow.style.columnCount || 1;
  const cw = (flow.getBoundingClientRect().width + 32) / cols - 32;
  // The browser set the columns the app counts with: every section is as wide as one of them (when the
  // browser sets fewer, they are wider, and every turn by columns goes too far).
  const asSet = [...document.querySelectorAll('.ct-flow .ct-sec')].every((el) => [...el.getClientRects()].every((r) => Math.abs(r.width - cw) < 1.5));
  const parts = [...document.querySelectorAll('.ct-flow .ct-sec, .ct-flow .ct-foot')];
  const range = document.createRange(); range.selectNodeContents(parts[parts.length - 1]);
  const tr = [...range.getClientRects()].filter((r) => r.width && r.height).pop();
  const used = total === 1 && tr ? Math.floor((tr.left - flow.getBoundingClientRect().left + 1) / (cw + 32)) + 1 : null;
  const missing = lines.map((el, i) => (seen.has(i) ? null : el.textContent.trim().slice(0, 40))).filter((x) => x !== null);
  // The source line in a column of its own: its column (from its text) after the column of the song's last line.
  const lastLine = [...document.querySelectorAll('.ct-flow .ct-line')].pop();
  const colOf = (el) => { const r = document.createRange(); r.selectNodeContents(el); const rs = [...r.getClientRects()].filter((x) => x.width && x.height); const x = rs.pop(); return x ? Math.floor((x.left - flow.getBoundingClientRect().left + 1) / (cw + 32)) : -1; };
  const footCol = !!foot && !!lastLine && colOf(foot) > colOf(lastLine);
  return { total, startPage, reached: at[0], lines: lines.length, missing, emptyLast: perPage[perPage.length - 1] === 0, footAlone: !!foot && songPerPage[songPerPage.length - 1] === 0, footCol, carried, asSet, level, fontSize: flow.style.fontSize, cols, colW: Math.round(cw), used };
})()`;

const rows = [];
const bad = [];
for (const [name, w, h] of SIZES) {
  await b.size(w, h, w < 1300);
  for (const s of songs) {
    const sid = s.split('/').pop();
    await b.go(s, 1600);
    for (const scale of SCALES) {
      await evaluate(SET_SCALE(sid, scale));
      const r = await evaluate(CHECK);
      const row = { size: name, song: sid, scale, ...r };
      rows.push(row);
      if (r.missing.length || r.emptyLast || r.footAlone || r.footCol || !r.asSet || r.reached !== r.total || r.startPage !== 1 || (process.env.KEEP && r.cols > 1 && !r.carried)) bad.push(row);
    }
    await evaluate('window.__restore && window.__restore()');
  }
  console.log(name, 'done', rows.length);
}
writeFileSync(join(OUT, 'pages.json'), JSON.stringify({ songs: songs.length, rows }, null, 1));
const levels = rows.reduce((m, r) => ((m[r.level] = (m[r.level] || 0) + 1), m), {});
const single = rows.filter((r) => r.used);
const empties = single.reduce((m, r) => ((m[r.cols - r.used] = (m[r.cols - r.used] || 0) + 1), m), {});
const ratio = single.map((r) => r.colW / (24 * 19 * r.scale));
console.log(
  JSON.stringify(
    { songs: songs.length, checks: rows.length, pagesTotal: rows.reduce((a, r) => a + r.total, 0), squeezeLevels: levels, emptyColumnsOnOnePageSongs: empties, widestColumnVsStyle: Math.max(...ratio).toFixed(2), bad: bad.slice(0, 20) },
    null,
    1,
  ),
);
for (const name of ['Desktop', 'Wide', 'Full screen', 'Huge'])
  console.log(name, rows.filter((r) => r.size === name && r.scale === 1).map((r) => `${r.song.slice(0, 8)} ${r.cols}x${r.colW}${r.used ? ' used ' + r.used : ' (' + r.total + ' pages)'}`).join(' | '));
console.log(bad.length ? `\n${bad.length} case(s) with a problem, details in ${join(OUT, 'pages.json')}` : '\nNo problems.');
process.exit(bad.length ? 1 : 0);
