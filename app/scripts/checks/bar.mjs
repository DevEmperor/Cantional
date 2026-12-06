// The song bar in many widths: does the song's title fit, and are the tools shown with their names or as
// icons only? Also follows one page while the window grows and shrinks, and takes a picture of an iPad in
// portrait in a set. Development server (test account with the demo set).
//
//   node app/scripts/checks/bar.mjs
import { browser, signIn, sleep } from './cdp.mjs';

const { cookie, team } = await signIn();
const b = await browser('bar', { cookie });
await b.go('/', 3500);

const STATE = `(() => {
  const bar = document.querySelector('header.bar');
  const title = bar.querySelector('.title strong');
  const labels = [...bar.querySelectorAll('.tool-label')].filter((l) => getComputedStyle(l).display !== 'none').length;
  const vis = (el) => el && getComputedStyle(el).display !== 'none' && el.offsetWidth > 0;
  return { cut: vis(title) && title.scrollWidth > title.clientWidth + 1, titleW: vis(title) ? title.clientWidth : 0, need: vis(title) ? title.scrollWidth : 0, labels, compact: bar.classList.contains('compact'), overflow: bar.scrollWidth > bar.clientWidth + 1 };
})()`;

const SET = `/set/${team}/DemoSundaySet001/play/1`;
const rows = [];
const WIDTHS = [[390, 844], [768, 1024], [820, 1180], [1024, 768], [1180, 820], [1280, 800], [1440, 900], [1950, 1100]];
for (const locale of ['de', 'en']) {
  for (const pinned of [false, true]) {
    await b.settings({ locale, setListPinned: pinned, setListShown: pinned });
    for (const [route, what] of [[SET, 'set'], [`/song/${team}/WikiItIsWell0001`, 'song']]) {
      if (pinned && what === 'song') continue;
      for (const [w, h] of WIDTHS) {
        await b.size(w, h);
        await b.go(route);
        rows.push({ locale, pinned, what, w, ...(await b.evaluate(STATE)) });
      }
    }
  }
}
// Growing and shrinking the same page: the bar must follow without a reload.
await b.settings({ locale: 'de', setListPinned: false });
await b.size(1440, 900, false);
await b.go(SET);
const live = [];
for (const w of [1440, 820, 1440, 1024, 1280]) {
  await b.size(w, 900, false);
  await sleep(500);
  const s = await b.evaluate(STATE);
  live.push(`${w}: ${s.compact ? 'icons' : 'with names'}${s.cut ? ', title cut' : ''}`);
}
// Picture: iPad portrait in a set.
await b.size(820, 1180, true);
await b.go(SET, 2000);
const pic = await b.shot('bar-ipad.png', { x: 0, y: 0, width: 820, height: 260 });

for (const r of rows)
  console.log(
    `${r.locale} ${r.what}${r.pinned ? '+list' : ''} ${String(r.w).padStart(4)}: ${r.compact ? 'icons     ' : r.labels ? 'with names' : 'icons*    '} title ${r.titleW}/${r.need}px${r.cut ? ' CUT' : ''}${r.overflow ? ' BAR OVERFLOWS' : ''}`,
  );
console.log('Live:', live.join(' | '));
console.log('Picture:', pic);
const bad = rows.filter((r) => r.overflow || (r.cut && !r.compact));
console.log(bad.length ? `\n${bad.length} width(s) with a cut title despite icons-only or an overflowing bar.` : '\nNo problems.');
process.exit(bad.length ? 1 : 0);
