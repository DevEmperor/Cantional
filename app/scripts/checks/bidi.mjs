// A headless Firefox driven over WebDriver BiDi, with the same helpers as the Chromium of cdp.mjs (size,
// go, settings, evaluate, shot, close; no DevTools `send`). Used by cdp.mjs `browser()` with
// BROWSER=firefox. Development tools only.
//
// Environment:
//   FIREFOX  the browser to start (default: firefox)
//   SCALE    the screen's scale factor (default 1.25, like a desktop set to 125 %): page widths then have
//            fractions (1092.8 px), which the browser rounds where it reports whole pixels
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function firefox(name, { cookie, BASE, OUT, sleep }) {
  const dir = join(OUT, 'ff-profile-' + name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'user.js'),
    [
      `user_pref("layout.css.devPixelsPerPx", "${process.env.SCALE ?? '1.25'}");`,
      'user_pref("intl.accept_languages", "de-DE");',
      'user_pref("browser.shell.checkDefaultBrowser", false);',
      'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
      'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
    ].join('\n') + '\n',
  );
  const port = 9900 + Math.floor(Math.random() * 90);
  const proc = spawn(process.env.FIREFOX ?? 'firefox', ['--headless', '--no-remote', '--profile', dir, `--remote-debugging-port=${port}`, 'about:blank'], {
    stdio: 'ignore',
  });
  process.on('exit', () => proc.kill());
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    await sleep(300);
    try {
      const s = new WebSocket(`ws://127.0.0.1:${port}/session`);
      await new Promise((resolve, reject) => {
        s.addEventListener('open', resolve, { once: true });
        s.addEventListener('error', reject, { once: true });
      });
      ws = s;
    } catch {}
  }
  if (!ws) throw new Error('Firefox did not start. Set FIREFOX to its path.');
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
      pending.set(i, (m) => (m.type === 'error' ? reject(new Error(`${method}: ${m.error} ${m.message}`)) : resolve(m.result)));
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  await send('session.new', { capabilities: {} });
  const context = (await send('browsingContext.getTree', {})).contexts[0].context;
  const { clientWindows } = await send('browser.getClientWindows', {});
  const win = clientWindows[0].clientWindow;

  /** Runs an expression in the page (promises are awaited) and returns its value (as JSON). */
  const evaluate = async (expression) => {
    const r = await send('script.evaluate', { expression: `(async () => JSON.stringify(await (${expression})))()`, target: { context }, awaitPromise: true });
    if (r.type === 'exception') throw new Error(r.exceptionDetails.text);
    return r.result.value === undefined ? undefined : JSON.parse(r.result.value);
  };
  const go = async (path, wait = 1600) => {
    await send('browsingContext.navigate', { context, url: BASE + path, wait: 'complete' });
    await sleep(wait);
  };
  // The session cookie is set from the page (BiDi cookies need a partition); the server only reads it.
  await go('/', 300);
  if (cookie) await evaluate(`document.cookie = 'cantional_session=${cookie}; path=/; SameSite=Lax'`);

  return {
    evaluate,
    /** The window, so the page is `width` × `height` (in CSS pixels, rounded: with SCALE they have fractions). */
    size: async (width, height) => {
      await send('browser.setClientWindowState', { clientWindow: win, state: 'normal', width, height });
      await sleep(300);
      const inner = await evaluate('innerHeight');
      if (inner !== height) await send('browser.setClientWindowState', { clientWindow: win, state: 'normal', width, height: height + (height - inner) });
      await sleep(300);
    },
    go,
    settings: (s) =>
      evaluate(`localStorage.setItem('cantional.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('cantional.settings') || '{}'), ...${JSON.stringify(s)}, v: 3 }))`),
    shot: async (file) => {
      const { data } = await send('browsingContext.captureScreenshot', { context });
      writeFileSync(join(OUT, file), Buffer.from(data, 'base64'));
      return join(OUT, file);
    },
    close: () => {
      ws.close();
      proc.kill();
    },
  };
}
