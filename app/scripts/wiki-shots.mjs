// Takes every picture of the user guide (docs/wiki/images/<locale>/<name>.webp) with headless Chromium
// against the local development server, signed in with the first local test account. Development tool only.
//
//   node app/scripts/wiki-shots.mjs              all pictures in English and German
//   node app/scripts/wiki-shots.mjs song-key …   only these pictures
//   node app/scripts/wiki-shots.mjs readme       only the README pictures (docs/screenshots, English)
//
// Environment: BASE (default http://localhost:5180), LOCALES (default "en,de").
//
// Before the first picture it adds the public-domain songs from wiki-seed.json to the test team and moves
// the demo sets to upcoming dates, so the pictures come out the same whenever they are retaken. Retake the
// pictures whenever a change shows on one of them, and keep the names: the wiki pages refer to them.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROCK_OF_AGES, makeSamples } from './sample-charts.mjs';

const BASE = process.env.BASE ?? 'http://localhost:5180';
const LOCALES = (process.env.LOCALES ?? 'en,de').split(',');
const OUT = new URL('../../docs/wiki/images/', import.meta.url).pathname;
const only = process.argv.slice(2);

// Device sizes: [width, height, device pixel ratio, touch device]
const SIZES = {
  phone: [390, 844, 2, true],
  tablet: [1180, 820, 1, true],
  desktop: [1280, 800, 1, false],
};

const account = JSON.parse(readFileSync(new URL('./dev-accounts.example.json', import.meta.url), 'utf8')).accounts[0];
const seed = JSON.parse(readFileSync(new URL('./wiki-seed.json', import.meta.url), 'utf8'));

// ---------- Sign in and find the libraries ----------
const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Cantional': '1' },
  body: JSON.stringify({ email: account.email, password: account.password }),
});
const cookie = /cantional_session=([^;]+)/.exec(login.headers.get('set-cookie') ?? '')?.[1];
if (!cookie) throw new Error('login failed: ' + login.status);
const me = await (await fetch(`${BASE}/api/auth/me`, { headers: { Cookie: `cantional_session=${cookie}`, 'X-Cantional': '1' } })).json();
const TEAM = me.rooms.find((r) => !r.personal)?.id;
if (!TEAM) throw new Error('the test account needs a team');

// ---------- The pictures ----------
// route: page to open; run: script run in the page afterwards (helpers in `__w`, see HELPERS below);
// full: the whole page instead of the screen; theme: 'dark'; settings: device settings for this picture.
const song = (id) => `/song/${TEAM}/${id}`;
// Safari on an iPad: the start page shows how to add Cantional to the home screen.
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1';
// Own colours offered under "Used recently" in the colour window.
const RECENT = ['#0f766e', '#be185d', '#7c3aed', '#ca8a04', '#334155'];
// The headless browser never gets persistent storage and is always offered the install; these notices
// would crowd most pictures (the phone start page and "install-ipad" show them).
const QUIET = '.notice.warn, .notice.install { display: none !important; }';
// An own style of the test account (see localize), for the pictures of the style editor with its controls.
const OWN_STYLE = 'WikiOwnStyle0001';
// The print window as a first-time user sees it.
const PRINT = { printProfileId: 'print', printNotes: true, printWhat: 'all', printMode: 'full', printFit: false, printScale: 1, printColumns: 0, printMargin: 'normal', printPaper: 'a4', printContinuous: false, printHeader: true };
const SHOTS = [
  // Getting started
  { name: 'register', size: 'phone', route: '/register', loggedOut: true },
  { name: 'home', size: 'tablet', route: '/', css: QUIET },
  { name: 'home-phone', size: 'phone', route: '/' },
  { name: 'home-dark', size: 'desktop', route: '/', theme: 'dark', css: QUIET },

  // Songs and import
  { name: 'library', size: 'tablet', route: '/library', run: `await __w.team()` },
  { name: 'library-phone', size: 'phone', route: '/library', run: `await __w.team()` },
  { name: 'library-search', size: 'phone', route: '/library', run: `await __w.team(); const { settings } = await __w.mod('settings.svelte.ts'); await __w.type('input[type=search]', settings.locale === 'de' ? 'heilig' : 'holy')` },
  { name: 'import', size: 'desktop', route: '/library?import=1', run: `await __w.team()` },
  {
    name: 'import-paste',
    size: 'desktop',
    route: '/library?import=1',
    run: `await __w.team(); await __w.press('import.paste'); await __w.type('textarea', ${JSON.stringify(
      'Doxology\nKey - G | Tempo - 80 | Time - 4/4\n\nVerse\nG          D      Em       C   D\nPraise God, from whom all blessings flow;\nG          C       D        G\nPraise Him, all creatures here below;\n',
    )}); await __w.press('import.check'); await __w.sleep(600)`,
  },
  // PDF files and pictures (files: made by sample-charts.mjs and put into the import window): while the
  // scan is being recognised, the list afterwards, and the chart read from the photo.
  {
    name: 'import-pdf-reading',
    size: 'desktop',
    route: '/library?import=1',
    run: `await __w.team()`,
    files: ['text', 'scan', 'photo', 'notation'],
    during: `const want = (await __w.t('import.read.recognize', { pct: 0 })).split('…')[0].trim();
      for (let i = 0; i < 400; i++) {
        const li = [...document.querySelectorAll('dialog[open] .reading li')].find((l) => l.textContent.includes(want) && l.querySelector('progress').value > 0.3);
        if (li) return;
        await __w.sleep(25);
      }`,
  },
  { name: 'import-pdf', size: 'desktop', route: '/library?import=1', run: `await __w.team()`, files: ['text', 'scan', 'photo', 'notation'] },
  {
    name: 'import-pdf-look',
    size: 'desktop',
    route: '/library?import=1',
    run: `await __w.team()`,
    files: ['photo'],
    after: `document.querySelector('dialog[open] .found .item .look')?.click(); await __w.sleep(700);
      document.querySelector('dialog[open] .found')?.scrollIntoView({ block: 'start' }); await __w.sleep(300)`,
  },

  // Reading a song
  { name: 'song-tablet', size: 'tablet', route: song('etgnBpaoajT2Piw2') },
  { name: 'song-phone', size: 'phone', route: song('DemoBlessedAssur') },
  { name: 'song-dark', size: 'tablet', route: song('WikiHolyHolyHoly'), settings: { profileId: 'stage' } },
  { name: 'song-hints', size: 'tablet', route: song('WikiItIsWell0001') },
  { name: 'song-hints-dark', size: 'tablet', route: song('WikiItIsWell0001'), settings: { profileId: 'dark' } },
  { name: 'song-hints-stage', size: 'phone', route: song('WikiItIsWell0001'), settings: { profileId: 'stage', pageMode: 'scroll' }, run: `await __w.sleep(300); const v = document.querySelectorAll('.ct-sec')[1]; if (v) { v.style.scrollMarginTop = '76px'; v.scrollIntoView({ block: 'start' }); } await __w.sleep(300)` },
  { name: 'song-scroll', size: 'phone', route: song('etgnBpaoajT2Piw2'), settings: { pageMode: 'scroll' } },
  { name: 'song-more', size: 'phone', route: song('DemoBlessedAssur'), run: `await __w.press('common.more')` },
  { name: 'song-history', size: 'desktop', route: song('etgnBpaoajT2Piw2'), run: `await __w.press('common.more'); await __w.press('song.history'); await __w.sleep(1200)` },

  // Key, capo and notation
  { name: 'song-key', size: 'phone', route: song('DemoBlessedAssur'), run: `await __w.press('song.keyAndCapo')` },
  { name: 'song-nashville', size: 'phone', route: song('DemoBlessedAssur'), settings: { notation: 'nashville' } },
  { name: 'song-german', size: 'phone', route: song('WikiHolyHolyHoly'), settings: { notation: 'german' } },

  // Display and styles
  { name: 'song-display', size: 'phone', route: song('etgnBpaoajT2Piw2'), run: `await __w.press('song.display')` },
  { name: 'song-display-more', size: 'phone', route: song('etgnBpaoajT2Piw2'), run: `await __w.press('song.display'); __w.scrollSheet(9999)` },
  { name: 'styles', size: 'desktop', route: '/settings/style' },
  { name: 'styles-phone', size: 'phone', route: `/settings/style/${OWN_STYLE}` },

  // Printing (the choices are remembered on the device, so each picture starts from the defaults)
  { name: 'print', size: 'desktop', route: `/set/${TEAM}/DemoSundaySet001`, settings: PRINT, run: `await __w.press('common.more'); await __w.press('song.print'); await __w.sleep(1800)` },
  { name: 'print-phone', size: 'phone', route: song('etgnBpaoajT2Piw2'), settings: PRINT, run: `await __w.press('common.more'); await __w.press('song.print'); await __w.sleep(1500); const b = document.querySelector('dialog[open] .body'); b.scrollTop += b.querySelector('.switch').getBoundingClientRect().top - b.querySelector('.preview-wrap').getBoundingClientRect().bottom - 4; await __w.sleep(300)` },
  // Exporting while playing a set: this song, and the whole set.
  { name: 'set-export', size: 'desktop', route: `/set/${TEAM}/DemoSundaySet001/play/0`, run: `await __w.press('common.more'); await __w.press('song.export'); await __w.sleep(500)` },

  // Annotations
  { name: 'annotations', size: 'tablet', route: song('etgnBpaoajT2Piw2'), run: `await __w.notes()` },
  { name: 'annotations-phone', size: 'phone', route: song('etgnBpaoajT2Piw2'), run: `await __w.notes()` },
  { name: 'annotations-select', size: 'tablet', route: song('etgnBpaoajT2Piw2'), run: `await __w.notes(); await __w.press('ann.select'); __w.key('a', { ctrlKey: true })` },
  // One note tapped with "Select": the word it hangs on, its dot and the line to it.
  { name: 'annotations-anchor', size: 'tablet', route: song('etgnBpaoajT2Piw2'), run: `await __w.notes(); await __w.press('ann.select'); await __w.tapNote(${JSON.stringify('nMvuE6EBmN')})` },
  { name: 'color-picker', size: 'phone', route: song('etgnBpaoajT2Piw2'), settings: { recentColors: RECENT }, run: `await __w.notes(); await __w.press('color.custom')` },
  { name: 'color-picker-accent', size: 'desktop', route: '/settings', settings: { recentColors: RECENT }, run: `await __w.press('color.custom')` },

  // Metronome
  { name: 'metronome', size: 'phone', route: song('etgnBpaoajT2Piw2'), run: `await __w.metronome()` },

  // Editing
  { name: 'editor', size: 'desktop', route: song('etgnBpaoajT2Piw2') + '/edit', run: `await __w.sleep(800)` },
  { name: 'editor-phone', size: 'phone', route: song('WikiStilleNacht0') + '/edit', run: `await __w.sleep(800)` },
  { name: 'editor-reference', size: 'desktop', route: song('etgnBpaoajT2Piw2') + '/edit', run: `await __w.sleep(600); await __w.press('editor.help'); document.querySelector('dialog[open] .body')?.scrollTo(0, 260)` },
  { name: 'editor-reference-phone', size: 'phone', route: song('etgnBpaoajT2Piw2') + '/edit', run: `await __w.sleep(600); await __w.press('editor.help')` },

  // Sets
  { name: 'sets', size: 'tablet', route: '/sets', run: `await __w.team()` },
  { name: 'sets-archive', size: 'phone', route: '/sets', run: `await __w.all(); document.querySelector('details.archive').open = true; await __w.sleep(300); document.querySelector('details.archive').scrollIntoView()` },
  { name: 'library-all', size: 'phone', route: '/library', run: `await __w.all()` },
  { name: 'set-drawer', size: 'tablet', route: `/set/${TEAM}/DemoSundaySet001/play/1`, run: `document.querySelector('.set-list').click(); await __w.sleep(500)` },
  { name: 'set-drawer-pinned', size: 'tablet', route: `/set/${TEAM}/DemoSundaySet001/play/1`, settings: { setListPinned: true } },
  { name: 'install-ipad', size: 'tablet', route: '/', ua: IPAD },
  { name: 'set-edit', size: 'desktop', route: `/set/${TEAM}/DemoSundaySet001`, full: true },
  { name: 'set-phone', size: 'phone', route: `/set/${TEAM}/DemoSundaySet001`, run: `await __w.press('sets.details'); document.querySelector('.item.open')?.scrollIntoView({ block: 'center' })` },
  { name: 'set-add', size: 'phone', route: `/set/${TEAM}/DemoSundaySet001`, run: `await __w.press('sets.addSong'); await __w.sleep(400)` },
  { name: 'play', size: 'tablet', route: `/set/${TEAM}/DemoSundaySet001/play/2` },
  { name: 'play-phone', size: 'phone', route: `/set/${TEAM}/DemoSundaySet001/play/0` },
  // "Band folgt mir" turned on with its button in the bar, on the leader's device (ends when the shot closes).
  { name: 'set-lead', size: 'tablet', route: `/set/${TEAM}/DemoSundaySet001/play/2`, run: `await __w.press('lead.start'); await __w.sleep(500)` },
  // The text page of the Christmas set (see TEXT_PAGE): its window, opened by its link, and while playing.
  { name: 'text-page', size: 'desktop', route: `/set/${TEAM}/DemoChristmasSet?text=WikiTextPage1`, run: `await __w.sleep(600)` },
  { name: 'text-page-play', size: 'tablet', route: `/set/${TEAM}/DemoChristmasSet/play/2` },

  // Teams
  { name: 'team', size: 'desktop', route: `/team/${TEAM}`, full: true },
  { name: 'team-phone', size: 'phone', route: `/team/${TEAM}` },

  // Settings
  { name: 'settings', size: 'desktop', route: '/settings', full: true },
  { name: 'settings-phone', size: 'phone', route: '/settings' },

  // Keyboard (the overview opened with "?")
  { name: 'keys', size: 'desktop', route: song('etgnBpaoajT2Piw2'), run: `__w.key('?'); await __w.sleep(500)` },

  // The README (readme: English only, saved as docs/screenshots/<name>.webp)
  { name: 'song-ipad', readme: true, size: 'tablet', route: `/set/${TEAM}/DemoSundaySet001/play/1` },
  { name: 'phone-song-dark', readme: true, size: 'phone', route: `/set/${TEAM}/DemoSundaySet001/play/2`, theme: 'dark', settings: { profileId: 'dark', pageMode: 'scroll' } },
  { name: 'phone-metronome', readme: true, size: 'phone', route: `/set/${TEAM}/DemoSundaySet001/play/1`, theme: 'dark', settings: { profileId: 'dark' }, run: `await __w.metronome(); [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === '7/8')?.click(); await __w.sleep(400)` },
  { name: 'phone-annotations', readme: true, size: 'phone', route: `/set/${TEAM}/DemoSundaySet001/play/1`, settings: { pageMode: 'scroll' }, run: `await __w.notes()` },
  { name: 'library', readme: true, size: 'desktop', route: '/library', run: `await __w.team()` },
  { name: 'set-planning', readme: true, size: 'desktop', route: `/set/${TEAM}/DemoSundaySet001` },
  { name: 'home-dark', readme: true, size: 'desktop', route: '/', theme: 'dark', css: QUIET },
];
const README_OUT = new URL('../../docs/screenshots/', import.meta.url).pathname;

// ---------- Helpers available in the page as __w ----------
const HELPERS = `
window.__w = (() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // The app's own module instances (the URL with Vite's ?t= query), not fresh copies.
  const mod = (name) => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/client/lib/' + name));
    return import(url ?? '/src/client/lib/' + name);
  };
  const t = async (k, p) => (await mod('i18n.svelte.ts')).t(k, p);
  const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  async function find(k, p) {
    const label = await t(k, p);
    const scope = document.querySelector('dialog[open]') ?? document;
    const els = [...scope.querySelectorAll('button, a, summary, [role=radio]')].filter(visible);
    return els.find((e) => e.getAttribute('aria-label') === label || e.title === label)
      ?? els.find((e) => e.textContent.trim() === label)
      ?? els.find((e) => e.textContent.trim().startsWith(label));
  }
  async function press(k, p) {
    for (let i = 0; i < 20; i++) {
      const el = await find(k, p);
      if (el) { el.click(); await sleep(600); return; }
      await sleep(150);
    }
    throw new Error('not found: ' + k);
  }
  async function type(selector, text) {
    const el = document.querySelector('dialog[open] ' + selector) ?? document.querySelector(selector);
    if (!el) throw new Error('no field ' + selector);
    el.focus();
    el.value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(500);
  }
  const key = (k, mods = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...mods }));
  const scrollSheet = (y) => document.querySelector('dialog[open] .body')?.scrollTo(0, y);
  // The library shown is the team's, or all of them.
  async function team() {
    const { store } = await mod('store.svelte.ts');
    store.activeRoom = ${JSON.stringify(TEAM)};
    await sleep(500);
  }
  async function all() {
    const { store, ALL_ROOMS } = await mod('store.svelte.ts');
    store.activeRoom = ALL_ROOMS;
    await sleep(500);
  }
  // Drawing mode: on phones "Notes" is in the "More" menu.
  async function notes() {
    const el = await find('notes.title');
    if (el) { el.click(); await sleep(800); return; }
    await press('common.more');
    await press('notes.title');
    await sleep(400);
  }
  // A tap with the mouse on a typed note (by its id), as the drawing layer gets it.
  async function tapNote(id) {
    const el = document.querySelector('.ann-text[data-key$="|' + id + '"]');
    const layer = document.querySelector('.ann');
    if (!el || !layer) return;
    const r = el.getBoundingClientRect();
    const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1, pointerType: 'mouse', bubbles: true };
    layer.dispatchEvent(new PointerEvent('pointerdown', at));
    layer.dispatchEvent(new PointerEvent('pointerup', at));
    await sleep(400);
  }
  async function metronome() {
    const el = await find('metro.title');
    if (el) { el.click(); await sleep(600); return; }
    await press('common.more');
    await press('metro.title');
  }
  return { sleep, mod, t, find, press, type, key, scrollSheet, team, all, notes, tapNote, metronome };
})();
// Test accounts are admins locally; normal users do not have this area.
addEventListener('DOMContentLoaded', () => {
  const s = document.createElement('style');
  s.textContent = 'a[href="/admin"] { display: none !important; }';
  document.head.append(s);
});
`;

// Seed: the public-domain songs and upcoming dates for the demo sets.
const SEED = `(async () => {
  await __w.sleep(500);
  const { store } = await __w.mod('store.svelte.ts');
  const team = ${JSON.stringify(TEAM)};
  for (const s of ${JSON.stringify(seed.songs)}) {
    const e = store.get(team, 'song', s.id);
    if (!e?.data || e.deleted || e.data.text !== s.text) store.put(team, 'song', s.id, { text: s.text });
  }
  const day = (d) => d.toISOString().slice(0, 10);
  const now = new Date();
  const sunday = new Date(now); sunday.setDate(now.getDate() + ((7 - now.getDay()) % 7 || 7));
  const sunSet = store.get(team, 'set', 'DemoSundaySet001');
  if (sunSet?.data && sunSet.data.date !== day(sunday)) store.put(team, 'set', 'DemoSundaySet001', { ...sunSet.data, date: day(sunday) });
  const xmas = store.get(team, 'set', 'DemoChristmasSet');
  if (xmas?.data) {
    let year = now.getFullYear();
    if (now > new Date(year, 11, 24, 18)) year++;
    const items = [...xmas.data.items];
    for (const id of ${JSON.stringify(seed.christmas)}) {
      if (!items.some((i) => i.songId === id)) items.push({ id: 'w' + id.slice(4, 10), type: 'song', songId: id, roomId: team });
    }
    const date = year + '-12-24';
    if (xmas.data.date !== date || items.length !== xmas.data.items.length) store.put(team, 'set', 'DemoChristmasSet', { ...xmas.data, date, items });
  }
  // A set from last week: in the archive.
  const past = new Date(now); past.setDate(now.getDate() - 8);
  const old = store.get(team, 'set', 'WikiPastSet00001');
  if (!old?.data || old.data.date !== day(past)) {
    const items = ['DemoLobeDenHerre', 'WikiBeThouMyVisi', 'WikiItIsWell0001'].map((s, i) => ({ id: 'p' + i, type: 'song', songId: s, roomId: team }));
    store.put(team, 'set', 'WikiPastSet00001', { title: old?.data?.title ?? 'Youth Service', date: day(past), time: '18:00', items });
  }
  await __w.sleep(2500);
  return 'seeded';
})()`;

// Demo texts in the language of the pictures: team name, the Sunday set, and two annotations. The note
// beside "Verse 1" hangs at the end of the section name (anchor "~Le"), as one placed there in the app.
const DEMO = {
  en: { team: 'Worship Team', title: 'Sunday Service', place: 'Main hall', h1: 'Opening', h2: 'Worship', n1: 'Prayer and Bible reading', s4: 'Last verse a cappella', xmas: 'Christmas Eve', past: 'Youth Service', piano: 'Piano only, band from verse 2', softer: 'softer', style: 'My style' },
  de: { team: 'Lobpreisteam', title: 'Sonntagsgottesdienst', place: 'Großer Saal', h1: 'Eröffnung', h2: 'Lobpreis', n1: 'Gebet und Lesung', s4: 'Letzte Strophe a cappella', xmas: 'Heiligabend', past: 'Jugendgottesdienst', piano: 'Nur Klavier, Band ab Strophe 2', softer: 'leiser', style: 'Mein Stil' },
};
// The text page of the Christmas set (pictures text-page*), before "Stille Nacht". Bible text in the public
// domain: King James Version and Luther 1912.
const TEXT_PAGE = {
  en: {
    title: 'Welcome and lead-in to “Silent Night”',
    who: 'Anna',
    music: 'piano plays the intro of “Silent Night” softly',
    body: 'A warm **welcome** to our Christmas Eve! Lovely to have you here – for the first time or like every year.\n\n## A reading from Luke 2\n> And there were in the same country shepherds abiding in the field,\n> keeping watch over their flock by night.\n\n((Light the candles, dim the lights))\n\nLet us sing together.',
  },
  de: {
    title: 'Begrüßung und Überleitung zu „Stille Nacht“',
    who: 'Anna',
    music: 'Klavier spielt leise das Intro von „Stille Nacht“',
    body: 'Herzlich **willkommen** zu unserem Heiligabend! Schön, dass ihr da seid – ob zum ersten Mal oder wie jedes Jahr.\n\n## Lesung aus Lukas 2\n> Und es waren Hirten in derselben Gegend auf dem Felde bei den Hürden,\n> die hüteten des Nachts ihre Herde.\n\n((Kerzen anzünden, Licht dimmen))\n\nLasst uns gemeinsam singen.',
  },
};
const TEXT_PAGE_ID = 'WikiTextPage1';
// The hints in "It Is Well" (pictures song-hints*), English as in wiki-seed.json and German.
const HINTS = [
  ['{dynamics: p only piano}', '{dynamics: p nur Klavier}'],
  ['{comment: Start gently}', '{comment: Sanft beginnen}'],
  ['{dynamics: mf < f band joins}', '{dynamics: mf < f Band kommt dazu}'],
  ['{voice: all}', '{voice: alle}'],
  ['{cue-drums: toms only}', '{cue-drums: nur Toms}'],
];
const ME = me.rooms.find((r) => r.personal)?.id;
async function localize(locale) {
  const d = DEMO[locale] ?? DEMO.en;
  await fetch(`${BASE}/api/orgs/${TEAM.replace(/^o_/, '')}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-Cantional': '1', Cookie: `cantional_session=${cookie}` },
    body: JSON.stringify({ name: d.team }),
  });
  return evaluate(`(async () => {
    const { store } = await __w.mod('store.svelte.ts');
    const d = ${JSON.stringify(d)}, team = ${JSON.stringify(TEAM)}, me = ${JSON.stringify(ME)};
    const sun = store.get(team, 'set', 'DemoSundaySet001')?.data;
    if (sun) {
      const text = { h1: d.h1, h2: d.h2, n1: d.n1 };
      const items = sun.items.map((i) => (text[i.id] ? { ...i, title: text[i.id] } : i.id === 's4' ? { ...i, notes: d.s4 } : i));
      store.put(team, 'set', 'DemoSundaySet001', { ...sun, title: d.title, place: d.place, items });
    }
    const xmas = store.get(team, 'set', 'DemoChristmasSet')?.data;
    if (xmas) {
      // Exactly one text page, before "Stille Nacht" (play/2 in the pictures).
      const page = { id: ${JSON.stringify(TEXT_PAGE_ID)}, type: 'text', minutes: 3, ...${JSON.stringify(TEXT_PAGE[locale] ?? TEXT_PAGE.en)} };
      const items = xmas.items.filter((i) => i.type !== 'text');
      const at = items.findIndex((i) => i.songId === 'WikiStilleNacht0');
      items.splice(at < 0 ? items.length : at, 0, page);
      store.put(team, 'set', 'DemoChristmasSet', { ...xmas, title: d.xmas, items });
    }
    const past = store.get(team, 'set', 'WikiPastSet00001')?.data;
    if (past) store.put(team, 'set', 'WikiPastSet00001', { ...past, title: d.past });
    const relabel = (room, id, fn) => {
      const n = store.get(room, 'note', id)?.data;
      if (n?.items) store.put(room, 'note', id, { ...n, items: n.items.map((i) => (i.type === 'text' ? fn(i) : i)) });
    };
    relabel(team, 'a_etgnBpaoajT2Piw2', (i) => (i.id === '4kCPjTjn7k' ? { ...i, text: d.piano, anchor: 'V1~1~Le', x: 0.6 } : i));
    relabel(me, 'a_etgnBpaoajT2Piw2', (i) => (i.id === 'nMvuE6EBmN' ? { ...i, text: d.softer } : i));
    // The demo notes as 0.33 stores them: each a note of its own, the highlight lying on "Stärke." (so
    // opening them to draw takes nothing over, and no notice shows on the pictures).
    const notes = (room, id, spans) => {
      const n = store.get(room, 'note', id)?.data;
      if (n?.items?.some((i) => !i.group)) store.put(room, 'note', id, { ...n, items: n.items.map((i) => ({ ...i, group: i.group ?? i.id, ...(spans[i.id] ? { span: spans[i.id] } : {}) })) });
    };
    notes(team, 'a_etgnBpaoajT2Piw2', {});
    notes(me, 'a_etgnBpaoajT2Piw2', { g8HifnZ2AC: ['V1~1~1~4', 'V1~1~1~4'] });
    const well = store.findSong('WikiItIsWell0001');
    if (well?.data) {
      const de = ${JSON.stringify(locale === 'de')};
      let text = well.data.text;
      for (const [en, ger] of ${JSON.stringify(HINTS)}) text = de ? text.replace(en, ger) : text.replace(ger, en);
      if (text !== well.data.text) store.put(well.room, 'song', well.id, { ...well.data, text });
    }
    // An own style, named in the language of the pictures: the light one with blue chords and larger type.
    const { allProfiles } = await __w.mod('profiles.ts');
    const light = allProfiles().find((p) => p.id === 'light');
    if (light) {
      const { builtin, ...own } = JSON.parse(JSON.stringify(light));
      const id = ${JSON.stringify(OWN_STYLE)};
      store.put(me, 'profile', id, { ...own, id, name: d.style, page: { ...own.page, size: 20 }, chord: { ...own.chord, color: '#1f5fbf' } });
    }
    await __w.sleep(2500);
    return 'demo texts: ' + ${JSON.stringify(locale)};
  })()`);
}

// ---------- Browser ----------
// One browser per language: date and time fields follow the language the browser was started with.
const work = join(tmpdir(), `cantional-wiki-${process.pid}`);
mkdirSync(work, { recursive: true });
let chrome = null;
let ws = null;
let id = 0;
const pending = new Map();
// Never leave a headless browser behind, also when the run fails or is stopped.
const cleanup = () => {
  chrome?.kill();
  try {
    // The browser may still be writing its profile while it shuts down.
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    // Left in the temp folder; the system clears it.
  }
};
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startBrowser(locale) {
  if (chrome) {
    ws.close();
    chrome.kill();
    await sleep(500);
  }
  const port = 9300 + Math.floor(Math.random() * 500);
  chrome = spawn(
    'chromium',
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${join(work, 'profile-' + locale)}`,
      `--lang=${locale === 'de' ? 'de-DE' : 'en-GB'}`,
      '--no-first-run',
      '--hide-scrollbars',
      '--autoplay-policy=no-user-gesture-required',
      'about:blank',
    ],
    // On Linux, Chromium takes its language from the environment rather than from --lang.
    { stdio: 'ignore', env: { ...process.env, LANG: locale === 'de' ? 'de_DE.UTF-8' : 'en_GB.UTF-8', LANGUAGE: locale === 'de' ? 'de' : 'en_GB' } },
  );
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try {
      target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
    } catch {
      // not up yet
    }
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    // A "leave page?" prompt would block the next navigation forever.
    if (msg.method === 'Page.javascriptDialogOpening') ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: true } }));
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });
  await send('Page.enable');
  await send('Network.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: HELPERS });
  await signIn();
  // The first load syncs all libraries into the new browser.
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(4000);
}
// Every step has a time limit: a page that hangs costs one picture, not the whole run.
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const i = ++id;
    const timer = setTimeout(() => {
      pending.delete(i);
      reject(new Error(`${method}: no answer within 30 s`));
    }, 30000);
    pending.set(i, (m) => {
      clearTimeout(timer);
      if (m.error) reject(new Error(`${method}: ${m.error.message}`));
      else resolve(m.result);
    });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
const host = new URL(BASE).hostname;
const signIn = () => send('Network.setCookie', { name: 'cantional_session', value: cookie, domain: host, path: '/', httpOnly: true });

const BASE_SETTINGS = { theme: 'system', profileId: 'auto', pageMode: 'pages', notation: 'english', tapZones: false, showNotes: true, uiScale: 1, accent: 'red', reduceMotion: false, setListPinned: false, setListShown: true };
const failed = [];
let seeded = false;
// Chord charts of a public-domain hymn as PDF, scan, photo and sheet music, for the import pictures.
let samples = null;
for (const locale of LOCALES) {
  mkdirSync(join(OUT, locale), { recursive: true });
  await startBrowser(locale);
  const defaultUa = (await send('Browser.getVersion')).userAgent;
  if (!seeded) {
    console.log(await evaluate(SEED));
    seeded = true;
  }
  console.log(await localize(locale));
  if (!samples && SHOTS.some((s) => s.files && (!only.length || only.includes(s.name)))) {
    // (Takes the page over: back to the app afterwards.)
    samples = await makeSamples(send, join(work, 'samples'), ROCK_OF_AGES);
    await send('Page.navigate', { url: BASE + '/' });
    await sleep(2500);
  }
  for (const shot of SHOTS) {
    if (only.length && !only.includes(shot.name) && !(shot.readme && only.includes('readme'))) continue;
    if (shot.readme && locale !== 'en') continue;
    const [width, height, dpr, mobile] = SIZES[shot.size];
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: shot.theme ?? 'light' }] });
    await send('Emulation.setUserAgentOverride', { userAgent: shot.ua ?? defaultUa });
    // Phones scroll by default, as a fresh installation there does ("v" keeps the app from adjusting old settings).
    const settings = { ...BASE_SETTINGS, ...(shot.size === 'phone' ? { pageMode: 'scroll' } : {}), ...shot.settings, locale, v: 3 };
    await evaluate(`localStorage.setItem('cantional.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('cantional.settings') || '{}'), ...${JSON.stringify(settings)} }))`);
    if (shot.loggedOut) await send('Network.deleteCookies', { name: 'cantional_session', domain: host });
    try {
      await send('Page.navigate', { url: BASE + shot.route });
      await sleep(2200);
      if (shot.css) await evaluate(`document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(shot.css)} }))`);
      if (shot.run) await evaluate(`(async () => { ${shot.run} })()`);
      if (shot.files) {
        // Files into the import window, as if chosen; the picture while they are read, or once all are.
        const { root } = await send('DOM.getDocument', { depth: -1, pierce: true });
        const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: 'dialog[open] input[type=file]' });
        await send('DOM.setFileInputFiles', { nodeId, files: shot.files.map((f) => samples[f]) });
        if (shot.during) await evaluate(`(async () => { ${shot.during} })()`);
        else {
          await sleep(1000);
          for (let i = 0; i < 240 && (await evaluate(`document.querySelectorAll('dialog[open] .reading li').length`)); i++) await sleep(250);
          if (shot.after) await evaluate(`(async () => { ${shot.after} })()`);
        }
      }
      if (!shot.during) await sleep(700);
      if (shot.full) {
        // A screen as tall as the page, so the sidebar reaches down to its end as well.
        const { cssContentSize } = await send('Page.getLayoutMetrics');
        const full = Math.max(height, Math.ceil(cssContentSize.height));
        await send('Emulation.setDeviceMetricsOverride', { width, height: full, deviceScaleFactor: dpr, mobile });
        await sleep(600);
      }
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      const png = join(work, 'shot.png');
      writeFileSync(png, Buffer.from(data, 'base64'));
      const file = shot.readme ? join(README_OUT, `${shot.name}.webp`) : join(OUT, locale, `${shot.name}.webp`);
      const r = spawnSync('cwebp', ['-quiet', '-q', '82', '-m', '6', png, '-o', file]);
      if (r.status !== 0) throw new Error('cwebp failed: ' + r.stderr);
      console.log(file);
    } catch (e) {
      failed.push(`${locale}/${shot.name}: ${e.message}`);
      console.error(`${locale}/${shot.name}: ${e.message}`);
    }
    if (shot.loggedOut) await signIn();
  }
}
// The test data stays English (the README pictures use it too).
if (LOCALES.at(-1) !== 'en') {
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(2500);
  console.log(await localize('en'));
}
ws.close();
if (failed.length) console.error(`\n${failed.length} pictures failed`);
// Exiting also stops the browser (see cleanup), which would otherwise keep Node running.
process.exit(failed.length ? 1 : 0);
