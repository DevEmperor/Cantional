<script lang="ts">
  import type { SetData, SongData } from '@cantional/sync';
  import { api } from '../lib/api.ts';
  import { formatDate, t, tn } from '../lib/i18n.svelte.ts';
  import { IconPlus, IconUpload } from '../lib/icons.ts';
  import { navigate } from '../lib/router.svelte.ts';
  import { createSet, createSong, newSongText } from '../lib/songs.ts';
  import { LOCAL_ROOM, store } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import { todayIso } from '../lib/util.ts';
  import SyncBadge from '../components/SyncBadge.svelte';

  const today = todayIso();

  const upcoming = $derived.by(() => {
    store.version;
    const out: Array<{ room: string; id: string; data: SetData; roomName: string }> = [];
    for (const r of store.rooms) {
      for (const e of store.list<SetData>(r.id, 'set')) {
        if (e.data && (!e.data.date || e.data.date >= today)) out.push({ room: r.id, id: e.id, data: e.data, roomName: roomName(r.id) });
      }
    }
    return out.sort((a, b) => (a.data.date ?? '9999').localeCompare(b.data.date ?? '9999')).slice(0, 6);
  });

  const recent = $derived.by(() => {
    store.version;
    const out: Array<{ room: string; id: string; title: string; key?: string; at: number }> = [];
    for (const r of store.rooms) {
      for (const e of store.list<SongData>(r.id, 'song')) out.push({ room: r.id, id: e.id, title: e.meta?.title || t('song.untitled'), key: e.meta?.key, at: e.at });
    }
    return out.sort((a, b) => b.at - a.at).slice(0, 8);
  });

  const localCount = $derived.by(() => {
    store.version;
    return store.user ? store.list(LOCAL_ROOM, 'song').length + store.list(LOCAL_ROOM, 'set').length : 0;
  });

  function roomName(id: string): string {
    const r = store.room(id);
    if (!r) return '';
    if (id === LOCAL_ROOM) return t('library.device');
    return r.personal ? t('library.personal') : r.name;
  }

  function writableRoom(): string {
    const r = store.room(store.activeRoom);
    return r && store.canWrite(r.id, 'song') ? r.id : store.prefRoom;
  }

  function newSong() {
    const room = writableRoom();
    const id = createSong(room, newSongText());
    navigate(`/song/${room}/${id}/edit`);
  }

  function newSet() {
    const room = store.room(store.activeRoom) && store.canWrite(store.activeRoom, 'set') ? store.activeRoom : store.prefRoom;
    const id = createSet(room, t('sets.newTitle'), today);
    navigate(`/set/${room}/${id}`);
  }

  async function resend() {
    try {
      await api('auth/resend-verification', { method: 'POST' });
      toast(t('home.verifySent'), 'success');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  }

  async function moveLocal() {
    const n = await store.moveLocalToAccount();
    toast(tn('home.moved', n), 'success');
  }
</script>

<div class="page">
  <header class="top">
    <div>
      <h1>{store.user ? t('home.hello', { name: store.user.name.split(' ')[0] }) : 'Cantional'}</h1>
      <p class="muted">{t('home.tagline')}</p>
    </div>
    <SyncBadge />
  </header>

  {#if !store.user}
    <div class="notice">
      <span class="grow">{t('home.noAccount')}</span>
      <a class="btn small" href="/login">{t('auth.login')}</a>
      <a class="btn small primary" href="/register">{t('auth.register')}</a>
    </div>
  {:else if !store.user.emailVerified}
    <div class="notice warn">
      <span class="grow">{t('home.verify', { email: store.user.email })}</span>
      <button class="btn small" onclick={resend}>{t('home.verifyResend')}</button>
    </div>
  {/if}
  {#if localCount > 0}
    <div class="notice">
      <span class="grow">{tn('home.localItems', localCount)}</span>
      <button class="btn small primary" onclick={moveLocal}>{t('home.moveLocal')}</button>
    </div>
  {/if}

  <div class="actions">
    <a class="btn" href="/library?import=1"><IconUpload size={18} />{t('library.import')}</a>
    <button class="btn" onclick={newSong}><IconPlus size={18} />{t('library.newSong')}</button>
    <button class="btn" onclick={newSet}><IconPlus size={18} />{t('sets.new')}</button>
  </div>

  <section>
    <h2>{t('home.upcoming')}</h2>
    {#if upcoming.length}
      <div class="grid">
        {#each upcoming as s (s.room + s.id)}
          <a class="card set" href={`/set/${s.room}/${s.id}`}>
            <span class="date">{s.data.date ? formatDate(s.data.date) : t('sets.noDate')}{s.data.time ? ` · ${s.data.time}` : ''}</span>
            <strong>{s.data.title}</strong>
            <span class="muted small">{tn('sets.songs', s.data.items.filter((i) => i.type === 'song').length)} · {s.roomName}</span>
          </a>
        {/each}
      </div>
    {:else}
      <p class="muted">{t('home.noUpcoming')}</p>
    {/if}
  </section>

  <section>
    <h2>{t('home.recent')}</h2>
    {#if recent.length}
      <ul class="list">
        {#each recent as s (s.room + s.id)}
          <li>
            <a class="list-row" href={`/song/${s.room}/${s.id}`}>
              <span class="grow"><span class="title">{s.title}</span></span>
              {#if s.key}<span class="badge">{s.key}</span>{/if}
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="empty">
        <p>{t('home.empty')}</p>
        <a class="btn primary" href="/library?import=1"><IconUpload size={18} />{t('library.import')}</a>
      </div>
    {/if}
  </section>
</div>

<style>
  .top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
    margin-bottom: 1rem;
  }
  .top p {
    margin: 0;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 0 0 1.6rem;
  }
  section {
    margin-bottom: 1.8rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 0.75rem;
  }
  .set {
    display: grid;
    gap: 0.2rem;
    text-decoration: none;
    transition: transform var(--fast);
  }
  .set:hover {
    transform: translateY(-1px);
  }
  .date {
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--accent);
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
</style>
