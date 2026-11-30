import { t } from './i18n.svelte.ts';
import { LOCAL_ROOM, store } from './store.svelte.ts';

/** Name of a library as people know it: "Persönlich", "Dieses Gerät" or the team name. */
export function roomLabel(id: string): string {
  const r = store.room(id);
  if (!r) return '';
  if (id === LOCAL_ROOM) return t('library.device');
  return r.personal ? t('library.personal') : r.name;
}
