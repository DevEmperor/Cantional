// "Lyrics only" as the singers read it: syllables written apart with a hyphen for chords
// (`Den [G]Kö - [A] [D]nig`, `Hal - le - [D]lu - ja`) are whole words again and the room made for chords
// is gone, while a dash that is punctuation (`Herr - du`) stays. The library shows the first line the same
// way and its search finds the joined word. With chords and lyrics nothing changes. In a temporary song of
// the test account's personal library, deleted again. Development server only (reads the app's store).
//
//   node app/scripts/checks/lyrics.mjs
import { browser, report, signIn } from './cdp.mjs';

const { cookie, me } = await signIn();
const personal = me.rooms.find((r) => r.personal).id;
const b = await browser('lyrics', { cookie });
const { evaluate } = b;
const r = report();
const SONG = 'CheckLyrics00001';
const STORE = `(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')))).store)()`;
const TEXT = [
  '{title: Prüflied Silben}',
  '{start_of_verse: Strophe 1}',
  'Den [G]Kö - [A] [D]nig,      [C]Hal - le - [D]lu - ja',
  'Herr - du bist   [D/F#]gut,   an - [Em]be - [D]ten',
  '   [C]Ho - [G]san - [D]na,   [G]Jesus-[A]Christus',
  // A chord on the hyphen, as chords above the words come in.
  'And ransom captive [Em]Is [Bm/F#]- [F#m]ra - [Bm]el',
  '{end_of_verse}',
].join('\n');
// The words of each line, without the chord names above them.
const LINES = `(() => { const root = document.querySelector('.chart')?.shadowRoot ?? document; return [...root.querySelectorAll('.ct-line')].map((l) => { const c = l.cloneNode(true); c.querySelectorAll('.ct-ch').forEach((x) => x.remove()); return c.textContent; }); })()`;
const setMode = (mode) => evaluate(`(async () => (await ${STORE}).put((await ${STORE}).prefRoom, 'pref', '${SONG}', ${mode ? `{ mode: '${mode}' }` : '{}'}))()`);

await b.size(1280, 800, false);
await b.go('/', 3500);
await b.settings({ locale: 'de' });
await b.go('/library', 2000);
await evaluate(`(async () => (await ${STORE}).put('${personal}', 'song', '${SONG}', { text: ${JSON.stringify(TEXT)} }))()`);

await setMode('lyrics');
await b.go(`/song/${personal}/${SONG}`, 2500);
const sung = await evaluate(LINES);
r.check('Lyrics only: syllables split for chords are whole words', sung[0] === 'Den König, Halleluja', JSON.stringify(sung[0]));
r.check('Lyrics only: a dash as punctuation stays, the room for chords is gone', sung[1] === 'Herr - du bist gut, anbeten', JSON.stringify(sung[1]));
r.check('Lyrics only: no space at the start, a hyphen between names stays', sung[2] === 'Hosanna, Jesus-Christus', JSON.stringify(sung[2]));
r.check('Lyrics only: a chord on the hyphen joins the syllables too', sung[3] === 'And ransom captive Israel', JSON.stringify(sung[3]));
r.check('Lyrics only: never two spaces in a row', sung.every((l) => !/\s{2}/.test(l)), JSON.stringify(sung));
await b.shot('lyrics-only.png');

await setMode('');
await b.go(`/song/${personal}/${SONG}`, 2500);
const full = await evaluate(LINES);
r.check('With chords the syllables keep their hyphens', full.some((l) => /Kö\s*-/.test(l)) && full.some((l) => /Hal\s*-/.test(l)) && full.some((l) => /Is-ra-el/.test(l)), JSON.stringify(full));
await b.shot('lyrics-chords.png');

await b.go('/library', 2000);
const row = `(() => [...document.querySelectorAll('a.list-row')].find((a) => a.href.endsWith('/${SONG}'))?.querySelector('.who')?.textContent ?? null)()`;
r.check('Library: the first line as sung', (await evaluate(row)) === 'Den König, Halleluja', JSON.stringify(await evaluate(row)));
await evaluate(`(() => { const f = document.querySelector('input[type=search]'); f.value = 'könig, halleluja'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await new Promise((res) => setTimeout(res, 600));
r.check('Library: the search finds the joined words', (await evaluate(row)) !== null);

await evaluate(`(async () => { const s = await ${STORE}; s.remove(s.prefRoom, 'pref', '${SONG}'); s.remove('${personal}', 'song', '${SONG}'); })()`);
b.close();
r.done('lyrics.txt');
