<script lang="ts">
  import type { SetData, SongData } from '@cantional/sync';
  import { formatDate, t, tn } from '../lib/i18n.svelte.ts';
  import { isHidden } from '../lib/archive.ts';
  import InstallHint from '../components/InstallHint.svelte';
  import SyncBadge from '../components/SyncBadge.svelte';
  import { canInstall, install } from '../lib/install.svelte.ts';
  import { helpUrl } from '../lib/help.ts';
  import { IconHelp, IconPlay, IconPlus, IconUpload } from '../lib/icons.ts';
  import { navigate } from '../lib/router.svelte.ts';
  import { createSet, createSong, newSongText } from '../lib/songs.ts';
  import { LOCAL_ROOM, store } from '../lib/store.svelte.ts';
  import { syncState } from '../lib/syncState.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import { todayIso } from '../lib/util.ts';

  const today = todayIso();

  type SetRef = { room: string; id: string; data: SetData; roomName: string };

  const upcoming = $derived.by(() => {
    store.version;
    const out: SetRef[] = [];
    for (const r of store.rooms) {
      for (const e of store.list<SetData>(r.id, 'set')) {
        if (e.data && e.data.date && e.data.date >= today && !isHidden(r.id, e.id)) out.push({ room: r.id, id: e.id, data: e.data, roomName: roomName(r.id) });
      }
    }
    return out.sort((a, b) => (a.data.date ?? '').localeCompare(b.data.date ?? '') || (a.data.time ?? '').localeCompare(b.data.time ?? ''));
  });
  const next = $derived(upcoming[0]);
  const later = $derived(upcoming.slice(1, 5));

  const nextSongs = $derived.by(() => {
    store.version;
    if (!next) return [];
    return next.data.items
      .filter((i) => i.type === 'song' && i.songId)
      .map((i) => {
        const s = store.findSong(i.songId!, i.roomId);
        return { title: s?.meta?.title ?? t('sets.missingSong'), version: s?.meta?.version, key: i.key || s?.meta?.key };
      });
  });

  const recent = $derived.by(() => {
    store.version;
    const out: Array<{ room: string; id: string; title: string; version?: string; key?: string; artist: string; at: number }> = [];
    for (const r of store.rooms) {
      for (const e of store.list<SongData>(r.id, 'song'))
        out.push({ room: r.id, id: e.id, title: e.meta?.title || t('song.untitled'), version: e.meta?.version, key: e.meta?.key, artist: e.meta?.artist || e.meta?.firstLine || '', at: e.at });
    }
    return out.sort((a, b) => b.at - a.at).slice(0, 6);
  });

  const counts = $derived.by(() => {
    store.version;
    return store.offlineCounts();
  });
  const hasTeam = $derived(store.rooms.some((r) => !r.personal));
  const localCount = $derived.by(() => {
    store.version;
    return store.user ? store.list(LOCAL_ROOM, 'song').length + store.list(LOCAL_ROOM, 'set').length : 0;
  });
  const newUser = $derived(counts.songs === 0);
  const sync = $derived.by(() => syncState());

  // One hint at a time, the most pressing first; the others wait their turn.
  const notice = $derived.by(() => {
    if (localCount > 0) return 'local';
    if (!store.user && !newUser) return 'account';
    if (canInstall() && !install.dismissed) return 'install';
    if (store.persisted === false && counts.songs > 0) return 'persist';
    if (store.user && !hasTeam && !newUser) return 'team';
    return '';
  });

  function roomName(id: string): string {
    const r = store.room(id);
    if (!r) return '';
    if (id === LOCAL_ROOM) return t('library.device');
    return r.personal ? t('library.personal') : r.name;
  }

  function writableRoom(kind: 'song' | 'set'): string {
    return store.canWrite(store.activeRoom, kind) ? store.activeRoom : store.prefRoom;
  }

  function newSong() {
    const room = writableRoom('song');
    navigate(`/song/${room}/${createSong(room, newSongText(), undefined, true)}/edit`);
  }

  function newSet() {
    const room = writableRoom('set');
    navigate(`/set/${room}/${createSet(room, t('sets.newTitle'), today)}`);
  }

  async function moveLocal() {
    toast(tn('home.moved', await store.moveLocalToAccount()), 'success');
  }

  const greeting = $derived.by(() => {
    const h = new Date().getHours();
    const part = h < 11 ? 'morning' : h < 17 ? 'day' : 'evening';
    return store.user ? t('home.greet.' + part, { name: store.user.name.split(' ')[0] }) : t('home.welcome');
  });
</script>

<div class="page">
  <header class="intro">
    <div class="intro-top">
      <h1>{greeting}</h1>
      <!-- Phones have no sidebar, so the sync state shows here: the icon alone, so the greeting keeps its line. -->
      {#if store.user}<span class="phone-sync"><SyncBadge compact /></span>{/if}
    </div>
    {#if store.user && sync.kind === 'offline'}<p class="phone-offline small">{sync.text}</p>{/if}
    {#if newUser}
      <p class="lead">{t('home.tagline')}</p>
      {#if !store.user}<p class="muted">{t('home.guest')} <a class="link" href="/login">{t('auth.login')}</a></p>{/if}
    {:else}
      <p class="muted">{t('home.offline', { songs: tn('count.songs', counts.songs), sets: tn('count.sets', counts.sets) })}</p>
    {/if}
  </header>

  {#if notice === 'local'}
    <div class="notice">
      <span class="grow">{tn('home.localItems', localCount)}</span>
      <button class="btn small" onclick={moveLocal}>{t('home.moveLocal')}</button>
    </div>
  {:else if notice === 'account'}
    <div class="notice">
      <span class="grow">{t('home.noAccount')}</span>
      <div class="row">
        <a class="btn small" href="/login">{t('auth.login')}</a>
        <a class="btn small" href="/register">{t('auth.register')}</a>
      </div>
    </div>
  {:else if notice === 'install'}
    <!-- Installed, the app is kept for good as well, so this comes before the storage hint. -->
    <InstallHint dismissible />
  {:else if notice === 'persist'}
    <div class="notice warn">
      <span class="grow">{t('home.persist')}</span>
      <button class="btn small" onclick={() => store.ensurePersistentStorage()}>{t('home.persistButton')}</button>
    </div>
  {/if}

  {#if newUser}
    <section class="start">
      <h2>{t('home.startTitle')}</h2>
      <ol class="steps">
        <li>
          <div class="what">
            <strong>{t('home.step1')}</strong>
            <p class="muted small">{t('home.step1Text')}</p>
          </div>
          <a class="btn primary" href="/library?import=1"><IconUpload size={18} />{t('library.import')}</a>
        </li>
        <li>
          <div class="what">
            <strong>{t('home.step2')}</strong>
            <p class="muted small">{t('home.step2Text')}</p>
          </div>
          <button class="btn" onclick={newSet}><IconPlus size={18} />{t('sets.new')}</button>
        </li>
        <li>
          <div class="what">
            <strong>{t('home.step3')}</strong>
            <p class="muted small">{t('home.step3Text')}</p>
          </div>
          <a class="btn" href={store.user ? '/team' : '/register'}>{store.user ? t('team.create') : t('auth.register')}</a>
        </li>
      </ol>
      <a class="guide" href={helpUrl('gettingStarted')} target="_blank" rel="noopener"><IconHelp size={18} />{t('help.gettingStarted')}</a>
    </section>
  {:else}
    <section class="next" aria-labelledby="next-h">
      <div class="next-head">
        <h2 id="next-h">{t('home.next')}</h2>
        <button class="btn small" onclick={newSet}><IconPlus size={16} />{t('sets.new')}</button>
      </div>
      {#if next}
        <a class="service" href={`/set/${next.room}/${next.id}`}>
          <div class="when">
            <span class="day">{formatDate(next.data.date, { day: 'numeric' })}</span>
            <span class="mon">{formatDate(next.data.date, { month: 'short' })}</span>
          </div>
          <div class="grow">
            <span class="service-title">{next.data.title}</span>
            <span class="muted small">
              {formatDate(next.data.date, { weekday: 'long' })}{next.data.time ? `, ${next.data.time}` : ''}{next.data.place ? `, ${next.data.place}` : ''}
            </span>
            {#if !next.room.startsWith('u_') && next.room !== LOCAL_ROOM}<span class="tag">{next.roomName}</span>{/if}
          </div>
        </a>
        {#if nextSongs.length}
          <ol class="setlist">
            {#each nextSongs as s, i}
              <li><span class="pos">{i + 1}</span><span class="grow song-title">{s.title}{#if s.version}<span class="song-version">{s.version}</span>{/if}</span>{#if s.key}<span class="key">{s.key}</span>{/if}</li>
            {/each}
          </ol>
          <a class="btn primary play" href={`/set/${next.room}/${next.id}/play/0`}><IconPlay size={18} />{t('sets.play')}</a>
        {:else}
          <p class="muted small">{t('home.nextEmpty')}</p>
        {/if}
      {:else}
        <p class="muted">{t('home.noUpcoming')}</p>
      {/if}
      {#if later.length}
        <h3 class="later-h">{t('home.later')}</h3>
        <ul class="list later">
          {#each later as s (s.room + s.id)}
            <li>
              <a class="list-row" href={`/set/${s.room}/${s.id}`}>
                <span class="grow"><span class="title song-title">{s.data.title}</span><span class="sub">{formatDate(s.data.date)}</span></span>
                <span class="muted small">{tn('sets.songs', s.data.items.filter((i) => i.type === 'song').length)}</span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <section class="section">
      <div class="next-head">
        <h2>{t('home.recent')}</h2>
        <div class="row">
          <a class="btn small" href="/library?import=1"><IconUpload size={16} />{t('library.import')}</a>
          <button class="btn small" onclick={newSong}><IconPlus size={16} />{t('library.newSong')}</button>
        </div>
      </div>
      <ul class="list divided">
        {#each recent as s (s.room + s.id)}
          <li>
            <a class="list-row" href={`/song/${s.room}/${s.id}`}>
              <span class="grow"><span class="title song-title">{s.title}</span><span class="sub">{#if s.version}<span class="song-version lead">{s.version}</span>{/if}{s.artist}</span></span>
              {#if s.key}<span class="key">{s.key}</span>{/if}
            </a>
          </li>
        {/each}
      </ul>
    </section>

    {#if notice === 'team'}
      <div class="notice section">
        <span class="grow">{t('home.teamHint')}</span>
        <a class="btn small" href="/team">{t('team.create')}</a>
      </div>
    {/if}
  {/if}
</div>

<style>
  .intro {
    margin-bottom: var(--s5);
  }
  .intro-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s3);
    /* The line height puts the capitals a little below the box; pull them up to the page margin. */
    margin: -3px 0 var(--s1);
  }
  .phone-sync {
    flex: none;
    display: flex;
  }
  /* Offline with changes waiting: said in words too, the icon alone would be easy to miss. */
  .phone-offline {
    color: var(--warn);
    font-weight: 700;
  }
  @media (min-width: 720px) {
    .phone-sync,
    .phone-offline {
      display: none;
    }
  }
  @media (max-width: 400px) {
    h1 {
      font-size: 1.5rem;
    }
  }
  .intro p {
    margin: 0;
  }
  .intro .lead {
    color: var(--text);
    font-size: 1.05rem;
  }
  .intro .lead + p {
    margin-top: var(--s2);
  }
  .start h2 {
    margin-bottom: var(--s2);
  }
  /* The first steps as a plain numbered list: one line between the entries, the action beside each. */
  .steps {
    list-style: none;
    margin: 0;
    padding: 0;
    counter-reset: step;
    border-bottom: 1px solid var(--border);
  }
  .steps li {
    counter-increment: step;
    display: grid;
    grid-template-columns: 1.75rem minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--s2) var(--s3);
    padding: var(--s4) 0;
    border-top: 1px solid var(--border);
  }
  .steps li::before {
    content: counter(step) '.';
    align-self: start;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.1rem;
    line-height: 1.5rem;
    color: var(--muted);
  }
  .steps p {
    margin: 2px 0 0;
  }
  @media (max-width: 560px) {
    .steps li {
      grid-template-columns: 1.75rem minmax(0, 1fr);
    }
    .steps .btn {
      grid-column: 2;
      justify-self: start;
    }
  }
  .guide {
    display: inline-flex;
    align-items: center;
    gap: var(--s2);
    min-height: var(--tap);
    margin-top: var(--s2);
    font-weight: 600;
  }
  .next {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    padding: var(--s5);
  }
  @media (max-width: 520px) {
    .next {
      padding: var(--s4);
    }
  }
  .next-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s3);
    flex-wrap: wrap;
    margin-bottom: var(--s4);
  }
  .service {
    display: flex;
    gap: var(--s4);
    align-items: center;
    text-decoration: none;
    margin-bottom: var(--s4);
  }
  .service .grow {
    display: grid;
    gap: 2px;
    justify-items: start;
  }
  .when {
    display: grid;
    place-items: center;
    /* Day and month as one block in the middle, not spread over the tile. */
    align-content: center;
    gap: 3px;
    width: 64px;
    height: 64px;
    border-radius: var(--r);
    background: var(--accent-fill);
    color: var(--accent-ink);
    line-height: 1;
    flex: none;
  }
  .day {
    font-size: 1.6rem;
    font-weight: 700;
  }
  .mon {
    font-size: 0.8rem;
    font-weight: 700;
  }
  .service-title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.35rem;
    line-height: 1.2;
  }
  .setlist {
    list-style: none;
    margin: 0 0 var(--s4);
    padding: 0;
    border-top: 1px solid var(--border);
  }
  .setlist li {
    display: flex;
    align-items: center;
    gap: var(--s3);
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .pos {
    width: 1.6em;
    color: var(--muted);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .play {
    margin-bottom: var(--s2);
  }
  /* The sets after the next one, under their own small heading. */
  .later-h {
    margin-top: var(--s5);
    padding-top: var(--s4);
    border-top: 1px solid var(--border);
    font-size: 0.88rem;
    color: var(--muted);
  }
  .later {
    margin: var(--s1) calc(-1 * var(--s3)) 0;
  }
  .song-title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
  }
</style>
