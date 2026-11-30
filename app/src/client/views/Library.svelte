<script lang="ts">
  import { foldText } from '@cantional/cantio';
  import type { SongData } from '@cantional/sync';
  import { t, tn } from '../lib/i18n.svelte.ts';
  import { IconPlus, IconRestore, IconSearch, IconTrash, IconUpload } from '../lib/icons.ts';
  import { navigate, route } from '../lib/router.svelte.ts';
  import { createSong, newSongText } from '../lib/songs.ts';
  import { roomLabel } from '../lib/rooms.ts';
  import { ALL_ROOMS, LOCAL_ROOM, store, type LocalEntity } from '../lib/store.svelte.ts';
  import ImportSheet from '../components/ImportSheet.svelte';
  import RoomChips from '../components/RoomChips.svelte';

  let query = $state('');
  let sort = $state<'title' | 'recent' | 'key'>('title');
  let showTrash = $state(false);
  let importOpen = $state(route.search.get('import') === '1');
  let dropped = $state<File[] | null>(null);
  let dragging = $state(false);

  const room = $derived(store.activeRoom);
  // "All": every library at once; new and imported songs then go into the personal library.
  const all = $derived(room === ALL_ROOMS);
  const target = $derived(all ? store.prefRoom : room);
  const canWrite = $derived(store.canWrite(target, 'song'));

  /** Title, first line, full text, or initials ("ggwld" finds "Großer Gott, wir loben dich"). */
  function matches(e: LocalEntity<SongData>, q: string): boolean {
    const m = e.meta;
    if (!m) return false;
    if (foldText(m.title).includes(q) || m.search.includes(q)) return true;
    if (!q.includes(' ') && q.length >= 3) {
      const initials = foldText(m.title)
        .split(' ')
        .map((w) => w[0])
        .join('');
      return initials.startsWith(q);
    }
    return false;
  }

  /** For "All": the libraries each song is in (one song can live in several, see linked.ts). */
  const libsOf = $derived.by(() => {
    store.version;
    const m = new Map<string, string[]>();
    if (!all) return m;
    for (const r of store.rooms) for (const e of store.list<SongData>(r.id, 'song', { deleted: showTrash })) m.set(e.id, [...(m.get(e.id) ?? []), roomLabel(r.id)]);
    return m;
  });

  const songs = $derived.by(() => {
    store.version;
    const q = foldText(query);
    let list = all
      ? [...new Map(store.rooms.flatMap((r) => store.list<SongData>(r.id, 'song', { deleted: showTrash })).map((e) => [e.id, e] as const).reverse()).values()]
      : store.list<SongData>(room, 'song', { deleted: showTrash });
    if (q) list = list.filter((e) => matches(e, q));
    const title = (e: LocalEntity) => e.meta?.title || '';
    if (sort === 'recent') list.sort((a, b) => b.at - a.at);
    else if (sort === 'key') list.sort((a, b) => (a.meta?.key ?? '~').localeCompare(b.meta?.key ?? '~') || title(a).localeCompare(title(b)));
    else list.sort((a, b) => title(a).localeCompare(title(b), undefined, { sensitivity: 'base' }));
    return list;
  });

  // Rows of the index: letter headings (like the register of a hymnal) between songs.
  type Row = { kind: 'head'; label: string } | { kind: 'song'; e: LocalEntity<SongData> };
  const HEAD = 44;
  const SONG = 64;
  const rows = $derived.by((): Row[] => {
    if (showTrash || query || sort === 'recent') return songs.map((e) => ({ kind: 'song', e }));
    const out: Row[] = [];
    let last = '';
    for (const e of songs) {
      const label = sort === 'key' ? (e.meta?.key ?? '–') : (foldText(e.meta?.title ?? '')[0] ?? '#').toUpperCase().replace(/[^A-Z]/, '#');
      if (label !== last) out.push({ kind: 'head', label });
      last = label;
      out.push({ kind: 'song', e });
    }
    return out;
  });
  const offsets = $derived.by(() => {
    const o: number[] = [];
    let y = 0;
    for (const r of rows) {
      o.push(y);
      y += r.kind === 'head' ? HEAD : SONG;
    }
    o.push(y);
    return o;
  });

  // Only rows near the viewport are in the DOM.
  let listEl: HTMLElement | undefined = $state();
  let scrollY = $state(0);
  let viewH = $state(typeof innerHeight === 'number' ? innerHeight : 800);
  const top = $derived(listEl ? listEl.getBoundingClientRect().top + scrollY : 0);
  function indexAt(y: number): number {
    let lo = 0;
    let hi = rows.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid + 1] <= y) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  const first = $derived(Math.max(0, indexAt(scrollY - top - 600)));
  const last = $derived(Math.min(rows.length, indexAt(scrollY - top + viewH + 600) + 1));

  function newSong() {
    navigate(`/song/${target}/${createSong(target, newSongText(), undefined, true)}/edit`);
  }
</script>

<svelte:window bind:scrollY bind:innerHeight={viewH} />

<div
  class="page"
  role="region"
  aria-label={t('nav.songs')}
  ondragover={(e) => {
    if (canWrite && e.dataTransfer?.types.includes('Files')) {
      e.preventDefault();
      dragging = true;
    }
  }}
  ondragleave={() => (dragging = false)}
  ondrop={(e) => {
    dragging = false;
    if (!canWrite || !e.dataTransfer?.files.length) return;
    e.preventDefault();
    dropped = [...e.dataTransfer.files];
    importOpen = true;
  }}
>
  <header class="page-head">
    <h1>{showTrash ? t('library.trash') : t('nav.songs')}</h1>
    {#if canWrite && !showTrash}
      <div class="actions">
        <!-- On phones only the icon, so the title and both buttons share one line on every list. -->
        <button class="btn" onclick={() => (importOpen = true)} aria-label={t('library.import')} title={t('library.import')}><IconUpload size={18} /><span class="hide-sm">{t('library.import')}</span></button>
        <button class="btn primary" onclick={newSong}><IconPlus size={18} />{t('library.newSong')}</button>
      </div>
    {/if}
  </header>

  <RoomChips bind:value={store.activeRoom} all />

  <div class="tools">
    <label class="search">
      <IconSearch size={18} />
      <input type="search" class="input" bind:value={query} placeholder={t('library.search')} aria-label={t('library.search')} />
    </label>
    <select class="input sort" bind:value={sort} aria-label={t('library.sort')}>
      <option value="title">{t('library.sortTitle')}</option>
      <option value="recent">{t('library.sortRecent')}</option>
      <option value="key">{t('library.sortKey')}</option>
    </select>
    <button class="btn trash" class:on={showTrash} onclick={() => (showTrash = !showTrash)} aria-pressed={showTrash}>
      <IconTrash size={18} /><span>{showTrash ? t('library.backToSongs') : t('library.trash')}</span>
    </button>
  </div>

  <p class="count muted small">
    {tn('library.count', songs.length)}{#if room === LOCAL_ROOM}<span class="tag">{t('library.deviceHint')}</span>{/if}
  </p>

  {#if rows.length}
    <ul class="index" bind:this={listEl} style:height="{offsets[rows.length]}px">
      {#each rows.slice(first, last) as r, i (r.kind === 'head' ? 'h' + r.label : r.e.id)}
        <li style:top="{offsets[first + i]}px" class={r.kind}>
          {#if r.kind === 'head'}
            <span class="letter">{r.label}</span>
          {:else if showTrash}
            <div class="list-row">
              <span class="grow"><span class="title song-title">{r.e.meta?.title || t('song.untitled')}</span></span>
              {#if all}<span class="lib">{libsOf.get(r.e.id)?.join(', ')}</span>{/if}
              <button class="btn small" onclick={() => store.restore(r.e.room, 'song', r.e.id)}><IconRestore size={16} />{t('library.restore')}</button>
            </div>
          {:else}
            <a class="list-row" href={`/song/${r.e.room}/${r.e.id}`}>
              <span class="grow">
                <span class="title song-title">{r.e.meta?.title || t('song.untitled')}</span>
                <span class="sub">{r.e.meta?.artist || r.e.meta?.firstLine || ''}</span>
              </span>
              {#if all}<span class="lib">{libsOf.get(r.e.id)?.join(', ')}</span>{/if}
              {#if r.e.pending}<span class="dot" title={t('sync.pendingOne')}></span>{/if}
              {#if r.e.meta?.key}<span class="key">{r.e.meta.key}</span>{/if}
            </a>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <div class="empty">
      {#if query}
        <h2>{t('library.noMatch')}</h2>
        <p>{t('library.noMatchHint')}</p>
      {:else if showTrash}
        <h2>{t('library.trashEmptyTitle')}</h2>
        <p>{t('library.trashEmpty')}</p>
      {:else}
        <h2>{t('library.emptyTitle')}</h2>
        <p>{t('library.empty')}</p>
        {#if canWrite}
          <div class="row">
            <button class="btn primary" onclick={() => (importOpen = true)}><IconUpload size={18} />{t('library.import')}</button>
            <button class="btn" onclick={newSong}><IconPlus size={18} />{t('library.newSong')}</button>
          </div>
        {/if}
      {/if}
    </div>
  {/if}

  {#if dragging}<div class="dropmask">{t('import.dropHere')}</div>{/if}
</div>

<ImportSheet bind:open={importOpen} room={target} bind:files={dropped} />

<style>
  .tools {
    display: flex;
    gap: var(--s2);
    align-items: center;
    margin: var(--s4) 0 var(--s2);
  }
  .search {
    position: relative;
    flex: 1;
    display: flex;
    align-items: center;
    min-width: 0;
  }
  .search :global(svg) {
    position: absolute;
    left: 12px;
    color: var(--muted);
    pointer-events: none;
  }
  .search .input {
    padding-left: 40px;
  }
  .sort {
    width: auto;
    flex: none;
  }
  .trash.on {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent);
  }
  .count {
    display: flex;
    align-items: center;
    gap: var(--s2);
    margin: var(--s3) 0 var(--s2);
  }
  .index {
    list-style: none;
    margin: 0;
    padding: 0;
    position: relative;
  }
  .index > li {
    position: absolute;
    left: 0;
    right: 0;
  }
  /* A little air above and below, so the highlight of a row never touches the letter line. */
  .index > li.song {
    height: 64px;
    padding: 3px 0;
  }
  .index > li.head {
    height: 44px;
    display: flex;
    align-items: flex-end;
    padding: 0 var(--s3) 6px;
    border-bottom: 1px solid var(--border);
  }
  .letter {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.15rem;
    color: var(--accent);
  }
  .index .list-row {
    height: 100%;
    min-height: 0;
  }
  .song-title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--warn);
    flex: none;
  }
  /* With "All": which libraries the song is in. */
  .lib {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 40%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .dropmask {
    position: fixed;
    inset: 0;
    z-index: 40;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--accent) 12%, transparent);
    border: 3px dashed var(--accent);
    font-size: 1.3rem;
    font-weight: 700;
    pointer-events: none;
  }
  @media (max-width: 600px) {
    .tools {
      flex-wrap: wrap;
    }
    .search {
      flex-basis: 100%;
    }
    .sort {
      flex: 1;
    }
    .trash span {
      display: none;
    }
  }
</style>
