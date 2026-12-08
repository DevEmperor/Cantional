// Versions of a song, like a user: ⋯ More, "New version", a name, Create. The copy keeps the title and gets
// {version: …} under it; its name shows beside the title in the chart, the song list and the set; in the
// set editor an entry can switch between the versions, and playing the set shows the chosen one. In a
// temporary song and set of the test team, deleted again. Development server only (reads the app's store).
//
//   node app/scripts/checks/versions.mjs
import { browser, report, signIn, sleep } from './cdp.mjs';

const { cookie, team } = await signIn();
const b = await browser('versions', { cookie });
const { evaluate, send } = b;
const r = report();
const SONG = 'CheckVersion0001';
const SET = 'CheckVersSet0001';
const TITLE = 'Prüflied Fassungen';
const STORE = `(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')))).store)()`;
const click = (text) =>
  evaluate(`(() => { const b = [...document.querySelectorAll('button, a')].find((x) => (x.textContent + ' ' + (x.getAttribute('aria-label') ?? '')).trim().includes(${JSON.stringify(text)}) && x.offsetParent); if (!b) return false; b.click(); return true; })()`);
const chips = () => evaluate(`(() => { const root = document.querySelector('.chart')?.shadowRoot ?? document; return [...root.querySelectorAll('.ct-version')].map((x) => x.textContent); })()`);

await b.size(1280, 800, false);
await b.go('/', 3500);
await b.settings({ locale: 'de' });
await b.go('/library', 2000);
await evaluate(`(async () => { const s = await ${STORE}; s.put('${team}', 'song', '${SONG}', { text: ${JSON.stringify(`{canti: 1}\n{title: ${TITLE}}\n{key: G}\n\n{start_of_verse}\n[G]Herr, dein [D]Wort\n{end_of_verse}\n`)} }); s.put('${team}', 'set', '${SET}', { title: 'Prüfset Fassungen', items: [{ id: 'i1', type: 'song', songId: '${SONG}', roomId: '${team}' }] }); })()`);

// New version.
await b.go(`/song/${team}/${SONG}`, 2500);
await click('Mehr');
await sleep(400);
r.check('The menu offers "Neue Fassung"', await click('Neue Fassung'));
await sleep(500);
await b.size(390, 844, true);
await sleep(300);
for (const ch of 'Akustisch') await send('Input.insertText', { text: ch });
await sleep(300);
await b.shot('version-new-phone.png');
await b.size(1280, 800, false);
await click('Anlegen');
await sleep(1500);
const path = await evaluate('location.pathname');
const newId = /\/song\/[^/]+\/([^/]+)\/edit$/.exec(path)?.[1];
r.check('Create opens the new version in the editor', !!newId && newId !== SONG, path);
const head = await evaluate(`[...document.querySelectorAll('.cm-content .cm-line')].slice(0, 3).map((l) => l.textContent).join('\\n')`);
r.check('Same title, the version name right under it', head === `{canti: 1}\n{title: ${TITLE}}\n{version: Akustisch}`, JSON.stringify(head));
await click('Fertig');
await sleep(1500);
await b.go(`/song/${team}/${newId}`, 2500);
r.check('The chart shows the version beside the title', JSON.stringify(await chips()) === '["Akustisch"]', JSON.stringify(await chips()));
const original = await evaluate(`(async () => (await ${STORE}).get('${team}', 'song', '${SONG}').data.text)()`);
r.check('The original stays as it was', !original.includes('{version'), JSON.stringify(original.slice(0, 60)));

// The song list (of the team): both together, the version named.
await b.go(`/library`, 2000);
await evaluate(`(async () => { (await ${STORE}).activeRoom = '${team}'; })()`);
await sleep(500);
await evaluate(`(() => { const f = document.querySelector('input[type=search]'); f.value = 'prüflied fassungen'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await sleep(700);
const rows = await evaluate(`[...document.querySelectorAll('a.list-row')].map((a) => a.querySelector('.title')?.textContent + '|' + (a.querySelector('.song-version')?.textContent ?? ''))`);
r.check('The song list shows both, the new one with its name', JSON.stringify(rows) === JSON.stringify([`${TITLE}|`, `${TITLE}|Akustisch`]), JSON.stringify(rows));

// The set: switch the entry to the new version.
await b.go(`/set/${team}/${SET}`, 2500);
await evaluate(`document.querySelector('.fold')?.click()`);
await sleep(500);
const options = await evaluate(`(() => { const l = [...document.querySelectorAll('.opts label')].find((x) => x.textContent.includes('Fassung')); return l ? [...l.querySelectorAll('option')].map((o) => o.textContent) : null; })()`);
r.check('A set entry offers the versions of its song', JSON.stringify(options) === '["Ohne Namen","Akustisch"]', JSON.stringify(options));
await b.shot('version-set.png');
await evaluate(`(() => { const s = [...document.querySelectorAll('.opts label')].find((x) => x.textContent.includes('Fassung')).querySelector('select'); s.value = '${newId}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
await sleep(800);
const item = await evaluate(`(async () => (await ${STORE}).get('${team}', 'set', '${SET}').data.items[0])()`);
r.check('Choosing it changes the entry', item.songId === newId, JSON.stringify(item));
const rowChip = await evaluate(`document.querySelector('.items .about span')?.textContent ?? null`);
r.check('The entry shows the version in its quiet line', rowChip === 'Akustisch', String(rowChip));

await b.go(`/set/${team}/${SET}/play/0`, 2500);
r.check('Playing the set shows the chosen version', JSON.stringify(await chips()) === '["Akustisch"]', JSON.stringify(await chips()));

// The start page's next service lists the songs without their versions.
await evaluate(`(async () => { const s = await ${STORE}; const e = s.get('${team}', 'set', '${SET}'); s.put('${team}', 'set', '${SET}', { ...e.data, date: new Date(Date.now() + 864e5).toISOString().slice(0, 10) }); })()`);
await b.go('/', 2500);
const home = await evaluate(`document.querySelector('section.next')?.innerText ?? ''`);
r.check('Start page: no version beside the songs of the next service', home.includes('Prüfset Fassungen') ? !home.includes('Akustisch') : true, home.includes('Prüfset Fassungen') ? 'set shown' : 'set not the next one');

await evaluate(`(async () => { const s = await ${STORE}; s.remove('${team}', 'song', '${SONG}'); s.remove('${team}', 'song', '${newId}'); s.remove('${team}', 'set', '${SET}'); })()`);
await sleep(800);
b.close();
r.done('versions.txt');
