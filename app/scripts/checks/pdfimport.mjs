// Importing PDF files and pictures, in a real browser: the check makes its own files from a public-domain
// hymn (Amazing Grace, John Newton 1779): a PDF with text, the same page as a scan (a PDF of a picture
// only), a photo of it (turned a little, grey light) and a page of sheet music (bar numbers over chord
// rows). All four go into the import window at once. The PDF with text gives the song exactly; scan and
// photo go through text recognition with progress shown per page and come close (how close is printed);
// the sheet music is left out with its reason. "Ansehen" shows the chart. Reading can be stopped. The
// imported songs are deleted again. Pictures of each step go to the output folder.
// Development server only (reads the app's store).
//
//   node app/scripts/checks/pdfimport.mjs
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AMAZING_GRACE, makeSamples, truthOf } from '../sample-charts.mjs';
import { OUT, browser, report, signIn, sleep } from './cdp.mjs';

const { cookie } = await signIn();
const b = await browser('pdfimport', { cookie });
const { evaluate, send } = b;
const r = report();
const DIR = join(OUT, 'pdfimport-files');
rmSync(DIR, { recursive: true, force: true });

// ---------- The files ----------

const TRUTH = truthOf(AMAZING_GRACE);
const { text: textPdf, scan: scanPdf, photo, notation: notationPdf } = await makeSamples(send, DIR, AMAZING_GRACE);

// ---------- The import window ----------

const STORE = `(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')))).store)()`;
const SONGS = `(async () => [...(await ${STORE}).entities.values()].filter((e) => e.kind === 'song' && !e.deleted && e.data).map((e) => ({ room: e.room, id: e.id, text: e.data.text })))()`;

await b.size(1180, 860, false);
await b.go('/', 2500);
await b.settings({ locale: 'de', theme: 'light', reduceMotion: true });
await b.go('/library?import=1', 3000);
// Against a production build (BASE=http://localhost:5181) the store is out of reach: reading, the list
// and stopping are checked, not what was imported.
const DEV = await evaluate(`performance.getEntriesByType('resource').some((e) => e.name.includes('/src/client/lib/store.svelte.ts'))`);
const before = new Set(DEV ? (await evaluate(SONGS)).map((s) => s.room + '/' + s.id) : []);

async function chooseFiles(files) {
  const { root } = await send('DOM.getDocument', { depth: -1, pierce: true });
  const { nodeId } = await send('DOM.querySelector', {
    nodeId: root.nodeId,
    selector: 'dialog[open] input[type=file]',
  });
  await send('DOM.setFileInputFiles', { nodeId, files });
}
const READING = `[...document.querySelectorAll('dialog[open] .reading li')].map((li) => li.textContent.replace(/\\s+/g, ' ').trim())`;

const t0 = Date.now();
await chooseFiles([textPdf, scanPdf, photo, notationPdf]);
const steps = [];
let shotReading = false;
let textDone = 0;
for (let i = 0; i < 900; i++) {
  await sleep(250);
  const st = await evaluate(
    `({ reading: ${READING}, items: [...document.querySelectorAll('dialog[open] .found .item:not(.skipped) strong')].map((e) => e.textContent) })`,
  );
  if (!textDone && st.items.length) textDone = Date.now() - t0;
  for (const line of st.reading) if (steps[steps.length - 1] !== line) steps.push(line);
  if (!shotReading && st.reading.some((l) => /Text wird erkannt.*\d+ %/.test(l))) {
    await b.shot('pdfimport-reading.png');
    shotReading = true;
  }
  if (!st.reading.length && i > 4) break;
}
const total = Date.now() - t0;
r.check('the PDF with text is there at once', textDone > 0 && textDone < 3000, `${textDone} ms`);
r.check(
  'reading shows the page and how far it is',
  steps.some((s) => /Seite 1 von 1 … \d+ %|Text wird erkannt … \d+ %/.test(s)),
  steps.slice(0, 4).join(' / '),
);
r.check('loading the text recognition is said', steps.some((s) => /Texterkennung wird geladen/.test(s)) || steps.some((s) => /erkannt/.test(s)));
r.note(`all four files read in ${(total / 1000).toFixed(1)} s`);

const listed = await evaluate(`[...document.querySelectorAll('dialog[open] .found .item')].map((li) => ({
  skipped: li.classList.contains('skipped'),
  title: li.querySelector('strong')?.textContent ?? '',
  tag: li.querySelector('.tag')?.textContent ?? '',
  text: li.textContent.replace(/\\s+/g, ' '),
}))`);
const found = listed.filter((x) => !x.skipped);
const skipped = listed.filter((x) => x.skipped);
r.check('three songs found', found.length === 3, found.map((x) => `${x.tag}: ${x.title}`).join(', '));
r.check(
  'each says where it comes from',
  ['PDF', 'PDF-Scan', 'Foto'].every((tag) => found.some((x) => x.tag === tag)),
);
r.check(
  'all three have the title',
  found.every((x) => x.title === 'Amazing Grace'),
  found.map((x) => x.title).join(' | '),
);
r.check(
  'only scan and photo ask for a look',
  found.every((x) => /Aus einem Bild gelesen/.test(x.text) === (x.tag !== 'PDF')),
);
r.check(
  'the sheet music is left out with its reason',
  skipped.length === 1 && /amazing-grace-melody\.pdf/.test(skipped[0].text) && /Notenblatt/.test(skipped[0].text),
  skipped.map((x) => x.text).join(' | '),
);
await b.shot('pdfimport-list.png');

await evaluate(`document.querySelector('dialog[open] .found .item .look').click()`);
await sleep(600);
const look = await evaluate(
  `(() => { const el = document.querySelector('dialog[open] .look-at'); el?.scrollIntoView({ block: 'start' }); return el ? { chords: el.querySelectorAll('.ct-chord, .chord, [class*=chord]').length, text: el.textContent.slice(0, 80) } : null; })()`,
);
r.check('"Ansehen" shows the chart', !!look && /Amazing/.test(look.text), look ? `${look.chords} chord elements` : 'none');
await sleep(300);
await b.shot('pdfimport-look.png');

// ---------- What was imported ----------

let added = [];
if (DEV) {
  // The test library may have the hymn already: then the songs come unticked, as duplicates.
  await evaluate(`document.querySelectorAll('dialog[open] .found .item input[type=checkbox]').forEach((c) => { if (!c.checked) c.click(); })`);
  await sleep(300);
  await evaluate(`document.querySelector('dialog[open] .btn.primary').click()`);
  await sleep(1500);
  added = (await evaluate(SONGS)).filter((s) => !before.has(s.room + '/' + s.id));
  r.check('three songs imported', added.length === 3, String(added.length));

  /** A line as its letters and its chords, each at the letter it stands on. */
  function shape(line) {
    let letters = '';
    const chords = [];
    for (const m of line.matchAll(/\[([^\]]+)\]|([^[]+)/g)) {
      if (m[1] !== undefined) {
        if (!m[1].startsWith('*') && m[1] !== '|') chords.push({ at: letters.length, name: m[1] });
      } else letters += m[2].toLowerCase().replace(/[^a-z]/g, '');
    }
    return { letters, chords };
  }
  const truth = TRUTH.map(shape);
  const chordsInTruth = truth.reduce((a, l) => a + l.chords.length, 0);
  function score(text) {
    const got = text
      .split('\n')
      .filter((l) => l && !l.startsWith('{'))
      .map(shape);
    let lines = 0;
    let named = 0;
    let placed = 0;
    for (const want of truth) {
      const line = got.find((g) => g.letters === want.letters);
      if (!line) continue;
      lines++;
      for (const c of want.chords) {
        const same = line.chords.find((g) => g.name === c.name && Math.abs(g.at - c.at) <= 1);
        if (line.chords.some((g) => g.name === c.name)) named++;
        if (same && same.at === c.at) placed++;
      }
    }
    return { lines, named, placed };
  }
  const meta = (text) => ['{key: G}', '{tempo: 72}', '{time: 3/4}', '{artist: John Newton}'].filter((m) => text.includes(m)).length;
  const fromText = added.find((s) => !/Aus einem Bild/.test(s.text) && score(s.text).placed === chordsInTruth);
  r.check('the PDF with text: every line and chord exactly', !!fromText, added.map((s) => JSON.stringify(score(s.text))).join(' '));
  r.check('the PDF with text: author, key, tempo and time', !!fromText && meta(fromText.text) === 4);
  for (const [n, s] of added.entries()) writeFileSync(join(OUT, `pdfimport-song${n + 1}.canti`), s.text);
  for (const s of added.filter((x) => x !== fromText)) {
    const sc = score(s.text);
    r.note(
      `from a picture: ${sc.lines}/${truth.length} lines, ${sc.named}/${chordsInTruth} chords named, ${sc.placed} on the right letter, ${meta(s.text)}/4 details`,
    );
    r.check('from a picture: most lines and chords right', sc.lines >= truth.length * 0.75 && sc.placed >= chordsInTruth * 0.75);
  }
} else r.note('production build: what was imported is not checked (the store is out of reach)');

// ---------- Stopping ----------

await b.go('/library?import=1', 2500);
await chooseFiles([scanPdf]);
let stopped = false;
for (let i = 0; i < 80 && !stopped; i++) {
  await sleep(150);
  stopped = await evaluate(`(() => { const b = document.querySelector('dialog[open] .reading .btn'); if (!b) return false; b.click(); return true; })()`);
}
await sleep(1200);
const after = await evaluate(`({ reading: ${READING}.length, items: document.querySelectorAll('dialog[open] .found .item').length })`);
r.check('"Abbrechen" stops reading, nothing is added', stopped && after.reading === 0 && after.items === 0, JSON.stringify(after));
await sleep(2500);
r.check('nothing comes back after stopping', (await evaluate(`${READING}.length`)) === 0);

// ---------- More files while reading ----------

await b.go('/library?import=1', 2500);
await chooseFiles([scanPdf]);
for (let i = 0; i < 60 && !(await evaluate(`${READING}.length`)); i++) await sleep(100);
await chooseFiles([photo, textPdf]);
const listedWhile = await evaluate(`${READING}.length`);
for (let i = 0; i < 600 && (await evaluate(`${READING}.length`)); i++) await sleep(250);
const both = await evaluate(`[...document.querySelectorAll('dialog[open] .found .item .tag')].map((e) => e.textContent)`);
r.check('files added while reading join the list and are read too', listedWhile === 3 && both.length === 3, `${listedWhile} listed, found ${both.join(', ')}`);

// ---------- Photos with the same name ----------

// A phone's camera hands its photos over as "image.jpg", every one of them.
const twins = [join(DIR, 'a'), join(DIR, 'b')].map((d) => {
  mkdirSync(d, { recursive: true });
  copyFileSync(photo, join(d, 'image.jpg'));
  return join(d, 'image.jpg');
});
await b.go('/library?import=1', 2500);
await chooseFiles([...twins, notationPdf, notationPdf]);
for (let i = 0; i < 20 && !(await evaluate(`${READING}.length`)); i++) await sleep(100);
for (let i = 0; i < 600 && (await evaluate(`${READING}.length`)); i++) await sleep(250);
const twinsFound = await evaluate(`({ found: document.querySelectorAll('dialog[open] .found .item:not(.skipped)').length, skipped: document.querySelectorAll('dialog[open] .found .item.skipped').length })`);
r.check('photos of the same name are all read', twinsFound.found === 2 && twinsFound.skipped === 2, JSON.stringify(twinsFound));

// ---------- A browser that may not run WebAssembly ----------

// As Safari before 16 under the app's security rules: no text recognition. Said at once, PDFs with text still work.
const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `WebAssembly.Module = function () { throw new WebAssembly.CompileError('blocked'); };`,
});
await b.go('/library?import=1', 2500);
const t1 = Date.now();
await chooseFiles([photo, textPdf]);
for (let i = 0; i < 20 && !(await evaluate(`${READING}.length`)); i++) await sleep(100);
for (let i = 0; i < 200 && (await evaluate(`${READING}.length`)); i++) await sleep(100);
const noWasm = await evaluate(`({ found: [...document.querySelectorAll('dialog[open] .found .item:not(.skipped) .tag')].map((e) => e.textContent), skipped: [...document.querySelectorAll('dialog[open] .found .item.skipped')].map((e) => e.textContent.replace(/\\s+/g, ' ').trim()) })`);
r.check(
  'without WebAssembly: photos are named at once, the PDF with text still comes in',
  Date.now() - t1 < 8000 && noWasm.found.join() === 'PDF' && noWasm.skipped.length === 1 && /Bilder und Scans kann dieser Browser nicht lesen/.test(noWasm.skipped[0]),
  `${Date.now() - t1} ms, ${JSON.stringify(noWasm)}`,
);
await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });

// ---------- Phone ----------

await b.size(390, 844, true);
await b.go('/library?import=1', 2500);
await chooseFiles([textPdf]);
await sleep(2500);
const fits = await evaluate(`(() => { const d = document.querySelector('dialog[open]'); return d && d.scrollWidth <= d.clientWidth + 1; })()`);
r.check('on a phone the window fits', fits);
await b.shot('pdfimport-phone.png');

// ---------- Clean up ----------

if (added.length) {
  await evaluate(`(async () => { const s = await ${STORE}; for (const x of ${JSON.stringify(added)}) s.remove(x.room, 'song', x.id); })()`);
  await sleep(800);
}
b.close();
r.done('pdfimport.txt');
