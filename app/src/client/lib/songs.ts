import { foldText, importText, renameFormatMarker, toChordPro, type Flow, type ImportResult, type Song } from '@cantional/canti';
import { TEXTS_DE, TEXTS_EN, shortLabel } from '@cantional/render';
import type { SetData, SongData } from '@cantional/sync';
import { i18n } from './i18n.svelte.ts';
import { roomLabel } from './rooms.ts';
import { ALL_ROOMS, store, type LocalEntity, type SongMeta } from './store.svelte.ts';
import { downloadFile, fileSafe, uid } from './util.ts';

export function renderTexts() {
  return i18n.locale === 'de' ? TEXTS_DE : TEXTS_EN;
}

// ---------- Lists of songs (the song list, choosing a song for a set) ----------

/**
 * The songs of a library, or of every library at once (`ALL_ROOMS`): then a song that lives in several
 * of them stands there once, with its copy in `prefer` if that library has it.
 */
export function songsIn(room: string, opts: { deleted?: boolean; prefer?: string } = {}): LocalEntity<SongData>[] {
  if (room !== ALL_ROOMS) return store.list<SongData>(room, 'song', opts);
  const rooms = store.rooms.map((r) => r.id);
  if (opts.prefer) rooms.sort((a, b) => Number(b === opts.prefer) - Number(a === opts.prefer));
  const byId = new Map<string, LocalEntity<SongData>>();
  for (const r of rooms) for (const e of store.list<SongData>(r, 'song', opts)) if (!byId.has(e.id)) byId.set(e.id, e);
  return [...byId.values()];
}

/** For a list of every library: the names of the libraries each song is in. */
export function libraryNames(opts: { deleted?: boolean } = {}): Map<string, string> {
  const names = new Map<string, string>();
  for (const r of store.rooms)
    for (const e of store.list<SongData>(r.id, 'song', opts)) {
      const before = names.get(e.id);
      names.set(e.id, before ? `${before}, ${roomLabel(r.id)}` : roomLabel(r.id));
    }
  return names;
}

/** Title, first line, full text, or initials ("ggwld" finds "Großer Gott, wir loben dich"); `q` is folded. */
export function songMatches(e: LocalEntity<SongData>, q: string): boolean {
  const m = e.meta;
  if (!m) return false;
  if (foldText(m.title).includes(q) || m.search.includes(q)) return true;
  if (!q.includes(' ') && q.length >= 3) {
    const initials = foldText(m.title)
      .split(' ')
      .map((w) => w[0])
      .join('');
    return initials.startsWith(q);
  }
  return false;
}

/** By title. Versions of a song share it: they stand together, the one without a name first. */
export function byTitle(a: LocalEntity<SongData>, b: LocalEntity<SongData>): number {
  return (
    (a.meta?.title ?? '').localeCompare(b.meta?.title ?? '', undefined, { sensitivity: 'base' }) ||
    (a.meta?.version ?? '').localeCompare(b.meta?.version ?? '', undefined, { sensitivity: 'base' })
  );
}

/**
 * A song goes into a set of library `setRoom`. A team set gets the song itself (same id, so it stays the
 * same song): otherwise the team could not open one from the personal library or from another team.
 * Returns the library the set's entry takes the song from, and whether the song is new there.
 */
export function shareForSet(setRoom: string, e: LocalEntity<SongData>): { roomId: string; added: boolean } {
  const r = store.room(setRoom);
  if (!e.data || setRoom === e.room || !r || r.personal || !store.canWrite(setRoom, 'song')) return { roomId: e.room, added: false };
  const added = !store.hasSong(setRoom, e.id);
  if (added) store.put<SongData>(setRoom, 'song', e.id, { ...e.data });
  return { roomId: setRoom, added };
}

/**
 * Songs written before the format was renamed begin with `{cantio: 1}`: the first time one is opened by
 * someone who may change it, the marker becomes `{canti: 1}`, shared like any other change.
 */
export function renameOldMarker(room: string, id: string) {
  const e = store.get<SongData>(room, 'song', id);
  if (!e?.data || e.deleted || !store.canWrite(room, 'song')) return;
  const text = renameFormatMarker(e.data.text);
  if (text !== e.data.text) store.put<SongData>(room, 'song', id, { ...e.data, text });
}

/** A song order with the short names the song map shows ("I S1 S2 S1" in German), not the source ids. */
export function flowText(song: Song, flow: Flow): string {
  return flow.items
    .map((it) => {
      const sec = song.sections.find((s) => s.id === it.id && !s.lang);
      const name = (sec && shortLabel(sec, renderTexts())) || it.token;
      return it.repeat > 1 ? `${name}*${it.repeat}` : name;
    })
    .join(' ');
}

/**
 * A new song: a small song that works as it is, with remark lines (#) that explain each part where it
 * stands. Remarks never show in the chart; the writer deletes them when they are no longer needed.
 */
export function newSongText(): string {
  return i18n.locale === 'de' ? NEW_SONG_DE : NEW_SONG_EN;
}

const NEW_SONG_DE = `# Willkommen! Zeilen mit # sind Hinweise nur für dich: Sie erscheinen nicht im Liedblatt.
# Lösch sie, sobald du sie nicht mehr brauchst. Mehr steht in der Format-Hilfe oben.

# Angaben zum Lied. Die Tonart braucht Cantional zum Transponieren.
{title: Neues Lied}
{key: G}
{tempo: 72}
{time: 4/4}
# Bei Bedarf: {artist: …}, {ccli: …} und für eine eigene Fassung {version: Akustisch}.

# Ein Abschnitt beginnt mit {start_of_…} und endet mit {end_of_…}.
# Schreib nur den Anfang und drück Enter: Das Ende ergänzt Cantional. Oder nimm oben „Abschnitt einfügen“.
{start_of_intro}
# Nur Akkorde. Die Zahl nach dem Doppelpunkt sind Schläge: [G:4] wird zu G • • •
[G:4] [C:4] [D:4] [G:4]
{end_of_intro}

{start_of_verse: Strophe 1}
# Der Akkord steht in eckigen Klammern direkt vor der Silbe, auf der er gespielt wird.
# Die Akkorde der Tonart kannst du auch oben in der Leiste antippen.
[G]Hier steht die [C]erste Zeile [G]deines Liedes,
und hier die [D]zweite. Zeilen ganz ohne Akkord gehen auch.
{end_of_verse}

{start_of_chorus: Refrain}
# Ist ein Akkord länger als seine Silbe, trenn das Wort mit „ - “. Bei „Nur Text“ steht es wieder ganz da.
[C]Hier singt die [G]ganze Ge - [D]mein - [G]de
{end_of_chorus}

{start_of_verse: Strophe 2}
# {comment: …} ist ein Hinweis für alle, {cue-drums: …} einer nur für das Schlagzeug.
{comment: Leise beginnen}
{cue-drums: nur Becken}
[G]Die zweite Strophe [D]kommt [G]hierhin.
{end_of_verse}

# Der Ablauf, in dem ihr spielt: I = Intro, S1 = Strophe 1, R = Refrain.
{flow: I S1 R S2 R}
`;

const NEW_SONG_EN = `# Welcome! Lines starting with # are notes just for you: they never show in the chart.
# Delete them once you no longer need them. There is more in the format help at the top.

# Details of the song. Cantional needs the key to transpose.
{title: New song}
{key: G}
{tempo: 72}
{time: 4/4}
# If you need them: {artist: …}, {ccli: …}, and for a version of your own {version: Acoustic}.

# A section starts with {start_of_…} and ends with {end_of_…}.
# Write just the start and press Enter: Cantional adds the end. Or use “Insert section” at the top.
{start_of_intro}
# Chords only. The number after the colon is beats: [G:4] becomes G • • •
[G:4] [C:4] [D:4] [G:4]
{end_of_intro}

{start_of_verse: Verse 1}
# The chord goes in square brackets right before the syllable it is played on.
# You can also tap the chords of the key in the bar at the top.
[G]Here is the [C]first line [G]of your song,
and here the [D]second. Lines without any chord work too.
{end_of_verse}

{start_of_chorus: Chorus}
# When a chord lasts longer than its syllable, split the word with " - ". "Lyrics only" joins it again.
[C]Here the whole [G]con - gre - [D]ga - [G]tion sings
{end_of_chorus}

{start_of_verse: Verse 2}
# {comment: …} is a direction for everyone, {cue-drums: …} one for the drums only.
{comment: Start quietly}
{cue-drums: cymbals only}
[G]The second verse [D]goes [G]here.
{end_of_verse}

# The order you play in: I = intro, V1 = verse 1, C = chorus.
{flow: I V1 C V2 C}
`;

/** Create a song and return its id. */
/** `draft`: a new song opened in the editor reaches the others only when the editor is done. */
export function createSong(room: string, text: string, origin?: SongData['origin'], draft = false): string {
  const id = uid();
  store.put<SongData>(room, 'song', id, origin ? { text, origin } : { text }, { hold: draft });
  return id;
}

export function createSet(room: string, title: string, date?: string): string {
  const id = uid();
  store.put<SetData>(room, 'set', id, { title, date, items: [] });
  return id;
}

// ---------- Import ----------

export interface ImportItem {
  file: string;
  original: string;
  result: ImportResult;
  title: string;
  duplicate?: LocalEntity<SongData>;
  include: boolean;
  /** Read from a PDF's text, from a scanned PDF or from a photo (see lib/pdfimport.ts). */
  kind?: 'pdf' | 'scan' | 'photo';
  /** Text recognition: words it was unsure about. */
  unsure?: number;
}

// .cantio: files exported before the format was renamed to Canti.
const TEXT_EXT = /\.(cho|chordpro|chopro|crd|pro|txt|canti|cantio|onsong|chord)$/i;

async function decode(buf: Uint8Array): Promise<string> {
  let text = new TextDecoder('utf-8').decode(buf);
  // Old files are often Windows-1252; fall back when UTF-8 decoding produced replacement characters.
  if (text.includes('�')) {
    try {
      text = new TextDecoder('windows-1252').decode(buf);
    } catch {
      // keep UTF-8 result
    }
  }
  return text.replace(/^﻿/, '');
}

export async function readFiles(files: Iterable<File>): Promise<Array<{ name: string; text: string }>> {
  const out: Array<{ name: string; text: string }> = [];
  for (const f of files) {
    const buf = new Uint8Array(await f.arrayBuffer());
    if (/\.zip$/i.test(f.name)) {
      const { unzipSync } = await import('fflate');
      const entries = unzipSync(buf, { filter: (e) => TEXT_EXT.test(e.name) && !e.name.startsWith('__MACOSX') });
      for (const [name, data] of Object.entries(entries)) out.push({ name: name.split('/').pop() ?? name, text: await decode(data) });
    } else if (TEXT_EXT.test(f.name) || f.type.startsWith('text/') || !f.name.includes('.')) {
      out.push({ name: f.name, text: await decode(buf) });
    }
  }
  return out;
}

export function analyzeImport(name: string, text: string, room: string): ImportItem {
  const result = importText(text);
  const info = result.song;
  const title = info.meta.find((m) => m.name === 'title')?.value || name.replace(/\.[^.]+$/, '');
  const ccli = info.meta.find((m) => m.name === 'ccli')?.value;
  const version = info.meta.find((m) => m.name === 'version' && !m.selector)?.value ?? '';
  const songs = store.list<SongData>(room, 'song');
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  // Another version of a song ({version: …}) is not the same song, even with the same title or CCLI number.
  const duplicate = songs.find(
    (s) => norm(s.meta?.version ?? '') === norm(version) && ((ccli && s.meta?.ccli === ccli) || (s.meta?.title && norm(s.meta.title) === norm(title))),
  );
  let finalText = result.text;
  if (!info.meta.some((m) => m.name === 'title')) finalText = finalText.replace('{canti: 1}\n', `{canti: 1}\n{title: ${title}}\n`);
  return { file: name, original: text, result: { ...result, text: finalText }, title, duplicate, include: !duplicate };
}

export function commitImport(room: string, items: ImportItem[]): string[] {
  const ids: string[] = [];
  for (const it of items) {
    if (!it.include) continue;
    ids.push(
      createSong(room, it.result.text, {
        text: it.original.slice(0, 60000),
        source: it.result.dialect,
        file: it.file,
        at: Date.now(),
      }),
    );
  }
  return ids;
}

// ---------- Export (printing: lib/print.ts) ----------

export function exportSong(meta: SongMeta | undefined, text: string, format: 'canti' | 'chordpro') {
  const name = fileSafe(meta?.title ?? 'song');
  if (format === 'chordpro') downloadFile(`${name}.cho`, toChordPro(text));
  else downloadFile(`${name}.canti`, renameFormatMarker(text));
}
