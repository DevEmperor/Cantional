/**
 * Chord charts from pages: pieces of text with their place on the page, taken from a PDF's text or from
 * text recognition of a picture, become ChordPro. Lines, columns, chord lines, section names, the head and
 * the foot of the page are worked out from where the text stands; every chord is set before the letter it
 * stands above, by its position, never guessed. Used by the import of PDF files and photos (app:
 * lib/pdfimport.ts); needs no browser, so it is tested on its own.
 */
import { parseChord } from './chord.ts';
import { metaFromLine } from './plaintext.ts';
import { envForType, parseSectionLabel } from './sections.ts';
import type { SectionType } from './types.ts';

/** A piece of text on a page: a word or a run of words. Coordinates from the top left, in page units. */
export interface PagePiece {
  text: string;
  x0: number;
  x1: number;
  /** Top and bottom of the letters. */
  y0: number;
  y1: number;
  /** The left edge of every character, when known (text recognition); else worked out from the width. */
  xs?: number[];
  /** Text recognition: how sure it was of this word, 0 to 100. */
  conf?: number;
  /** The kind of type (from the PDF), for where its letters stand: sans-serif when not known. */
  font?: 'serif' | 'mono';
}

export interface PageText {
  width: number;
  height: number;
  pieces: PagePiece[];
}

export interface ReadOptions {
  /** The pieces come from text recognition: mend its usual misreadings of chords ("c" for C). */
  ocr?: boolean;
}

export interface ChartRead {
  /** The song as ChordPro (for importText). Empty when nothing could be read. */
  text: string;
  /**
   * What the pages are: a chord chart; sheet music (chords over staves, not readable as a chart); or
   * nothing readable at all.
   */
  kind: 'chart' | 'notation' | 'empty';
  title?: string;
  /** Lines of words and chords read, for the preview. */
  lines: number;
  chords: number;
  /** Words text recognition was unsure about (below 60 of 100). */
  unsure: number;
}

// ---------- Characters ----------

// Widths of a common sans-serif (Helvetica, per 1000 of the type size): where the letters of a piece
// stand when only its start and end are known. Close enough for any proportional font; exact for
// monospaced ones up to a fraction of a letter, as all letters get the same share then.
const ASCII = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~';
const WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584,
  556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278,
  469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260,
  334, 584,
];

// The same for a serif type (Times), whose letters are much narrower in places ("i", "l", "r").
const WIDTHS_SERIF = [
  250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564,
  444, 921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333,
  469, 500, 333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200,
  480, 541,
];

function charWidth(ch: string, font?: 'serif' | 'mono'): number {
  if (font === 'mono') return 600;
  const table = font === 'serif' ? WIDTHS_SERIF : WIDTHS;
  let i = ASCII.indexOf(ch);
  if (i >= 0) return table[i];
  if (ch === 'ß') return font === 'serif' ? 500 : 611;
  i = ASCII.indexOf(ch.normalize('NFD')[0] ?? '');
  return i >= 0 ? table[i] : font === 'serif' ? 500 : 556;
}

/** The left edge of each character of a piece. */
function lefts(p: PagePiece): number[] {
  if (p.xs && p.xs.length === p.text.length) return p.xs;
  const ws = Array.from({ length: p.text.length }, (_, i) => charWidth(p.text[i], p.font));
  const total = ws.reduce((a, b) => a + b, 0) || 1;
  const scale = (p.x1 - p.x0) / total;
  const out: number[] = [];
  let x = p.x0;
  for (const w of ws) {
    out.push(x);
    x += w * scale;
  }
  return out;
}

// ---------- Lines and columns ----------

interface Row {
  pieces: PagePiece[];
  y0: number;
  y1: number;
}

/** Pieces side by side, on one line: they share at least half the height of the smaller one. */
function rowsOf(pieces: PagePiece[]): Row[] {
  const sorted = pieces.filter((p) => p.text.trim() && p.y1 > p.y0).sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1));
  const rows: Row[] = [];
  for (const p of sorted) {
    const h = p.y1 - p.y0;
    const row = rows
      .slice(-4)
      .reverse()
      .find((r) => Math.min(r.y1, p.y1) - Math.max(r.y0, p.y0) > 0.5 * Math.min(h, r.y1 - r.y0));
    if (row) {
      row.pieces.push(p);
      row.y0 = Math.min(row.y0, p.y0);
      row.y1 = Math.max(row.y1, p.y1);
    } else rows.push({ pieces: [p], y0: p.y0, y1: p.y1 });
  }
  return rows.sort((a, b) => a.y0 - b.y0);
}

/**
 * Where a page with two columns is split (a chart printed side by side): a gap near the middle that no
 * piece crosses, with a good share of the text on either side. Null for one column.
 */
function columnSplit(page: PageText): number | null {
  // The head and foot of a page often run across both columns (authors, copyright): only the body counts.
  const ps = page.pieces.filter((p) => p.text.trim() && p.y0 > page.height * 0.1 && p.y1 < page.height * 0.92);
  const letters = (list: PagePiece[]) => list.reduce((a, p) => a + p.text.replace(/\s/g, '').length, 0);
  const all = letters(ps);
  if (all < 80) return null;
  let best: { x: number; band: number } | null = null;
  for (let x = page.width * 0.3; x <= page.width * 0.7; x += page.width / 200) {
    if (ps.some((p) => p.x0 < x - 1 && p.x1 > x + 1)) continue;
    const left = ps.filter((p) => p.x1 <= x);
    const right = ps.filter((p) => p.x0 >= x);
    if (letters(left) < all * 0.25 || letters(right) < all * 0.25) continue;
    // Both sides with lines of their own all the way down, not just a stray number at the edge.
    if (rowsOf(left).length < 6 || rowsOf(right).length < 6) continue;
    const band = Math.min(...right.map((p) => p.x0)) - Math.max(...left.map((p) => p.x1));
    // A real gutter is wide; a narrow one is the gap between two words that happen to line up.
    if (band < page.width * 0.03) continue;
    if (!best || band > best.band) best = { x, band };
  }
  return best ? best.x : null;
}

interface Line {
  text: string;
  /** Left edge of each character of `text`. */
  xs: number[];
  y0: number;
  y1: number;
  /** Type size (the height of the line's pieces). */
  size: number;
  /** Lowest certainty of its words (text recognition), 100 for text of the PDF. */
  conf: number;
  /** Page and column: lines of different places never belong together. */
  place: string;
  page: number;
  /** Its number among the lines of its page and column. */
  nth: number;
}

function lineOf(row: Row, page: number, column: number, nth: number): Line {
  const place = `${page}/${column}`;
  const ps = [...row.pieces].sort((a, b) => a.x0 - b.x0);
  const heights = ps.map((p) => p.y1 - p.y0).sort((a, b) => a - b);
  const size = heights[Math.floor(heights.length / 2)];
  let text = '';
  const xs: number[] = [];
  let end = -Infinity;
  let last = '';
  for (const p of ps) {
    // The same text drawn twice on the same spot (bold made by printing twice): once.
    if (p.x0 < end - size * 0.5 && p.text === last) continue;
    const ls = lefts(p);
    if (text && !/\s$/.test(text) && !/^\s/.test(p.text) && p.x0 - end > size * 0.12) {
      text += ' ';
      xs.push(end);
    }
    text += p.text;
    xs.push(...ls);
    end = Math.max(end, p.x1);
    last = p.text;
  }
  // Runs of spaces to one (their place stays with the first), no spaces at either end.
  let t = '';
  const x: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i]) && (t === '' || t.endsWith(' '))) continue;
    t += /\s/.test(text[i]) ? ' ' : text[i];
    x.push(xs[i]);
  }
  while (t.endsWith(' ')) {
    t = t.slice(0, -1);
    x.pop();
  }
  const conf = Math.min(100, ...ps.map((p) => p.conf ?? 100));
  return {
    text: t,
    xs: x,
    y0: row.y0,
    y1: row.y1,
    size,
    conf,
    place,
    page,
    nth,
  };
}

/** Words of a site's own mark printed on its pages, as text recognition reads them. */
const BRANDING = /^(?:SongSelect\S?|ULTIMATE|GUITAR|COM)$/;

/**
 * A logo read as text (from a picture): its words go, and so does what text recognition makes of the
 * signet before them and the small print under them ("Z SongSelect’ by CCUu"), so the title beside it
 * stays the title.
 */
function withoutLogos(pieces: PagePiece[]): PagePiece[] {
  const logos = pieces.filter((p) => BRANDING.test(p.text.trim()));
  if (!logos.length) return pieces;
  return pieces.filter((p) => {
    if (BRANDING.test(p.text.trim())) return false;
    return !logos.some((l) => {
      const h = l.y1 - l.y0;
      return p.x0 >= l.x0 - 3 * h && p.x1 <= l.x1 + 3 * h && p.y0 >= l.y0 - h && p.y1 <= l.y1 + 1.5 * h;
    });
  });
}

// ---------- What a line is ----------

/** Things in a chord line that are no chords: bar lines, beat strokes, repeat counts. */
const MARK = /^(?:\|{1,2}:?|:?\|{1,2}|\/+|%|[.·•]+|[-–—]+|[x×]?\d+[x×]?|\([x×]?\d+[x×]?\)|\(|\))$/i;

/**
 * A word as a chord, or null. Text recognition misreads some: a lower-case root ("c" for C), stray
 * punctuation at its end, flats and sharps as symbols.
 */
function asChord(word: string, ocr: boolean): string | null {
  // Flats and sharps as symbols; "B!" where a chart's symbol font draws its flat as "!" (ChordPro's PDFs).
  let w = word
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#')
    .replace(/([A-H])!/g, '$1b')
    .replace(/[,;:]+$/, '');
  if (/^N\.?C\.?$/i.test(w)) return 'N.C.';
  if (ocr) {
    // A small raised 7 reads as an apostrophe ("D’"); a C as a euro sign.
    w = w.replace(/^([A-H][#b]?m?)[’'](?=$|[A-H/])/, '$17').replace(/^€/, 'C');
    w = w.replace(/[._'"‘’`]+$/, '');
    if (/^[a-h](?:$|[#b]|m(?!a)|\d|sus|maj|add|dim|\/)/i.test(w)) w = w[0].toUpperCase() + w.slice(1);
    // Small raised letters read in capitals or garbled ("GSUYS", "GSus" for Gsus), a root read twice ("Cc").
    // A bar line run into the chord after it ("JC", "|C").
    w = w.replace(/^[J|](?=[A-H])/, '');
    w = w
      .replace(/^([A-H][#b]?)(s[uy]+s)(\d?)$/i, '$1sus$3')
      .replace(/^([A-H][#b]?)(MAJ|Maj)(\d*)$/, '$1maj$3')
      .replace(/^([A-H])\1$/i, '$1');
    // A 1 read as l or I after "add" ("Aaddll" for Aadd11).
    w = w.replace(/(add|sus)([lIı|1]{1,2})$/, (_, a: string, d: string) => a + '1'.repeat(d.length));
    // A speck after the number read as a letter ("Gsus4d"): no word ends in a digit and a letter.
    if (!parseChord(w) && /^[A-H].*\d[a-z]$/.test(w) && parseChord(w.slice(0, -1))) w = w.slice(0, -1);
  }
  if (parseChord(w)) return w;
  // Written like a chord, with a sign no word has ("G&B", a slip of the chart): kept as written.
  return /^[A-H][#b]?[a-z0-9]{0,4}[&+/()#°ø][\w#/&()+°ø-]{0,6}$/.test(w) ? w : null;
}

/**
 * The words of a line with where each begins; a note in brackets ("(Zum Ch. / Outro)") stays one word.
 * Text recognition runs two chords close together into one word ("GC", "D7G"): split again, each at
 * the place of its own letters.
 */
function tokens(line: Line, ocr = false): Array<{ t: string; x: number }> {
  const out: Array<{ t: string; x: number }> = [];
  const re = /\((?![A-H][#b]?[^)\s]*\)(?:\s|$))[^)]*\)|\S+/g;
  for (let m = re.exec(line.text); m; m = re.exec(line.text)) {
    const word = m[0];
    // A bracket or quote read from a speck on the page.
    if (ocr && /^[[\](){}'"‘’“”`´.,:;_~^*\\-]+$/.test(word)) continue;
    // A bar line read as a letter.
    if (ocr && /^[Il|]$/.test(word)) {
      out.push({ t: '|', x: line.xs[m.index] });
      continue;
    }
    const parts = ocr && !asChord(word, true) && /^[A-H]/.test(word) ? splitChords(word) : null;
    if (parts) {
      let at = 0;
      for (const p of parts) {
        out.push({ t: p, x: line.xs[m.index + at] });
        at += p.length;
      }
      continue;
    }
    out.push({ t: word, x: line.xs[m.index] });
  }
  return out;
}

/** Chords run together into one word ("GC", "ADA", "D7G"), apart again; null when it is no such run. */
function splitChords(word: string): string[] | null {
  if (word.length > 16) return null;
  for (let i = 1; i < word.length; i++) {
    if (!/[A-H]/.test(word[i]) || !asChord(word.slice(0, i), true)) continue;
    const rest = word.slice(i);
    if (asChord(rest, true)) return [word.slice(0, i), rest];
    const more = splitChords(rest);
    if (more) return [word.slice(0, i), ...more];
  }
  return null;
}

/** A note beside the chords, not a word of the song: "(1.)", "(Zum Ch. / Outro)", "(2x)". */
const NOTE = /^\(.*\)$/;

/** The bass alone ("/A"): the chord before it over another bass note. */
const BASS = /^\/[A-H][#b]?$/;
/** A chord, or the bass alone after one ("Bm9 /A" is Bm9, then Bm9/A). */
const chordAfter = (word: string, last: string | null, ocr: boolean) =>
  asChord(word, ocr) ?? (BASS.test(word) && last ? last.replace(/\/.*$/, '') + word : null);

function isChordLine(line: Line, ocr: boolean): boolean {
  // (A lone "x" in a chord row is a mark of the chart, as a hit or a stop.)
  const words = tokens(line, ocr).filter((w) => !MARK.test(w.t) && !NOTE.test(w.t) && w.t !== 'x');
  if (!words.length) return false;
  const chords = words.filter((w) => asChord(w.t, ocr) || BASS.test(w.t)).length;
  // A word or two may be something else, but chords make up the line.
  return chords > 0 && chords >= words.length * 0.75 && words.length - chords <= 2;
}

/** A section name ("VERS 1", "[Chorus]", "Pre-Chorus 2", "CHORUS (2/2)"), as written but in plain capitals. */
function labelOf(line: Line): { type: SectionType; name: string } | null {
  // Spaced out for show ("S t ro p h e 1", "R e f r a i n"): the letters together again.
  const text = /^(?:\p{L}{1,2} ){3,}\p{L}{1,2}(?: \d{1,2})?$/u.test(line.text.trim()) ? line.text.trim().replace(/(\p{L}) (?=\p{L})/gu, '$1') : line.text;
  // In square brackets it is a section name whatever it says ("[Chorus Tag]", Ultimate Guitar).
  const bracketed = /^\[[^\]]{1,40}\]$/.test(text.trim());
  const inner = text.trim().replace(/^\[|\]$/g, '');
  // Two names for one part ("Intro / Interlude"): the first gives the kind.
  const pair = inner.split(/\s+\/\s+/);
  const lab =
    parseSectionLabel(text.replace(/\s*\([^)]*\)\s*$/, '')) ??
    (pair.length === 2 && parseSectionLabel(pair[1]) ? parseSectionLabel(pair[0]) : null) ??
    (bracketed
      ? (parseSectionLabel(inner.split(/\s+/)[0]) ?? {
          type: 'other' as SectionType,
        })
      : null);
  if (!lab) return null;
  let name = text
    .trim()
    .replace(/^\[|\]$/g, '')
    .replace(/:$/, '')
    .trim();
  if (name === name.toUpperCase() && /\p{Lu}{3}/u.test(name))
    name = name.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
  return { type: lab.type, name };
}

// Also "CCLI # 7245980 | 2024 Getty Music …" (Liedgut): the number, then who holds the rights.
const CCLI_SONG = /^CCLI[-\s]*(?:(?:Song(?:nummer)?|Lied(?:nummer)?)\s*(?:#|Nr\.?|No\.?)?|#)\s*:?\s*(\d+)/i;
const CCLI_LICENSE = /^CCLI[-\s]*(?:Licen[cs]e|Lizenz(?:nummer)?)\s*(?:#|Nr\.?|No\.?)?\s*:?\s*(\d+)/i;
const COPYRIGHT = /^(?:©|\(c\)|copyright\b)\s*|^(?=(?:public domain|gemeinfrei)\.?$)/i;
const TERMS = /SongSelect|For use solely|Nutzung ausschlie(?:ß|ss)lich|All rights reserved|Alle Rechte vorbehalten|Unauthori[sz]ed (?:distribution|copying|reproduction)/i;
/** Page numbers, addresses and the like: never part of the song. */
const FURNITURE = [
  // Also as text recognition reads it ("Pagel/4").
  /^(?:page|seite)\s*[\dlI|]{0,2}[a-z]?\s*(?:\/|of|von)\s*[\dlI|]+$/i,
  /^\d+\s*\/\s*\d+$/,
  /(?:^|\s)(?:www\.|https?:\/\/)\S+/i,
  /\b[\w-]+\.(?:com|de|org|net|app|info|ch|at)\b/i,
  /^ultimate\s*guitar/i,
  /^(?:tuning|stimmung)\s*[:-]/i,
];

/** "Way Maker chords by Leeland" (Ultimate Guitar): the title and who sings it. */
// Also as text recognition reads the title font of Ultimate Guitar, without spaces ("Comechordsby").
const CHORDS_BY = /^(.*?)\s*(?:ukulele\s*)?(?:official\s*)?(?:chords|tabs?|akkorde)\.?\s*(?:by|von)\s+(.+)$/i;

/**
 * Text recognition reads some title fonts without the spaces between words ("EvenSo Come", "DasPrivilegZu.
 * Sein"). The name of the file often has the same words with the right spaces ("even so come chords.pdf"):
 * when its letters are those the title begins with, the title gets its spaces (its own capitals stay).
 * Otherwise the title is only split where a small letter runs into a capital.
 */
export function mendTitle(title: string, fileName: string): string {
  // A capital I in a bold title font reads as a bar ("| Can Only Imagine").
  title = title.replace(/(^|\s)\|(?=\s)/g, '$1I');
  const letters = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^\p{L}\p{N}]/gu, '');
  const words = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+(?:official\s*)?(?:chords?|tabs?|akkorde|lead|lyrics|ukulele).*$/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const want = letters(words.join(''));
  // Only letters and digits of the title, each with its own case, to be laid out again; also the signs
  // a capital I is read as ("Greatls", "This!", "Herel").
  let chars = [...title.normalize('NFC')].filter((c) => /[\p{L}\p{N}|!]/u.test(c));
  const loose = (s: string) => s.replace(/[l1|!]/g, 'i');
  const fits = (cs: string[]) => loose(cs.map((c) => letters(c) || c).join('')).startsWith(loose(want));
  // One stray sign read into the title ("MeinGottl IstGrößer") may go.
  if (!fits(chars)) {
    for (let j = 0; j <= want.length && j < chars.length; j++) {
      const less = [...chars.slice(0, j), ...chars.slice(j + 1)];
      if (fits(less)) {
        chars = less;
        break;
      }
    }
  }
  if (want.length >= 3 && fits(chars) && !/^(?:img|pxl|dsc|scan|photo|foto|screenshot|bild)\d*$/i.test(words.join(''))) {
    let k = 0;
    const out = words.map((w) => {
      const n = letters(w).length;
      const part = chars
        .slice(k, k + n)
        .map((c, j) => (letters(w)[j] === 'i' && /[l1|!]/.test(c) ? 'I' : /[|!]/.test(c) ? letters(w)[j] : c))
        .join('');
      k += n;
      return part;
    });
    return out.join(' ');
  }
  return title
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .replace(/\s*[.\-=]+(?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Text recognition: a stray sign or two read at the end of a line of words ("Zeit. \[ol") goes. */
function trimNoise(line: Line): Line {
  // A capital I in many sans-serif types reads as a bar ("now | see"): in a line of words it is the I.
  // The same for an O read as a nought ("Bless the Lord, 0 my soul").
  if (/(?:^|\s)[|0](?:\s|$|[,!])/.test(line.text) && line.text.split(' ').filter((w) => /\p{L}{2}/u.test(w)).length >= 2) {
    line = {
      ...line,
      text: line.text.replace(/(^|\s)\|(?=\s|$)/g, '$1I').replace(/(^|\s)0(?=\s|$|[,!])/g, '$1O'),
    };
  }
  let end = line.text.length;
  for (;;) {
    const cut = line.text.lastIndexOf(' ', end - 1);
    const word = line.text.slice(cut + 1, end);
    const letters = (word.match(/\p{L}/gu) ?? []).length;
    // Signs no word of a song has ("[", "\", "{") make it noise even with letters in it.
    const odd = /[[\]{}\\<>~=_|]/.test(word);
    if (cut < 0 || word.length > 4 || (letters >= word.length / 2 && !odd) || /^[.,;:!?)“"'’]+$/.test(word)) break;
    end = cut;
  }
  return end === line.text.length ? line : { ...line, text: line.text.slice(0, end), xs: line.xs.slice(0, end) };
}

/**
 * Text recognition reading something that is no text (the staves of sheet music, a picture): a line
 * of mostly signs, few letters.
 */
function isNoise(line: Line, ocr: boolean): boolean {
  // A line of chords and bar lines is no noise, even with a word read wrong among them.
  const words = line.text.split(/\s+/).filter(Boolean);
  if (words.filter((w) => MARK.test(w) || asChord(w, true)).length >= words.length * 0.6) return false;
  const chars = line.text.replace(/\s/g, '');
  const letters = (chars.match(/\p{L}/gu) ?? []).length;
  // The glyphs of a music font taken for letters ("! WWW 24 C O C C B Q Q C", "T CCC OT CCCO"): single
  // signs, or short runs of capitals with the same letter thrice. Not syllables ("Al - le - lu - ia").
  const signs = words.filter((w) => /[\p{L}\p{N}]/u.test(w));
  const glyphs = signs.filter((w) => w.length === 1 || (/^\p{Lu}{1,4}$/u.test(w) && signs.some((s) => /(\p{Lu})\1\1/u.test(s))));
  if (signs.length >= 6 && glyphs.length >= signs.length * 0.7) return true;
  // Notes as a music font writes them ("œœ", "˙˙", "w˙").
  if (words.filter((w) => /[œŒ˙∑‰]/u.test(w) && /^[œŒ˙Ó∑‰wn&?#b]+$/u.test(w)).length >= 2) return true;
  if (!ocr) return chars.length >= 6 && letters < chars.length * 0.4;
  return chars.length >= 3 && (letters < chars.length * 0.6 || (/[=\\{}~]|—.*—|\|.*\|.*\|/.test(chars) && letters < chars.length * 0.8));
}
// "Capo: 2", "Capo 2", "Capo on the 1st fret", "Capo:1stfret".
const CAPO = /^capo\s*(?:[:-]|\s+on(?:\s+the)?)?\s*(\d{1,2})/i;

/** "Page 2 of 2" at the end of a line beside other text (the authors at the top of a page): cut off. */
function withoutPageMark(line: Line): Line {
  const m = /\s+(?:page|seite)\s*\d{1,2}\s*(?:of|von|\/)\s*\d{1,2}\s*$/i.exec(line.text);
  return m ? { ...line, text: line.text.slice(0, m.index), xs: line.xs.slice(0, m.index) } : line;
}

/** A row of a chord diagram: the dots of the fingers, the "x" and "o" over the strings, fret numbers. */
function isDiagram(text: string): boolean {
  const t = text.trim();
  return /^[•●○◦·xXoO0-9\s]+$/.test(t) && (/[•●○◦]/.test(t) || (t.split(/\s+/).length >= 2 && /^[xXoO\s]+$/.test(t)));
}

// ---------- Reading the pages ----------

/** Read the pages of a chord chart (in order) as ChordPro. */
export function readChart(pages: PageText[], opts: ReadOptions = {}): ChartRead {
  const ocr = !!opts.ocr;
  const lines: Line[] = [];
  let unsure = 0;
  pages.forEach((raw, n) => {
    const page = { ...raw, pieces: withoutLogos(raw.pieces) };
    unsure += page.pieces.filter((p) => p.conf !== undefined && p.conf < 60 && p.text.trim().length > 1).length;
    const split = columnSplit(page);
    // The foot of a page in two columns runs across both (who made it, CCLI): read whole, after them.
    const foot = split === null ? [] : page.pieces.filter((p) => p.y0 > page.height * 0.92);
    const body = page.pieces.filter((p) => !foot.includes(p));
    const columns = split === null ? [page.pieces] : [body.filter((p) => p.x0 < split), body.filter((p) => p.x0 >= split), foot];
    columns.forEach((pieces, c) => {
      let nth = 0;
      for (const row of rowsOf(pieces)) {
        const line = lineOf(row, n, c, nth);
        if (line.text) {
          lines.push(line);
          nth++;
        }
      }
    });
  });
  if (!lines.some((l) => /\p{L}/u.test(l.text))) return { text: '', kind: 'empty', lines: 0, chords: 0, unsure };

  const head: string[] = [];
  const body: string[] = [];
  const seen = new Set<string>();
  let title: string | undefined;
  const authors: string[] = [];
  // The head of the first page: everything above its first section name or chord line, in any column
  // (a chart in two columns has its key or tempo at the top of the second).
  const starts = lines.filter((l) => l.page === 0 && (labelOf(l) || isChordLine(l, ocr))).map((l) => l.y0);
  const headEnd = starts.length ? Math.min(...starts) : Infinity;
  let env: string | null = null;
  let bars = 0;
  let noise = 0;
  let stacked = 0;
  let lastVerse = 0;
  let chordLines = 0;
  let merged = 0;
  let chordCount = 0;
  let lyricLines = 0;
  // The usual distance from one line to the next, for paragraphs.
  const pitches = lines
    .slice(1)
    .map((l, i) => (l.place === lines[i].place ? l.y0 - lines[i].y0 : 0))
    .filter((d) => d > 0)
    .sort((a, b) => a - b);
  const pitch = pitches[Math.floor(pitches.length / 2)] ?? 20;
  let prev: Line | null = null;

  const close = () => {
    if (env) body.push(`{end_of_${env}}`, '');
    env = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = withoutPageMark(lines[i]);
    const text = line.text.trim();
    const key = text.toLowerCase();

    // Furniture and the foot of the page (CCLI number, copyright, terms).
    if (!text || FURNITURE.some((re) => re.test(text))) continue;
    // Chord diagrams (dots on strings, "x x o" over them) and the chord names over them.
    if (isDiagram(text)) continue;
    if (lines[i + 1] && isDiagram(lines[i + 1].text) && isChordLine(line, ocr)) continue;
    let m: RegExpExecArray | null;
    if ((m = CCLI_SONG.exec(text))) {
      head.push(`{ccli: ${m[1]}}`);
      const rest = text.slice(m[0].length).replace(/^\s*[|·,]\s*/, '').trim();
      if (/\p{L}{3}/u.test(rest) && !head.some((h) => h.startsWith('{copyright:'))) head.push(`{copyright: ${rest.replace(/\s*\|\s*/g, ', ')}}`);
      continue;
    }
    if ((m = CCLI_LICENSE.exec(text))) {
      head.push(`{ccli_license: ${m[1]}}`);
      continue;
    }
    if (COPYRIGHT.test(text)) {
      head.push(`{copyright: ${text.replace(COPYRIGHT, '').trim()}}`);
      continue;
    }
    if (TERMS.test(text)) continue;
    // The head of a later page repeats the title or the authors, or names the title with the page.
    if (line.page > 0 && line.nth < 4 && seen.has(key)) continue;
    if (title && key.startsWith(title.toLowerCase()) && /^[\s\-–(]*(?:seite|page|p\.)?\s*\d{1,2}\)?$/i.test(text.slice(title.length))) continue;
    // A number alone: a page number, or the number of a bar over a staff (sheet music, counted).
    if (/^[-–]?\s*\d{1,3}\s*[-–]?$/.test(text)) {
      if (/^\d{1,3}$/.test(text)) bars++;
      continue;
    }
    if (/^\d{1,3}\s+\S/.test(text) && isChordLine({ ...line, text: text.replace(/^\d{1,3}\s+/, '') }, ocr)) bars++;
    // Verses stacked under one staff ("1. Wir sind …", "2. Un - ser …" right under it): a hymn's sheet music.
    const verse = /^(\d)\.\s/.exec(text);
    if (verse && lastVerse === Number(verse[1]) - 1) stacked++;
    lastVerse = verse ? Number(verse[1]) : 0;

    const meta = metaFromLine(text);
    if (meta) {
      head.push(...meta);
      continue;
    }
    if ((m = CAPO.exec(text))) {
      head.push(`{capo: ${m[1]}}`);
      continue;
    }

    const label = labelOf(line);
    const chords = !label && isChordLine(line, ocr);
    // Signs read out of staves or pictures: left out, and counted.
    if (!label && !chords && isNoise(line, ocr)) {
      noise++;
      continue;
    }
    // The head: the title, then who wrote it. Without any chords or section names (words only), the head
    // is the title and at most two lines after it.
    const inHead = line.page === 0 && line.y0 < headEnd && (headEnd !== Infinity || !title || authors.length < 2);
    if (inHead && !label && !chords) {
      seen.add(key);
      // Named as such ("Title: Do It Again", "Artist: …, Album: …"): the name without its label, no album.
      const named = /^(title|titel|artist|interpret|künstler|band|album)\s*:\s*(.+)$/i.exec(text);
      if (named) {
        const value = named[2].replace(/,?\s*(?:album|from)\s*:.*$/i, '').trim();
        if (/^tit/i.test(named[1])) title ||= ocr ? mendTitle(value, '') : value;
        else if (value && !/^album/i.test(named[1])) authors.push(value);
        continue;
      }
      if (!title) {
        const by = CHORDS_BY.exec(text);
        title = by ? by[1].trim() : text;
        // A site's logo beside the title reads as a stray letter ("Leeland G").
        if (by) authors.push(by[2].trim().replace(/\s+\S$/, ''));
        // Text recognition runs the words of a title font together: apart where a small letter meets a capital.
        if (ocr) {
          title = mendTitle(title, '');
          if (by) authors[0] = mendTitle(authors[0], '');
        }
      } else authors.push(text.replace(/\s*\|\s*/g, ', '));
      continue;
    }

    // A wide gap before a line (not before a section name) starts a new paragraph.
    if (prev && prev.place === line.place && line.y0 - prev.y1 > pitch * 1.4 && !label && body.length && body[body.length - 1] !== '') body.push('');
    prev = line;

    if (label) {
      close();
      env = envForType(label.type);
      body.push(`{start_of_${env}: ${label.name}}`);
      continue;
    }
    if (chords) {
      chordLines++;
      const next = lines[i + 1];
      if (
        next &&
        next.place === line.place &&
        !isChordLine(next, ocr) &&
        !labelOf(next) &&
        next.y0 - line.y1 < line.size * 1.1 &&
        /\p{L}/u.test(next.text) &&
        !FURNITURE.some((re) => re.test(next.text)) &&
        !isNoise(next, ocr)
      ) {
        const { text: joined, count } = merge(line, ocr ? trimNoise(next) : next, ocr);
        body.push(joined);
        chordCount += count;
        merged++;
        lyricLines++;
        prev = next;
        i++;
      } else {
        const only = chordOnly(line, ocr);
        chordCount += only.count;
        body.push(only.text);
      }
      continue;
    }
    lyricLines++;
    body.push(escapeText(ocr ? trimNoise(line).text : text));
  }
  close();

  // Chords over staves (a lead sheet): chord lines without words right under them, numbered bars at the
  // start of the staves, or (text recognition) many lines of signs read out of the staves.
  const notation =
    (chordLines >= 4 && merged < chordLines * 0.35) ||
    bars >= 3 ||
    (noise >= 3 && noise >= (lyricLines + chordLines - merged + noise) * 0.2) ||
    // Pages and pages with hardly a line of text, no chord: a score whose notes are drawn.
    (pages.length >= 3 && !chordCount && lyricLines < pages.length * 2) ||
    // Verses stacked under the staves, more than once.
    stacked >= 2;
  // No line of words or chords at all (a title over pictures): nothing to import.
  if (!notation && !lyricLines && !chordCount) return { text: '', kind: 'empty', title, lines: 0, chords: 0, unsure };
  const kind = notation ? 'notation' : 'chart';
  const out = [`{title: ${title ?? ''}}`];
  if (authors.length) out.push(`{artist: ${authors.join(', ')}}`);
  out.push(...new Set(head), '', ...body);
  while (out[out.length - 1] === '') out.pop();
  return {
    text: out.join('\n'),
    kind,
    title,
    lines: lyricLines,
    chords: chordCount,
    unsure,
  };
}

/** Brackets and braces in words would read as chords or directives. */
function escapeText(t: string): string {
  return t.replace(/[[\]{}]/g, (c) => '\\' + c);
}

/** A chord line with the line of words under it: each chord before the letter it stands above. */
function merge(chords: Line, words: Line, ocr: boolean): { text: string; count: number } {
  const text = words.text;
  const end = words.xs.length ? words.xs[words.xs.length - 1] + words.size * 0.6 : 0;
  const start = words.xs[0] ?? 0;
  const parts = text.split(' ');
  const syllables = parts.filter((p) => /\p{L}-$/u.test(p)).length >= Math.max(2, parts.length * 0.25);
  const inserts: Array<{ at: number; chord: string }> = [];
  const before: string[] = [];
  const tail: string[] = [];
  let count = 0;
  let last: string | null = null;
  for (const w of tokens(chords, ocr)) {
    if (MARK.test(w.t)) continue;
    const c = chordAfter(w.t, last, ocr);
    if (c) last = c;
    // Anything else in the chord line ("(1.)", "(Zum Ch. / Outro)") is a note: before the words, after
    // them, or over them in the chord row.
    if (!c && w.x < start - words.size * 0.5) {
      before.push(escapeText(w.t));
      continue;
    }
    if (w.x >= end) {
      tail.push(c ? `[${c}]` : escapeText(w.t));
      if (c) count++;
      continue;
    }
    // The letter under the chord's left edge (a hair of leeway for where the letters were guessed).
    let at = 0;
    for (let k = 1; k < words.xs.length; k++) if (words.xs[k] <= w.x + words.size * 0.12) at = k;
    // Over the gap between two words: it belongs to the next one.
    while (at < text.length && text[at] === ' ') at++;
    // Charts typed by hand in a fixed-width font (what text recognition mostly gets) set chords a letter
    // off now and then: one over a word's second letter belongs to the word.
    // Chords lined up with spaces in a word processor land a little right of the word now and then:
    // one over a narrow first letter's neighbour ("l|ieb") still belongs to the word.
    if (c && at > 0 && /\p{L}/u.test(text[at - 1]) && (at === 1 || text[at - 2] === ' ') && (ocr || w.x - words.xs[at - 1] < words.size * 0.3)) at--;
    // Words set apart in syllables ("Herz- lieb- ster"): a chord belongs to the start of its syllable
    // when it stands over its first half.
    if (c && syllables && at > 0 && /\p{L}/u.test(text[at - 1])) {
      let s = at;
      while (s > 0 && text[s - 1] !== ' ') s--;
      let e = at;
      while (e < text.length && text[e] !== ' ') e++;
      const right = e < words.xs.length ? words.xs[e] : end;
      if (e - s <= 8 && w.x < (words.xs[s] + right) / 2) at = s;
    }
    if (!c) {
      // A note never splits a word: it goes before its word, or after the line when that is the last one.
      while (at > 0 && text[at - 1] !== ' ') at--;
      if (!text.slice(at).includes(' ')) {
        tail.push(escapeText(w.t));
        continue;
      }
    }
    inserts.push({ at, chord: c ?? '*' + w.t.replace(/[[\]]/g, '') });
    if (c) count++;
  }
  let out = before.length ? before.join(' ') + ' ' : '';
  let from = 0;
  for (const ins of inserts) {
    out += escapeText(text.slice(from, ins.at)) + `[${ins.chord}]`;
    from = ins.at;
  }
  out += escapeText(text.slice(from));
  if (tail.length) out += ' ' + tail.join(' ');
  return { text: out, count };
}

/** A line of chords alone (an intro): its chords and bar lines. */
function chordOnly(line: Line, ocr: boolean): { text: string; count: number } {
  const out: string[] = [];
  let count = 0;
  let last: string | null = null;
  for (const w of tokens(line, ocr)) {
    if (/^\|{1,2}:?$|^:?\|{1,2}$/.test(w.t)) out.push('[|]');
    else if (!MARK.test(w.t)) {
      const c = chordAfter(w.t, last, ocr);
      if (c) {
        out.push(`[${c}]`);
        count++;
        last = c;
      }
    }
  }
  return { text: out.join(' '), count };
}

// ---------- From the tools that read the pages ----------

/** A text item as pdf.js gives it (getTextContent). */
export interface PdfTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  fontName?: string;
}

/**
 * A ligature pdf.js could not name: some fonts set "ff", "fi" or "fl" as one letter, and without a name
 * for it the text has a gap ("ießt" for "fließt", "Ho nung" for "Hoffnung"). Which letters it stands for
 * comes from its width (an "ff" is wider than "fi" and "fl", which are equally wide) and from the letters
 * after it: "fl" is always followed by a vowel, "fi" mostly by a consonant (and in "fiel", "Fieber").
 */
function ligature(width: number, size: number, next: string): string {
  const ratio = width / size;
  const n = next.replace(/^[\s\-–]+/, '');
  const vowel = /^[aeiouäöüy]/i.test(n);
  if (ratio > 0.8) return vowel ? 'ffl' : 'ffi';
  if (ratio > 0.63) return 'ff';
  if (/^e[lb]/i.test(n)) return 'fi';
  return vowel ? 'fl' : 'fi';
}

/**
 * The text items of a PDF page as pieces (pdf.js measures from the bottom; rotated text is left out).
 * `styles` (pdf.js) tells serif and fixed-width type apart, for where the letters of a piece stand.
 */
export function piecesFromPdf(items: PdfTextItem[], pageHeight: number, styles: Record<string, { fontFamily?: string }> = {}): PagePiece[] {
  const out: PagePiece[] = [];
  items.forEach((it, i) => {
    let str = it.str;
    if (!str || !str.trim()) return;
    const [a, b, c, d, e, f] = it.transform;
    if (Math.abs(b) > 0.01 || Math.abs(c) > 0.01 || a <= 0) return;
    const size = Math.abs(d) || it.height;
    if (!(size > 0)) return;
    if (str.includes('\u0000')) {
      const next = items.slice(i + 1).find((x) => x.str.trim() && Math.abs(x.transform[5] - f) < size * 0.3)?.str ?? '';
      const parts = str.split('\u0000');
      // A gap on its own: its width is the ligature's; inside other letters only the letters after it tell.
      const width = str === '\u0000' ? it.width : size * 0.59;
      str = parts.map((p, k) => (k ? ligature(width, size, p || next) + p : p)).join('');
    }
    const base = pageHeight - f;
    const family = (it.fontName && styles[it.fontName]?.fontFamily) || '';
    const font = family === 'serif' ? 'serif' : family === 'monospace' ? 'mono' : undefined;
    out.push({
      text: str,
      x0: e,
      x1: e + it.width,
      y0: base - size * 0.75,
      y1: base + size * 0.2,
      ...(font ? { font } : {}),
    });
  });
  return out;
}

/** A recognised word as Tesseract gives it, with its characters. */
export interface OcrWord {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  symbols?: Array<{ text: string; bbox: { x0: number; x1: number } }>;
}

/** Recognised words as pieces, each character at the place it was found. */
export function piecesFromOcr(words: OcrWord[]): PagePiece[] {
  const out: PagePiece[] = [];
  for (const w of words) {
    const text = w.text.trim();
    if (!text) continue;
    const sym = w.symbols ?? [];
    const xs = sym.map((s) => s.bbox.x0);
    const fits = sym.length > 0 && sym.map((s) => s.text).join('') === text;
    out.push({
      text,
      x0: w.bbox.x0,
      x1: w.bbox.x1,
      y0: w.bbox.y0,
      y1: w.bbox.y1,
      xs: fits ? xs : undefined,
      conf: w.confidence,
    });
  }
  return out;
}
