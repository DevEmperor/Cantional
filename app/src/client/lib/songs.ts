import { importText, parse, toChordPro, type Flow, type ImportResult, type Song } from '@cantional/cantio';
import { BASE_CSS, TEXTS_DE, TEXTS_EN, profileCss, renderSong, shortLabel, type RenderOptions } from '@cantional/render';
import type { Annotation, SetData, SongData } from '@cantional/sync';
import { paintAnnotations } from './annotations.svelte.ts';
import { i18n } from './i18n.svelte.ts';
import { paperProfile } from './profiles.ts';
import { store, type LocalEntity, type SongMeta } from './store.svelte.ts';
import { downloadFile, fileSafe, uid } from './util.ts';

export function renderTexts() {
  return i18n.locale === 'de' ? TEXTS_DE : TEXTS_EN;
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

export function newSongText(): string {
  const de = i18n.locale === 'de';
  return [
    `{title: ${de ? 'Neues Lied' : 'New song'}}`,
    '{key: G}',
    '{tempo: 72}',
    '{time: 4/4}',
    '',
    `{start_of_verse: ${de ? 'Strophe 1' : 'Verse 1'}}`,
    '[G]',
    '{end_of_verse}',
    '',
    `{start_of_chorus: ${de ? 'Refrain' : 'Chorus'}}`,
    '[C]',
    '{end_of_chorus}',
    '',
  ].join('\n');
}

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
}

const TEXT_EXT = /\.(cho|chordpro|chopro|crd|pro|txt|cantio|onsong|chord)$/i;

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
  const songs = store.list<SongData>(room, 'song');
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const duplicate = songs.find((s) => (ccli && s.meta?.ccli === ccli) || (s.meta?.title && norm(s.meta.title) === norm(title)));
  let finalText = result.text;
  if (!info.meta.some((m) => m.name === 'title')) finalText = finalText.replace('{cantio: 1}\n', `{cantio: 1}\n{title: ${title}}\n`);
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

// ---------- Export and print ----------

export function exportSong(meta: SongMeta | undefined, text: string, format: 'cantio' | 'chordpro') {
  const name = fileSafe(meta?.title ?? 'song');
  if (format === 'chordpro') downloadFile(`${name}.cho`, toChordPro(text));
  else downloadFile(`${name}.cantio`, text);
}

export function printSongs(items: Array<{ text: string; opts?: RenderOptions; annotations?: Annotation[] }>) {
  let root = document.getElementById('print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'print-root';
    document.body.appendChild(root);
  }
  const css = BASE_CSS + profileCss(paperProfile(), '.ct-print');
  root.innerHTML =
    `<style>${css}</style>` +
    items
      .map((it) => {
        const opts: RenderOptions = { texts: renderTexts(), map: false, ...it.opts, anchors: !!it.annotations?.length };
        return `<div class="print-song ct ct-print">${renderSong(parse(it.text), opts).html}</div>`;
      })
      .join('');
  // Annotations hang on their words, so they land in the right place on paper as well.
  const songs = root.querySelectorAll<HTMLElement>('.print-song');
  items.forEach((it, i) => {
    if (it.annotations?.length && songs[i]) paintAnnotations(songs[i], it.annotations);
  });
  setTimeout(() => {
    window.print();
    setTimeout(() => {
      if (root) root.innerHTML = '';
    }, 500);
  }, 50);
}
