import { describe, expect, it } from 'vitest';
import { importText, mendTitle, piecesFromOcr, piecesFromPdf, readChart, songInfo, type PagePiece, type PageText } from '../src/index.ts';

// Pages laid out like a PDF in a fixed-width type: each word a piece at its column. Public-domain
// hymns only (Amazing Grace, Stille Nacht, Großer Gott).
const CW = 6; // width of a letter at 10 pt (600 units)
const LH = 14;

function page(rows: string[], opts: { left?: number; width?: number; top?: number } = {}): PagePiece[] {
  const left = opts.left ?? 50;
  const pieces: PagePiece[] = [];
  rows.forEach((row, r) => {
    const y = (opts.top ?? 60) + r * LH;
    for (const m of row.matchAll(/\S+(?: \S+)*/g)) {
      const x0 = left + m.index * CW;
      pieces.push({
        text: m[0],
        x0,
        x1: x0 + m[0].length * CW,
        y0: y,
        y1: y + 9.5,
        font: 'mono',
      });
    }
  });
  return pieces;
}

const sheet = (rows: string[]): PageText[] => [{ width: 600, height: 800, pieces: page(rows) }];

/** A chord row and the words under it, from a line with chords in brackets: each chord over its letter. */
function pair(line: string, indent = 0): string[] {
  let chords = '';
  let words = ' '.repeat(indent);
  for (const m of line.matchAll(/\[([^\]]+)\]|[^[]+/g)) {
    if (m[1]) chords = chords.padEnd(chords ? Math.max(words.length, chords.length + 1) : words.length) + m[1];
    else words += m[0];
  }
  return [chords, words];
}

describe('reading a chord chart from a PDF page', () => {
  it('puts the chords over the letters they stand above, with title, authors and sections', () => {
    const read = readChart(
      sheet([
        'Amazing Grace',
        'John Newton',
        '',
        '',
        'Verse 1',
        ...pair('[G]Amazing grace, [G7]how sweet [C]the so[G]und'),
        ...pair('That saved a wretch like [D]me'),
        '',
        'Chorus',
        ...pair('[C]I once was [G]lost'),
      ]),
    );
    expect(read.kind).toBe('chart');
    expect(read.title).toBe('Amazing Grace');
    expect(read.text).toContain('{title: Amazing Grace}');
    expect(read.text).toContain('{artist: John Newton}');
    expect(read.text).toContain('{start_of_verse: Verse 1}');
    expect(read.text).toContain('[G]Amazing grace, [G7]how sweet [C]the so[G]und');
    expect(read.text).toContain('That saved a wretch like [D]me');
    expect(read.text).toContain('{start_of_chorus: Chorus}');
    expect(read.text).toContain('[C]I once was [G]lost');
    expect(read.chords).toBe(7);
    // What it gives is a song the app reads without complaint.
    const { song, diagnostics } = importText(read.text);
    expect(songInfo(song).title).toBe('Amazing Grace');
    expect(song.sections.map((s) => s.type)).toEqual(['verse', 'chorus']);
    expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('reads two columns one after the other', () => {
    const rows = (n: number) => ['Verse ' + n, ...pair('[G]Amazing [C]grace'), ...pair('[D]How sweet [G]the sound'), ...pair('[C]That saved [G]a wretch')];
    const left = page(['Amazing Grace', '', '', ...rows(1), '', ...rows(2), '', ...rows(3)], { left: 40 });
    const right = page(['', '', '', ...rows(4), '', ...rows(5), '', ...rows(6)], { left: 330 });
    const read = readChart([{ width: 600, height: 800, pieces: [...left, ...right] }]);
    const order = [1, 2, 3, 4, 5, 6].map((n) => read.text.indexOf(`Verse ${n}`));
    expect(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1]))).toBe(true);
    expect(read.text).toContain('[G]Amazing [C]grace');
  });

  it('keeps notes in the chord row as notes', () => {
    const [chords, words] = pair('[C]Stille Nacht, [G]heilige Nacht', 5);
    const read = readChart(sheet(['Stille Nacht', '', '', 'Vers 1', '(1.)' + chords.slice(4), words, 'C               (Zum Refrain)', 'Alles schläft']));
    expect(read.text).toMatch(/^\(1\.\) \[C\]Stille Nacht, \[G\]heilige Nacht$/m);
    expect(read.text).toContain('[C]Alles schläft (Zum Refrain)');
  });

  it('takes title and artist named as such, without the album', () => {
    const read = readChart(sheet(['Title: Amazing Grace', 'Artist: John Newton, Album: Olney Hymns', '', 'Verse 1', ...pair('[G]Amazing [C]grace')]));
    expect(read.title).toBe('Amazing Grace');
    expect(read.text).toContain('{artist: John Newton}');
    expect(read.text).not.toContain('Olney');
  });

  it('reads key, tempo and time from the head', () => {
    const read = readChart(sheet(['Großer Gott', 'Dm | 4/4', 'Key - G | Tempo - 64', '', 'Strophe 1', 'G         D', 'Großer Gott, wir loben dich']));
    expect(read.text).toContain('{key: Dm}');
    expect(read.text).toContain('{time: 4/4}');
    expect(read.text).toContain('{tempo: 64}');
  });

  it('reads a bass alone as the chord before it over that bass, and leaves chord diagrams and page marks out', () => {
    const read = readChart(
      sheet([
        'Rock of Ages',
        'Augustus Toplady                         Page 1 of 1',
        '',
        'Verse 1',
        'D              /A',
        'Rock of Ages, cleft for me',
        '',
        'Unauthorized distribution is prohibited.',
        'D     A     G',
        'x x o  x o  o',
        '• •  ••  • •',
      ]),
    );
    expect(read.text).toContain('{artist: Augustus Toplady}');
    expect(read.text).toContain('[D]Rock of Ages, c[D/A]left for me');
    expect(read.text).not.toMatch(/Page|Unauthorized|•|\[A\] \[G\]/);
  });

  it('knows section names set apart or doubled', () => {
    const read = readChart(
      sheet([
        'Stille Nacht',
        '',
        '',
        'S t r o p h e 1',
        'C         G',
        'Stille Nacht',
        '',
        'Intro / Interlude',
        '| C  G | C |',
        '',
        '[Chorus Tag]',
        'C        G',
        'Christ, der Retter ist da',
      ]),
    );
    expect(read.text).toContain('{start_of_verse: Strophe 1}');
    expect(read.text).toContain('{start_of_intro: Intro / Interlude}');
    expect(read.text).toContain('[|] [C] [G] [|] [C] [|]');
    expect(read.text).toMatch(/\{start_of_\w+: Chorus Tag\}/);
  });

  it('leaves out page numbers and repeated page heads, keeps the copyright apart', () => {
    const p1 = page(['Amazing Grace', '', '', 'Verse 1', ...pair('[G]Amazing [C]grace'), '', 'Page 1/2', '© 1779 John Newton']);
    const p2 = page(['Amazing Grace - 2', '', 'Verse 2', ...pair('[G]Through many [C]dangers'), '', 'Page 2/2']);
    const read = readChart([
      { width: 600, height: 800, pieces: p1 },
      { width: 600, height: 800, pieces: p2 },
    ]);
    expect(read.text).not.toMatch(/Page|Amazing Grace - 2/);
    expect(read.text).toContain('{copyright: 1779 John Newton}');
    expect(read.text).toContain('[G]Through many [C]dangers');
  });

  it('reads lyrics split into syllables as words, not as signs', () => {
    const read = readChart(
      sheet(['Alleluia', '', '', 'Verse', ...pair('[G]Al - le - [C]lu - [G]ia'), ...pair('[G]Al - le - [D]lu - [G]ia'), ...pair('[C]Al - le - [D]lu - i - [G]a')]),
    );
    expect(read.kind).toBe('chart');
    expect(read.text).toContain('[G]Al - le - [C]lu - [G]ia');
  });

  it('tells sheet music apart: a chord row over notes, bar numbers', () => {
    const rows: string[] = ['Andante', ''];
    for (let i = 0; i < 6; i++) rows.push(`${i * 4 + 1}   C       G       Am      F`, '', '');
    expect(readChart(sheet(rows)).kind).toBe('notation');
  });

  it('tells a hymn with its verses stacked under the staves apart', () => {
    const rows = ['Großer Gott', ''];
    for (let i = 0; i < 2; i++) rows.push('          G          D', '1. Gro - ßer Gott, wir lo - ben dich', '2. Al - les, was dich prei - sen kann', '3. Hei - lig, Herr Gott Ze - ba - oth', '', '');
    expect(readChart(sheet(rows)).kind).toBe('notation');
  });

  it('finds nothing on a page without text', () => {
    expect(readChart([{ width: 600, height: 800, pieces: [] }]).kind).toBe('empty');
  });
});

describe('chords between syllables', () => {
  it('sets a chord typed a little to the right at the start of its syllable', () => {
    const pieces = page(['Stille Nacht', '', '', 'Vers 1', '']);
    // "Stil- le Nacht": the chord over the "i" of "Stil-" and over the "a" of "Nacht".
    pieces.push(
      {
        text: 'C',
        x0: 50 + 1.2 * CW,
        x1: 50 + 2.2 * CW,
        y0: 130,
        y1: 139.5,
        font: 'mono',
      },
      {
        text: 'G7',
        x0: 50 + 13.5 * CW,
        x1: 50 + 15.5 * CW,
        y0: 130,
        y1: 139.5,
        font: 'mono',
      },
      {
        text: 'Stil- le hei- li- ge Nacht',
        x0: 50,
        x1: 50 + 25 * CW,
        y0: 144,
        y1: 153.5,
        font: 'mono',
      },
    );
    const read = readChart([{ width: 600, height: 800, pieces }]);
    expect(read.text).toContain('[C]Stil- le hei- [G7]li- ge Nacht');
  });
});

describe('text recognition', () => {
  const word = (text: string, x0: number, y0: number, confidence = 90) => ({
    text,
    confidence,
    bbox: { x0, y0, x1: x0 + text.length * 18, y1: y0 + 26 },
  });

  it('mends the usual misreadings of chords', () => {
    const words = [
      word('Amazing', 100, 40),
      word('Grace', 260, 40),
      word('Verse', 100, 140),
      word('1', 210, 140),
      word('c', 100, 200),
      word('GC', 280, 200),
      word('D’', 460, 200),
      word('Amazing', 100, 240),
      word('grace,', 240, 240),
      word('how', 370, 240),
      word('sweet', 460, 240),
      word('\\[ol', 580, 240),
    ];
    const read = readChart([{ width: 1700, height: 2200, pieces: piecesFromOcr(words) }], { ocr: true });
    // "c" is C, "GC" two chords, "D’" a D7 with its 7 raised; "\[ol" is no word.
    expect(read.text).toContain('[C]Amazing gr[G]a[C]ce, how [D7]sweet\n');
  });

  it('reads bar lines read as letters in a chord row', () => {
    const words = [word('Grace', 100, 40), word('Intro', 100, 140), word('JC', 100, 200), word('Am', 200, 200), word('I', 300, 200), word('GSYs', 360, 200), word('I', 480, 200), word('F', 540, 200)];
    const read = readChart([{ width: 1700, height: 2200, pieces: piecesFromOcr(words) }], { ocr: true });
    expect(read.text).toContain('[C] [Am] [|] [Gsus] [|] [F]');
  });

  it('moves a chord over the second letter of a word to its start', () => {
    const words = [
      word('Grace', 100, 40),
      word('Verse', 100, 140),
      word('G', 118, 200),
      word('C', 300, 200),
      word('Amazing', 100, 240),
      word('grace', 280, 240),
    ];
    const read = readChart([{ width: 1700, height: 2200, pieces: piecesFromOcr(words) }], { ocr: true });
    expect(read.text).toContain('[G]Amazing [C]grace');
  });
});

describe('titles read from pictures', () => {
  it('takes the spaces from the name of the file', () => {
    expect(mendTitle('EvenSo Come', 'even so come chords.pdf')).toBe('Even So Come');
    expect(mendTitle('DasPrivilegZu. Sein', 'das privileg zu sein chords.pdf')).toBe('Das Privileg Zu Sein');
    // A capital I read as l, | or !.
    expect(mendTitle('Greatls Thy Faithfulness', 'great is thy faithfulness chords.pdf')).toBe('Great Is Thy Faithfulness');
    expect(mendTitle('This! Believe The Creed', 'this i believe the creed chords.pdf')).toBe('This I Believe The Creed');
    expect(mendTitle('Herel Am To Worship', 'here i am to worship chords.pdf')).toBe('Here I Am To Worship');
    expect(mendTitle('Believe', 'believe chords.pdf')).toBe('Believe');
    // A stray sign read into it.
    expect(mendTitle('RockOfl Ages', 'rock of ages chords.pdf')).toBe('Rock Of Ages');
  });

  it('otherwise parts words where a small letter meets a capital', () => {
    expect(mendTitle('MightyTo Save', 'IMG_2041.jpg')).toBe('Mighty To Save');
    expect(mendTitle('| Can Only Imagine', 'scan.pdf')).toBe('I Can Only Imagine');
  });
});

describe('PDF text items', () => {
  it('fills in ligatures a font gives no letters for', () => {
    const item = (str: string, x: number, width: number) => ({
      str,
      transform: [10, 0, 0, 10, x, 700],
      width,
      height: 10,
    });
    const pieces = piecesFromPdf([item('Got', 50, 15), item('\u0000', 65, 5.5), item('ow', 70.5, 11)], 800);
    expect(pieces.map((p) => p.text).join('')).toBe('Gotflow');
  });

  it('knows serif type from the font styles', () => {
    const pieces = piecesFromPdf(
      [
        {
          str: 'Amazing',
          transform: [10, 0, 0, 10, 50, 700],
          width: 40,
          height: 10,
          fontName: 'f1',
        },
      ],
      800,
      { f1: { fontFamily: 'serif' } },
    );
    expect(pieces[0].font).toBe('serif');
  });
});
