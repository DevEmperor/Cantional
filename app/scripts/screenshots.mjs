// Takes screenshots of app pages at several device sizes with headless Chromium, signed in
// with a local test account. Development tool only.
//
//   node app/scripts/screenshots.mjs <outDir> <route>[|<js to run before the shot>] ...
//
// Environment: BASE (default http://localhost:5180), THEME (light|dark), SIZES (e.g. "phone,tablet").
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [outDir, ...routes] = process.argv.slice(2);
if (!outDir || !routes.length) {
  console.error('usage: node screenshots.mjs <outDir> <route>[|js] ...');
  process.exit(1);
}
const BASE = process.env.BASE ?? 'http://localhost:5180';
const THEME = process.env.THEME ?? 'light';
const ALL = {
  'phone-s': [360, 740, true],
  phone: [390, 844, true],
  tablet: [768, 1024, true],
  landscape: [1024, 768, true],
  desktop: [1440, 900, false],
};
const sizes = (process.env.SIZES ?? Object.keys(ALL).join(',')).split(',').map((s) => [s, ALL[s]]);
mkdirSync(outDir, { recursive: true });

const account = process.env.LOGIN_EMAIL
  ? { email: process.env.LOGIN_EMAIL, password: process.env.LOGIN_PASSWORD }
  : JSON.parse(readFileSync(new URL('./dev-accounts.example.json', import.meta.url), 'utf8')).accounts[0];
const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Cantional': '1' },
  body: JSON.stringify({ email: account.email, password: account.password }),
});
const cookie = /cantional_session=([^;]+)/.exec(login.headers.get('set-cookie') ?? '')?.[1];
if (!cookie) throw new Error('login failed: ' + login.status);

const port = 9300 + Math.floor(Math.random() * 500);
const profile = join(outDir, '.profile');
// Autoplay allowed so the metronome can click without a real tap.
const chrome = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--lang=de-DE', '--no-first-run', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', 'about:blank'], {
  stdio: 'ignore',
});
// Never leave a headless browser behind, also when the run fails or is stopped.
for (const sig of ['exit', 'SIGINT', 'SIGTERM']) process.on(sig, () => (chrome.kill(), sig !== 'exit' && process.exit(1)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    target = list.find((t) => t.type === 'page');
  } catch {
    // not up yet
  }
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  // A "leave page?" prompt (unsynced changes) would block the next navigation forever.
  if (msg.method === 'Page.javascriptDialogOpening') {
    console.error(`dialog (${msg.params.type}) accepted: ${msg.params.message}`);
    ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: true } }));
  }
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id: i, method, params }));
  });

await send('Page.enable');
await send('Network.enable');
await send('Network.setCookie', { name: 'cantional_session', value: cookie, domain: new URL(BASE).hostname, path: '/', httpOnly: true });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: THEME }] });

// First load lets the app sync all libraries into local storage.
await send('Page.navigate', { url: BASE + '/' });
await sleep(4000);
const locale = process.env.LOCALE ?? 'de';
await send('Runtime.evaluate', {
  expression: `localStorage.setItem('cantional.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('cantional.settings') || '{}'), locale: '${locale}' }))`,
});

for (const [name, [width, height, mobile]] of sizes) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: Number(process.env.DPR ?? 1), mobile });
  for (const spec of routes) {
    const [route, js] = spec.split('|');
    await send('Page.navigate', { url: BASE + route });
    await sleep(1800);
    if (js) {
      await send('Runtime.evaluate', { expression: js, awaitPromise: true });
      await sleep(700);
    }
    // HOVER="x,y" puts the mouse there before the shot (to see hover states).
    if (process.env.HOVER) {
      const [x, y] = process.env.HOVER.split(',').map(Number);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await sleep(300);
    }
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const file = join(outDir, `${name}-${route.replace(/[^\w]+/g, '_').replace(/^_|_$/g, '') || 'home'}${js ? '-x' : ''}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(file);
  }
}
ws.close();
chrome.kill();
