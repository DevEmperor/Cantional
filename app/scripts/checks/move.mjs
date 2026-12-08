// Moving a song to another library, like a user: ⋯ More, "Move to another library", choose the team,
// Move. The team then has the song, the personal library no longer does, a personal set that uses it
// still finds it, and Undo puts it back. The delete window says what really happens (only "for everyone
// in the team" in a team). In a temporary song and set of the test account, deleted again. Development
// server only (reads the app's store).
//
//   node app/scripts/checks/move.mjs
import { browser, report, signIn, sleep } from './cdp.mjs';

const { cookie, me, team } = await signIn();
const personal = me.rooms.find((r) => r.personal).id;
const b = await browser('move', { cookie });
const { evaluate } = b;
const r = report();
const SONG = 'CheckMove0000001';
const SET = 'CheckMoveSet0001';
const STORE = `(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')))).store)()`;
const TEXT = '{title: Prüflied Verschieben}\n{start_of_verse}\n[G]Herr, dein [D]Wort\n{end_of_verse}';
/** Where the song is: per library, "live", "deleted" or "-". */
const where = () =>
  evaluate(`(async () => { const s = await ${STORE}; const st = (room) => { const e = s.get(room, 'song', '${SONG}'); return !e ? '-' : e.deleted ? 'deleted' : 'live'; }; return { personal: st('${personal}'), team: st('${team}') }; })()`);
/** Clicks the button whose text (or label) contains `text`. */
const click = (text) =>
  evaluate(`(() => { const b = [...document.querySelectorAll('button, [role=radio]')].find((x) => (x.textContent + ' ' + (x.getAttribute('aria-label') ?? '')).includes(${JSON.stringify(text)}) && x.offsetParent); if (!b) return false; b.click(); return true; })()`);
const dialogText = () => evaluate(`[...document.querySelectorAll('dialog[open]')].map((d) => d.innerText).join('\\n')`);
const moveToTeam = async (teamName) => {
  await click('Mehr');
  await sleep(400);
  const opened = await click('In andere Bibliothek verschieben');
  await sleep(400);
  const picked = await click(teamName);
  await sleep(200);
  const moved = await click('Verschieben');
  await sleep(1200);
  return opened && picked && moved;
};

await b.size(1280, 800, false);
await b.go('/', 3500);
await b.settings({ locale: 'de' });
await b.go('/library', 2000);
const teamName = await evaluate(`(async () => (await ${STORE}).room('${team}')?.name)()`);
await evaluate(`(async () => { const s = await ${STORE}; s.put('${personal}', 'song', '${SONG}', { text: ${JSON.stringify(TEXT)} }); s.put('${personal}', 'set', '${SET}', { title: 'Prüfset Verschieben', items: [{ id: 'i1', type: 'song', songId: '${SONG}', roomId: '${personal}' }] }); })()`);

// The delete window of a personal song does not speak of a team.
await b.go(`/song/${personal}/${SONG}`, 2500);
await click('Mehr');
await sleep(400);
await click('Löschen');
await sleep(400);
const personalDelete = await dialogText();
r.check('Delete window in the personal library: no team sentence', personalDelete.includes('Papierkorb') && !personalDelete.includes('im Team'), JSON.stringify(personalDelete));
await click('Abbrechen');
await sleep(300);

r.check('The window lists the team to move to', await moveToTeam(teamName), teamName);
r.check('Moved: the team has the song, the personal library no longer', JSON.stringify(await where()) === JSON.stringify({ personal: 'deleted', team: 'live' }), JSON.stringify(await where()));
r.check('The page now shows the song in the team', (await evaluate('location.pathname')) === `/song/${team}/${SONG}`, await evaluate('location.pathname'));
const toast = await evaluate(`document.body.innerText.includes('liegt jetzt in')`);
r.check('A notice says where the song is now', toast);

// The personal set still finds it (in the team).
await b.go(`/set/${personal}/${SET}/play/0`, 2500);
const title = await evaluate(`[...document.querySelectorAll('h1, .ct-title')].map((h) => h.textContent).join(' | ')`);
r.check('A set that uses the song still finds it', title.includes('Prüflied Verschieben'), title);

// The delete window in the team: for everyone in the team.
await b.go(`/song/${team}/${SONG}`, 2500);
await click('Mehr');
await sleep(400);
await click('Löschen');
await sleep(400);
const teamDelete = await dialogText();
r.check('Delete window in a team: "for everyone in the team"', teamDelete.includes('für alle im Team'), JSON.stringify(teamDelete));
await click('Abbrechen');
await sleep(300);

// Back to the personal library, and Undo.
await evaluate(`(async () => { const s = await ${STORE}; s.restore('${personal}', 'song', '${SONG}'); s.remove('${team}', 'song', '${SONG}'); })()`);
await sleep(500);
await b.go(`/song/${personal}/${SONG}`, 2500);
await moveToTeam(teamName);
const undone = await click('Rückgängig');
await sleep(1200);
r.check('Undo puts the song back', undone && JSON.stringify(await where()) === JSON.stringify({ personal: 'live', team: 'deleted' }), JSON.stringify(await where()));
r.check('…and shows it in the personal library again', (await evaluate('location.pathname')) === `/song/${personal}/${SONG}`, await evaluate('location.pathname'));

// A picture of the window, on a phone.
await b.size(390, 844, true);
await b.go(`/song/${personal}/${SONG}`, 2500);
await click('Mehr');
await sleep(400);
await click('In andere Bibliothek verschieben');
await sleep(300);
await click(teamName);
await sleep(300);
const wide = await evaluate(`(() => { const d = document.querySelector('dialog[open]'); return d ? d.scrollWidth > d.clientWidth + 1 : null; })()`);
r.check('Phone: the window fits', wide === false, String(wide));
const rows = await evaluate(`[...document.querySelectorAll('dialog[open] [role=radio]')].map((x) => Math.round(x.getBoundingClientRect().height))`);
r.check('Phone: the rows are big enough to tap (≥ 40 px)', rows.length > 0 && rows.every((h) => h >= 40), rows.join(' '));
await b.shot('move-phone.png');

await evaluate(`(async () => { const s = await ${STORE}; s.remove('${personal}', 'song', '${SONG}'); s.remove('${team}', 'song', '${SONG}'); s.remove('${personal}', 'set', '${SET}'); })()`);
await sleep(800);
b.close();
r.done('move.txt');
