// Imprint, privacy policy and terms of use, as a visitor without an account sees them: every page in
// both languages, on a small phone, a phone and a desktop; the links to them on the start page and the
// sign-in pages; with a production build also whether they work offline.
//
//   node app/scripts/checks/legal.mjs                              against the development server
//   BASE=http://localhost:5181 node app/scripts/checks/legal.mjs   against a production build (offline too)
//   BASE=https://cantional.app node app/scripts/checks/legal.mjs   against the live app
import { BASE, LOCAL, browser, report, signIn, sleep } from './cdp.mjs';

const DOCS = {
  imprint: { de: ['/impressum', 'Impressum'], en: ['/imprint', 'Imprint'] },
  privacy: { de: ['/datenschutz', 'Datenschutzerklärung'], en: ['/privacy', 'Privacy policy'] },
  terms: { de: ['/nutzungsbedingungen', 'Nutzungsbedingungen'], en: ['/terms', 'Terms of use'] },
};
const SIZES = [
  [320, 640],
  [390, 844],
  [1280, 800],
];

const r = report();
const b = await browser('legal');

// What a legal page shows: its heading, the link to the other language, its links, left-over Markdown
// and anything wider than the screen.
const PAGE = `(() => {
  const text = document.querySelector('.legal .text');
  if (!text) return null;
  const links = [...text.querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel }));
  const w = document.documentElement.clientWidth;
  return {
    h1: text.querySelector('h1')?.textContent,
    title: document.title,
    lang: document.querySelector('.legal').lang,
    other: document.querySelector('.switch-lang a')?.getAttribute('href'),
    links,
    markdown: (text.innerText.match(/\\*\\*|\\]\\(|^#|\\\\$|\`/gm) ?? []).length,
    overflow: document.documentElement.scrollWidth > w,
  };
})()`;

for (const [doc, langs] of Object.entries(DOCS)) {
  for (const lang of ['de', 'en']) {
    const [path, title] = langs[lang];
    const other = langs[lang === 'de' ? 'en' : 'de'][0];
    for (const [w, h] of SIZES) {
      await b.size(w, h);
      await b.go(path, 1400);
      const p = await b.evaluate(PAGE);
      const name = `${path} at ${w} px`;
      if (!p) {
        r.check(name, false, 'no legal text on the page');
        continue;
      }
      if (w !== 390) {
        r.check(name + ' fits the screen', !p.overflow);
        continue;
      }
      r.check(name + ': heading and tab title', p.h1 === title && p.title === `${title} – Cantional` && p.lang === lang, `${p.h1}, ${p.title}`);
      r.check(name + ': link to the other language', p.other === other, p.other);
      r.check(name + ': no Markdown left over', p.markdown === 0, `${p.markdown} found`);
      r.check(name + ': fits the screen', !p.overflow);
      // Links within the app stay with the legal pages, in the same language (the English texts link to
      // the binding German one once, at the top).
      const allowed = new Set([...Object.values(DOCS).map((d) => d[lang][0]), other]);
      const inner = p.links.filter((l) => l.href.startsWith('/'));
      const foreign = inner.filter((l) => !allowed.has(l.href));
      r.check(name + ': links within the app', inner.length > 0 && foreign.length === 0, inner.map((l) => l.href).join(' '));
      const outer = p.links.filter((l) => /^https?:/.test(l.href));
      r.check(name + ': outside links open in a new tab', outer.every((l) => l.target === '_blank' && /noopener/.test(l.rel)), outer.map((l) => l.href).join(' '));
    }
  }
}

// The links to the pages: footer of the start page and the sign-in pages, and the sentence when registering.
await b.size(390, 844);
for (const locale of ['de', 'en']) {
  await b.settings({ locale });
  for (const path of ['/', '/login', '/register']) {
    await b.go(path, 1800);
    const links = await b.evaluate(`[...document.querySelectorAll('.legal-links a')].map((a) => [a.getAttribute('href'), Math.round(a.getBoundingClientRect().height)])`);
    const want = Object.values(DOCS).map((d) => d[locale][0]);
    r.check(`${path} (${locale}): links at the foot`, JSON.stringify(links.map((l) => l[0])) === JSON.stringify(want) && links.every((l) => l[1] >= 40), links.map((l) => l.join(' ')).join(', '));
  }
  const note = await b.evaluate(`(() => {
    const f = document.querySelector('.fine');
    const range = document.createRange(); range.selectNodeContents(f);
    const tops = [...new Set([...range.getClientRects()].map((x) => Math.round(x.top)))].sort((a, c) => a - c);
    return { links: [...f.querySelectorAll('a')].map((a) => a.getAttribute('href')), gaps: tops.slice(1).map((t, i) => t - tops[i]), raw: /\\{(terms|privacy)\\}/.test(f.textContent) };
  })()`);
  const want = [DOCS.terms[locale][0], DOCS.privacy[locale][0]];
  r.check(`/register (${locale}): terms and privacy policy linked in the note`, JSON.stringify(note.links) === JSON.stringify(want) && !note.raw, note.links.join(' '));
  r.check(`/register (${locale}): the links do not stretch the lines`, Math.max(...note.gaps) - Math.min(...note.gaps) <= 2, note.gaps.join(' '));
}

// An account that has not confirmed its e-mail address sees the confirmation page everywhere, but the
// legal texts stay open. Local server only: Anna (admin there) marks Clara unconfirmed for the check and
// puts her back afterwards.
if (LOCAL) {
  const anna = await signIn(0);
  const clara = await signIn(2);
  const mark = (verified) =>
    fetch(`${BASE}/api/admin/users/${clara.me.user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Cantional': '1', Cookie: `cantional_session=${anna.cookie}` },
      body: JSON.stringify({ emailVerified: verified }),
    });
  if ((await mark(false)).ok) {
    try {
      const c = await browser('legal-unverified', { cookie: clara.cookie });
      await c.size(390, 844);
      await c.go('/', 2500);
      const gate = await c.evaluate(`[...document.querySelectorAll('.gate .legal-links a')].length`);
      await c.go('/datenschutz', 2500);
      const h1 = await c.evaluate(`document.querySelector('.legal h1')?.textContent ?? null`);
      r.check('Unconfirmed account: confirmation page with legal links', gate === 3, `${gate} links`);
      r.check('Unconfirmed account: the privacy policy opens', h1 === 'Datenschutzerklärung', String(h1));
      c.close();
    } finally {
      await mark(clara.me.user.emailVerified);
    }
  } else r.note('Unconfirmed account: skipped (Anna is no admin on this server, see ADMIN_EMAILS).');
}

// Offline: the production build's service worker keeps the legal page's code (texts included).
await b.go('/', 3000);
// (Not `serviceWorker.ready`: without a worker it never settles.)
const sw = await b.evaluate(`navigator.serviceWorker ? navigator.serviceWorker.getRegistration().then((x) => !!x) : false`);
if (sw) {
  // The first visit installs the worker; from the second on it serves the page.
  await b.go('/', 2500);
  const cached = await b.evaluate(`(async () => { const out = []; for (const k of await caches.keys()) for (const q of await (await caches.open(k)).keys()) out.push(new URL(q.url).pathname); return out.filter((p) => /\\/assets\\/Legal-/.test(p)); })()`);
  r.check('Service worker keeps the legal pages for offline use', cached.length > 0, cached.join(' '));
  await b.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await b.go('/imprint', 2000);
  r.check('Imprint opens offline', (await b.evaluate(`document.querySelector('.legal h1')?.textContent ?? null`)) === 'Imprint');
  await b.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
} else r.note('Offline: skipped (no service worker; it runs only in a production build, BASE=http://localhost:5181).');

await sleep(100);
b.close();
r.done('legal.txt');
