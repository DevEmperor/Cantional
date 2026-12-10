// A whole set at once from the playback view: the print window can switch between "Dieses Lied" and "Ganzes
// Set", the export window offers the song and the whole set – the lyrics as a text file for whoever makes
// the slides (read back here: titles, part names, words as sung, no chords), and the songs as Canti or
// ChordPro files in a ZIP. The set overview has "Exportieren" too. On the demo set of the test team; the
// downloads land in OUT/downloads. Development server only.
//
//   node app/scripts/checks/setfiles.mjs
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, browser, report, signIn, sleep } from './cdp.mjs';

const { cookie, team } = await signIn();
const b = await browser('setfiles', { cookie });
const { evaluate, send } = b;
const r = report();
const SET = `/set/${team}/DemoSundaySet001`;
const downloads = join(OUT, 'downloads');
rmSync(downloads, { recursive: true, force: true });
mkdirSync(downloads, { recursive: true });
await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });

const click = (text, inDialog = false) =>
  evaluate(`(() => { const x = [...document.querySelectorAll(${JSON.stringify(inDialog ? 'dialog[open] button' : 'button, a')})].find((e) => (e.textContent + ' ' + (e.getAttribute('aria-label') ?? '')).trim().includes(${JSON.stringify(text)}) && e.offsetParent); if (!x) return false; x.click(); return true; })()`);
const pages = () => evaluate(`document.querySelector('dialog[open] .count')?.textContent ?? ''`);
async function waitFor(name, ms = 6000) {
  for (let t = 0; t < ms; t += 200) {
    const f = readdirSync(downloads).find((x) => x.endsWith(name) && !x.endsWith('.crdownload'));
    if (f) return join(downloads, f);
    await sleep(200);
  }
  return null;
}

await b.size(1280, 900, false);
await b.go('/', 3000);
await b.settings({ locale: 'de', printMode: 'lyrics', printWhat: 'songs' });
await b.go(`${SET}/play/0`, 3000);

// Print: this song, then the whole set.
await click('Mehr');
await sleep(400);
await click('Drucken oder als PDF speichern', true);
await sleep(2500);
const scope = await evaluate(`[...document.querySelectorAll('dialog[open] .segmented')][0]?.innerText.replace(/\\s+/g, ' ').trim()`);
r.check('The print window offers "Dieses Lied | Ganzes Set"', scope === 'Dieses Lied Ganzes Set', JSON.stringify(scope));
const one = await pages();
await click('Ganzes Set', true);
await sleep(3000);
const all = await pages();
r.check('"Ganzes Set" prints all songs (more pages than one song)', parseInt(all) > parseInt(one), `${one} → ${all}`);
await b.shot('print-whole-set.png');
await evaluate(`document.querySelector('dialog[open] [aria-label="Schließen"]')?.click()`);
await sleep(400);

// Export from the playback view: this song and the whole set.
await click('Mehr');
await sleep(400);
await click('Exportieren', true);
await sleep(600);
const heads = await evaluate(`[...document.querySelectorAll('dialog[open] .export-head')].map((h) => h.textContent)`);
r.check('The export window has "Dieses Lied" and "Ganzes Set"', heads.length === 2 && heads[0] === 'Dieses Lied' && heads[1].startsWith('Ganzes Set'), JSON.stringify(heads));
await b.shot('export-whole-set.png');
await click('Liedtexte (.txt)', true);
const txt = await waitFor('.txt');
r.check('"Liedtexte" saves a text file', !!txt, txt ?? 'none');
if (txt) {
  const text = readFileSync(txt, 'utf8');
  r.check('…with the set, its songs numbered in order, and their parts', /^Sunday Service\n/.test(text) && text.includes('\n1. Lobe den Herren\n') && text.includes('\n2. Großer Gott, wir loben dich\n') && /\nStrophe 1\n/.test(text), text.slice(0, 120).replace(/\n/g, ' | '));
  r.check('…the words only (no chords, no brackets, one space between words)', !/[[\]{}]/.test(text) && !/ {2}/.test(text) && text.includes('Lobe den Herren, den mächtigen König der Ehren;'), '');
  const orders = text.match(/Ablauf: .*/g) ?? [];
  r.check('…the order in the names the app shows (S1, not V1), parts with words only (no intro)', orders.includes('Ablauf: S1 S2'), orders.join(' | '));
  r.check('…also for a song without {flow} that sings its chorus again (Blessed Assurance)', orders.includes('Ablauf: S1 R S2 R'), orders.join(' | '));
  r.check('…and the chorus written once', (text.split('\n3. Blessed Assurance\n')[1] ?? '').split('\n4. ')[0].split('\nRefrain\n').length === 2, '');
  r.check('…no order for a song with a single part', !/\n1\. Lobe den Herren\nAblauf/.test(text), '');
  r.check('…parts without words (the intro of chords) left out', !/\nIntro\n/.test(text), '');
}
await click('Mehr');
await sleep(400);
await click('Exportieren', true);
await sleep(500);
await click('ChordPro (.zip)', true);
const zip = await waitFor('.zip');
r.check('"ChordPro (.zip)" saves one ZIP of the set', !!zip, zip ?? 'none');
if (zip) {
  const { unzipSync } = await import('fflate');
  const names = Object.keys(unzipSync(readFileSync(zip)));
  r.check('…with every song as a numbered .cho file', names.length === 4 && names.every((n) => /^\d\d .+\.cho$/.test(n)) && names[0].startsWith('01 '), JSON.stringify(names));
}

// The set overview has "Exportieren" as well.
await b.go(SET, 2500);
await click('Mehr');
await sleep(400);
r.check('The set overview offers "Exportieren"', await click('Exportieren', true));
await sleep(500);
r.check('…with the three ways for the whole set', (await evaluate(`document.querySelectorAll('dialog[open] .export').length`)) === 3);
await b.size(390, 844, true);
await sleep(500);
await b.shot('export-set-phone.png');

b.close();
if (existsSync(downloads)) rmSync(downloads, { recursive: true, force: true });
r.done('setfiles.txt');
