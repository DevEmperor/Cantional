// Chord charts of public-domain hymns as the files people import: a PDF with text (as SongSelect or a word
// processor makes it), the same page as a scan (a PDF of a picture only), a photo of the sheet (turned a
// little, on a grey table, the light falling off to one side) and a page of sheet music (bar numbers over
// chord rows). Made in a headless Chromium through its DevTools connection; for the PDF import check
// (checks/pdfimport.mjs) and the pictures of the user guide (wiki-shots.mjs). Development tool only.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Amazing Grace (John Newton, 1779). */
export const AMAZING_GRACE = {
  file: 'amazing-grace',
  title: 'Amazing Grace',
  by: 'John Newton',
  meta: 'Key - G | Tempo - 72 | Time - 3/4',
  sections: [
    [
      'Verse 1',
      [
        '[G]Amazing [G7]grace, how [C]sweet the [G]sound',
        'That saved a [Em]wretch like [D]me',
        'I [G]once was [G7]lost, but [C]now am [G]found',
        'Was [Em]blind, but [D]now I [G]see',
      ],
    ],
    [
      'Verse 2',
      [
        '’Twas [G]grace that [G7]taught my [C]heart to [G]fear',
        'And grace my [Em]fears re[D]lieved',
        'How pre[G]cious [G7]did that [C]grace ap[G]pear',
        'The [Em]hour I [D]first be[G]lieved',
      ],
    ],
    [
      'Verse 3',
      [
        'Through [G]many [G7]dangers, [C]toils and [G]snares',
        'I have al[Em]ready [D]come',
        '’Tis [G]grace hath [G7]brought me [C]safe thus [G]far',
        'And [Em]grace will [D]lead me [G]home',
      ],
    ],
  ],
};

/** Rock of Ages (Augustus Toplady, 1776), with a chorus as many charts have one. */
export const ROCK_OF_AGES = {
  file: 'rock-of-ages',
  title: 'Rock of Ages',
  by: 'Augustus Toplady, Thomas Hastings',
  meta: 'Key - D | Tempo - 84 | Time - 4/4',
  sections: [
    [
      'Verse 1',
      [
        '[D]Rock of Ages, [A]cleft for [D]me,',
        'Let me [G]hide my[D]self in [A]Thee;',
        '[D]Let the water [A]and the [D]blood,',
        'From Thy [G]wounded [D]side which [A]flowed,',
        '[D]Be of sin the [G]double [D]cure,',
        'Save from [G]wrath and [A]make me [D]pure.',
      ],
    ],
    [
      'Verse 2',
      [
        '[D]Not the labours [A]of my [D]hands',
        'Can ful[G]fil Thy [D]law’s de[A]mands;',
        '[D]Could my zeal no [A]respite [D]know,',
        'Could my [G]tears for[D]ever [A]flow,',
        '[D]All for sin could [G]not a[D]tone;',
        'Thou must [G]save, and [A]Thou a[D]lone.',
      ],
    ],
  ],
};

/** The lines of a song as ChordPro, to compare what was read with. */
export const truthOf = (song) => song.sections.flatMap(([, lines]) => lines);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const chartLine = (line) =>
  '<div class="l">' + line.replace(/\[([^\]]+)\]|([^[]+)/g, (_, c, t) => (c ? `<span class="c"><b>${esc(c)}</b></span>` : esc(t))) + '</div>';

/** The chart as a page: each chord over the letter it belongs to, in a sans-serif type. */
function chartHtml(song, onScreen = false) {
  return `<!doctype html><meta charset="utf-8"><style>
  ${onScreen ? '' : '@page { size: A4; margin: 18mm 20mm; }'}
  body { margin: ${onScreen ? '68px 76px' : '0'}; font: 12pt 'Liberation Sans', Arial, Helvetica, sans-serif; color: #000; background: #fff; }
  h1 { font-size: 20pt; margin: 0 0 2pt; } .by { margin: 0 0 4pt; } .meta { margin: 0 0 18pt; }
  h2 { font-size: 12pt; margin: 14pt 0 0; }
  .l { padding-top: 13pt; line-height: 15pt; white-space: pre; }
  .c { position: relative; display: inline-block; width: 0; }
  .c b { position: absolute; left: 0; bottom: 12pt; line-height: 1; }
  .foot { margin-top: 30pt; font-size: 8pt; }
</style><h1>${esc(song.title)}</h1><p class="by">${esc(song.by)}</p><p class="meta">${esc(song.meta)}</p>
${song.sections.map(([name, lines]) => `<h2>${esc(name)}</h2>${lines.map(chartLine).join('')}`).join('\n')}
<p class="foot">Public domain</p>`;
}

/** A melody line as sheet music shows its chords: bar numbers, chords, room for the staves between. */
function notationHtml(song) {
  return `<!doctype html><meta charset="utf-8"><style>
  @page { size: A4; margin: 18mm 20mm; } body { margin: 0; font: 11pt 'Liberation Sans', sans-serif; }
  .row { display: flex; gap: 60pt; margin: 0 0 54pt; } .row span:first-child { width: 20pt; font-size: 8pt; }
</style><h1>${esc(song.title)}</h1><p>Melody</p>
${[1, 5, 9, 13, 17, 21].map((n, i) => `<div class="row"><span>${n}</span><span>${['G', 'C', 'G', 'D'][i % 4]}</span><span>G7</span><span>C</span><span>G</span></div>`).join('')}`;
}

/**
 * Writes the four files of a song into `dir` and returns their paths. `send` is a DevTools command
 * function of a page that may be taken over (it is left on a blank page at a changed size).
 */
export async function makeSamples(send, dir, song = AMAZING_GRACE) {
  mkdirSync(dir, { recursive: true });
  const show = async (html) => {
    const { frameTree } = await send('Page.getFrameTree');
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
    await sleep(500);
  };
  const pdf = async (html, file) => {
    await show(html);
    const { data } = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
    writeFileSync(join(dir, file), Buffer.from(data, 'base64'));
    return join(dir, file);
  };
  const picture = async (html, file, width, height) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
    await show(html);
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(dir, file), Buffer.from(data, 'base64'));
    return data;
  };

  await send('Page.navigate', { url: 'about:blank' });
  await sleep(400);
  const text = await pdf(chartHtml(song), `${song.file}.pdf`);
  // The page as a picture: what a scanner gives.
  const page = await picture(chartHtml(song, true), `${song.file}-page.png`, 794, 1123);
  const scan = await pdf(
    `<!doctype html><style>@page { size: A4; margin: 0; } body { margin: 0; } img { width: 210mm; height: 297mm; display: block; }</style><img src="data:image/png;base64,${page}">`,
    `${song.file}-scan.pdf`,
  );
  await picture(
    `<!doctype html><style>body { margin: 0; height: 100vh; background: radial-gradient(circle at 30% 20%, #8a8a84, #4f4f4b); overflow: hidden; }
  img { width: 86%; margin: 5% 7%; transform: rotate(-1.6deg); box-shadow: 0 6px 24px #0008; filter: brightness(.9) contrast(.92) sepia(.12); }</style><img src="data:image/png;base64,${page}">`,
    'IMG_2041.png',
    900,
    1200,
  );
  const notation = await pdf(notationHtml(song), `${song.file}-melody.pdf`);
  return { text, scan, photo: join(dir, 'IMG_2041.png'), notation };
}
