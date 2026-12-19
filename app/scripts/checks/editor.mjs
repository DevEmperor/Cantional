// The song editor's typing helps, with real input: brackets that close themselves ("[" gives "[]" with the
// cursor between, the "]" typed anyway steps over the one already there, Backspace takes an empty pair,
// a selection gets the brackets around it), and a section start that adds its end below, also when "{"
// already put its "}" there. A comment over two lines (chart, colours, transposing, the hint without "}"). A selection shows on the section lines too. A song from before the format was renamed gets {canti: 1} instead of
// {cantio: 1} when it is opened. In temporary songs of the test account's personal library, deleted again.
// Development server only (reads the app's store).
//
//   node app/scripts/checks/editor.mjs
import { browser, report, signIn, sleep } from './cdp.mjs';

const { cookie, me } = await signIn();
const personal = me.rooms.find((r) => r.personal).id;
const b = await browser('editor', { cookie });
const { send, evaluate } = b;
const r = report();
const SONG = 'CheckEditor00001';
const STORE = `(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')))).store)()`;

await b.size(1280, 800, false);
await b.go('/', 3500);
await b.settings({ locale: 'de' });
await b.go('/library', 2000);
await evaluate(`(async () => (await ${STORE}).put('${personal}', 'song', '${SONG}', { text: '{title: Prüflied}\\n' }))()`);
await b.go(`/song/${personal}/${SONG}/edit`, 2500);

const text = () => evaluate(`[...document.querySelectorAll('.cm-content .cm-line')].map((l) => l.textContent).join('\\n')`);
/** Characters as typed (the browser's own text input, which CodeMirror reads). */
const type = async (s) => {
  for (const ch of s) {
    await send('Input.insertText', { text: ch });
    await sleep(60);
  }
  await sleep(150);
};
const key = async (k, code, vk, modifiers = 0) => {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers });
  await sleep(150);
};
const enter = () => key('Enter', 'Enter', 13);
const backspace = () => key('Backspace', 'Backspace', 8);
const lastLines = async (n) => (await text()).split('\n').slice(-n).join('\n');

await evaluate(`document.querySelector('.cm-content').focus()`);
await key('End', 'End', 35, 2); // Ctrl+End: to the end of the song
await enter();

await type('[');
r.check('"[" gives "[]" with the cursor between', (await lastLines(1)) === '[]');
await type('G]Lord');
r.check('A chord typed with its own "]" steps over the one already there', (await lastLines(1)) === '[G]Lord', await lastLines(1));

await enter();
await type('Herr [');
await backspace();
r.check('Backspace between an empty pair takes both brackets', (await lastLines(1)) === 'Herr ', JSON.stringify(await lastLines(1)));

await type('Jesus');
await key('ArrowLeft', 'ArrowLeft', 37, 10); // Ctrl+Shift+←: select the word
await type('[');
r.check('Selected text gets the brackets around it', (await lastLines(1)) === 'Herr [Jesus]', await lastLines(1));

await key('End', 'End', 35);
await enter();
await enter();
await type('{');
r.check('"{" gives "{}"', (await lastLines(1)) === '{}');
await type('soc}');
const section = await lastLines(3);
r.check('A section start still adds its end below, the "}" from "{" included', section === '{soc}\n\n{eoc}', JSON.stringify(section));
await type('Refrain');
r.check('The cursor waits on the empty line between', (await lastLines(3)) === '{soc}\nRefrain\n{eoc}', JSON.stringify(await lastLines(3)));

// Enter at the end of a section start whose "}" came by itself with the "{" adds the end as well.
await key('ArrowDown', 'ArrowDown', 40);
await key('End', 'End', 35);
await enter();
await enter();
await type('{start_of_bridge: Brücke');
await enter();
r.check('Enter after a section start adds its end below', (await lastLines(3)) === '{start_of_bridge: Brücke}\n\n{end_of_bridge}', JSON.stringify(await lastLines(3)));
await type('Brückentext');
r.check('…with the cursor on the empty line between', (await lastLines(3)) === '{start_of_bridge: Brücke}\nBrückentext\n{end_of_bridge}', JSON.stringify(await lastLines(3)));
// Where the section is already closed, Enter is an ordinary new line.
await key('ArrowUp', 'ArrowUp', 38);
await key('End', 'End', 35);
await enter();
r.check('Enter after a closed section start only adds a line', (await lastLines(4)) === '{start_of_bridge: Brücke}\n\nBrückentext\n{end_of_bridge}', JSON.stringify(await lastLines(4)));

// Ctrl+A selects everything, and the selection shows on the grey lines that start and end a section too:
// the editor draws it below the text, so their background has to be see-through.
await key('a', 'KeyA', 65, 2);
const selected = await evaluate(`(() => {
  const sec = document.querySelector('.cm-line.cm-section');
  const alpha = +(/rgba?\\(([^)]+)\\)/.exec(getComputedStyle(sec).backgroundColor)?.[1].split(',')[3] ?? 1);
  const marks = [...document.querySelectorAll('.cm-selectionBackground')].map((m) => m.getBoundingClientRect());
  const r = sec.getBoundingClientRect();
  const under = marks.some((m) => m.top <= r.top + 1 && m.bottom >= r.bottom - 1 && m.width > r.width / 2);
  return { alpha, under };
})()`);
r.check('Ctrl+A marks the section lines too', selected.under, JSON.stringify(selected));
r.check('…and the selection shows through their background', selected.alpha < 0.5, JSON.stringify(selected));
await b.shot('editor-select-all.png');
await key('End', 'End', 35, 2);

// A comment over several lines (a Bible verse to read out): one comment in the chart with its line break.
// In the editor its further lines are its text: no chords coloured there, and transposing leaves them alone.
await enter();
await enter();
await type('{comment: Jes 53,4');
await enter();
await type('[A] bleibt');
r.check('A comment typed over two lines ("{" put its "}" at the end)', (await lastLines(2)) === '{comment: Jes 53,4\n[A] bleibt}', JSON.stringify(await lastLines(2)));
await sleep(900);
const look = await evaluate(`(() => {
  const lines = [...document.querySelectorAll('.cm-content .cm-line')];
  const last = lines[lines.length - 1];
  const com = [...document.querySelectorAll('.ct-prev .ct-comment')].find((c) => c.textContent.includes('Jes 53,4'));
  return { chord: !!last.querySelector('.cm-chord'), directive: !!last.querySelector('.cm-directive'), html: com?.innerHTML ?? null, hints: [...document.querySelectorAll('.diags li')].map((li) => li.textContent) };
})()`);
r.check('In the chart it is one comment, with the line break', look.html === 'Jes 53,4<br>[A] bleibt', JSON.stringify(look.html));
r.check('In the editor its second line is comment text, not a line with a chord', !look.chord && look.directive, JSON.stringify(look));
r.check('No hint about it', !look.hints.some((h) => h.includes('Kommentar')), JSON.stringify(look.hints));
await b.shot('editor-comment-lines.png');
await evaluate(`[...document.querySelectorAll('.transpose .icon-btn')].pop().click()`);
await sleep(500);
const moved = await text();
r.check('Transposing changes the chords but not the comment', /\[(G#|Ab)\]Lord/.test(moved) && moved.includes('{comment: Jes 53,4\n[A] bleibt}'), JSON.stringify(moved.slice(-60)));
// Without its "}" (taken away) and an empty line after: a hint, and the song goes on as before.
await key('End', 'End', 35, 2);
await enter();
await enter();
await type('{comment: offen');
await key('Delete', 'Delete', 46);
await enter();
await type('zweite Zeile');
await enter();
await enter();
await sleep(900);
const open = await evaluate(`[...document.querySelectorAll('.diags li')].map((li) => li.textContent)`);
const unclosed = open.filter((h) => h.includes('Kommentar ohne schließende'));
const tail = (await text()).split('\n').slice(-5);
r.check('A comment without its "}" gets a hint, for its own line only', unclosed.length === 1 && tail.includes('{comment: offen') && !tail.some((l) => l.includes('}')), JSON.stringify({ unclosed, tail }));

await key('Escape', 'Escape', 27);
await evaluate(`(async () => (await ${STORE}).remove('${personal}', 'song', '${SONG}'))()`);
await sleep(500);

// A song from before the format was renamed: its {cantio: 1} becomes {canti: 1} the first time it is
// opened, in the song view and in the editor, and nothing else changes.
const OLD = 'CheckEditor00002';
const OLD_TEXT = '{cantio: 1}\n{title: Prüflied alt}\n\n[C]La la';
const stored = () => evaluate(`(async () => (await ${STORE}).get('${personal}', 'song', '${OLD}')?.data?.text)()`);
for (const [path, where] of [[`/song/${personal}/${OLD}`, 'the song'], [`/song/${personal}/${OLD}/edit`, 'the editor']]) {
  await evaluate(`(async () => (await ${STORE}).put('${personal}', 'song', '${OLD}', { text: ${JSON.stringify(OLD_TEXT)} }))()`);
  await b.go(path, 2500);
  const now = await stored();
  r.check(`Opening ${where} renames {cantio: 1} to {canti: 1}`, now === OLD_TEXT.replace('{cantio: 1}', '{canti: 1}'), JSON.stringify(now));
}
const first = await evaluate(`document.querySelector('.cm-content .cm-line')?.textContent`);
r.check('The editor shows the new name', first === '{canti: 1}', JSON.stringify(first));
await b.go('/library', 1500);
await evaluate(`(async () => (await ${STORE}).remove('${personal}', 'song', '${OLD}'))()`);
await sleep(500);

// A new song: a small song that works as it is, its parts explained in remark lines that never show.
await evaluate(`(async () => { (await ${STORE}).activeRoom = '${personal}'; })()`);
await sleep(300);
await evaluate(`[...document.querySelectorAll('button')].find((x) => x.textContent.includes('Neues Lied'))?.click()`);
await sleep(2000);
const newId = /\/song\/[^/]+\/([^/]+)\/edit$/.exec(await evaluate('location.pathname'))?.[1];
const remarks = (await text()).split('\n').filter((l) => l.startsWith('#')).length;
r.check('"Neues Lied" opens the editor with an explained example', !!newId && remarks >= 10, `${remarks} remark lines`);
const hints = await evaluate(`document.querySelectorAll('.diags li').length`);
r.check('The example song has no hints (nothing wrong in it)', hints === 0, String(hints));
await b.go(`/song/${personal}/${newId}`, 2500);
const chart = await evaluate(`(() => { const root = document.querySelector('.chart')?.shadowRoot ?? document; return { labels: [...root.querySelectorAll('.ct-label-full')].map((l) => l.textContent), text: root.querySelector('.ct-body')?.textContent ?? '', map: [...root.querySelectorAll('.ct-map-item')].map((m) => m.textContent) }; })()`);
r.check('Its chart: intro, verse, chorus, verse in the order written in {flow}', JSON.stringify(chart.map) === '["I","S1","R","S2","R"]', JSON.stringify(chart.map));
r.check('No remark shows in the chart', !chart.text.includes('Willkommen') && !chart.text.includes('#'), chart.text.slice(0, 80));
await b.shot('new-song-chart.png');
await evaluate(`(async () => (await ${STORE}).remove('${personal}', 'song', '${newId}'))()`);
await sleep(500);
b.close();
r.done('editor.txt');
