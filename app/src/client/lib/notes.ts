import type { RenderNote } from '@cantional/render';
import { layerId, type Annotation, type NoteData } from '@cantional/sync';
import { LOCAL_ROOM, store, type RoomState } from './store.svelte.ts';

/** Team library of a song in `room` (team notes live there); none for personal songs. */
export function teamRoomOf(room: string | undefined): RoomState | undefined {
  const r = room ? store.room(room) : undefined;
  return r && !r.personal && r.id !== LOCAL_ROOM ? r : undefined;
}

/** Annotations of a song: your own and those of its team. */
export function annotationLayers(songId: string, teamRoom?: string): { me: Annotation[]; team: Annotation[] } {
  const read = (room: string) => {
    const e = store.get<NoteData>(room, 'note', layerId(songId));
    return e && !e.deleted ? (e.data?.items ?? []) : [];
  };
  return { me: read(store.prefRoom), team: teamRoom ? read(teamRoom) : [] };
}

export type NoteEntry = { room: string; id: string; data: NoteData; scope: 'me' | 'team'; by: string | null; at: number };

/** Single text notes of 0.3 (your own and the team's); annotation layers are drawn separately. */
export function textNotes(songId: string, teamRoom?: string): NoteEntry[] {
  const out: NoteEntry[] = [];
  const add = (room: string, scope: 'me' | 'team') => {
    for (const e of store.list<NoteData>(room, 'note')) {
      if (e.data && e.data.songId === songId && !e.data.items) out.push({ room, id: e.id, data: e.data, scope, by: e.by?.name ?? null, at: e.at });
    }
  };
  add(store.prefRoom, 'me');
  if (teamRoom) add(teamRoom, 'team');
  return out.sort((a, b) => a.at - b.at);
}

export function renderNotesOf(notes: NoteEntry[]): RenderNote[] {
  return notes.map((n) => ({
    id: `${n.room}|${n.id}`,
    section: n.data.section,
    line: n.data.line,
    text: n.data.text ?? '',
    color: n.data.color,
    scope: n.scope,
    by: n.scope === 'team' ? (n.by ?? undefined) : undefined,
  }));
}
