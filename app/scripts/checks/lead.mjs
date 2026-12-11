// "Band folgt mir", with two people at once: Anna (who may plan) leads a set with the button in the bar, Ben
// plays it on his own device. Ben's device changes the song with Anna's; his button says whom he follows and
// stops or resumes following; somewhere else he gets a notice that takes him along; when Anna edits a song
// or looks at the set's overview she keeps leading; when Anna stops (or leads another set, closes the page,
// or her device vanishes) the leading ends. Someone who may not plan sets has no button
// while nobody leads. In a temporary set of the test team, deleted again. Development server only (reads the
// app's store). Pictures: lead-anna.png, lead-ben.png, lead-ben-phone.png, lead-notice.png,
// lead-anna-after-edit.png.
//
//   node app/scripts/checks/lead.mjs
import { BASE, browser, report, signIn, sleep } from './cdp.mjs';

const anna = await signIn(0);
const ben = await signIn(1);
const team = anna.team;
const benRole = ben.me.rooms.find((x) => x.id === team)?.role;
const r = report();
if (!benRole) throw new Error('Ben is not in the test team.');
// An account that has not confirmed its address only sees the confirmation page: Anna (admin of the test
// server) confirms Ben for the check and puts him back afterwards.
const benVerified = !!ben.me.user?.emailVerified;
const verifyBen = (verified) =>
  fetch(`${BASE}/api/admin/users/${ben.me.user.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-Cantional': '1', Cookie: `cantional_session=${anna.cookie}` },
    body: JSON.stringify({ emailVerified: verified }),
  });
if (!benVerified && !(await verifyBen(true)).ok) throw new Error('Could not confirm Ben for the check.');
const A = await browser('lead-anna', { cookie: anna.cookie });
const B = await browser('lead-ben', { cookie: ben.cookie });
const SET = 'CheckLeadSet0001';
const STORE = `(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')))).store)()`;
const click = (b, text) =>
  b.evaluate(`(() => { const x = [...document.querySelectorAll('button, a')].find((e) => (e.textContent + ' ' + (e.getAttribute('aria-label') ?? '')).trim().includes(${JSON.stringify(text)}) && e.offsetParent); if (!x) return false; x.click(); return true; })()`);
const path = (b) => b.evaluate('location.pathname');
/** The "Band folgt mir" button in the bar: its label and whether it is pressed, or null when there is none. */
const btn = (b) => b.evaluate(`(() => { const x = document.querySelector('.bar .tool.lead'); return x ? x.getAttribute('aria-label') + (x.getAttribute('aria-pressed') === 'true' ? ' [on]' : ' [off]') : null; })()`);
const press = (b) => b.evaluate(`document.querySelector('.bar .tool.lead')?.click()`);
/** Waits until `fn` gives `want` (at most ms), and returns what it gave and how long it took. */
async function until(fn, want, ms = 4000) {
  const t0 = Date.now();
  let got;
  while (Date.now() - t0 < ms) {
    got = await fn();
    if (want(got)) return { got, ms: Date.now() - t0 };
    await sleep(100);
  }
  return { got, ms: null };
}
const play = (n) => `/set/${team}/${SET}/play/${n}`;
const planner = ['owner', 'admin', 'planner'].includes(benRole);

for (const b of [A, B]) {
  await b.size(1280, 800, false);
  await b.go('/', 3000);
  await b.settings({ locale: 'de' });
}
await A.go('/library', 1500);
await A.evaluate(`(async () => { const s = await ${STORE}; const src = s.get('${team}', 'set', 'DemoSundaySet001').data; s.put('${team}', 'set', '${SET}', { title: 'Prüfset Folgen', items: src.items.filter((i) => i.type === 'song') }); })()`);
await sleep(1500);
await A.go(play(0), 2500);
await B.go(play(0), 2500);

if (!planner) r.check(`Ben (${benRole}) has no "Band folgt mir" while nobody leads`, (await btn(B)) === null, String(await btn(B)));
r.check('Anna has "Band folgt mir" in the bar, not pressed', (await btn(A)) === 'Band folgt mir [off]', String(await btn(A)));
r.check('…and no longer in ⋯ Mehr', await (async () => {
  await click(A, 'Mehr');
  await sleep(400);
  const inMenu = await A.evaluate(`[...document.querySelectorAll('dialog[open] button')].some((x) => x.textContent.includes('Band folgt'))`);
  await A.evaluate(`document.querySelector('dialog[open] [aria-label="Schließen"]')?.click()`);
  await sleep(300);
  return !inMenu;
})());

// Anna leads.
await press(A);
await sleep(500);
r.check('Pressed, the button shows that the band follows her', (await btn(A)) === 'Band folgt mir [on]', String(await btn(A)));
r.check('No extra strip under the bar', (await A.evaluate(`!!document.querySelector('.lead-bar')`)) === false);
const size = await A.evaluate(`(() => { const x = document.querySelector('.bar .tool.lead'); const r = x.getBoundingClientRect(); return { text: x.querySelector('.tool-label').textContent, w: Math.round(r.width), h: Math.round(r.height), pill: getComputedStyle(x, '::before').height }; })()`);
r.check('A short label ("Band folgt"), the highlight lower than the 44 px tap height', size.text === 'Band folgt' && size.h >= 44 && parseFloat(size.pill) < 34, JSON.stringify(size));
await A.shot('lead-anna.png');
const benBtn = await until(() => btn(B), (x) => x === 'Folgt Anna [on]');
r.check('Ben’s button says whom he follows', benBtn.ms !== null, String(benBtn.got));
await B.shot('lead-ben.png');

await click(A, 'Nächstes');
const moved = await until(() => path(B), (p) => p === play(1));
r.check('Ben changes the song with Anna', moved.ms !== null, `${moved.got}${moved.ms !== null ? ` after ${moved.ms} ms` : ''}`);
await B.size(390, 844, true);
await sleep(600);
r.check('On the phone the bar still fits, the button as an icon', await B.evaluate(`(() => { const bar = document.querySelector('.bar'); return bar.scrollWidth <= bar.clientWidth + 1 && !!document.querySelector('.bar .tool.lead'); })()`));
await B.shot('lead-ben-phone.png');
await B.size(1280, 800, false);
await sleep(300);

// Ben stops following, then follows again, with the same button.
await press(B);
await sleep(300);
r.check('Pressed again, Ben no longer follows', (await btn(B)) === 'Folgen [off]', String(await btn(B)));
await click(A, 'Nächstes');
await sleep(1500);
r.check('Not following, Ben stays where he is', (await path(B)) === play(1), await path(B));
await press(B);
const back = await until(() => path(B), (p) => p === play(2));
r.check('Following again takes him to Anna’s song', back.ms !== null, String(back.got));

// Somewhere else, Ben gets a notice and is not pulled away.
await B.go('/library', 2000);
await click(A, 'Vorheriges');
await sleep(1200);
r.check('Elsewhere Ben is not pulled away', (await path(B)) === '/library', await path(B));
const notice = await B.evaluate(`[...document.querySelectorAll('.toast.lead')].map((x) => x.innerText.replace(/\\s+/g, ' ').trim())`);
r.check('…but a notice says where Anna is', notice.length === 1 && notice[0].includes('Anna') && notice[0].includes('Prüfset Folgen'), JSON.stringify(notice));
await B.shot('lead-notice.png');
await B.evaluate(`document.querySelector('.toast.lead .act')?.click()`);
const joined = await until(() => path(B), (p) => p === play(1));
r.check('"Mitgehen" takes him to the set at Anna’s song', joined.ms !== null, String(joined.got));

// Anna stops with her button.
await press(A);
const ended = await until(() => btn(B), (x) => (planner ? x === 'Band folgt mir [off]' : x === null));
r.check('When Anna stops, Ben no longer follows', ended.ms !== null, String(ended.got));
await click(A, 'Nächstes');
await sleep(1500);
r.check('…and stays where he is', (await path(B)) === play(1), await path(B));

// Elsewhere in the app the leading goes on (Jannis, 11.12.: it stays on until he turns it off in the set):
// in the editor and on the set's overview Ben stays with the last song, and back in the set Anna leads on.
const lead = async () => {
  await press(A);
  return (await until(() => btn(B), (x) => x === 'Folgt Anna [on]')).ms !== null;
};
const over = (ms) => until(() => btn(B), (x) => x !== 'Folgt Anna [on]', ms);
/** Moves Anna's page within the app (as a link does), without loading it again. */
const goA = (p) => A.evaluate(`(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/router.svelte.ts')))).navigate(${JSON.stringify(p)}))()`);
await lead();
await click(A, 'Bearbeiten');
await sleep(2000);
r.check('Anna edits the song: Ben still follows her', (await path(A)).endsWith('/edit') && (await over(3000)).ms === null, `${await path(A)}, ${await btn(B)}`);
await click(A, 'Fertig');
await sleep(1500);
r.check('Back from the editor, Anna still leads', (await path(A)) === play(2) && (await btn(A)) === 'Band folgt mir [on]', `${await path(A)}, ${await btn(A)}`);
await A.shot('lead-anna-after-edit.png');
await click(A, 'Vorheriges');
const afterEdit = await until(() => path(B), (p) => p === play(1));
r.check('…and Ben changes the song with her', afterEdit.ms !== null, String(afterEdit.got));
await click(A, 'Zurück');
await sleep(1500);
r.check('On the set’s overview Anna still leads', !(await path(A)).includes('/play/') && (await over(3000)).ms === null, `${await path(A)}, ${await btn(B)}`);
await goA(play(0));
const fromOverview = await until(() => path(B), (p) => p === play(0));
r.check('…and when she plays from there, Ben follows', fromOverview.ms !== null && (await btn(A)) === 'Band folgt mir [on]', `${fromOverview.got}, ${await btn(A)}`);
// Leading another set ends it in this one (a device leads one set at a time).
await goA(`/set/${team}/DemoSundaySet001/play/0`);
await sleep(1500);
await press(A);
r.check('When Anna leads another set, the leading of this one ends', (await over(4000)).ms !== null, String(await btn(B)));
await press(A);
await sleep(800);

// What ends it as well: leaving the page (closing the app), and a device that vanishes.
await A.go(play(0), 2500);
r.check('Opened again, Anna does not lead (nothing is stored)', (await btn(A)) === 'Band folgt mir [off]', String(await btn(A)));
await lead();
await A.go('/library', 1500);
r.check('When Anna leaves the page, the leading ends', (await over(8000)).ms !== null);
await A.go(play(0), 2500);
await lead();
A.close();
const lost = await over(30000);
r.check('When Anna’s device vanishes, the server ends the leading', lost.ms !== null, lost.ms !== null ? `after ${lost.ms} ms` : String(lost.got));

const A2 = await browser('lead-anna2', { cookie: anna.cookie });
await A2.go('/library', 3000);
await A2.evaluate(`(async () => (await ${STORE}).remove('${team}', 'set', '${SET}'))()`);
await sleep(800);
A2.close();
B.close();
if (!benVerified) await verifyBen(false);
r.done('lead.txt');
