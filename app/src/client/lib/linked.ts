import type { SetData } from '@cantional/sync';

/**
 * One song, many libraries: copies with the same id in the personal library and in teams
 * are the same song and are kept equal. "Duplicate" gives a new id, which stays apart.
 */

interface Version {
  at: number;
  pending: null | 'put' | 'delete' | 'restore';
}

/** The version every copy takes: a change made here first, then the newest on the server. */
export function newestCopy<T extends Version>(copies: T[]): T {
  return copies.reduce((a, b) => {
    const pa = a.pending === 'put';
    const pb = b.pending === 'put';
    if (pa !== pb) return pb ? b : a;
    return b.at > a.at ? b : a;
  });
}

/**
 * Songs of a team set that point to another library (for example the personal one, which
 * the team cannot open). Returns the set with those items moved to `room`, plus the songs
 * that need a linked copy there; null if nothing points elsewhere.
 */
export function relinkSet(set: SetData, room: string, exists: (roomId: string, songId: string) => boolean): { set: SetData; copy: Array<{ from: string; songId: string }> } | null {
  const copy: Array<{ from: string; songId: string }> = [];
  let changed = false;
  const items = set.items.map((it) => {
    if (it.type !== 'song' || !it.songId || !it.roomId || it.roomId === room) return it;
    if (!exists(it.roomId, it.songId)) return it;
    changed = true;
    if (!copy.some((c) => c.songId === it.songId)) copy.push({ from: it.roomId, songId: it.songId });
    return { ...it, roomId: room };
  });
  return changed ? { set: { ...set, items }, copy } : null;
}
