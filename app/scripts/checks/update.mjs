// The update notice, end to end. Pages stay open on the running version while the server is swapped for a
// newer one (as by a deploy). Logs when the new server answers, when each page shows the notice, and
// whether the notice stays away after "Reload". Start it, wait for READY, then swap the server.
//
// Locally, against a production build (two builds, the second with a higher CANTIONAL_VERSION):
//   BASE=http://localhost:5181 node app/scripts/checks/update.mjs
//   A signed-in page (sync socket, notice from the server's welcome) and a guest (no socket, asks
//   /api/health when it returns to the screen).
// Against the live app, around `npm run deploy` (guest only; no accounts are used there):
//   BASE=https://cantional.app node app/scripts/checks/update.mjs
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, LOCAL, OUT, browser, signIn, sleep } from './cdp.mjs';

const LOG = join(OUT, 'update.log');
writeFileSync(LOG, '');
const t0 = Date.now();
const log = (s) => {
  const line = `${((Date.now() - t0) / 1000).toFixed(1).padStart(6)} s  ${s}`;
  console.log(line);
  appendFileSync(LOG, line + '\n');
};

const NOTICE = `[...document.querySelectorAll('.toast .text')].map((e) => e.textContent).filter((x) => /neue Version|new version/i.test(x)).length`;
const health = async () => (await (await fetch(`${BASE}/api/health`, { cache: 'no-store' })).json()).version;

const pages = [];
if (LOCAL) {
  const { cookie, team } = await signIn();
  const member = await browser('update-member', { cookie });
  await member.go(`/song/${team}/WikiItIsWell0001`, 0);
  pages.push({ name: 'signed-in page', b: member, socket: true });
}
const guest = await browser('update-guest');
await guest.go('/', 0);
pages.push({ name: 'guest', b: guest, socket: false });
await sleep(6000);

const v0 = await health();
log(`Server runs ${v0}. ${(await Promise.all(pages.map(async (p) => `${p.name}: ${await p.b.evaluate(NOTICE)} notice(s)`))).join(', ')}`);
log('READY: now swap the server for the new version');

let newAt = null;
let lastV = v0;
for (let i = 0; i < 1200 && pages.some((p) => !p.at); i++) {
  await sleep(250);
  try {
    const v = await health();
    if (v !== lastV) {
      lastV = v;
      if (v !== v0 && !newAt) {
        newAt = Date.now();
        log(`New server answers: ${v}`);
      }
    }
  } catch {
    if (lastV !== 'down') log('Server unreachable (restarting)');
    lastV = 'down';
  }
  for (const p of pages) {
    // Without a socket the page asks when it comes back to the screen: simulate that once.
    if (!p.socket && newAt && !p.poked && Date.now() - newAt > 500) {
      p.poked = true;
      await p.b.evaluate(`document.dispatchEvent(new Event('visibilitychange'))`);
    }
    if (!p.at && (await p.b.evaluate(NOTICE).catch(() => 0))) {
      p.at = Date.now();
      log(`${p.name} shows the notice (${newAt ? ((p.at - newAt) / 1000).toFixed(1) + ' s after the new server' : 'before the new server?'}${p.socket ? '' : ', after returning to the screen'})`);
    }
  }
}
for (const p of pages) if (!p.at) log(`FAIL: ${p.name} without the notice`);

// Reload with the button in the notice, then watch 30 s for a second notice.
const first = pages[0].b;
await first.evaluate(`[...document.querySelectorAll('.toast')].find((t) => /neue Version|new version/i.test(t.textContent))?.querySelector('.act')?.click()`);
log(`"Reload" pressed in the notice (${pages[0].name})`);
await sleep(4000);
let again = 0;
for (let i = 0; i < 26; i++) {
  await sleep(1000);
  again = Math.max(again, await first.evaluate(NOTICE).catch(() => 0));
}
const running = await first.evaluate(`fetch('/api/health').then((r) => r.json()).then((j) => j.version)`);
await first.evaluate(`history.pushState({}, '', '/settings'); dispatchEvent(new PopStateEvent('popstate'))`);
await sleep(1500);
const shown = await first.evaluate(`(document.body.innerText.match(/Version [0-9.]+/) ?? [''])[0]`);
log(`After the reload: page shows "${shown}", server ${running}, notice seen again: ${again ? 'YES (bug)' : 'no'} (watched 30 s)`);
process.exit(pages.every((p) => p.at) && !again ? 0 : 1);
