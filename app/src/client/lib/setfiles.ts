// A whole set at once, not one song after another: for the print window (all its songs in the key and order
// of the set, with its running order), and as files to pass on – the lyrics of every song for whoever makes
// the slides, or the songs themselves as Canti or ChordPro files in one ZIP.
import { expandFlow, getFlow, parse, renameFormatMarker, songInfo, sungText, toChordPro, type Section } from '@cantional/canti';
import { sectionLabel, shortLabel } from '@cantional/render';
import type { SetData, SetItem } from '@cantional/sync';
import { formatDate, t } from './i18n.svelte.ts';
import { annotationLayers, renderNotesOf, teamRoomOf, textNotes } from './notes.ts';
import type { OverviewRow, PrintJob, PrintSong } from './print.ts';
import { settings } from './settings.svelte.ts';
import { renderTexts } from './songs.ts';
import { store } from './store.svelte.ts';
import { downloadFile, fileSafe } from './util.ts';

function songOf(it: SetItem) {
  return it.songId ? store.findSong(it.songId, it.roomId) : undefined;
}

/** Date, time and place of a set, written out ("Freitag, 11. Dezember 2026, 18:00, Missionsgemeinde"). */
export function setWhen(set: SetData): string {
  return [set.date && formatDate(set.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), set.time, set.place].filter(Boolean).join(', ');
}

/** Everything the print window needs for a set: its songs in the key and order of the set, and the set itself. */
export function setPrintJob(set: SetData): PrintJob {
  const songs: PrintSong[] = [];
  const rows: OverviewRow[] = [];
  let n = 0;
  for (const i of set.items) {
    if (i.type === 'heading') {
      if (i.title) rows.push({ kind: 'heading', text: i.title });
      continue;
    }
    if (i.type === 'note') {
      if (i.title) rows.push({ kind: 'note', text: i.title });
      continue;
    }
    if (i.type === 'text') {
      rows.push({ kind: 'text', title: i.title || t('text.untitled'), who: i.who, minutes: i.minutes, music: i.music });
      // A copy of the entry (plain values only), not the store's live object.
      songs.push({ text: '', page: { ...i } });
      continue;
    }
    const s = songOf(i);
    const original = s?.meta?.key;
    rows.push({ kind: 'song', n: ++n, title: s?.meta?.title ?? t('sets.missingSong'), version: s?.meta?.version, key: i.key || original, original, flow: i.flow, notes: i.notes });
    if (!s?.data) continue;
    const team = teamRoomOf(s.room)?.id;
    const layers = annotationLayers(s.id, team);
    songs.push({
      text: s.data.text,
      opts: { targetKey: i.key, flow: i.flow ?? null, notation: settings.notation, unicode: settings.unicode, notes: renderNotesOf(textNotes(s.id, team)) },
      annotations: [...layers.team, ...layers.me],
    });
  }
  return { songs, set: { title: set.title, when: setWhen(set), notes: set.notes, rows } };
}

/**
 * The lyrics of every song of the set, in its order, as plain text for whoever makes the slides: the words as
 * sung (syllables split for chords joined again, no chords, no room left for them), every part once under
 * its name, parts without words (intro, interlude) left out, and the order the set plays them in.
 */
export function setLyricsText(set: SetData): string {
  const texts = renderTexts();
  const out: string[] = [set.title];
  const when = setWhen(set);
  if (when) out.push(when);
  let n = 0;
  for (const it of set.items) {
    if (it.type !== 'song') continue;
    const s = songOf(it);
    if (!s?.data) continue;
    const song = parse(s.data.text);
    out.push('', '', `${++n}. ${songInfo(song).title || t('song.untitled')}`);
    // The order as the chart plays it in this set: a named order of the song or one written in the set,
    // else the song's own, else its parts as written with their repeats (a chorus sung again).
    const spec = it.flow ? (getFlow(song, it.flow) ?? it.flow) : (getFlow(song) ?? null);
    let steps = expandFlow(song, spec);
    if (!steps.length) steps = expandFlow(song, null);
    // Every part once, in the order it is first sung; parts the order leaves out, and parts without words
    // (an intro of chords), are not there.
    const parts = new Map<string, { sec: Section; lines: string[] }>();
    for (const { section: sec } of steps) {
      if (parts.has(sec.id)) continue;
      parts.set(sec.id, { sec, lines: sec.lines.flatMap((l) => (l.kind === 'lyrics' ? [sungText(l.segments)] : [])).filter(Boolean) });
    }
    const name = (sec: Section) => sectionLabel(sec, texts) || sec.id;
    // In the short names the app shows ("S1 R S2 R" in German), only parts that have words below.
    const sung = steps.filter((st) => parts.get(st.section.id)?.lines.length);
    if (sung.length > 1) out.push(t('export.order', { order: sung.map((st) => (shortLabel(st.section, texts) || name(st.section)) + (st.repeat > 1 ? `×${st.repeat}` : '')).join(' ') }));
    for (const { sec, lines } of parts.values()) if (lines.length) out.push('', name(sec), ...lines);
  }
  return out.join('\n') + '\n';
}

/** Saves the lyrics of the set as a text file. */
export function exportSetLyrics(set: SetData) {
  downloadFile(`${fileSafe(set.title)} – ${t('export.lyricsFile')}.txt`, setLyricsText(set));
}

/** Saves every song of the set, numbered in its order, as Canti or ChordPro files in one ZIP. */
export async function exportSetSongs(set: SetData, format: 'canti' | 'chordpro') {
  const { strToU8, zipSync } = await import('fflate');
  const files: Record<string, Uint8Array> = {};
  let n = 0;
  for (const it of set.items) {
    if (it.type !== 'song') continue;
    const s = songOf(it);
    if (!s?.data) continue;
    const name = `${String(++n).padStart(2, '0')} ${fileSafe(s.meta?.title ?? '')}.${format === 'canti' ? 'canti' : 'cho'}`;
    files[name] = strToU8(format === 'canti' ? renameFormatMarker(s.data.text) : toChordPro(s.data.text));
  }
  downloadFile(`${fileSafe(set.title)}.zip`, zipSync(files), 'application/zip');
}
