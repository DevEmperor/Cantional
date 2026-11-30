import type { SetData } from '@cantional/sync';
import { store, type LocalEntity } from './store.svelte.ts';
import { todayIso } from './util.ts';

// Sets someone hid for themselves ("Hide for me"): a list of "<room>|<set id>" in their personal library,
// so it follows them to all their devices and changes nothing for the team. Past sets go to the archive
// by their date anyway, so only upcoming ones need to be listed.
const ID = 'set-archive';

interface ArchiveData {
  sets: string[];
}

const key = (room: string, id: string) => `${room}|${id}`;

function hiddenKeys(): string[] {
  store.version;
  return store.get<ArchiveData>(store.prefRoom, 'pref', ID)?.data?.sets ?? [];
}

export function isHidden(room: string, id: string): boolean {
  return hiddenKeys().includes(key(room, id));
}

/** Past (by date) or hidden by this person: shown in the archive, not among the upcoming sets. */
export function isArchived(s: LocalEntity<SetData>, today = todayIso()): boolean {
  return (!!s.data?.date && s.data.date < today) || isHidden(s.room, s.id);
}

export function isPast(s: LocalEntity<SetData>, today = todayIso()): boolean {
  return !!s.data?.date && s.data.date < today;
}

export function setHidden(room: string, id: string, hidden: boolean) {
  const today = todayIso();
  // Keep only sets that still exist and are not over: those are archived by their date.
  const keep = hiddenKeys().filter((k) => {
    const [r, i] = k.split('|');
    const s = store.get<SetData>(r, 'set', i);
    return s?.data && !s.deleted && !(s.data.date && s.data.date < today);
  });
  const k = key(room, id);
  const next = hidden ? [...new Set([...keep, k])] : keep.filter((x) => x !== k);
  store.put<ArchiveData>(store.prefRoom, 'pref', ID, { sets: next });
}
