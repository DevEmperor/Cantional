// Beat dots and cues in a song, measured in the page: the dots of a chord stand as far apart over a
// syllable as in a chord line, a chord with dots never runs into the next one, in 6/8 the dots stand in
// threes, and a cue for several
// instruments ({cue-drums+bass: …}) names them all and is shown to each of them under Display. In a
// temporary song of the test account's personal library, deleted again. Development server only (reads
// the app's store).
//
//   node app/scripts/checks/cues.mjs
import { browser, report, signIn, sleep } from './cdp.mjs';

const { cookie, me } = await signIn();
const personal = me.rooms.find((r) => r.personal).id;
const b = await browser('cues', { cookie });
const { evaluate } = b;
const r = report();
const SONG = 'CheckCues0000001';
const STORE = `(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/client/lib/store.svelte.ts')))).store)()`;
const TEXT = [
  '{title: Prüflied Schläge}',
  '{start_of_verse: Strophe 1}',
  '{cue-drums+bass: Einstieg}',
  '{cue-guitar+keys+vocals: leise}',
  '{cue-guitar: gezupft}',
  'Christ, der Retter ist [D:4]da [|] [D:4] [|]',
  '[G]Christ, der [D:2]Ret - [A:2] [D]ter ist da',
  '{end_of_verse}',
  '{start_of_intro}',
  '[|] [D:4] [|] [D:6] [|]',
  '{end_of_intro}',
].join('\n');

/** Centres of the dots of each chord with beats, per line kind, and the chords' boxes in that line. */
const MEASURE = `(() => {
  const host = document.querySelector('.chart');
  const root = host?.shadowRoot ?? document;
  const box = (e) => e.getBoundingClientRect();
  return [...root.querySelectorAll('.ct-line')].map((line) => ({
    chordline: line.classList.contains('ct-chordline'),
    text: line.textContent,
    beats: [...line.querySelectorAll('.ct-beats')].map((bt) => {
      const ch = bt.closest('.ct-ch');
      const dots = [...bt.querySelectorAll('.ct-dot')].map((d) => { const r = box(d); return { x: (r.left + r.right) / 2, bar: d.classList.contains('ct-dot-bar') }; });
      const name = box(ch.firstChild.nodeType === 3 ? (() => { const rg = document.createRange(); rg.selectNodeContents(ch.firstChild); return rg; })() : ch);
      const all = [...line.querySelectorAll('.ct-ch')];
      const next = all[all.indexOf(ch) + 1];
      const after = next && dots.length && box(next).top === box(ch).top ? box(next).left - dots[dots.length - 1].x : null;
      return { first: dots.length ? dots[0].x - name.right : 0, dots, after };
    }),
    chords: [...line.querySelectorAll('.ct-ch')].map((c) => { const r = box(c); return { left: r.left, right: r.right, text: c.textContent }; }),
  }));
})()`;
const cues = `(() => { const root = document.querySelector('.chart')?.shadowRoot ?? document; return [...root.querySelectorAll('.ct-cue')].map((c) => c.textContent.trim()); })()`;

await b.size(1280, 800, false);
await b.go('/', 3500);
await b.settings({ locale: 'de', instrument: '' });
await b.go('/library', 2000);
await evaluate(`(async () => (await ${STORE}).put('${personal}', 'song', '${SONG}', { text: ${JSON.stringify(TEXT)} }))()`);
await b.go(`/song/${personal}/${SONG}`, 2500);

const lines = await evaluate(MEASURE);
const withBeats = lines.filter((l) => l.beats.some((bt) => bt.dots.length));
const steps = (l) => l.beats.flatMap((bt) => bt.dots.slice(1).map((d, i) => ({ step: d.x - bt.dots[i].x, bar: d.bar })));
const over = withBeats.filter((l) => !l.chordline);
const line = withBeats.filter((l) => l.chordline);
r.check('Chords with dots over words and in a chord line were found', over.length >= 2 && line.length === 1, `${over.length} / ${line.length}`);
const plain = (ls) => ls.flatMap(steps).filter((s) => !s.bar).map((s) => s.step);
const a = plain(over);
const c = plain(line);
const spread = (xs) => Math.max(...xs) - Math.min(...xs);
r.check('Dots over words stand as far apart as in a chord line', spread([...a, ...c]) <= 1, `over words ${a.map((x) => x.toFixed(1)).join(' ')}, chord line ${c.map((x) => x.toFixed(1)).join(' ')}`);
const firsts = [...over, ...line].flatMap((l) => l.beats.filter((bt) => bt.dots.length).map((bt) => bt.first));
r.check('The first dot is as far from its chord everywhere', spread(firsts) <= 1.5, firsts.map((x) => x.toFixed(1)).join(' '));
const bars = line.flatMap(steps).filter((s) => s.bar).map((s) => s.step);
r.check('After a bar of four the next dot keeps more room', bars.length === 1 && bars[0] > Math.max(...c) * 1.5, bars.map((x) => x.toFixed(1)).join(' '));
const after = withBeats.flatMap((l) => l.beats.map((bt) => bt.after).filter((x) => x !== null));
// From the middle of the last dot to the edge of the next chord: about a beat, as in a chord line.
r.check('After the last dot the next chord follows a beat later', after.length >= 4 && Math.min(...after) >= Math.min(...c) * 0.8, after.map((x) => x.toFixed(1)).join(' '));
for (const l of withBeats) {
  const overlap = l.chords.slice(1).some((ch, i) => ch.left < l.chords[i].right - 0.5);
  r.check(`No chord runs into the next: ${l.text.trim().slice(0, 40)}`, !overlap);
}

const all = await evaluate(cues);
r.check('A cue for two instruments names both', all.includes('Schlagzeug und Bass Einstieg'), JSON.stringify(all));
r.check('A cue for three instruments names all three', all.includes('Gitarre, Keys und Gesang leise'), JSON.stringify(all));
await b.shot('cues-desktop.png');

for (const [inst, want, not] of [
  ['bass', ['Schlagzeug und Bass Einstieg'], ['leise', 'gezupft']],
  ['keys', ['Gitarre, Keys und Gesang leise'], ['Einstieg', 'gezupft']],
  ['guitar', ['Gitarre, Keys und Gesang leise', 'Gitarre gezupft'], ['Einstieg']],
]) {
  await b.settings({ instrument: inst });
  await b.go(`/song/${personal}/${SONG}`, 2200);
  const shown = await evaluate(cues);
  r.check(`Cues for ${inst}: their own, also among others`, want.every((w) => shown.includes(w)) && !not.some((n) => shown.some((s) => s.includes(n))), JSON.stringify(shown));
}

// 6/8: the dots in threes, the chord counting as the first of its group (Em ••  •••), here as in the line.
const SIX = 'CheckCues0000002';
await b.settings({ instrument: '' });
await evaluate(`(async () => (await ${STORE}).put('${personal}', 'song', '${SIX}', { text: ${JSON.stringify('{title: Prüflied Sechsachtel}\n{time: 6/8}\n[|] [Em:6] [|] [Cmaj9:6] [|]\n[Em:6]Stille [D:3]Nacht')} }))()`);
await b.go(`/song/${personal}/${SIX}`, 2500);
const six = (await evaluate(MEASURE)).flatMap((l) => l.beats.filter((bt) => bt.dots.length).map((bt) => bt.dots.map((d) => (d.bar ? '|•' : '•')).join('')));
r.check('6/8: two dots after the chord, then three', six.slice(0, 3).every((g) => g === '••|•••') && six.length === 4, six.join(' '));
const sixSteps = (await evaluate(MEASURE)).flatMap((l) => l.beats.flatMap((bt) => bt.dots.slice(1).map((d, i) => d.x - bt.dots[i].x)));
r.check('6/8: the third dot stands apart like the first of a bar', sixSteps.filter((s) => s > 30).length === 3, sixSteps.map((x) => x.toFixed(1)).join(' '));
await b.shot('cues-six.png');
await evaluate(`(async () => (await ${STORE}).remove('${personal}', 'song', '${SIX}'))()`);

await b.size(390, 844, true);
await b.go(`/song/${personal}/${SONG}`, 2500);
const phone = await evaluate(MEASURE);
for (const l of phone.filter((x) => x.beats.length)) {
  const overlap = l.chords.slice(1).some((ch, i) => ch.left < l.chords[i].right - 0.5 && Math.abs(ch.left - l.chords[i].left) > 1 && ch.left > l.chords[i].left);
  r.check(`Phone: no chord runs into the next: ${l.text.trim().slice(0, 40)}`, !overlap);
}
const wide = await evaluate(`(() => { const root = document.querySelector('.chart')?.shadowRoot ?? document; return [...root.querySelectorAll('.ct-line')].some((l) => l.scrollWidth > l.clientWidth + 1); })()`);
r.check('Phone: no line runs over', !wide);
await b.shot('cues-phone.png');

await evaluate(`(async () => (await ${STORE}).remove('${personal}', 'song', '${SONG}'))()`);
// Time for the deletion to reach the server before the browser goes.
await sleep(1500);
b.close();
r.done('cues.txt');
