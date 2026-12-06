// Keyboard shortcuts, pressed as real keys (DevTools input events, not synthetic DOM events), each with
// what it should have done: in a song of a set, in the editor, in the song list and in a set.
// Development server (test account with the demo set); the interface in German.
//
//   node app/scripts/checks/keys.mjs
import { browser, report, signIn, sleep } from './cdp.mjs';

const { cookie, team } = await signIn();
const b = await browser('keys', { cookie });
const { send, evaluate } = b;
// A song of the test team with a few verses (also used by wiki-shots.mjs).
const SONG = `/song/${team}/etgnBpaoajT2Piw2`;

// A real key press. `mods`: 2 = Ctrl, 8 = Shift.
const CODES = { Escape: 27, Home: 36, End: 35, Enter: 13, ArrowRight: 39, ArrowLeft: 37 };
async function key(k, mods = 0) {
  const text = k.length === 1 ? k : undefined;
  const vk = CODES[k] ?? (k.length === 1 ? k.toUpperCase().charCodeAt(0) : 0);
  const code = k.length === 1 && /[a-z]/i.test(k) ? 'Key' + k.toUpperCase() : k;
  // As a real keyboard sends it: the key goes down, then (for a character) the character follows.
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: mods });
  if (text && !(mods & 2)) await send('Input.dispatchKeyEvent', { type: 'char', key: k, code, text, unmodifiedText: text, windowsVirtualKeyCode: vk, modifiers: mods });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods });
  await sleep(450);
}
const dialog = () => evaluate(`document.querySelector('dialog[open] h1')?.textContent ?? null`);
const path = () => evaluate('location.pathname');
const r = report();

await b.size(1280, 800, false);
await send('Page.bringToFront');
await b.go('/', 3500);
await b.settings({ pageMode: 'pages', reduceMotion: true, locale: 'de', setListPinned: false });

// ---- Song in a set ----
await b.go(`/set/${team}/DemoSundaySet001/play/1`, 3000);
const size = () => evaluate(`getComputedStyle(document.querySelector('.ct-view')).getPropertyValue('--ct-size').trim()`);
const pager = () => evaluate(`document.querySelector('.pager')?.textContent.trim() ?? '1 / 1'`);

await key('?');
r.check('? opens the overview', (await dialog()) === 'Tastenkürzel', await dialog());
await key('Escape');
r.check('Esc closes it', (await dialog()) === null);
for (const [k, title, what] of [['d', 'Darstellung', 'display'], ['t', 'Tonart und Capo', 'key and capo'], ['m', 'Metronom', 'metronome']]) {
  await key(k);
  r.check(`${k.toUpperCase()} opens ${what}`, (await dialog()) === title, await dialog());
  await key('Escape');
}
const s0 = await size();
await key('+');
const s1 = await size();
await key('-');
await key('-');
const s2 = await size();
await key('0');
const s3 = await size();
r.check('+ / − / 0 change the text size', parseFloat(s1) > parseFloat(s0) && parseFloat(s2) < parseFloat(s0) && s3 === s0, `${s0} → ${s1} → ${s2} → ${s3}`);
// Larger text, so the song has several pages.
for (let i = 0; i < 8; i++) await key('+');
await key('End');
const pEnd = await pager();
await key('Home');
const pHome = await pager();
await key('0');
r.check('End / Home jump to the last and first page', pEnd.split('/')[0].trim() === pEnd.split('/')[1].trim() && pEnd !== '1 / 1' && pHome.startsWith('1 '), `${pEnd} / ${pHome}`);
await key('n');
const notesOn = await evaluate(`!!document.querySelector('.annbar')`);
await key('n');
const notesOff = await evaluate(`!document.querySelector('.annbar')`);
r.check('N turns notes on and off', notesOn && notesOff);
await key('l');
r.check("L opens the set's list", await evaluate(`!!document.querySelector('dialog[open].drawer, aside.drawer')`), await dialog());
await key('Escape');
await key('p', 2);
r.check("Ctrl+P opens Cantional's print window", (await dialog()) === 'Drucken oder als PDF speichern', await dialog());
await key('Escape');
// Full screen: the key must do what a real click on the button does (a headless browser may refuse the
// browser's full screen; then Cantional hides its own bars instead).
const fsState = () => evaluate(`JSON.stringify({ browser: !!document.fullscreenElement, barsHidden: document.querySelector('header.bar')?.hidden ?? null })`);
await key('f');
const byKey = await fsState();
await key(JSON.parse(byKey).browser ? 'f' : 'Escape');
const restored = await fsState();
const btn = await evaluate(`(() => { const r = document.querySelector('button[aria-keyshortcuts="F"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: btn[0], y: btn[1], button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: btn[0], y: btn[1], button: 'left', clickCount: 1 });
await sleep(450);
const byClick = await fsState();
r.check('F does what a click on the full-screen button does', byKey === byClick && byKey !== restored, `key ${byKey}, click ${byClick}, after ${restored}`);
await key(JSON.parse(byClick).browser ? 'f' : 'Escape');
await key('ArrowRight');
r.check('Arrow keys still turn pages', /\/play\/[12]$/.test(await path()), await path());

// ---- Editor ----
await b.go(SONG, 2500);
await key('e');
r.check('E opens the editor', (await path()).endsWith('/edit'), await path());
await sleep(800);
const docText = () => evaluate(`[...document.querySelectorAll('.cm-content .cm-line')].map((l) => l.textContent).join('\\n')`);
const before = await docText();
await evaluate(`document.querySelector('.cm-content').focus()`);
await send('Input.insertText', { text: 'x' });
await sleep(300);
await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
await sleep(1200);
// The status has a hint (title) exactly while the changes are a draft on this device.
const held = () => evaluate(`document.querySelector('.status')?.hasAttribute('title') ?? null`);
const heldBefore = await held();
await key('s', 2);
const heldAfter = await held();
r.check('Ctrl+S releases the draft, the editor stays open', (await path()).endsWith('/edit') && heldBefore && !heldAfter, `draft ${heldBefore} → ${heldAfter}`);
await key('Enter', 2);
await sleep(600);
r.check('Ctrl+Enter is Done (back to the song)', !(await path()).endsWith('/edit'), await path());
// Ctrl+Enter must not also reach the text (CodeMirror would add a blank line).
await b.go(SONG + '/edit', 2500);
const after = await docText();
r.check('Ctrl+Enter adds no blank line to the song', after === before, after === before ? 'text unchanged' : `lines ${before.split('\n').length} → ${after.split('\n').length}`);
await b.go(SONG, 1500);

// ---- Song list and set ----
await b.go('/library', 2500);
await key('/');
r.check('/ jumps to the search', await evaluate(`document.activeElement?.type === 'search'`));
await key('f');
r.check('Letters do nothing while typing in the search', (await evaluate(`document.activeElement?.value`)) === 'f' && !(await evaluate(`!!document.fullscreenElement`)));
await b.go(`/set/${team}/DemoSundaySet001`, 2500);
await key('p', 2);
r.check('Ctrl+P in a set opens the print window', (await dialog()) === 'Drucken oder als PDF speichern', await dialog());

b.close();
r.done('keys.txt');
