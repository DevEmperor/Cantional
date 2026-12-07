// The song editor's typing helps, with real input: brackets that close themselves ("[" gives "[]" with the
// cursor between, the "]" typed anyway steps over the one already there, Backspace takes an empty pair,
// a selection gets the brackets around it), and a section start that adds its end below, also when "{"
// already put its "}" there. A song from before the format was renamed gets {canti: 1} instead of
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
b.close();
r.done('editor.txt');
