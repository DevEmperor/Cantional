<script lang="ts">
  import { foldText } from '@cantional/cantio';
  import type { SongData } from '@cantional/sync';
  import { t, tn } from '../lib/i18n.svelte.ts';
  import { IconPlus, IconRestore, IconSearch, IconTrash, IconUpload } from '../lib/icons.ts';
  import { navigate, route } from '../lib/router.svelte.ts';
  import { createSong, newSongText } from '../lib/songs.ts';
  import { LOCAL_ROOM, store, type LocalEntity } from '../lib/store.svelte.ts';
  import ImportSheet from '../components/ImportSheet.svelte';
  import RoomChips from '../components/RoomChips.svelte';

  let query = $state('');
  let sort = $state<'title' | 'recent' | 'key'>('title');
  let showTrash = $state(false);
  let importOpen = $state(route.search.get('import') === '1');
  let dropped = $state<File[] | null>(null);
  let dragging = $state(false);

  const room = $derived(store.activeRoom);
  const canWrite = $derived(store.canWrite(room, 'song'));

  /** Matches the query in title, first line, full text, or the initials ("ggwld" → "Großer Gott, wir loben dich"). */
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

  const songs = $derived.by(() => {
    store.version;
    const q = foldText(query);
    let list = store.list<SongData>(room, 'song', { deleted: showTrash });
    if (q) list = list.filter((e) => matches(e, q));
    const title = (e: LocalEntity) => e.meta?.title || '';
    if (sort === 'recent') list.sort((a, b) => b.at - a.at);
    else if (sort === 'key') list.sort((a, b) => (a.meta?.key ?? '~').localeCompare(b.meta?.key ?? '~') || title(a).localeCompare(title(b)));
    else list.sort((a, b) => title(a).localeCompare(title(b), undefined, { sensitivity: 'base' }));
    return list;
  });

  // Windowed list: only rows near the viewport are in the DOM.
  const ROW = 60;
  let listEl: HTMLElement | undefined = $state();
  let scrollY = $state(0);
  let viewH = $state(typeof innerHeight === 'number' ? innerHeight : 800);
  const offsetTop = $derived(listEl ? listEl.getBoundingClientRect().top + scrollY : 0);
  const first = $derived(Math.max(0, Math.floor((scrollY - offsetTop) / ROW) - 10));
  const last = $derived(Math.min(songs.length, Math.ceil((scrollY - offsetTop + viewH) / ROW) + 10));

  function newSong() {
    const id = createSong(room, newSongText());
    navigate(`/song/${room}/${id}/edit`);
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
  <header class="head">
    <h1>{showTrash ? t('library.trash') : t('nav.songs')}</h1>
    <div class="row">
      {#if canWrite && !showTrash}
        <button class="btn" onclick={() => (importOpen = true)}><IconUpload size={18} /><span class="hide-sm">{t('library.import')}</span></button>
        <button class="btn primary" onclick={newSong}><IconPlus size={18} /><span class="hide-sm">{t('library.newSong')}</span></button>
      {/if}
    </div>
  </header>

  <RoomChips bind:value={store.activeRoom} />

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
    <button class="icon-btn" class:active={showTrash} onclick={() => (showTrash = !showTrash)} title={t('library.trash')} aria-label={t('library.trash')} aria-pressed={showTrash}>
      <IconTrash size={18} />
    </button>
  </div>

  <p class="muted small count">{tn('library.count', songs.length)}{room === LOCAL_ROOM ? ' · ' + t('library.deviceHint') : ''}</p>

  {#if songs.length}
    <ul class="list" bind:this={listEl} style:height="{songs.length * ROW}px" style:position="relative">
      {#each songs.slice(first, last) as s, i (s.id)}
        <li style:position="absolute" style:top="{(first + i) * ROW}px" style:left="0" style:right="0">
          {#if showTrash}
            <div class="list-row">
              <span class="grow"><span class="title">{s.meta?.title || t('song.untitled')}</span></span>
              <button class="btn small" onclick={() => store.restore(room, 'song', s.id)}><IconRestore size={16} />{t('library.restore')}</button>
            </div>
          {:else}
            <a class="list-row" href={`/song/${room}/${s.id}`} style:height="{ROW}px">
              <span class="grow">
                <span class="title">{s.meta?.title || t('song.untitled')}</span><br />
                <span class="sub">{s.meta?.artist || s.meta?.firstLine || ''}</span>
              </span>
              {#if s.pending}<span class="dot" title={t('sync.pendingOne')}></span>{/if}
              {#if s.meta?.key}<span class="badge">{s.meta.key}</span>{/if}
            </a>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <div class="empty">
      {#if query}
        <p>{t('library.noMatch')}</p>
      {:else if showTrash}
        <p>{t('library.trashEmpty')}</p>
      {:else}
        <p>{t('library.empty')}</p>
        {#if canWrite}<button class="btn primary" onclick={() => (importOpen = true)}><IconUpload size={18} />{t('library.import')}</button>{/if}
      {/if}
    </div>
  {/if}

  {#if dragging}<div class="dropmask">{t('import.dropHere')}</div>{/if}
</div>

<ImportSheet bind:open={importOpen} {room} bind:files={dropped} />

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 0.8rem;
  }
  .head h1 {
    margin: 0;
  }
  .tools {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    margin: 0.8rem 0 0.3rem;
  }
  .search {
    position: relative;
    flex: 1;
    display: flex;
    align-items: center;
  }
  .search :global(svg) {
    position: absolute;
    left: 0.75rem;
    color: var(--muted);
    pointer-events: none;
  }
  .search .input {
    padding-left: 2.4rem;
  }
  .sort {
    width: auto;
  }
  .count {
    margin: 0.4rem 0 0.4rem 0.2rem;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--warn);
  }
  .dropmask {
    position: fixed;
    inset: 0;
    z-index: 40;
    display: grid;
    place-items: center;
    background: rgba(217, 58, 58, 0.14);
    border: 3px dashed var(--accent);
    font-size: 1.3rem;
    font-weight: 700;
    pointer-events: none;
  }
  @media (max-width: 520px) {
    .hide-sm {
      display: none;
    }
    .tools {
      flex-wrap: wrap;
    }
    .search {
      flex-basis: 100%;
    }
    .sort {
      flex: 1;
    }
  }
</style>
