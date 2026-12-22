<script lang="ts">
  import { tick } from 'svelte';
  import { foldText, keyChoices, parse, parseKey } from '@cantional/canti';
  import type { SetData, SetItem, SongData } from '@cantional/sync';
  import RoomChips from '../components/RoomChips.svelte';
  import Sheet from '../components/Sheet.svelte';
  import SongLine from '../components/SongLine.svelte';
  import { formatDate, t, tn } from '../lib/i18n.svelte.ts';
  import { isHidden, isPast, setHidden } from '../lib/archive.ts';
  import { IconArchive, IconBack, IconCheck, IconCopy, IconDownload, IconEdit, IconExpand, IconGrip, IconMore, IconPlay, IconPlus, IconPrint, IconSearch, IconTextPage, IconTrash, IconUnarchive } from '../lib/icons.ts';
  import { back, navigate, route } from '../lib/router.svelte.ts';
  import TextPageSheet from '../components/TextPageSheet.svelte';
  import { playIndexOf, playItems } from '../lib/setplay.ts';
  import { textPreview } from '../lib/textpage.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { roomLabel } from '../lib/rooms.ts';
  import { byTitle, flowText, libraryNames, shareForSet, songMatches, songsIn } from '../lib/songs.ts';
  import type { PrintJob } from '../lib/print.ts';
  import PrintSheet from '../components/PrintSheet.svelte';
  import SetExportSheet from '../components/SetExportSheet.svelte';
  import { setPrintJob } from '../lib/setfiles.ts';
  import { ALL_ROOMS, store, type LocalEntity } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import { uid } from '../lib/util.ts';
  import { dialogOpen, withMod } from '../lib/shortcuts.svelte.ts';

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
  function reorder(from: number, to: number) {
    if (!data || from === to || to < 0 || to >= data.items.length) return;
    const items = [...data.items];
    const [it] = items.splice(from, 1);
    items.splice(to, 0, it);
    update({ items });
  }

  // ---------- Reordering by dragging the grip ----------
  // Pointer Events cover mouse, finger and pen alike (also Safari on old iPads). While dragging, the
  // entries only move by transform; the new order is saved once, on release, so the others get one
  // change and not one per entry passed.
  let listEl: HTMLOListElement | undefined = $state();
  let drag = $state<{ id: string; from: number; to: number; dy: number; shift: number } | null>(null);
  let track: { pointer: number; startY: number; startScroll: number; tops: number[]; heights: number[]; lastY: number; frame: number } | null = null;

  function shiftOf(j: number): number {
    if (!drag || j === drag.from) return 0;
    if (drag.from < drag.to && j > drag.from && j <= drag.to) return -drag.shift;
    if (drag.from > drag.to && j >= drag.to && j < drag.from) return drag.shift;
    return 0;
  }

  function startDrag(e: PointerEvent, i: number, id: string) {
    if (!listEl || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const rows = [...listEl.children] as HTMLElement[];
    const rects = rows.map((r) => r.getBoundingClientRect());
    const gap = parseFloat(getComputedStyle(listEl).rowGap) || 0;
    track = { pointer: e.pointerId, startY: e.clientY, startScroll: window.scrollY, tops: rects.map((r) => r.top + window.scrollY), heights: rects.map((r) => r.height), lastY: e.clientY, frame: 0 };
    drag = { id, from: i, to: i, dy: 0, shift: rects[i].height + gap };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    navigator.vibrate?.(8);
    track.frame = requestAnimationFrame(autoScroll);
  }

  function follow() {
    if (!drag || !track) return;
    const dy = track.lastY - track.startY + (window.scrollY - track.startScroll);
    const center = track.tops[drag.from] + track.heights[drag.from] / 2 + dy;
    let to = 0;
    track.tops.forEach((top, j) => {
      if (j !== drag!.from && top + track!.heights[j] / 2 < center) to++;
    });
    drag.dy = dy;
    drag.to = to;
  }

  function onDragMove(e: PointerEvent) {
    if (!track || e.pointerId !== track.pointer) return;
    track.lastY = e.clientY;
    follow();
  }

  // Near the top or the bottom (above the tab bar on phones) the page scrolls along, faster the closer.
  function autoScroll() {
    if (!track) return;
    const tabs = document.querySelector('nav.tabs');
    const bottom = tabs && getComputedStyle(tabs).display !== 'none' ? tabs.getBoundingClientRect().top : window.innerHeight;
    const zone = 72;
    const y = track.lastY;
    const speed = y < zone ? -(zone - y) / 4 : y > bottom - zone ? (y - (bottom - zone)) / 4 : 0;
    if (speed) {
      window.scrollBy(0, Math.max(-18, Math.min(18, speed)));
      follow();
    }
    track.frame = requestAnimationFrame(autoScroll);
  }

  function endDrag(e: PointerEvent, save: boolean) {
    if (!track || e.pointerId !== track.pointer) return;
    cancelAnimationFrame(track.frame);
    track = null;
    const d = drag;
    drag = null;
    // Someone else may have changed the set meanwhile: find the entry again by its id.
    const from = d && data ? data.items.findIndex((x) => x.id === d.id) : -1;
    if (save && d && from >= 0) reorder(from, Math.min(d.to, data!.items.length - 1));
  }

  // Without a pointer: the arrow keys on the grip move the entry by one and keep the focus on it.
  async function onGripKey(e: KeyboardEvent, i: number, id: string) {
    const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    reorder(i, i + d);
    await tick();
    listEl?.querySelector<HTMLElement>(`[data-item="${id}"] .grip`)?.focus();
  }
  function removeItem(i: number) {
    if (!data) return;
    update({ items: data.items.filter((_, j) => j !== i) });
  }

  // A song is one line (title, key). Its order, its note and "remove" open under it on demand, one
  // song at a time, so the whole set stays readable at a glance.
  let openItem = $state<string | null>(null);

  /** Date, time and place in words, for those who only read the set. */
  const when = $derived(
    data ? [data.date && formatDate(data.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), data.time, data.place].filter(Boolean).join(', ') : '',
  );

  function songOf(it: SetItem) {
    return it.songId ? store.findSong(it.songId, it.roomId) : undefined;
  }

  /**
   * Versions of the song of an entry that this set can use: songs of the set's library with the same
   * title, told apart by their {version: …}; the one without a name first.
   */
  function versionsOf(it: SetItem) {
    const s = songOf(it);
    const title = foldText(s?.meta?.title ?? '');
    if (!s || !title) return [];
    const list = store.list<SongData>(room, 'song').filter((e) => foldText(e.meta?.title ?? '') === title);
    if (!list.some((e) => e.id === s.id)) list.push(s);
    return list.sort((a, b) => (a.meta?.version ?? '').localeCompare(b.meta?.version ?? '', undefined, { sensitivity: 'base' }));
  }

  /** Link to the entry `id` in play mode, or undefined when this device does not play it. */
  function playHref(itemId: string): string | undefined {
    const n = playIndexOf(data, itemId);
    return n >= 0 ? `/set/${room}/${id}/play/${n}` : undefined;
  }

  // ---------- Text pages ----------
  // Written in a window (TextPageSheet). A new page that is closed again without a title or text is
  // removed, so trying the button leaves nothing behind.
  let textId = $state<string | null>(null);
  let textOpen = $state(false);
  const textItem = $derived(textId && data ? (data.items.find((x) => x.id === textId) ?? null) : null);

  function openText(itemId: string) {
    textId = itemId;
    textOpen = true;
  }
  function addTextPage() {
    if (!data) return;
    const itemId = uid(10);
    update({ items: [...data.items, { id: itemId, type: 'text' }] });
    openText(itemId);
  }
  function saveText(patch: Partial<SetItem>) {
    const i = data?.items.findIndex((x) => x.id === textId) ?? -1;
    if (i >= 0) updateItem(i, { ...patch, type: 'text' });
  }
  function removeText() {
    if (!data || !textId) return;
    const i = data.items.findIndex((x) => x.id === textId);
    const removed = data.items[i];
    textOpen = false;
    textId = null;
    if (i < 0) return;
    removeItem(i);
    if (removed.title || removed.body)
      toast(t('text.removed'), 'info', {
        action: {
          label: t('common.undo'),
          run: () => {
            if (!data || data.items.some((x) => x.id === removed.id)) return;
            const items = [...data.items];
            items.splice(Math.min(i, items.length), 0, removed);
            update({ items });
          },
        },
      });
  }
  function textClosed() {
    const it = data?.items.find((x) => x.id === textId);
    if (it && !it.title && !it.body && !it.who && !it.music && !it.minutes) removeItem(data!.items.indexOf(it));
    textId = null;
  }

  // From play mode, "Edit" on a text page comes here with ?text=<id> and opens it.
  let fromLink = false;
  $effect(() => {
    const wanted = route.search.get('text');
    if (fromLink || !wanted || !data) return;
    fromLink = true;
    if (data.items.some((x) => x.id === wanted && x.type === 'text')) openText(wanted);
  });

  // ---------- Song picker ----------
  // Every library's songs at first: a set of a new team has none of its own yet. The choice stays while
  // the set is open.
  let pickOpen = $state(false);
  let pickRoom = $state(ALL_ROOMS);
  let query = $state('');
  const candidates = $derived.by(() => {
    store.version;
    const q = foldText(query);
    return songsIn(pickRoom, { prefer: room })
      .filter((s) => !q || songMatches(s, q))
      .sort(byTitle);
  });
  const pickLibs = $derived.by(() => {
    store.version;
    return pickRoom === ALL_ROOMS && store.rooms.length > 1 ? libraryNames() : null;
  });
  const inSet = $derived(new Set(data?.items.map((it) => it.songId)));
  /** Rows shown so far: more follow as the end of the list comes into view. */
  const PICK_ROWS = 60;
  let pickRows = $state(PICK_ROWS);
  function showMore(end: HTMLElement) {
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) pickRows += PICK_ROWS;
    });
    seen.observe(end);
    return () => seen.disconnect();
  }
  function addSong(song: LocalEntity<SongData>) {
    if (!data) return;
    const { roomId, added } = shareForSet(room, song);
    update({ items: [...data.items, { id: uid(10), type: 'song', songId: song.id, roomId }] });
    // Says so when the team gets the song along with the set: from now on everyone there can open it.
    if (added) toast(t('sets.addedShared', { team: roomLabel(room) }), 'success');
    else toast(t('sets.added'), 'success', { ms: 1500 });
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
      if (s?.data && s.room !== moveTo && !store.hasSong(moveTo, s.id) && !out.includes(s.id)) out.push(s.id);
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
      if (s.room !== target && !store.hasSong(target, s.id)) {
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

  let moreOpen = $state(false);
  let deleteOpen = $state(false);
  function remove() {
    store.remove(room, 'set', id);
    deleteOpen = false;
    toast(t('sets.deleted'), 'info', { action: { label: t('common.undo'), run: () => store.restore(room, 'set', id) } });
    back('/sets');
  }

  // Everything the print window needs: the songs in the key and order of the set, and the set itself
  // for the running order and the head of the pages.
  let printOpen = $state(false);
  let printJob = $state<PrintJob | null>(null);
  function print() {
    if (!data) return;
    printJob = setPrintJob(data);
    printOpen = true;
  }

  // Export: the lyrics of all songs for the slides, or the songs as files.
  let exportOpen = $state(false);

  const songCount = $derived(data?.items.filter((i) => i.type === 'song').length ?? 0);
  const playCount = $derived(playItems(data).length);

  // Ctrl+P (⌘P) opens Cantional's print window for the set; the browser's own would print the screen.
  function onKey(e: KeyboardEvent) {
    if (!withMod(e) || e.shiftKey || e.key.toLowerCase() !== 'p') return;
    e.preventDefault();
    if (!dialogOpen()) print();
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="page">
  <header class="head">
    <button class="icon-btn" onclick={() => back('/sets')} aria-label={t('common.back')}><IconBack size={22} /></button>
    <span class="grow"></span>
    {#if data}
      {#if playCount}<a class="btn primary" href={`/set/${room}/${id}/play/0`}><IconPlay size={18} />{t('sets.play')}</a>{/if}
      <!-- Everything else is rare and needs its name to be understood: a menu, not a row of icons. -->
      <button class="icon-btn" onclick={() => (moreOpen = true)} aria-label={t('common.more')} title={t('common.more')}><IconMore size={22} /></button>
    {/if}
  </header>

  {#if !data}
    <div class="empty">
      <p>{t('sets.notFound')}</p>
      <div class="row"><a class="btn" href="/sets">{t('sets.overview')}</a></div>
    </div>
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
      {#if when}<p class="muted when">{when}</p>{/if}
      {#if data.notes}<p class="set-notes">{data.notes}</p>{/if}
    {/if}

    <h2 class="songs-h">{tn('sets.songs', songCount)}</h2>
    {#if canEdit && songCount}<p class="hint">{t('sets.keyHint')}</p>{/if}
    <ol class="items" class:dragging={!!drag} bind:this={listEl}>
      {#each data.items as it, i (it.id)}
        {@const s = songOf(it)}
        {@const open = openItem === it.id}
        <li class="item {it.type}" class:editable={canEdit} class:lifted={drag?.id === it.id} class:open data-item={it.id} style:transform={drag ? `translateY(${drag.id === it.id ? drag.dy : shiftOf(i)}px)` : undefined}>
          {#if canEdit && data.items.length > 1}
            <button
              class="grip"
              type="button"
              aria-label={t('sets.reorder')}
              title={t('sets.reorder')}
              onpointerdown={(e) => startDrag(e, i, it.id)}
              onpointermove={onDragMove}
              onpointerup={(e) => endDrag(e, true)}
              onpointercancel={(e) => endDrag(e, false)}
              onlostpointercapture={(e) => endDrag(e, false)}
              onkeydown={(e) => onGripKey(e, i, it.id)}><IconGrip size={18} /></button>
          {/if}
          {#if it.type === 'song'}
            {@const original = s?.meta?.key}
            <div class="main">
              <a class="song-title" href={playHref(it.id)}>{s?.meta?.title ?? t('sets.missingSong')}</a>
              <!-- What is special about this song today, in one quiet line: the version played, its order here, the note, and the original key if it is played in another one. -->
              {#if s?.meta?.version || it.flow || it.notes || (it.key && original && it.key !== original)}
                <span class="about">
                  {#if s?.meta?.version}<span>{s.meta.version}</span>{/if}
                  {#if it.flow}<span class="flow">{it.flow}</span>{/if}
                  {#if it.notes}<span>{it.notes}</span>{/if}
                  {#if it.key && original && it.key !== original}<span>{t('song.original')}: {original}</span>{/if}
                </span>
              {/if}
            </div>
            <!-- The key has its fixed place at the right edge. Planners choose it right there where the
                 line is long enough; on a phone the line shows it as a field like for readers, and the
                 choice sits with the other details, so the title keeps its room. -->
            {#if canEdit}
              <select class="input key-select wide-only" value={it.key ?? ''} aria-label={t('sets.keyForAll')} title={t('sets.keyForAll')} onchange={(e) => updateItem(i, { key: (e.currentTarget as HTMLSelectElement).value || undefined })}>
                <option value="">{original ?? '–'}</option>
                {#each keysFor(it) as k}<option value={k}>{k}</option>{/each}
              </select>
              {#if it.key || original}<span class="key phone-only">{it.key || original}</span>{/if}
              <button class="icon-btn fold" onclick={() => (openItem = open ? null : it.id)} aria-expanded={open} aria-label={t('sets.details')} title={t('sets.details')}><IconExpand size={20} /></button>
              {#if open}
                {@const versions = versionsOf(it)}
                <div class="opts">
                  {#if versions.length > 1}
                    <label class="field"><span>{t('sets.version')}</span>
                      <select class="input" value={it.songId} onchange={(e) => updateItem(i, { songId: (e.currentTarget as HTMLSelectElement).value, roomId: room })}>
                        {#each versions as v (v.id)}<option value={v.id}>{v.meta?.version || t('sets.versionPlain')}</option>{/each}
                      </select>
                    </label>
                  {/if}
                  <label class="field phone-only"><span>{t('sets.keyForAll')}</span>
                    <select class="input" value={it.key ?? ''} onchange={(e) => updateItem(i, { key: (e.currentTarget as HTMLSelectElement).value || undefined })}>
                      <option value="">{original ?? '–'}</option>
                      {#each keysFor(it) as k}<option value={k}>{k}</option>{/each}
                    </select>
                  </label>
                  <label class="field"><span>{t('sets.flow')}</span>
                    <input class="input" value={it.flow ?? ''} placeholder={s?.data ? flowPlaceholder(s.data.text) : ''} onchange={(e) => updateItem(i, { flow: (e.currentTarget as HTMLInputElement).value.trim() || undefined })} />
                  </label>
                  <label class="field"><span>{t('sets.itemNotes')}</span>
                    <input class="input" value={it.notes ?? ''} onchange={(e) => updateItem(i, { notes: (e.currentTarget as HTMLInputElement).value || undefined })} />
                  </label>
                  <button class="btn small danger" onclick={() => removeItem(i)}><IconTrash size={16} />{t('sets.removeSong')}</button>
                </div>
              {/if}
            {:else if it.key || original}
              <span class="key">{it.key || original}</span>
            {/if}
          {:else if it.type === 'text'}
            {@const href = playHref(it.id)}
            <!-- A text page: its mark in place of a song number, its title, and who speaks, how long and the
                 music under it (or the first words) in the quiet line below. -->
            <span class="tp-mark" aria-hidden="true"><IconTextPage size={18} /></span>
            <div class="main">
              {#if href}
                <a class="song-title" {href}>{it.title || t('text.untitled')}</a>
              {:else}
                <button class="song-title as-link" onclick={() => openText(it.id)}>{it.title || t('text.untitled')}</button>
              {/if}
              {#if it.who || it.minutes || it.music || it.body}
                <span class="about">
                  {#if it.who}<span>{it.who}</span>{/if}
                  {#if it.minutes}<span>{tn('text.minutes', it.minutes)}</span>{/if}
                  {#if it.music}<span>{t('text.musicLabel')} {it.music}</span>{/if}
                  {#if !it.who && !it.minutes && !it.music}<span>{textPreview(it)}</span>{/if}
                </span>
              {/if}
            </div>
            <button class="icon-btn" onclick={() => openText(it.id)} aria-label={canEdit ? t('text.edit') : t('text.read')} title={canEdit ? t('text.edit') : t('text.read')}>
              {#if canEdit}<IconEdit size={19} />{:else}<IconTextPage size={19} />{/if}
            </button>
          {:else if canEdit}
            <input class="input {it.type}-input" value={it.title ?? ''} placeholder={it.type === 'heading' ? t('sets.heading') : t('sets.note')} aria-label={it.type === 'heading' ? t('sets.heading') : t('sets.note')} onchange={(e) => updateItem(i, { title: (e.currentTarget as HTMLInputElement).value })} />
            <button class="icon-btn" onclick={() => removeItem(i)} aria-label={t('common.remove')} title={t('common.remove')}><IconTrash size={18} /></button>
          {:else}
            <div class={it.type === 'heading' ? 'heading-text' : 'note-text'}>{it.title}</div>
          {/if}
        </li>
      {/each}
    </ol>

    {#if canEdit}
      <div class="row add">
        <button class="btn" class:primary={!songCount} onclick={() => (pickOpen = true)}><IconPlus size={18} />{t('sets.addSong')}</button>
        <button class="btn" onclick={() => addText('heading')}><IconPlus size={18} />{t('sets.heading')}</button>
        <button class="btn" onclick={() => addText('note')}><IconPlus size={18} />{t('sets.note')}</button>
        <button class="btn" onclick={addTextPage}><IconPlus size={18} />{t('sets.textPage')}</button>
      </div>
    {/if}
  {/if}
</div>

<Sheet bind:open={pickOpen} title={t('sets.addSong')} onclose={() => (pickRows = PICK_ROWS)}>
  <div class="pick-rooms"><RoomChips bind:value={pickRoom} all /></div>
  <label class="search">
    <IconSearch size={18} />
    <input type="search" class="input" bind:value={query} placeholder={t('library.search')} aria-label={t('library.search')} autofocus />
  </label>
  <ul class="list">
    {#each candidates.slice(0, pickRows) as c (c.id)}
      <li>
        <button class="list-row pick" onclick={() => addSong(c)}>
          <SongLine song={c} libs={pickLibs?.get(c.id)} narrow />
          <!-- On a phone this window covers the notices: the tick says that the song is in the set now. -->
          {#if inSet.has(c.id)}<span class="in-set" role="img" aria-label={t('sets.inSet')} title={t('sets.inSet')}><IconCheck size={18} /></span>{:else}<IconPlus size={18} />{/if}
        </button>
      </li>
    {:else}
      <li class="muted">{query ? t('library.noMatch') : t('library.empty')}</li>
    {/each}
    {#if candidates.length > pickRows}<li class="more" aria-hidden="true" {@attach showMore}></li>{/if}
  </ul>
</Sheet>

<Sheet bind:open={moreOpen} title={data?.title ?? t('common.more')}>
  <ul class="list menu">
    <li><button class="list-row" onclick={() => { moreOpen = false; print(); }}><IconPrint size={18} />{t('song.print')}</button></li>
    <li><button class="list-row" onclick={() => { moreOpen = false; exportOpen = true; }}><IconDownload size={18} />{t('song.export')}</button></li>
    {#if data && entity && !isPast(entity)}
      <!-- Everyone, also without planning rights, can put a set away for themselves (past ones are archived anyway). -->
      <li>
        <button class="list-row" onclick={() => { moreOpen = false; toggleHidden(); }}>
          {#if hidden}<IconUnarchive size={18} />{:else}<IconArchive size={18} />{/if}
          <span class="grow"><span class="title">{hidden ? t('sets.unhide') : t('sets.hide')}</span>{#if !hidden}<span class="sub">{t('sets.hideHint')}</span>{/if}</span>
        </button>
      </li>
    {/if}
    {#if canEdit}
      <li><button class="list-row" onclick={() => { moreOpen = false; duplicate(); }}><IconCopy size={18} />{t('sets.duplicate')}</button></li>
      <li><button class="list-row danger" onclick={() => { moreOpen = false; deleteOpen = true; }}><IconTrash size={18} />{t('sets.delete')}</button></li>
    {/if}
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

<PrintSheet bind:open={printOpen} job={printJob} team={room} />
{#if data}<SetExportSheet bind:open={exportOpen} set={data} />{/if}

<TextPageSheet bind:open={textOpen} item={textItem} {canEdit} playHref={textId ? playHref(textId) : undefined} onsave={saveText} onremove={removeText} onclose={textClosed} />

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
  .when {
    margin: var(--s1) 0 0;
  }
  .set-notes {
    margin: var(--s3) 0 0;
    white-space: pre-wrap;
  }
  .songs-h {
    margin: var(--s6) 0 var(--s2);
  }
  /* The set as one list on one surface: a line per entry, like a printed order of service. */
  .items {
    list-style: none;
    margin: var(--s4) 0 0;
    padding: 0;
    counter-reset: n;
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--surface);
  }
  .item {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2) var(--s3);
    min-height: calc(60px * var(--ui));
    padding: var(--s2) var(--s4);
    background: var(--surface);
  }
  /* A planner's line ends in a button, whose own space adds to the margin. */
  .item.editable {
    padding-right: var(--s3);
  }
  .item + .item {
    border-top: 1px solid var(--border);
  }
  .item:first-child {
    border-radius: var(--r-lg) var(--r-lg) 0 0;
  }
  .item:last-child {
    border-radius: 0 0 var(--r-lg) var(--r-lg);
  }
  .item:only-child {
    border-radius: var(--r-lg);
  }
  .item.song {
    counter-increment: n;
  }
  .item.song::before {
    content: counter(n);
    width: 1.4em;
    font-weight: 700;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    flex: none;
  }
  .item.heading {
    background: var(--surface-2);
  }
  /* The grip comes first, also before the song number (a ::before box). */
  .grip {
    order: -1;
    flex: none;
    display: grid;
    place-items: center;
    width: 32px;
    height: 44px;
    margin: 0 -4px 0 -10px;
    padding: 0;
    border: 0;
    border-radius: var(--r);
    background: none;
    color: var(--muted);
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .grip:hover {
    color: var(--text);
    background: var(--surface-2);
  }
  .dragging,
  .dragging .grip {
    cursor: grabbing;
    user-select: none;
    -webkit-user-select: none;
  }
  .dragging .item {
    transition: transform 0.16s ease;
  }
  .dragging .item.lifted {
    transition: none;
    position: relative;
    z-index: 2;
    border-radius: var(--r);
    outline: 1px solid var(--accent);
    box-shadow: 0 10px 28px rgb(0 0 0 / 0.18);
  }
  @media (prefers-reduced-motion: reduce) {
    .dragging .item {
      transition: none;
    }
  }
  .main {
    flex: 1 1 0;
    min-width: 0;
    display: grid;
    gap: 1px;
  }
  /* The padding makes the title as tall to tap as a button; the margin takes it out of the layout again. */
  .song-title {
    padding: 9px 0;
    margin: -9px 0;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.08rem;
    line-height: 1.3;
    text-decoration: none;
  }
  .song-title:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .about {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s3);
    font-size: 0.88rem;
    color: var(--muted);
  }
  .about .flow {
    font-weight: 700;
  }
  /* Every key in the list as wide as a two-letter one (Gm), so they stand as one column; only the rare
     three-letter keys (C#m) are a little wider. */
  .items .key {
    flex: none;
    min-width: 2.8em;
  }
  .key-select {
    flex: none;
    width: auto;
    min-width: 4.6rem;
    font-weight: 700;
  }
  .phone-only {
    display: none;
  }
  @media (max-width: 600px) {
    .wide-only {
      display: none;
    }
    .key.phone-only {
      display: inline-flex;
    }
    .field.phone-only {
      display: grid;
    }
    /* Every pixel of the line goes to the title. Planners' lines end in the details button, whose own
       space is the margin at the right; readers' lines end in the key, which needs the same margin as
       the number at the left. */
    .item {
      gap: var(--s2);
      padding-left: var(--s3);
      padding-right: var(--s3);
    }
    .item.editable {
      padding-right: var(--s1);
    }
    .item.song::before {
      width: 1.2em;
    }
    .grip {
      width: 28px;
      margin-left: -8px;
    }
  }
  .fold :global(svg) {
    transition: transform var(--fast);
  }
  .fold[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .item.open {
    background: var(--surface-2);
  }
  .opts {
    flex: 1 1 100%;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
    gap: 0 var(--s4);
    padding: var(--s2) 0 var(--s2);
  }
  .opts .btn {
    justify-self: start;
    grid-column: 1 / -1;
  }
  /* A text page's mark stands where a song has its number. */
  .tp-mark {
    display: flex;
    width: 1.4em;
    flex: none;
    color: var(--muted);
  }
  @media (max-width: 600px) {
    .tp-mark {
      width: 1.2em;
    }
  }
  .as-link {
    justify-self: start;
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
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
    color: var(--muted);
  }
  .add {
    margin-top: var(--s4);
  }
  .search {
    position: relative;
    display: flex;
    align-items: center;
    margin-bottom: var(--s3);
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
  .pick-rooms > :global(*) {
    margin-bottom: var(--s3);
  }
  .pick > :global(svg) {
    flex: none;
  }
  .in-set {
    display: flex;
    flex: none;
    color: var(--ok);
  }
  .more {
    height: 1px;
  }
  /* Background stays with the global button.list-row rules, so hovering shows the row. */
  .menu .list-row {
    font-weight: 600;
  }
  .menu .list-row .title {
    font-weight: 600;
  }
  .menu .danger {
    color: var(--danger);
  }
</style>
