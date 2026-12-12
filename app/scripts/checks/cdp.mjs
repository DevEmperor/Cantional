// Shared parts of the check scripts: a headless Chromium driven over the DevTools protocol, and sign-in
// with the local test accounts (dev-accounts.example.json). Development tools only.
//
// Environment:
//   BASE       the app to check (default http://localhost:5180, the development server)
//   CHECK_OUT  where pictures, results and browser profiles go (default: <tmp>/cantional-checks)
//   CHROMIUM   the browser to start (default: chromium)
//   BROWSER    "firefox" for a headless Firefox instead, on a screen scaled to 125 % (see bidi.mjs); only
//              for checks that use the shared helpers alone, not DevTools commands of their own (pages.mjs)
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const BASE = (process.env.BASE ?? 'http://localhost:5180').replace(/\/$/, '');
/** The local server: only there do the test accounts exist. */
export const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE);
export const OUT = process.env.CHECK_OUT ?? join(tmpdir(), 'cantional-checks');
mkdirSync(OUT, { recursive: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Signs in with a local test account (0 = Anna, 1 = Ben, 2 = Clara) and returns its cookie and team. */
export async function signIn(index = 0) {
  if (!LOCAL) throw new Error(`The test accounts exist only on the local server, not on ${BASE}.`);
  const acc = JSON.parse(readFileSync(new URL('../dev-accounts.example.json', import.meta.url), 'utf8')).accounts[index];
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Cantional': '1' },
    body: JSON.stringify({ email: acc.email, password: acc.password }),
  });
  const cookie = /cantional_session=([^;]+)/.exec(login.headers.get('set-cookie') ?? '')?.[1];
  if (!cookie) throw new Error(`Sign-in as ${acc.email} failed (${login.status}). Is the development server running?`);
  const me = await (await fetch(`${BASE}/api/auth/me`, { headers: { Cookie: `cantional_session=${cookie}`, 'X-Cantional': '1' } })).json();
  return { cookie, me, team: me.rooms?.find((r) => !r.personal)?.id };
}

/**
 * Starts a headless Chromium with a fresh profile of its own (OUT/profile-<name>) and returns helpers for
 * its page. With `cookie` the page is signed in.
 */
export async function browser(name, { cookie } = {}) {
  if (process.env.BROWSER === 'firefox') return (await import('./bidi.mjs')).firefox(name, { cookie, BASE, OUT, sleep });
  const dir = join(OUT, 'profile-' + name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const port = 9300 + Math.floor(Math.random() * 600);
  const proc = spawn(
    process.env.CHROMIUM ?? 'chromium',
    ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--lang=de-DE', '--no-first-run', '--hide-scrollbars', 'about:blank'],
    { stdio: 'ignore' },
  );
  process.on('exit', () => proc.kill());
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try {
      target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
    } catch {}
  }
  if (!target) throw new Error('Chromium did not start. Set CHROMIUM to its path.');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const i = ++id;
      pending.set(i, (m) => (m.error ? reject(new Error(method + ': ' + m.error.message)) : resolve(m.result)));
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  /** Runs an expression in the page (promises are awaited) and returns its value. */
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  // A real keyboard only types into a focused window, and full screen needs one; a headless window has
  // no focus of its own.
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  if (cookie) await send('Network.setCookie', { name: 'cantional_session', value: cookie, url: BASE, httpOnly: true });

  return {
    send,
    evaluate,
    /** Screen size; below 1000 px wide the page is told it is a phone or tablet. */
    size: (width, height, mobile = width < 1000) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }),
    /** Opens a path of the app and waits until it has settled. */
    go: async (path, wait = 1600) => {
      await send('Page.navigate', { url: BASE + path });
      await sleep(wait);
    },
    /** Changes device settings (the next page load uses them). */
    settings: (s) =>
      evaluate(`localStorage.setItem('cantional.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('cantional.settings') || '{}'), ...${JSON.stringify(s)}, v: 3 }))`),
    /** Saves a picture of the screen (or of `clip`) in OUT and returns its path. */
    shot: async (file, clip) => {
      const { data } = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      writeFileSync(join(OUT, file), Buffer.from(data, 'base64'));
      return join(OUT, file);
    },
    close: () => {
      ws.close();
      proc.kill();
    },
  };
}

/** Collects results as "OK" or "FAIL" lines; `done()` prints them and sets the exit code. */
export function report() {
  const lines = [];
  let failed = 0;
  return {
    check(name, ok, detail = '') {
      if (!ok) failed++;
      lines.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? '  (' + detail + ')' : ''}`);
    },
    note(text) {
      lines.push(`     ${text}`);
    },
    done(file) {
      console.log(lines.join('\n'));
      if (file) writeFileSync(join(OUT, file), lines.join('\n') + '\n');
      console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
      process.exit(failed ? 1 : 0);
    },
  };
}
