// "Band folgt mir", with two people at once: Anna (who may plan) leads a set, Ben plays it on his own
// device. Ben's device changes the song with Anna's, he can stop following and follow again, somewhere else
// he gets a notice that takes him along, and when Anna stops (or leaves the set) the leading ends. Someone
// who may not plan sets sees no "Band folgt mir". In a temporary set of the test team, deleted again.
// Development server only (reads the app's store).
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
const bar = (b) => b.evaluate(`document.querySelector('.lead-bar')?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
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

// Ben may not plan sets: no "Band folgt mir" for him.
if (!['owner', 'admin', 'planner'].includes(benRole)) {
  await click(B, 'Mehr');
  await sleep(400);
  const offered = await B.evaluate(`[...document.querySelectorAll('dialog[open] button')].some((x) => x.textContent.includes('Band folgt mir'))`);
  r.check(`Ben (${benRole}) is not offered "Band folgt mir"`, !offered);
  await B.evaluate(`document.querySelector('dialog[open] [aria-label="Schließen"]')?.click()`);
  await sleep(300);
}

// Anna leads.
await click(A, 'Mehr');
await sleep(400);
r.check('Anna is offered "Band folgt mir"', await click(A, 'Band folgt mir'));
await sleep(500);
r.check('Anna sees that the band follows her', ((await bar(A)) ?? '').includes('Die Band folgt dir'), String(await bar(A)));
await A.shot('lead-anna.png');
const benBar = await until(() => bar(B), (x) => !!x && x.includes('Du folgst'));
r.check('Ben sees whom he follows', benBar.ms !== null, String(benBar.got));

await click(A, 'Nächstes');
const moved = await until(() => path(B), (p) => p === play(1));
r.check('Ben changes the song with Anna', moved.ms !== null, `${moved.got}${moved.ms !== null ? ` after ${moved.ms} ms` : ''}`);
await B.size(390, 844, true);
await sleep(500);
await B.shot('lead-ben-phone.png');
await B.size(1280, 800, false);

// Ben stops following, then follows again.
await click(B, 'Nicht folgen');
await sleep(300);
await click(A, 'Nächstes');
await sleep(1500);
r.check('Not following, Ben stays where he is', (await path(B)) === play(1), await path(B));
r.check('…and his strip offers to follow again', ((await bar(B)) ?? '').includes('Wieder folgen'), String(await bar(B)));
await click(B, 'Wieder folgen');
const back = await until(() => path(B), (p) => p === play(2));
r.check('"Wieder folgen" takes him to Anna’s song', back.ms !== null, String(back.got));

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

// Anna stops: the strip goes away on Ben's device.
await click(A, 'Beenden');
const ended = await until(() => bar(B), (x) => x === null);
r.check('When Anna stops, Ben’s strip goes away', ended.ms !== null, String(ended.got));
await click(A, 'Nächstes');
await sleep(1500);
r.check('…and he no longer changes songs with her', (await path(B)) === play(1), await path(B));

// Leaving the set ends leading as well: going back in the app, and leaving the page altogether.
const lead = async () => {
  await click(A, 'Mehr');
  await sleep(400);
  await click(A, 'Band folgt mir');
  return (await until(() => bar(B), (x) => !!x && x.includes('Du folgst'))).ms !== null;
};
await lead();
await click(A, 'Zurück');
const left = await until(() => bar(B), (x) => x === null);
r.check('When Anna goes back from the set, the leading ends', left.ms !== null, String(left.got));
await A.go(play(0), 2500);
await lead();
await A.go('/library', 1500);
const gone = await until(() => bar(B), (x) => x === null, 8000);
r.check('When Anna leaves the page, the leading ends', gone.ms !== null, `${gone.got}${gone.ms !== null ? ` after ${gone.ms} ms` : ''}`);

// The leading device simply vanishes (battery, network): the server notices the lost connection.
await A.go(play(0), 2500);
await lead();
A.close();
const lost = await until(() => bar(B), (x) => x === null, 30000);
r.check('When Anna’s device vanishes, the server ends the leading', lost.ms !== null, `${lost.got}${lost.ms !== null ? ` after ${lost.ms} ms` : ''}`);

const A2 = await browser('lead-anna2', { cookie: anna.cookie });
await A2.go('/library', 3000);
await A2.evaluate(`(async () => (await ${STORE}).remove('${team}', 'set', '${SET}'))()`);
await sleep(800);
A2.close();
B.close();
if (!benVerified) await verifyBen(false);
r.done('lead.txt');
