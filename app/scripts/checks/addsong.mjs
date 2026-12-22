// Adding songs to a set of a team that has none of its own yet (a team made for Christmas Eve, say): the
// window "Lied hinzufügen" shows the songs of every library, with the same buttons as the song list to
// choose one of them; a song from another team or the personal library is then in the set's team too, the
// same song (same id), so everyone there can open it: Ben, a musician who is only in the new team, plays it.
// Also: a song the team already has is not added to its library again, one in its trash comes back, a set
// in the personal library only points to the team's song, a long list goes on to its last song, moving a
// set to a team whose copy lies in the trash, the window on phones. In a temporary team of the test
// accounts, deleted again. Development server only (reads the app's store).
// Pictures: addsong-all.png, addsong-team.png, addsong-empty.png, addsong-added.png, addsong-ben.png, addsong-names-<width>.png,
// addsong-library-<width>.png, addsong-phone-<width>.png.
//
//   node app/scripts/checks/addsong.mjs
import { BASE, browser, report, signIn, sleep } from './cdp.mjs';

const anna = await signIn(0);
const ben = await signIn(1);
const r = report();
const personal = anna.me.rooms.find((x) => x.personal).id;
const home = anna.me.rooms.find((x) => x.id === anna.team);
const TEAM_NAME = 'Prüfteam Heiligabend';

const request = async (who, method, path, body) => {
  const res = await fetch(`${BASE}/api/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Cantional': '1', Cookie: `cantional_session=${who.cookie}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
};

// Ben has to be confirmed to join a team; put back at the end (as in lead.mjs).
const benVerified = !!ben.me.user?.emailVerified;
if (!benVerified) await request(anna, 'PATCH', `admin/users/${ben.me.user.id}`, { emailVerified: true });
const { room } = await request(anna, 'POST', 'orgs', { name: TEAM_NAME });
const org = room.id.replace(/^o_/, '');
const team = room.id;
const SET = 'CheckAddSongSet1';
const OWN_SET = 'CheckAddSongSet2';
const MOVE_SET = 'CheckAddSongSet3';
const PRIVATE = 'CheckAddSong0001';
const STORE = `(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')))).store)()`;

const A = await browser('addsong-anna', { cookie: anna.cookie });
let B;
const { evaluate } = A;
const inStore = (b, code) => b.evaluate(`(async () => { const s = await ${STORE}; ${code} })()`);
const click = (text, scope = 'dialog[open]') =>
  evaluate(`(() => { const x = [...document.querySelectorAll('${scope} button')].find((e) => (e.textContent + ' ' + (e.getAttribute('aria-label') ?? '')).trim().includes(${JSON.stringify(text)}) && e.offsetParent); if (!x) return false; x.click(); return true; })()`);
/** The window: its library buttons with the chosen one, and its rows as "title | library". */
const list = () =>
  evaluate(`(() => { const d = document.querySelector('dialog[open]'); if (!d) return null; return {
    chips: [...d.querySelectorAll('.chip')].map((c) => c.textContent.trim()), on: d.querySelector('.chip[aria-pressed=true]')?.textContent.trim() ?? null,
    rows: [...d.querySelectorAll('.pick')].map((p) => ({ title: p.querySelector('.title').textContent, lib: p.querySelector('.lib-under')?.textContent ?? null })),
    text: d.querySelector('.list').innerText.trim() }; })()`);
const search = async (text) => {
  await evaluate(`(() => { const i = document.querySelector('dialog[open] input[type=search]'); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(300);
};
const items = (set, of = team) => inStore(A, `return (s.get('${of}', 'set', '${set}')?.data?.items ?? []).map((i) => ({ songId: i.songId, roomId: i.roomId }));`);
const toasts = () => evaluate(`[...document.querySelectorAll('.toast .text')].map((x) => x.textContent).join(' | ')`);
const closeSheet = async () => {
  await evaluate(`document.querySelector('dialog[open]')?.close()`);
  await sleep(300);
};
const openSheet = async () => {
  await click('Lied hinzufügen', '.page');
  await sleep(500);
};

try {
  const { token } = await request(anna, 'POST', `orgs/${org}/invites`, { role: 'musician' });
  await request(ben, 'POST', `invites/${token}/accept`);

  await A.size(1280, 800, false);
  await A.go('/', 3500);
  await A.settings({ locale: 'de' });
  await A.go('/sets', 2500);
  await inStore(A, `
    s.put('${personal}', 'song', '${PRIVATE}', { text: '{title: Prüflied nur bei Anna}\\n{version: Weihnachtskonzert 2026}\\n{artist: Lateinischer Text und Musik: John Francis Wade, Deutsch: Friedrich Heinrich Ranke}\\n{key: D}\\n{start_of_verse}\\n[D]Herr, dein [A]Wort\\n{end_of_verse}' });
    s.put('${team}', 'set', '${SET}', { title: 'Prüfset Heiligabend', items: [] });
    s.put('${personal}', 'set', '${OWN_SET}', { title: 'Prüfset persönlich', items: [] });`);
  await sleep(800);

  // ---------- The empty team: every library's songs ----------
  await A.go(`/set/${team}/${SET}`, 1500);
  await openSheet();
  let now = await list();
  r.check('The window has the buttons of the song list, "Alle" chosen', now?.on === 'Alle' && ['Alle', 'Persönlich', home.name, TEAM_NAME].every((n) => now.chips.includes(n)), now?.chips.join(', '));
  r.check('Songs of the other team are there, each with its library', now.rows.some((x) => x.lib?.includes(home.name)) && now.rows.every((x) => x.lib), `${now.rows.length} rows`);
  r.check('…and those of the personal library', now.rows.some((x) => x.title === 'Prüflied nur bei Anna' && x.lib === 'Persönlich'));
  const ids = await inStore(A, `return [...new Set(s.rooms.flatMap((r) => s.list(r.id, 'song').map((e) => e.id)))].length;`);
  r.check('A song in several libraries stands there once', now.rows.length === Math.min(ids, 60), `${now.rows.length} of ${ids}`);
  await A.shot('addsong-all.png');

  await click(TEAM_NAME);
  await sleep(300);
  now = await list();
  r.check('The new team alone: empty, and says so', now.on === TEAM_NAME && !now.rows.length && now.text === 'Diese Bibliothek ist leer.', now.text);
  await A.shot('addsong-empty.png');

  await click(home.name);
  await sleep(300);
  now = await list();
  const homeCount = await inStore(A, `return s.list('${home.id}', 'song').length;`);
  r.check('One team chosen: its songs, without naming the library in each row', now.on === home.name && now.rows.length === Math.min(homeCount, 60) && now.rows.every((x) => x.lib === null), `${now.rows.length} of ${homeCount}`);
  await A.shot('addsong-team.png');

  await search('ggwld');
  now = await list();
  r.check('Search by initials, as in the song list', now.rows.length === 1 && now.rows[0].title.startsWith('Großer Gott'), now.rows.map((x) => x.title).join(', '));

  // ---------- Adding one of them ----------
  await click('Großer Gott');
  await sleep(1200);
  const [first] = await items(SET);
  r.check('Added: the set takes the song from its own team', first?.roomId === team, JSON.stringify(first));
  r.check('…which has it now, the same song, equal to the other team\'s', await inStore(A, `return s.hasSong('${team}', '${first?.songId}') && s.get('${team}', 'song', '${first?.songId}').data.text === s.get('${home.id}', 'song', '${first?.songId}').data.text;`));
  await A.shot('addsong-added.png');
  r.check('…and its row has a tick instead of the plus', await evaluate(`document.querySelectorAll('dialog[open] .pick [aria-label="Schon im Set"]').length === 1`));
  r.check('A notice says so', (await toasts()).includes(`liegt jetzt auch in „${TEAM_NAME}“`), await toasts());
  await search('');
  await click(TEAM_NAME);
  await sleep(300);
  now = await list();
  r.check('The team\'s own list now has it', now.rows.length === 1 && now.rows[0].title.startsWith('Großer Gott'), now.rows.map((x) => x.title).join(', '));

  await evaluate(`document.querySelectorAll('.toast .x').forEach((x) => x.click())`);
  await sleep(200);
  await click('Großer Gott');
  await sleep(600);
  r.check('Added once more: only a short notice, still one song in the team', (await toasts()) === 'Hinzugefügt' && (await inStore(A, `return s.list('${team}', 'song').length;`)) === 1 && (await items(SET)).length === 2, await toasts());

  await click('Persönlich');
  await sleep(300);
  await click('Prüflied nur bei Anna');
  await sleep(1200);
  r.check('A song from the personal library comes along too', await inStore(A, `return s.hasSong('${team}', '${PRIVATE}');`));
  await closeSheet();
  await openSheet();
  r.check('Opened again: the library chosen last', (await list()).on === 'Persönlich', (await list()).on);
  await closeSheet();
  const titles = await evaluate(`[...document.querySelectorAll('.items .song-title')].map((x) => x.textContent)`);
  r.check('The set lists the songs by name', titles.length === 3 && !titles.includes('Lied nicht gefunden'), titles.join(', '));

  // ---------- Someone who is only in the new team ----------
  B = await browser('addsong-ben', { cookie: ben.cookie });
  await B.size(1280, 800, false);
  await B.go('/', 3500);
  await B.settings({ locale: 'de' });
  await B.go(`/set/${team}/${SET}/play/2`, 3500);
  const chart = await B.evaluate(`[...document.querySelectorAll('.ct-title, .ct-sec')].map((x) => x.innerText.replace(/\\s+/g, ' ')).join(' | ')`);
  await B.shot('addsong-ben.png');
  r.check('Ben (musician) opens Anna\'s personal song in the set', chart.includes('Prüflied nur bei Anna') && chart.includes('dein') && chart.includes('Wort'), JSON.stringify(chart));

  // ---------- A song in the team's trash ----------
  await inStore(A, `s.remove('${team}', 'song', '${PRIVATE}');`);
  await sleep(1000);
  const gone = !(await inStore(A, `return s.hasSong('${team}', '${PRIVATE}');`));
  await openSheet();
  await click('Prüflied nur bei Anna');
  await sleep(1200);
  r.check('A song from the team\'s trash is back when it is added again', gone && (await inStore(A, `return s.hasSong('${team}', '${PRIVATE}');`)));
  await closeSheet();

  // Moving a set to a team whose copy of the song lies in the trash.
  await inStore(A, `s.remove('${team}', 'song', '${PRIVATE}'); s.put('${personal}', 'set', '${MOVE_SET}', { title: 'Prüfset Umzug', items: [{ id: 'm1', type: 'song', songId: '${PRIVATE}', roomId: '${personal}' }] });`);
  await sleep(1000);
  await A.go(`/set/${personal}/${MOVE_SET}`, 2500);
  await evaluate(`(() => { const x = [...document.querySelectorAll('.meta select')].at(-1); x.value = '${team}'; x.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(400);
  const says = await evaluate(`document.querySelector('dialog[open]')?.innerText ?? ''`);
  await click('Verschieben');
  await sleep(1200);
  r.check('Moving a set brings a song back from the team\'s trash, and says it is copied', says.includes('1 Lied aus dem Set fehlt') && (await inStore(A, `return s.hasSong('${team}', '${PRIVATE}');`)));

  // ---------- A set in the personal library ----------
  await A.go(`/set/${personal}/${OWN_SET}`, 2500);
  const before = await inStore(A, `return s.list('${personal}', 'song').length;`);
  await openSheet();
  await click(home.name);
  await sleep(300);
  await click('Amazing Grace');
  await sleep(1200);
  const [own] = await items(OWN_SET, personal);
  r.check('A personal set only points to the team\'s song, nothing is copied', own?.roomId === home.id && (await inStore(A, `return s.list('${personal}', 'song').length;`)) === before, JSON.stringify(own));
  await closeSheet();

  // ---------- A long list ----------
  await inStore(A, `for (let i = 1; i <= 150; i++) s.put('${team}', 'song', 'CheckAddLong' + String(i).padStart(4, '0'), { text: '{title: Zz Prüflied ' + String(i).padStart(3, '0') + '}\\n[G]Lied' });`);
  await sleep(2500);
  await openSheet();
  await click(TEAM_NAME);
  await sleep(300);
  const start = (await list()).rows.length;
  for (let i = 0; i < 12; i++) {
    await evaluate(`(() => { const b = document.querySelector('dialog[open] .body'); b.scrollTop = b.scrollHeight; })()`);
    await sleep(150);
  }
  now = await list();
  r.check('A long list goes on while scrolling, to the last song', start === 60 && now.rows.length > 150 && now.rows.at(-1).title === 'Zz Prüflied 150', `${start}, then ${now.rows.length}, last: ${now.rows.at(-1).title}`);
  await closeSheet();

  // ---------- Library names in full, also beside a long author and with several libraries ----------
  const cut = (scope) =>
    evaluate(`(() => { const row = [...document.querySelectorAll('${scope} .list-row')].find((x) => x.textContent.includes('Prüflied nur bei Anna')); if (!row) return 'no row'; row.scrollIntoView({ block: 'center' });
      const lib = [...row.querySelectorAll('.lib, .lib-under')].find((x) => getComputedStyle(x).display !== 'none'); const box = lib.classList.contains('lib') ? lib : lib.parentElement;
      return { lib: lib.textContent, over: box.scrollWidth - box.clientWidth, title: row.querySelector('.title').scrollWidth - row.querySelector('.title').clientWidth }; })()`);
  for (const [w, h] of [
    [1280, 800],
    [820, 1180],
    [390, 844],
    [320, 640],
  ]) {
    await A.size(w, h);
    await A.go(`/set/${team}/${SET}`, 1500);
    await openSheet();
    if (w < 600) {
      const m = await evaluate(`(() => { const d = document.querySelector('dialog[open]'); const b = d.querySelector('.body'); return { over: b.scrollWidth - b.clientWidth, rows: Math.min(...[...d.querySelectorAll('.pick')].map((x) => Math.round(x.getBoundingClientRect().height))), title: Math.min(...[...d.querySelectorAll('.pick .grow')].map((x) => Math.round(x.getBoundingClientRect().width))) }; })()`);
      r.check(`${w} px: nothing runs over, rows to tap, room for the title`, m.over <= 0 && m.rows >= 40 && m.title >= 150, JSON.stringify(m));
      await A.shot(`addsong-phone-${w}.png`);
    }
    await search('nur bei anna');
    const c = await cut('dialog[open]');
    r.check(`${w} px: the window names the song's libraries in full`, c.lib === `Persönlich, ${TEAM_NAME}` && c.over <= 0 && c.title <= 0, JSON.stringify(c));
    await A.shot(`addsong-names-${w}.png`);
    await closeSheet();
    if (w < 600) continue;
    await A.go('/library', 1500);
    await click('Alle', '.chips');
    await sleep(300);
    await evaluate(`(() => { const i = document.querySelector('.tools input[type=search]'); i.value = 'nur bei anna'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(300);
    const l = await cut('.index');
    r.check(`${w} px: so does the song list`, l.lib === `Persönlich, ${TEAM_NAME}` && l.over <= 0 && l.title <= 0, JSON.stringify(l));
    await A.shot(`addsong-library-${w}.png`);
  }
} finally {
  await inStore(A, `s.remove('${personal}', 'song', '${PRIVATE}'); s.remove('${personal}', 'set', '${OWN_SET}'); s.remove('${personal}', 'set', '${MOVE_SET}');`).catch(() => {});
  await sleep(1000);
  await request(anna, 'DELETE', `orgs/${org}`).catch((e) => r.note(`The test team is still there: ${e.message}`));
  if (!benVerified) await request(anna, 'PATCH', `admin/users/${ben.me.user.id}`, { emailVerified: false }).catch(() => {});
  A.close();
  B?.close();
}
r.done('addsong.txt');
