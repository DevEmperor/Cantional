<script lang="ts">
  import { foldText } from '@cantional/canti';
  import type { SongData } from '@cantional/sync';
  import { t, tn } from '../lib/i18n.svelte.ts';
  import { IconBack, IconCheck, IconDisplay, IconPlus, IconRestore, IconSearch, IconTrash, IconUpload } from '../lib/icons.ts';
  import Sheet from '../components/Sheet.svelte';
  import { navigate, route } from '../lib/router.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { createSong, newSongText } from '../lib/songs.ts';
  import { roomLabel } from '../lib/rooms.ts';
  import { ALL_ROOMS, LOCAL_ROOM, store, type LocalEntity } from '../lib/store.svelte.ts';
  import ImportSheet from '../components/ImportSheet.svelte';
  import RoomChips from '../components/RoomChips.svelte';
  import { dialogOpen, plain, typing } from '../lib/shortcuts.svelte.ts';

  let query = $state('');
  let searchField: HTMLInputElement | undefined = $state();

  // "/" jumps into the search, as on many sites.
  function onKey(e: KeyboardEvent) {
    if (e.key !== '/' || !plain(e) || typing(e) || dialogOpen() || !searchField) return;
    e.preventDefault();
    searchField.focus();
    searchField.select();
  }
  let sort = $state<'title' | 'recent' | 'key'>('title');
  let showTrash = $state(false);
  /** Phones: sorting and the trash sit in a small menu beside the search, not in a row of their own. */
  let menuOpen = $state(false);
  const SORTS = [
    ['title', 'library.sortTitle'],
    ['recent', 'library.sortRecent'],
    ['key', 'library.sortKey'],
  ] as const;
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
    // Versions of a song share its title: they stand together, the one without a name first.
    const byTitle = (a: LocalEntity, b: LocalEntity) =>
      title(a).localeCompare(title(b), undefined, { sensitivity: 'base' }) || (a.meta?.version ?? '').localeCompare(b.meta?.version ?? '', undefined, { sensitivity: 'base' });
    if (sort === 'recent') list.sort((a, b) => b.at - a.at);
    else if (sort === 'key') list.sort((a, b) => (a.meta?.key ?? '~').localeCompare(b.meta?.key ?? '~') || byTitle(a, b));
    else list.sort(byTitle);
    return list;
  });
  /** Nothing in this library at all (not merely nothing found): then there is nothing to search or sort. */
  const blank = $derived(!songs.length && !query && !showTrash);
  /** Deleted songs of the libraries shown, so an empty library can still say that its trash is not. */
  const trashCount = $derived.by(() => {
    store.version;
    return all ? new Set(store.rooms.flatMap((r) => store.list<SongData>(r.id, 'song', { deleted: true }).map((e) => e.id))).size : store.list<SongData>(room, 'song', { deleted: true }).length;
  });

  // Rows of the index: letter headings (like the register of a hymnal) between songs.
  type Row = { kind: 'head'; label: string } | { kind: 'song'; e: LocalEntity<SongData> };
  // Row heights grow with the size chosen for the controls, like the text in them.
  const HEAD = $derived(Math.round(44 * settings.uiScale));
  const SONG = $derived(Math.round(64 * settings.uiScale));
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

  function openTrash() {
    menuOpen = false;
    // The trash has no search field: a search left over from the list would filter it unseen.
    query = '';
    showTrash = true;
  }
</script>

<svelte:window bind:scrollY bind:innerHeight={viewH} onkeydown={onKey} />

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
    <!-- The number of songs beside the title, so it needs no line of its own above the list. -->
    <h1>{showTrash ? t('library.trash') : t('nav.songs')}{#if songs.length || query}<span class="total" aria-label={tn('library.count', songs.length)}>{songs.length}</span>{/if}</h1>
    {#if canWrite && !showTrash}
      <div class="actions">
        <!-- On phones only the icon, so the title and both buttons share one line on every list. -->
        <button class="btn" onclick={() => (importOpen = true)} aria-label={t('library.import')} title={t('library.import')}><IconUpload size={18} /><span class="hide-sm">{t('library.import')}</span></button>
        <button class="btn primary" onclick={newSong}><IconPlus size={18} />{t('library.newSong')}</button>
      </div>
    {/if}
  </header>

  {#if showTrash}
    <button class="text-link" onclick={() => (showTrash = false)}><IconBack size={18} />{t('library.backToSongs')}</button>
    {#if songs.length}<p class="hint trash-hint">{t('library.trashHint')}</p>{/if}
  {:else}
    <RoomChips bind:value={store.activeRoom} all />

    <!-- An empty library has nothing to search or sort: its trash, if there is something in it, is linked under the empty box. -->
    {#if !blank}
      <div class="tools">
        <label class="search">
          <IconSearch size={18} />
          <input type="search" class="input" bind:this={searchField} bind:value={query} placeholder={t('library.search')} aria-label={t('library.search')} aria-keyshortcuts="/" />
        </label>
        <select class="input sort wide-only" bind:value={sort} aria-label={t('library.sort')}>
          {#each SORTS as [id, label]}<option value={id}>{t(label)}</option>{/each}
        </select>
        <button class="btn wide-only" onclick={openTrash}><IconTrash size={18} />{t('library.trash')}</button>
        <button class="icon-btn phone-only" onclick={() => (menuOpen = true)} aria-label={t('library.sortAndTrash')} title={t('library.sortAndTrash')}><IconDisplay size={20} /></button>
      </div>
    {:else}
      <div class="tools-gap"></div>
    {/if}
    {#if room === LOCAL_ROOM && store.user}<p class="hint device-hint">{t('library.deviceNote')}</p>{/if}
  {/if}

  {#if rows.length}
    <ul class="index" class:all bind:this={listEl} style:height="{offsets[rows.length]}px" style:--row="{SONG}px" style:--head="{HEAD}px">
      {#each rows.slice(first, last) as r, i (r.kind === 'head' ? 'h' + r.label : r.e.id)}
        <li style:top="{offsets[first + i]}px" class={r.kind}>
          {#if r.kind === 'head'}
            <span class="letter">{r.label}</span>
          {:else if showTrash}
            <div class="list-row">
              <span class="grow">
                <span class="title song-title">{r.e.meta?.title || t('song.untitled')}{#if r.e.meta?.version}<span class="song-version">{r.e.meta.version}</span>{/if}</span>
                {#if all}<span class="sub">{libsOf.get(r.e.id)?.join(', ')}</span>{/if}
              </span>
              <button class="btn small" onclick={() => store.restore(r.e.room, 'song', r.e.id)}><IconRestore size={16} />{t('library.restore')}</button>
            </div>
          {:else}
            {@const who = r.e.meta?.artist || r.e.meta?.firstLine || ''}
            <a class="list-row" href={`/song/${r.e.room}/${r.e.id}`}>
              <span class="grow">
                <span class="title song-title">{r.e.meta?.title || t('song.untitled')}</span>
                <!-- With "All" on a phone the library stands here instead of beside the title, which it would squeeze. -->
                <span class="sub">{#if r.e.meta?.version}<span class="song-version lead">{r.e.meta.version}</span>{/if}<span class="who">{who}</span>{#if all}<span class="lib-under">{libsOf.get(r.e.id)?.join(', ')}</span>{/if}</span>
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
        <p>{t('library.trashEmpty')}</p>
      {:else if canWrite}
        <h2>{t('library.emptyTitle')}</h2>
        <p>{t('library.emptyHint')}</p>
        <div class="row"><button class="btn" onclick={() => (importOpen = true)}><IconUpload size={18} />{t('library.import')}</button></div>
      {:else}
        <p>{t('library.empty')}</p>
      {/if}
    </div>
    {#if blank && trashCount}<button class="text-link" onclick={openTrash}><IconTrash size={18} />{t('library.trashWith', { n: trashCount })}</button>{/if}
  {/if}

  {#if dragging}<div class="dropmask">{t('import.dropHere')}</div>{/if}
</div>

<Sheet bind:open={menuOpen} title={t('library.sort')}>
  <ul class="list menu">
    {#each SORTS as [id, label]}
      <li>
        <button class="list-row" aria-pressed={sort === id} onclick={() => { sort = id; menuOpen = false; }}>
          <span class="grow">{t(label)}</span>{#if sort === id}<IconCheck size={18} />{/if}
        </button>
      </li>
    {/each}
    <li class="apart"><button class="list-row" onclick={openTrash}><IconTrash size={18} />{t('library.trash')}</button></li>
  </ul>
</Sheet>

<ImportSheet bind:open={importOpen} room={target} bind:files={dropped} />

<style>
  .total {
    margin-left: 0.45em;
    font-family: var(--font);
    font-size: 1rem;
    font-weight: 700;
    letter-spacing: 0;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .tools {
    display: flex;
    gap: var(--s2);
    align-items: center;
    margin: var(--s4) 0 var(--s3);
  }
  .tools-gap {
    height: var(--s4);
  }
  .empty + .text-link {
    margin-top: var(--s2);
  }
  .trash-hint,
  .device-hint {
    margin: 0 0 var(--s3);
  }
  .phone-only {
    display: none;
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
    height: var(--row);
    padding: 3px 0;
  }
  .index > li.head {
    height: var(--head);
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
  .lib-under {
    display: none;
  }
  /* Background stays with the global button.list-row rules, so hovering shows the row. */
  .menu .list-row {
    font-weight: 600;
  }
  .menu .list-row[aria-pressed='true'] {
    color: var(--accent);
  }
  .menu .apart {
    margin-top: var(--s2);
    padding-top: var(--s2);
    border-top: 1px solid var(--border);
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
    .wide-only {
      display: none;
    }
    .phone-only {
      display: inline-flex;
    }
    .all .lib,
    .all .who {
      display: none;
    }
    .all .lib-under {
      display: inline;
    }
  }
</style>
