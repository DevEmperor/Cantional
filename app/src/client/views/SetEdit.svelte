<script lang="ts">
  import { foldText, keyChoices, parse, parseKey } from '@cantional/cantio';
  import type { SetData, SetItem, SongData } from '@cantional/sync';
  import Sheet from '../components/Sheet.svelte';
  import { t, tn } from '../lib/i18n.svelte.ts';
  import { isHidden, isPast, setHidden } from '../lib/archive.ts';
  import { IconArchive, IconBack, IconCopy, IconDown, IconPlay, IconPlus, IconPrint, IconSearch, IconTrash, IconUnarchive, IconUp } from '../lib/icons.ts';
  import { back, navigate } from '../lib/router.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { roomLabel } from '../lib/rooms.ts';
  import { flowText, printSongs } from '../lib/songs.ts';
  import { annotationLayers, renderNotesOf, teamRoomOf, textNotes } from '../lib/notes.ts';
  import { store } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import { uid } from '../lib/util.ts';

  let { room, id }: { room: string; id: string } = $props();

  const entity = $derived.by(() => {
    store.version;
    return store.get<SetData>(room, 'set', id);
  });
  const data = $derived(entity?.data);
  const canEdit = $derived(store.canWrite(room, 'set'));

  /** The song's usual order as a hint in the order field, with the names of its song map ("S1 R S2 R"). */
  function flowPlaceholder(text: string): string {
    const song = parse(text);
    return song.flows[0] ? flowText(song, song.flows[0]) : t('sets.flowHint');
  }

  // "Hide for me": only in this person's own archive (past sets are archived by their date anyway).
  const hidden = $derived(isHidden(room, id));
  function toggleHidden() {
    const hide = !hidden;
    setHidden(room, id, hide);
    if (hide && entity && !isPast(entity)) toast(t('sets.hidden'), 'success', { action: { label: t('common.undo'), run: () => setHidden(room, id, false) } });
    else if (!hide) toast(t('sets.shown'), 'success');
  }

  // A freshly created set (default title, no songs yet) opens with the cursor in the title,
  // so it is obvious that the title is meant to be typed over.
  let titleInput: HTMLInputElement | undefined = $state();
  let focused = false;
  $effect(() => {
    if (focused || !titleInput || !data || !canEdit) return;
    focused = true;
    if (data.title === t('sets.newTitle') && data.items.length === 0) {
      titleInput.focus();
      titleInput.select();
    }
  });

  function update(patch: Partial<SetData>) {
    if (!data) return;
    store.put<SetData>(room, 'set', id, { ...$state.snapshot(data), ...patch } as SetData);
  }
  function updateItem(i: number, patch: Partial<SetItem>) {
    if (!data) return;
    const items = data.items.map((it, j) => (j === i ? { ...it, ...patch } : it));
    for (const it of items) for (const k of Object.keys(it) as (keyof SetItem)[]) if (it[k] === '' || it[k] === undefined) delete it[k];
    update({ items });
  }
  function move(i: number, d: number) {
    if (!data) return;
    const items = [...data.items];
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    update({ items });
  }
  function removeItem(i: number) {
    if (!data) return;
    update({ items: data.items.filter((_, j) => j !== i) });
  }

  function songOf(it: SetItem) {
    return it.songId ? store.findSong(it.songId, it.roomId) : undefined;
  }

  // Index among songs (for play mode), counted only over song items.
  function playIndex(i: number): number {
    return data ? data.items.slice(0, i).filter((x) => x.type === 'song' && x.songId).length : 0;
  }

  // ---------- Song picker ----------
  let pickOpen = $state(false);
  let query = $state('');
  const candidates = $derived.by(() => {
    store.version;
    const q = foldText(query);
    const pool = store.list<SongData>(room, 'song');
    return pool
      .filter((s) => !q || foldText(s.meta?.title ?? '').includes(q) || (s.meta?.search ?? '').includes(q))
      .sort((a, b) => (a.meta?.title ?? '').localeCompare(b.meta?.title ?? ''))
      .slice(0, 60);
  });
  function addSong(songId: string) {
    if (!data) return;
    update({ items: [...data.items, { id: uid(10), type: 'song', songId, roomId: room }] });
    toast(t('sets.added'), 'success', { ms: 1500 });
  }
  function addText(type: 'note' | 'heading') {
    if (!data) return;
    update({ items: [...data.items, { id: uid(10), type, title: type === 'heading' ? t('sets.heading') : '' }] });
  }

  function keysFor(it: SetItem): string[] {
    const k = songOf(it)?.meta?.key;
    return keyChoices(parseKey(k)?.minor ?? false);
  }

  function duplicate() {
    if (!data) return;
    const newId = uid();
    store.put<SetData>(room, 'set', newId, { ...$state.snapshot(data), title: `${data.title} (${t('sets.copy')})`, items: data.items.map((i) => ({ ...i, id: uid(10) })) } as SetData);
    navigate(`/set/${room}/${newId}`, { replace: true });
  }

  // ---------- Move to another library (team) ----------
  const targets = $derived.by(() => {
    store.version;
    return store.rooms.filter((r) => store.canWrite(r.id, 'set'));
  });
  let moveTo = $state<string | null>(null);
  /** Songs of the set that the target library does not have yet. */
  const missing = $derived.by(() => {
    store.version;
    if (!moveTo || !data) return [];
    const out: string[] = [];
    for (const it of data.items) {
      if (it.type !== 'song' || !it.songId) continue;
      const s = songOf(it);
      if (s?.data && s.room !== moveTo && !store.get<SongData>(moveTo, 'song', s.id) && !out.includes(s.id)) out.push(s.id);
    }
    return out;
  });

  function moveSet() {
    const target = moveTo;
    if (!data || !target || target === room) return;
    // Songs that only live in another library are copied along (same id, so personal
    // capo and key choices still apply), otherwise the team could not open them.
    const items = data.items.map((it) => {
      if (it.type !== 'song' || !it.songId) return { ...it };
      const s = songOf(it);
      if (!s?.data) return { ...it };
      if (s.room !== target && !store.get<SongData>(target, 'song', s.id)) {
        store.put<SongData>(target, 'song', s.id, $state.snapshot(s.data) as SongData);
      }
      return { ...it, roomId: target };
    });
    const newId = uid();
    const [oldRoom, oldId] = [room, id];
    store.put<SetData>(target, 'set', newId, { ...($state.snapshot(data) as SetData), items });
    store.remove(oldRoom, 'set', oldId);
    moveTo = null;
    toast(t('sets.moved', { target: roomLabel(target) }), 'success', {
      action: {
        label: t('common.undo'),
        run: () => {
          store.restore(oldRoom, 'set', oldId);
          store.remove(target, 'set', newId);
          navigate(`/set/${oldRoom}/${oldId}`, { replace: true });
        },
      },
    });
    navigate(`/set/${target}/${newId}`, { replace: true });
  }

  let deleteOpen = $state(false);
  function remove() {
    store.remove(room, 'set', id);
    deleteOpen = false;
    toast(t('sets.deleted'), 'info', { action: { label: t('common.undo'), run: () => store.restore(room, 'set', id) } });
    back('/sets');
  }

  function print() {
    if (!data) return;
    const withNotes = settings.printNotes;
    const items = data.items
      .filter((i) => i.type === 'song')
      .map((i) => ({ i, s: songOf(i) }))
      .filter((x) => x.s?.data)
      .map(({ i, s }) => {
        const team = teamRoomOf(s!.room)?.id;
        const layers = withNotes ? annotationLayers(s!.id, team) : undefined;
        return {
          text: s!.data!.text,
          opts: {
            targetKey: i.key,
            flow: i.flow ?? null,
            notation: settings.notation,
            unicode: settings.unicode,
            notes: withNotes ? renderNotesOf(textNotes(s!.id, team)) : [],
          },
          annotations: layers ? [...layers.team, ...layers.me] : undefined,
        };
      });
    if (items.length) printSongs(items);
  }

  const songCount = $derived(data?.items.filter((i) => i.type === 'song').length ?? 0);
</script>

<div class="page">
  <header class="head">
    <button class="icon-btn" onclick={() => back('/sets')} aria-label={t('common.back')}><IconBack size={22} /></button>
    <span class="grow"></span>
    {#if songCount}<a class="btn primary" href={`/set/${room}/${id}/play/0`}><IconPlay size={18} />{t('sets.play')}</a>{/if}
    <button class="icon-btn" onclick={print} aria-label={t('song.print')} title={t('song.print')}><IconPrint size={20} /></button>
    {#if data && entity && !isPast(entity)}
      <!-- Everyone, also without planning rights, can put a set away for themselves (past ones are archived anyway). -->
      <button class="icon-btn" onclick={toggleHidden} aria-label={hidden ? t('sets.unhide') : t('sets.hide')} title={hidden ? t('sets.unhide') : t('sets.hide')} aria-pressed={hidden}>
        {#if hidden}<IconUnarchive size={20} />{:else}<IconArchive size={20} />{/if}
      </button>
    {/if}
    {#if canEdit}
      <button class="icon-btn" onclick={duplicate} aria-label={t('sets.duplicate')} title={t('sets.duplicate')}><IconCopy size={20} /></button>
      <button class="icon-btn" onclick={() => (deleteOpen = true)} aria-label={t('common.delete')} title={t('common.delete')}><IconTrash size={20} /></button>
    {/if}
  </header>

  {#if !data}
    <p class="empty">{t('sets.notFound')}</p>
  {:else}
    {#if canEdit}
      <input class="title-input" bind:this={titleInput} value={data.title} onchange={(e) => update({ title: (e.currentTarget as HTMLInputElement).value || t('sets.newTitle') })} aria-label={t('sets.title')} />
      <div class="meta">
        <label class="field"><span>{t('sets.date')}</span><input class="input" type="date" value={data.date ?? ''} onchange={(e) => update({ date: (e.currentTarget as HTMLInputElement).value || undefined })} /></label>
        <label class="field"><span>{t('sets.time')}</span><input class="input" type="time" value={data.time ?? ''} onchange={(e) => update({ time: (e.currentTarget as HTMLInputElement).value || undefined })} /></label>
        <label class="field grow"><span>{t('sets.place')}</span><input class="input" value={data.place ?? ''} onchange={(e) => update({ place: (e.currentTarget as HTMLInputElement).value || undefined })} /></label>
        {#if targets.length > 1}
          <label class="field"><span>{t('sets.belongsTo')}</span>
            <select
              class="input"
              value={room}
              onchange={(e) => {
                const el = e.currentTarget as HTMLSelectElement;
                moveTo = el.value === room ? null : el.value;
                el.value = room;
              }}
            >
              {#each targets as r (r.id)}<option value={r.id}>{roomLabel(r.id)}</option>{/each}
            </select>
          </label>
        {/if}
      </div>
      <label class="field"><span>{t('sets.notes')}</span><textarea class="input" rows="2" value={data.notes ?? ''} onchange={(e) => update({ notes: (e.currentTarget as HTMLTextAreaElement).value || undefined })}></textarea></label>
    {:else}
      <h1>{data.title}</h1>
      <p class="muted">{[data.date, data.time, data.place].filter(Boolean).join(' · ')}</p>
      {#if data.notes}<p>{data.notes}</p>{/if}
    {/if}

    <h2 class="songs-h">{tn('sets.songs', songCount)}</h2>
    {#if canEdit && songCount}<p class="hint">{t('sets.keyHint')}</p>{/if}
    <ol class="items">
      {#each data.items as it, i (it.id)}
        {@const s = songOf(it)}
        <li class="item {it.type}">
          {#if it.type === 'song'}
            <div class="main">
              <a class="song-title" href={`/set/${room}/${id}/play/${playIndex(i)}`}>{s?.meta?.title ?? t('sets.missingSong')}</a>
              <span class="muted small">{t('song.original')}: {s?.meta?.key ?? '–'}</span>
            </div>
            {#if canEdit}
              <div class="opts">
                <label class="opt"><span>{t('sets.keyForAll')}</span>
                  <select class="input" value={it.key ?? ''} onchange={(e) => updateItem(i, { key: (e.currentTarget as HTMLSelectElement).value || undefined })}>
                    <option value="">{s?.meta?.key ?? '–'}</option>
                    {#each keysFor(it) as k}<option value={k}>{k}</option>{/each}
                  </select>
                </label>
                <label class="opt grow"><span>{t('sets.flow')}</span>
                  <input class="input" value={it.flow ?? ''} placeholder={s?.data ? flowPlaceholder(s.data.text) : ''} onchange={(e) => updateItem(i, { flow: (e.currentTarget as HTMLInputElement).value.trim() || undefined })} />
                </label>
                <label class="opt grow"><span>{t('sets.itemNotes')}</span>
                  <input class="input" value={it.notes ?? ''} onchange={(e) => updateItem(i, { notes: (e.currentTarget as HTMLInputElement).value || undefined })} />
                </label>
              </div>
            {:else}
              <div class="muted small">{[it.key && `${t('song.key')} ${it.key}`, it.flow, it.notes].filter(Boolean).join(' · ')}</div>
            {/if}
          {:else if canEdit}
            <input class="input {it.type}-input" value={it.title ?? ''} placeholder={it.type === 'heading' ? t('sets.heading') : t('sets.note')} onchange={(e) => updateItem(i, { title: (e.currentTarget as HTMLInputElement).value })} />
          {:else}
            <div class={it.type === 'heading' ? 'heading-text' : 'note-text'}>{it.title}</div>
          {/if}
          {#if canEdit}
            <div class="ctrl">
              <button class="icon-btn" disabled={i === 0} onclick={() => move(i, -1)} aria-label={t('sets.up')}><IconUp size={18} /></button>
              <button class="icon-btn" disabled={i === data.items.length - 1} onclick={() => move(i, 1)} aria-label={t('sets.down')}><IconDown size={18} /></button>
              <button class="icon-btn" onclick={() => removeItem(i)} aria-label={t('common.remove')}><IconTrash size={18} /></button>
            </div>
          {/if}
        </li>
      {/each}
    </ol>

    {#if canEdit}
      <div class="row add">
        <button class="btn primary" onclick={() => (pickOpen = true)}><IconPlus size={18} />{t('sets.addSong')}</button>
        <button class="btn" onclick={() => addText('heading')}><IconPlus size={18} />{t('sets.heading')}</button>
        <button class="btn" onclick={() => addText('note')}><IconPlus size={18} />{t('sets.note')}</button>
      </div>
    {/if}
  {/if}
</div>

<Sheet bind:open={pickOpen} title={t('sets.addSong')}>
  <label class="search">
    <IconSearch size={18} />
    <input type="search" class="input" bind:value={query} placeholder={t('library.search')} autofocus />
  </label>
  <ul class="list">
    {#each candidates as c (c.id)}
      <li>
        <button class="list-row pick" onclick={() => addSong(c.id)}>
          <span class="grow"><span class="title">{c.meta?.title}</span><span class="sub">{c.meta?.artist || c.meta?.firstLine}</span></span>
          {#if c.meta?.key}<span class="badge">{c.meta.key}</span>{/if}
          <IconPlus size={18} />
        </button>
      </li>
    {:else}
      <li class="muted">{t('library.noMatch')}</li>
    {/each}
  </ul>
</Sheet>

<Sheet open={!!moveTo} title={t('sets.moveTitle')} onclose={() => (moveTo = null)}>
  {#if moveTo && data}
    <p>{t('sets.moveText', { set: data.title, target: roomLabel(moveTo), source: roomLabel(room) })}</p>
    {#if missing.length}<p class="notice">{tn('sets.moveCopies', missing.length, { target: roomLabel(moveTo) })}</p>{/if}
  {/if}
  {#snippet footer()}
    <button class="btn" onclick={() => (moveTo = null)}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={moveSet}>{t('sets.moveConfirm')}</button>
  {/snippet}
</Sheet>

<Sheet bind:open={deleteOpen} title={t('sets.deleteTitle')}>
  <p>{t('sets.deleteText')}</p>
  {#snippet footer()}
    <button class="btn" autofocus onclick={() => (deleteOpen = false)}>{t('common.cancel')}</button>
    <button class="btn danger" onclick={remove}>{t('common.delete')}</button>
  {/snippet}
</Sheet>

<style>
  .head {
    display: flex;
    align-items: center;
    gap: var(--s1);
    margin: calc(-1 * var(--s2)) 0 var(--s4) calc(-1 * var(--s2));
  }
  .title-input {
    width: 100%;
    font-family: var(--font-title);
    font-size: 1.75rem;
    font-weight: 600;
    border: 0;
    border-bottom: 2px solid var(--border);
    background: transparent;
    padding: 4px 0 6px;
    margin-bottom: var(--s5);
    outline: none;
    border-radius: 0;
  }
  .title-input:focus {
    border-bottom-color: var(--accent);
  }
  .meta {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
    gap: 0 var(--s4);
  }
  .songs-h {
    margin: var(--s6) 0 var(--s2);
  }
  .items {
    list-style: none;
    margin: var(--s4) 0 0;
    padding: 0;
    counter-reset: n;
    display: grid;
    gap: var(--s2);
  }
  .item {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2) var(--s3);
    padding: var(--s3) var(--s4);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--surface);
  }
  .item.song {
    counter-increment: n;
  }
  .item.song::before {
    content: counter(n);
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--accent-soft);
    font-weight: 700;
    font-size: 0.9rem;
    color: var(--accent);
    flex: none;
  }
  .item.heading {
    background: var(--surface-2);
  }
  .main {
    flex: 1 1 12rem;
    display: grid;
  }
  .song-title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.08rem;
    text-decoration: none;
  }
  .opts {
    flex: 1 1 100%;
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .opt {
    display: grid;
    gap: 0.15rem;
    font-size: 0.75rem;
    color: var(--muted);
    font-weight: 600;
    min-width: 6rem;
  }
  .opt .input {
    min-height: 36px;
    padding: 0.3rem 0.5rem;
    font-size: 0.9rem;
    color: var(--text);
  }
  .heading-input {
    flex: 1;
    font-weight: 700;
  }
  .note-input {
    flex: 1;
  }
  .heading-text {
    flex: 1;
    font-weight: 700;
  }
  .note-text {
    flex: 1;
    font-style: italic;
  }
  .ctrl {
    display: flex;
    margin-left: auto;
  }
  .add {
    margin-top: 1rem;
  }
  .search {
    position: relative;
    display: flex;
    align-items: center;
    margin-bottom: 0.6rem;
  }
  .search :global(svg) {
    position: absolute;
    left: 0.75rem;
    color: var(--muted);
  }
  .search .input {
    padding-left: 2.4rem;
  }
  .pick {
    width: 100%;
    border: 0;
    cursor: pointer;
    text-align: left;
  }
</style>
