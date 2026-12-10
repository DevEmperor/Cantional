// Text pages of a set (spoken words between the songs): a temporary set in the test team with a long and
// a short text page between two songs, then, as a user would: the set's list, playing it page by page with
// the arrow key (every paragraph on screen once, on to the next song at the end), the text size, the short
// card and skipping for the band, the list while playing, printing, and writing a page in its window
// (saved by itself, an empty new page left out). The set is deleted again at the end.
// Development server only (reads the app's store).
//
//   node app/scripts/checks/textpages.mjs
import { browser, report, signIn, sleep } from './cdp.mjs';

const { cookie, team } = await signIn();
const b = await browser('textpages', { cookie });
const { evaluate } = b;
const r = report();
const SET = 'CheckTextPages01';

await b.size(1180, 820, false);
await b.go('/', 3500);
await b.settings({ pageMode: 'pages', reduceMotion: true, locale: 'de', textPages: 'full', textScale: 1, setListPinned: false, printWhat: 'all', printTextPages: true, printContinuous: false, printFit: false });

// The store of the running app (dev server: its modules are loaded by path).
const STORE = `(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')))).store)()`;
const long = Array.from({ length: 36 }, (_, i) => `Absatz ${i + 1}: Ein Satz, der vorgelesen wird, damit die Seite voll wird und das Blättern zu sehen ist.`).join('\n\n');
await b.go('/library', 2500);
await evaluate(`(async () => {
  const store = await ${STORE};
  const songs = store.list('${team}', 'song').slice(0, 2);
  store.put('${team}', 'set', '${SET}', { title: 'Prüfset Textseiten', items: [
    { id: 's1', type: 'song', songId: songs[0].id, roomId: '${team}' },
    { id: 't1', type: 'text', title: 'Lange Moderation', who: 'Anna', minutes: 5, music: 'Klavier leise', body: ${JSON.stringify(long)} },
    { id: 's2', type: 'song', songId: songs[1].id, roomId: '${team}' },
    { id: 't2', type: 'text', title: 'Gebet', body: '**Herr,** segne diesen Abend.\\n((Stille))' },
  ] });
})()`);

// ---- The set's list ----
await b.go(`/set/${team}/${SET}`, 2000);
const links = await evaluate(`[...document.querySelectorAll('.items > li')].map((li) => [li.className.includes('text') ? 'text' : 'song', li.querySelector('.song-title')?.getAttribute('href')?.split('/').pop()])`);
r.check('The list shows the text pages between the songs, numbered in play order', JSON.stringify(links) === JSON.stringify([['song', '0'], ['text', '1'], ['song', '2'], ['text', '3']]), JSON.stringify(links));

// ---- Playing: the long page, page by page ----
const STATE = `(() => ({ path: location.pathname, title: document.querySelector('header.bar strong')?.textContent, count: document.querySelector('.count')?.textContent, pager: document.querySelector('.pager')?.textContent ?? '1 / 1', tools: [...document.querySelectorAll('header.bar .tool')].map((t) => t.getAttribute('aria-label')) }))()`;
await b.go(`/set/${team}/${SET}/play/1`, 2000);
const first = await evaluate(STATE);
// The tools of a text page, after "Band folgt mir", which those who plan the set have on every entry.
r.check('A text page plays in its place, with its own tools', first.title === 'Lange Moderation' && first.count === '2 / 4' && first.tools.join() === 'Band folgt mir,Kleiner,Größer,Bearbeiten,Vollbild', `${first.title}, ${first.count}, ${first.tools.join(' ')}`);
const total = Number(first.pager.split('/')[1]);
const seen = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const paras = [...document.querySelectorAll('.tp-body p')];
  const seen = new Set();
  const view = document.querySelector('.ct-view').getBoundingClientRect();
  for (let p = 0; p < ${total}; p++) {
    if (p) { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await sleep(250); }
    paras.forEach((el, i) => { for (const q of el.getClientRects()) if (q.left >= view.left - 1 && q.right <= view.right + 1 && q.top >= 0 && q.bottom <= innerHeight) { seen.add(i); break; } });
  }
  return { paras: paras.length, seen: seen.size };
})()`);
r.check('The long text page has several pages', total > 1, `${total} pages`);
r.check('Every paragraph was fully on screen on one of its pages', seen.seen === seen.paras, `${seen.seen} of ${seen.paras}`);
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`);
await sleep(900);
const after = await evaluate(STATE);
r.check('After its last page the next song follows', after.path.endsWith('/play/2') && after.count === '3 / 4', `${after.path}, ${after.title}`);
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true }))`);
await sleep(900);
r.check('Shift+← goes back to the text page', (await evaluate(STATE)).title === 'Lange Moderation');

// Text size: one for all text pages on the device, more pages when larger.
await evaluate(`[...document.querySelectorAll('header.bar .tool')].find((t) => t.getAttribute('aria-label') === 'Größer').click()`);
await evaluate(`[...document.querySelectorAll('header.bar .tool')].find((t) => t.getAttribute('aria-label') === 'Größer').click()`);
await sleep(500);
const larger = await evaluate(STATE);
const scale = await evaluate(`JSON.parse(localStorage.getItem('cantional.settings')).textScale`);
r.check('"Larger" enlarges text pages for this device', scale === 1.2 && Number(larger.pager.split('/')[1]) >= total, `scale ${scale}, ${larger.pager}`);
await b.settings({ textScale: 1 });

// ---- For the band: the short card, and skipping ----
await b.settings({ textPages: 'card' });
await b.go(`/set/${team}/${SET}/play/1`, 2000);
const card = await evaluate(`({ ...${STATE}, body: document.querySelector('.tp-body')?.innerText ?? '', music: document.querySelector('.tp-music')?.innerText ?? '' })`);
r.check('Short card: one page with who, how long and the music, without the words', card.pager === '1 / 1' && !card.body.includes('Absatz') && card.music.includes('Klavier leise'), `${card.pager}, "${card.body}"`);
await b.settings({ textPages: 'skip' });
await b.go(`/set/${team}/${SET}/play/0`, 2000);
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }))`);
await sleep(900);
const skipped = await evaluate(STATE);
r.check('Skipping: from the first song straight to the second', skipped.path.endsWith('/play/1') && skipped.count === '2 / 2', `${skipped.path}, ${skipped.title}, ${skipped.count}`);
await b.go(`/set/${team}/${SET}`, 1500);
r.check('Skipping: the list offers the text pages to read instead of playing them', (await evaluate(`[...document.querySelectorAll('.items > li.text button.song-title')].length`)) === 2);
await b.settings({ textPages: 'full' });

// ---- The list while playing ----
await b.go(`/set/${team}/${SET}/play/1`, 2000);
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true }))`);
await sleep(600);
const drawer = await evaluate(`[...document.querySelectorAll('.drawer .items > li')].map((li) => (li.querySelector('.song.text') ? 'T' : li.querySelector('.n')?.textContent.trim()) + (li.querySelector('[aria-current="true"]') ? '*' : ''))`);
r.check('The list while playing: songs numbered, text pages marked, the current one highlighted', drawer.join(' ') === '1 T* 2 T', drawer.join(' '));

// ---- Printing ----
await b.go(`/set/${team}/${SET}`, 1500);
const printed = async () => {
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true }))`);
  await sleep(2200);
  const out = await evaluate(`({ heads: [...document.querySelectorAll('dialog[open] .thumb .pp-head span:last-child')].map((s) => s.textContent), titles: [...document.querySelectorAll('dialog[open] .thumb .ct-title')].map((s) => s.textContent), order: document.querySelector('dialog[open] .thumb .pp-ov li.text')?.innerText ?? '' })`);
  await evaluate(`document.querySelector('dialog[open]')?.close()`);
  await sleep(300);
  return out;
};
const withPages = await printed();
r.check('Print: the text pages in full between the songs', withPages.titles.includes('Lange Moderation') && withPages.titles.includes('Gebet'), withPages.titles.join(' | '));
r.check('Print: "Song n of 2" counts the songs only', withPages.heads.filter(Boolean).every((h) => / 2$/.test(h)), withPages.heads.filter(Boolean).join(', '));
r.check('Print: the running order lists the text page with who, how long and the music', /Anna.*5 Minuten.*Klavier leise/.test(withPages.order), withPages.order.replace(/\n/g, ' '));
await b.settings({ printTextPages: false });
await b.go(`/set/${team}/${SET}`, 1500);
const without = await printed();
r.check('Print without text pages: only the songs', !without.titles.includes('Lange Moderation') && without.titles.length === 2, without.titles.join(' | '));
await b.settings({ printTextPages: true });

// ---- Writing a page ----
await b.go(`/set/${team}/${SET}`, 1500);
await evaluate(`[...document.querySelectorAll('.add .btn')].find((x) => x.textContent.includes('Textseite')).click()`);
await sleep(500);
await evaluate(`(() => { const d = document.querySelector('dialog[open]'); const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }; set(d.querySelector('input'), 'Neu geschrieben'); set(d.querySelector('textarea'), 'Erste Zeile\\nZweite Zeile'); })()`);
await sleep(2000);
const stored = await evaluate(`(async () => { const store = await ${STORE}; return store.get('${team}', 'set', '${SET}').data.items.slice(-1)[0]; })()`);
r.check('A page being written is saved by itself shortly after the typing stops', stored?.type === 'text' && stored.title === 'Neu geschrieben' && stored.body === 'Erste Zeile\nZweite Zeile', JSON.stringify(stored));
await evaluate(`document.querySelector('dialog[open]').close()`);
await sleep(300);
const count = async () => evaluate(`(async () => (await ${STORE}).get('${team}', 'set', '${SET}').data.items.length)()`);
const before = await count();
await evaluate(`[...document.querySelectorAll('.add .btn')].find((x) => x.textContent.includes('Textseite')).click()`);
await sleep(400);
await evaluate(`document.querySelector('dialog[open]').close()`);
await sleep(400);
r.check('A new page closed again without anything in it is left out', (await count()) === before, `${before} → ${await count()} entries`);

await evaluate(`(async () => (await ${STORE}).remove('${team}', 'set', '${SET}'))()`);
// Time for the deletion to reach the server before the browser goes (else the set stays for everyone).
await sleep(2000);
b.close();
r.done('textpages.txt');
