import { t, tn } from './i18n.svelte.ts';
import { LOCAL_ROOM, store } from './store.svelte.ts';

export type SyncKind = 'local' | 'busy' | 'offline' | 'ok';

/** What the sync badge shows. It reads the store, so call it inside a `$derived`. */
export function syncState(): { kind: SyncKind; text: string } {
  store.version;
  if (!store.user) return { kind: 'local', text: t('sync.local') };
  const rooms = store.rooms.filter((r) => r.id !== LOCAL_ROOM);
  const pending = store.pendingCount();
  const offline = { kind: 'offline' as const, text: pending ? tn('sync.offlinePending', pending) : t('sync.offline') };
  // The browser notices first that the network is gone; a socket can look open for a while after that.
  if (!store.online) return offline;
  if (rooms.some((r) => r.status === 'connecting' || r.status === 'syncing')) return { kind: 'busy', text: t('sync.syncing') };
  if (rooms.some((r) => r.status === 'offline')) return offline;
  if (pending) return { kind: 'busy', text: t('sync.sending') };
  return { kind: 'ok', text: t('sync.synced') };
}
