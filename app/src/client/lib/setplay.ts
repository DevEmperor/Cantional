// Playing a set: which of its entries come one after another on the screen. Songs always; text pages too,
// unless this device skips them (Settings, "Text pages while playing"). The number in a play link
// (/set/…/play/2) counts these entries, so every place that builds such a link uses this list.
import type { SetData, SetItem } from '@cantional/sync';
import { settings } from './settings.svelte.ts';

export function playItems(set: SetData | null | undefined): SetItem[] {
  return set?.items.filter((i) => (i.type === 'song' && !!i.songId) || (i.type === 'text' && settings.textPages !== 'skip')) ?? [];
}

/** Position of the entry `id` when the set is played, or -1 when it is not played (a heading, a note). */
export function playIndexOf(set: SetData | null | undefined, id: string): number {
  return playItems(set).findIndex((i) => i.id === id);
}
