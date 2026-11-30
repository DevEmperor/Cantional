<script lang="ts">
  import { importText, keyChoices, parse, parseKey, setMetaInText, suggestCapo, languages as songLanguages, type Notation } from '@cantional/cantio';
  import { BASE_CSS, profileCss, renderSong, sectionLabel, type RenderMode } from '@cantional/render';
  import type { PrefData, SetData, SongData } from '@cantional/sync';
  import { onMount, untrack } from 'svelte';
  import Sheet from '../components/Sheet.svelte';
  import { formatTime, t } from '../lib/i18n.svelte.ts';
  import {
    IconBack,
    IconCopy,
    IconDisplay,
    IconDownload,
    IconEdit,
    IconExitFullscreen,
    IconFullscreen,
    IconHistory,
    IconMinus,
    IconMore,
    IconNext,
    IconPlus,
    IconPrint,
    IconRestore,
    IconTrash,
  } from '../lib/icons.ts';
  import { allProfiles, currentProfile } from '../lib/profiles.ts';
  import { back, navigate } from '../lib/router.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { exportSong, printSongs, renderTexts } from '../lib/songs.ts';
  import { store } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import { uid } from '../lib/util.ts';

  let { room, id, setRoom, setId, index = 0 }: { room: string; id: string; setRoom?: string; setId?: string; index?: number } = $props();

  // ---------- Data ----------
  const set = $derived.by(() => {
    store.version;
    return setId && setRoom ? store.get<SetData>(setRoom, 'set', setId) : undefined;
  });
  const setSongs = $derived(set?.data?.items.filter((i) => i.type === 'song' && i.songId) ?? []);
  const item = $derived(setSongs[index]);
  const songRoom = $derived(item?.roomId ?? room);
  const songId = $derived(item?.songId ?? id);

  const entity = $derived.by(() => {
    store.version;
    return store.get<SongData>(songRoom, 'song', songId) ?? store.findSong(songId);
  });
  const text = $derived(entity?.data?.text ?? '');
  const song = $derived(parse(text));
  const canEdit = $derived(!!entity && store.canWrite(entity.room, 'song'));

  const pref = $derived.by((): PrefData => {
    store.version;
    return store.get<PrefData>(store.prefRoom, 'pref', songId)?.data ?? {};
  });
  function setPref(patch: Partial<PrefData>) {
    const next: PrefData = { ...pref, ...patch };
    for (const k of Object.keys(next) as (keyof PrefData)[]) if (next[k] === undefined) delete next[k];
    store.put<PrefData>(store.prefRoom, 'pref', songId, next);
  }

  const profile = $derived.by(() => {
    store.version;
    settings.profileId;
    settings.theme;
    return currentProfile();
  });

  // ---------- Rendering ----------
  const SOURCE = '__source';
  let changed = $state<Set<string>>(new Set());
  const songKey = $derived(song.meta.find((m) => m.name === 'key')?.value);
  const targetKey = $derived(item?.key || pref.key || undefined);
  const mode = $derived<RenderMode>(profile.chord.visible ? ((pref as any).mode ?? 'full') : 'lyrics');
  const langs = $derived(songLanguages(song));

  const result = $derived(
    renderSong(song, {
      targetKey,
      semitones: targetKey ? 0 : (pref.semitones ?? 0),
      capo: pref.capo ?? 0,
      notation: (pref.notation as Notation) || settings.notation,
      unicode: settings.unicode,
      simplify: pref.simplify,
      // Set order first, then the personal choice; by default the song's own {flow}, if it has one.
      flow: item?.flow ? item.flow : pref.flow === SOURCE ? null : (pref.flow ?? ''),
      languages: pref.language ? pref.language.split(',') : [],
      instrument: settings.instrument || undefined,
      texts: renderTexts(),
      map: profile.map.visible,
      mode,
      changed,
    }),
  );
  const css = $derived(BASE_CSS + profileCss(profile, '.ct-view'));
  const fontScale = $derived(pref.fontScale ?? 1);

  // ---------- Paging ----------
  let viewer: HTMLElement | undefined = $state();
  let chart: HTMLElement | undefined = $state();
  let flow: HTMLElement | undefined = $state();
  let vw = $state(0);
  let vh = $state(0);
  let page = $state(0);
  let pages = $state(1);
  let chrome = $state(true);
  const paged = $derived(settings.pageMode === 'pages');
  const pad = $derived(profile.page.padding);
  const gap = 32;
  const fontPx = $derived(profile.page.size * fontScale);
  const contentW = $derived(Math.max(100, vw - 2 * pad));
  const cols = $derived(profile.page.columns || Math.max(1, Math.floor((contentW + gap) / (profile.page.columnWidth * fontPx + gap))));
  const colW = $derived((contentW - (cols - 1) * gap) / cols);
  const step = $derived(contentW + gap);

  function measure() {
    if (!chart || !paged) {
      pages = 1;
      return;
    }
    // The last section tells how many pages the columns need (scrollWidth can lag behind).
    // The last section tells how many pages the columns need.
    const secs = chart.querySelectorAll<HTMLElement>('.ct-sec, .ct-foot');
    const last = secs[secs.length - 1];
    pages = Math.max(1, last ? Math.floor((last.offsetLeft - pad + 1) / step) + 1 : 1);
    if (page > pages - 1) page = pages - 1;
  }

  function goPage(p: number) {
    page = Math.max(0, Math.min(pages - 1, p));
  }

  // Keep the reading position when the song changes under us.
  let anchor: { sid: string; step: string; top: number } | null = null;
  $effect.pre(() => {
    result.html;
    untrack(() => {
      if (!chart) return;
      const secs = chart.querySelectorAll<HTMLElement>('.ct-sec');
      for (const s of secs) {
        const r = s.getBoundingClientRect();
        const visible = paged ? r.left >= -2 : r.bottom > 80;
        if (visible) {
          anchor = { sid: s.dataset.sid ?? '', step: s.dataset.step ?? '', top: paged ? 0 : r.top };
          return;
        }
      }
    });
  });
  $effect(() => {
    result.html;
    vw;
    vh;
    cols;
    untrack(() => {
      measure();
      requestAnimationFrame(() => measure());
      if (!anchor || !chart) return;
      const el =
        chart.querySelector<HTMLElement>(`.ct-sec[data-step="${anchor.step}"][data-sid="${CSS.escape(anchor.sid)}"]`) ??
        chart.querySelector<HTMLElement>(`.ct-sec[data-sid="${CSS.escape(anchor.sid)}"]`);
      if (el) {
        if (paged) goPage(Math.floor((el.offsetLeft - pad) / step));
        else window.scrollBy(0, el.getBoundingClientRect().top - anchor.top);
      }
      anchor = null;
    });
  });

  $effect(() => {
    // New song in the set: start at the top.
    songId;
    untrack(() => {
      page = 0;
      window.scrollTo(0, 0);
    });
  });

  // ---------- Navigation ----------
  function next() {
    measure();
    if (paged && page < pages - 1) return goPage(page + 1);
    if (!paged && innerHeight + scrollY < document.documentElement.scrollHeight - 8) {
      window.scrollBy({ top: innerHeight * 0.8, behavior: motion ? 'smooth' : 'auto' });
      return;
    }
    void changeSong(1);
  }
  function prev() {
    if (paged && page > 0) return goPage(page - 1);
    if (!paged && scrollY > 4) {
      window.scrollBy({ top: -innerHeight * 0.8, behavior: motion ? 'smooth' : 'auto' });
      return;
    }
    void changeSong(-1);
  }

  // ---------- Moving between songs and pages (slide, like turning cards) ----------
  const motion = $derived(!settings.reduceMotion && !(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches));
  const canSong = (d: number) => !!set && index + d >= 0 && index + d < setSongs.length;
  /** Finger offset of the current page while swiping. */
  let dragX = $state(0);
  /** Offset and opacity of the whole song while it slides out or in. */
  let songX = $state(0);
  let songOpacity = $state(1);
  let dragging = $state(false);
  let songAnim = $state(false);
  let swapping = $state(false);
  let busy = false;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  async function changeSong(d: 1 | -1) {
    if (busy || !canSong(d)) {
      songX = 0;
      return;
    }
    const url = `/set/${setRoom}/${setId}/play/${index + d}`;
    if (!motion) {
      navigate(url, { replace: true });
      return;
    }
    busy = true;
    // Out: the song leaves towards the side the finger went.
    songAnim = true;
    songX = -d * Math.max(vw, 320);
    songOpacity = 0;
    await wait(170);
    // Swap without animation, then the next one comes in from the other side.
    songAnim = false;
    swapping = true;
    navigate(url, { replace: true });
    songX = d * Math.min(vw * 0.35, 180);
    await frame();
    swapping = false;
    songAnim = true;
    songX = 0;
    songOpacity = 1;
    await wait(240);
    songAnim = false;
    busy = false;
  }

  let swipe: { x: number; y: number; t: number; id: number; axis: 'x' | 'y' | null } | null = null;
  let swiped = false;
  /** What a horizontal move at this offset turns: a page of this song, or the song itself. */
  function swipeTarget(dx: number): 'page' | 'song' {
    if (paged && dx < 0 && page < pages - 1) return 'page';
    if (paged && dx > 0 && page > 0) return 'page';
    return 'song';
  }
  function onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' || busy || anyOpen) return;
    if ((e.target as HTMLElement).closest('a, button, input, select, textarea')) return;
    measure();
    swipe = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, axis: null };
  }
  function onPointerMove(e: PointerEvent) {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    if (!swipe.axis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      swipe.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
      if (swipe.axis === 'x') {
        dragging = true;
        try {
          viewer?.setPointerCapture(e.pointerId);
        } catch {
          // Pointer already gone; the up event still arrives on the viewer.
        }
      }
    }
    if (swipe.axis !== 'x') return;
    if (swipeTarget(dx) === 'page') {
      dragX = dx;
      songX = 0;
    } else {
      dragX = 0;
      // At the first or last song the content only gives a little (rubber band).
      songX = canSong(dx < 0 ? 1 : -1) ? dx : dx * 0.25;
    }
  }
  function onPointerUp(e: PointerEvent) {
    if (!swipe || e.pointerId !== swipe.id) return;
    const s = swipe;
    swipe = null;
    if (s.axis !== 'x') return;
    swiped = true;
    dragging = false;
    const dx = e.clientX - s.x;
    const fast = Math.abs(dx) > 30 && Math.abs(dx) / Math.max(1, e.timeStamp - s.t) > 0.45;
    const far = Math.abs(dx) > Math.min(120, vw * 0.18);
    const d: 1 | -1 = dx < 0 ? 1 : -1;
    if (fast || far) {
      if (swipeTarget(dx) === 'page') {
        dragX = 0;
        goPage(page + d);
      } else void changeSong(d);
    } else {
      dragX = 0;
      songX = 0;
    }
  }
  function onPointerCancel() {
    swipe = null;
    dragging = false;
    dragX = 0;
    songX = 0;
  }

  function onKey(e: KeyboardEvent) {
    if (anyOpen || (e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) {
      e.preventDefault();
      next();
    } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) {
      e.preventDefault();
      prev();
    } else if (e.key === 'Escape' && !chrome) chrome = true;
  }

  function onTap(e: MouseEvent) {
    const target = e.target as HTMLElement;
    const mapBtn = target.closest<HTMLElement>('.ct-map-item');
    if (mapBtn) {
      const el = chart?.querySelector<HTMLElement>(`.ct-sec[data-step="${mapBtn.dataset.step}"]`);
      if (el) {
        if (paged) goPage(Math.floor((el.offsetLeft - pad) / step));
        else el.scrollIntoView({ behavior: settings.reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
      return;
    }
    if (target.closest('a, button, input, select')) return;
    // A swipe ends with a click on some devices: that is not a tap.
    if (swiped) {
      swiped = false;
      return;
    }
    // Tapping never hides anything; it only brings hidden bars back.
    if (!chrome) {
      chrome = true;
      return;
    }
    if (!settings.tapZones) return;
    const x = e.clientX / innerWidth;
    const left = settings.leftHanded ? x > 0.7 : x < 0.3;
    const right = settings.leftHanded ? x < 0.3 : x > 0.7;
    if (left) prev();
    else if (right) next();
  }

  // ---------- Keep the screen on ----------
  let lock: any = null;
  async function wake() {
    if (!settings.keepAwake || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    try {
      lock = await (navigator as any).wakeLock.request('screen');
    } catch {
      // Not allowed (battery saver) – ignore.
    }
  }

  let fullscreen = $state(false);
  function toggleFullscreen() {
    const doc = document as any;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc);
    else {
      const el = document.documentElement as any;
      const req = el.requestFullscreen ?? el.webkitRequestFullscreen;
      if (req) req.call(el)?.catch?.(() => (chrome = false));
      else chrome = false;
    }
  }

  onMount(() => {
    void wake();
    const vis = () => document.visibilityState === 'visible' && void wake();
    const fs = () => (fullscreen = !!((document as any).fullscreenElement || (document as any).webkitFullscreenElement));
    document.addEventListener('visibilitychange', vis);
    document.addEventListener('fullscreenchange', fs);
    document.addEventListener('webkitfullscreenchange', fs);
    const off = store.on((e) => {
      if (e.kind !== 'song' || e.id !== songId) return;
      if (e.type === 'change' && e.summary) {
        const who = e.by?.name ?? '?';
        if (e.summary.deleted) toast(t('change.songDeleted', { who }), 'change');
        else {
          changed = new Set(e.summary.sections ?? []);
          const parts: string[] = [];
          if (e.summary.sections?.length) {
            const labels = e.summary.sections.map((sid) => {
              const [id, lang] = sid.split('-');
              const sec = song.sections.find((s) => s.id === id && s.ref === undefined && (s.lang ?? '') === (lang ?? ''));
              const name = sec ? sectionLabel(sec, renderTexts()) || id : id;
              return lang ? `${name} (${lang.toUpperCase()})` : name;
            });
            parts.push([...new Set(labels)].join(', '));
          }
          if (e.summary.flow) parts.push(t('change.flow'));
          if (e.summary.key) parts.push(t('change.key', { to: e.summary.key.to ?? '–' }));
          if (e.summary.meta && !parts.length) parts.push(t('change.details'));
          toast(t('change.songBy', { who, what: parts.join(' · ') || t('change.details') }), 'change');
          setTimeout(() => (changed = new Set()), 5000);
        }
      }
    });
    return () => {
      document.removeEventListener('visibilitychange', vis);
      document.removeEventListener('fullscreenchange', fs);
      document.removeEventListener('webkitfullscreenchange', fs);
      off();
      lock?.release?.();
    };
  });

  // ---------- Sheets ----------
  let keyOpen = $state(false);
  let displayOpen = $state(false);
  let moreOpen = $state(false);
  let historyOpen = $state(false);
  let addOpen = $state(false);
  let deleteOpen = $state(false);
  const anyOpen = $derived(keyOpen || displayOpen || moreOpen || historyOpen || addOpen || deleteOpen);

  const minor = $derived(parseKey(songKey)?.minor ?? false);
  const keys = $derived(keyChoices(minor));
  const sounding = $derived(result.display.key(result.display.soundingKey));

  function transpose(delta: number) {
    if (item?.key) return toast(t('song.setKeyHint'), 'info');
    setPref({ key: undefined, semitones: (((pref.semitones ?? 0) + delta + 18) % 12) - 6 });
  }

  let history = $state<Array<{ rev: number; by: { name: string } | null; at: number }>>([]);
  let preview = $state<{ rev: number; text: string } | null>(null);
  async function openHistory() {
    moreOpen = false;
    historyOpen = true;
    preview = null;
    history = [];
    try {
      const res: any = await store.request(entity!.room, { t: 'history', op: uid(12), kind: 'song', id: songId });
      history = res.revisions ?? [];
    } catch {
      toast(t('song.historyOffline'), 'error');
    }
  }
  async function showRevision(rev: number) {
    try {
      const res: any = await store.request(entity!.room, { t: 'revision', op: uid(12), kind: 'song', id: songId, rev });
      preview = { rev, text: res.data?.text ?? '' };
    } catch {
      toast(t('song.historyOffline'), 'error');
    }
  }
  function restoreRevision() {
    if (!preview || !entity?.data) return;
    store.put<SongData>(entity.room, 'song', songId, { ...entity.data, text: preview.text });
    historyOpen = false;
    toast(t('song.restored'), 'success');
  }
  function restoreOriginal() {
    const o = entity?.data?.origin;
    if (!o || !entity?.data) return;
    store.put<SongData>(entity.room, 'song', songId, { ...entity.data, text: importText(o.text).text });
    moreOpen = false;
    toast(t('song.originalRestored'), 'success');
  }

  const writableSets = $derived.by(() => {
    store.version;
    return store.rooms.flatMap((r) => (store.canWrite(r.id, 'set') ? store.list<SetData>(r.id, 'set').map((s) => ({ room: r.id, e: s })) : []));
  });
  function addToSet(sRoom: string, sId: string) {
    const s = store.get<SetData>(sRoom, 'set', sId);
    if (!s?.data) return;
    store.put<SetData>(sRoom, 'set', sId, {
      ...s.data,
      items: [...s.data.items, { id: uid(10), type: 'song', songId, roomId: entity?.room }],
    });
    addOpen = false;
    toast(t('song.addedToSet', { set: s.data.title }), 'success');
  }

  /**
   * Own version of this song (other title, other arrangement for another occasion). The copy
   * goes into the same library, or the personal one if the user may not add songs there.
   */
  function duplicate() {
    if (!entity?.data) return;
    moreOpen = false;
    const target = store.canWrite(entity.room, 'song') ? entity.room : store.prefRoom;
    const title = song.meta.find((m) => m.name === 'title')?.value ?? t('song.untitled');
    const { origin: _, ...data } = $state.snapshot(entity.data) as SongData;
    const newId = uid();
    store.put<SongData>(target, 'song', newId, { ...data, text: setMetaInText(data.text, 'title', `${title} (${t('sets.copy')})`) });
    toast(target === entity.room ? t('song.duplicated') : t('song.duplicatedPersonal'), 'success');
    navigate(`/song/${target}/${newId}/edit`);
  }

  function remove() {
    if (!entity) return;
    store.remove(entity.room, 'song', songId);
    deleteOpen = false;
    toast(t('song.deleted'), 'info', { action: { label: t('common.undo'), run: () => store.restore(entity!.room, 'song', songId) } });
    back('/library');
  }

  function print() {
    moreOpen = false;
    printSongs([{ text, opts: { targetKey, semitones: targetKey ? 0 : pref.semitones, capo: pref.capo, notation: (pref.notation as Notation) || settings.notation, unicode: settings.unicode, flow: item?.flow ? item.flow : pref.flow === SOURCE ? null : (pref.flow ?? '') } }]);
  }

  const backHref = $derived(set ? `/set/${setRoom}/${setId}` : '/library');
  const nextTitle = $derived.by(() => {
    const n = setSongs[index + 1];
    if (!n?.songId) return '';
    return store.findSong(n.songId, n.roomId)?.meta?.title ?? '';
  });
</script>

<svelte:window onkeydown={onKey} />
<svelte:head>
  <title>{result.steps.length ? (song.meta.find((m) => m.name === 'title')?.value ?? 'Cantional') : 'Cantional'}</title>
</svelte:head>

{@html `<style>${css}</style>`}

<div class="view" class:paged style:background={profile.page.background}>
  {#if chrome}
    <header class="bar">
      <button class="icon-btn" onclick={() => back(backHref)} aria-label={t('common.back')}><IconBack size={22} /></button>
      <div class="title grow">
        <strong>{song.meta.find((m) => m.name === 'title')?.value ?? t('song.untitled')}</strong>
        {#if set}<span class="muted small">{index + 1} / {setSongs.length} · {set.data?.title}</span>{/if}
      </div>
      <button class="tool key-btn" onclick={() => (keyOpen = true)} aria-label={t('song.keyAndCapo')}>
        <span class="tool-label">{t('song.key')}</span>
        <strong>{sounding || '–'}</strong>
        {#if pref.capo}<span class="capo">{t('song.capoShort', { n: pref.capo })}</span>{/if}
      </button>
      <button class="tool" onclick={() => (displayOpen = true)} aria-label={t('song.display')}>
        <IconDisplay size={20} /><span class="tool-label">{t('song.display')}</span>
      </button>
      {#if canEdit}
        <a class="tool" href={`/song/${entity?.room}/${songId}/edit`} aria-label={t('common.edit')}>
          <IconEdit size={20} /><span class="tool-label">{t('common.edit')}</span>
        </a>
      {/if}
      <button class="tool hide-sm" onclick={toggleFullscreen} aria-label={t('song.fullscreen')}>
        {#if fullscreen}<IconExitFullscreen size={20} />{:else}<IconFullscreen size={20} />{/if}
      </button>
      <button class="tool" onclick={() => (moreOpen = true)} aria-label={t('common.more')}><IconMore size={20} /></button>
    </header>
  {/if}

  {#if !entity}
    <div class="empty">{store.ready ? t('song.notFound') : t('common.loading')}</div>
  {:else}
    <div
      class="viewer"
      bind:this={viewer}
      bind:clientWidth={vw}
      bind:clientHeight={vh}
      onclick={onTap}
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      onpointercancel={onPointerCancel}
      role="presentation"
    >
      <div
        bind:this={chart}
        class="ct ct-view"
        class:pages-mode={paged}
        class:song-anim={songAnim}
        style:--ct-size="{fontPx}px"
        style:--ct-cols={paged ? undefined : String(profile.page.columns || 1)}
        style:--ct-colw={paged ? undefined : 'auto'}
        style:height={paged ? `${vh}px` : undefined}
        style:transform={songX ? `translateX(${songX}px)` : undefined}
        style:opacity={songOpacity < 1 ? songOpacity : undefined}
      >
        <div
          bind:this={flow}
          class="ct-flow"
          class:still={dragging || swapping || !motion}
          style:height={paged ? `${Math.max(100, vh - 2 * pad)}px` : undefined}
          style:column-width={paged ? `${colW}px` : undefined}
          style:column-gap={paged ? `${gap}px` : undefined}
          style:transform={paged && (page || dragX) ? `translateX(${-page * step + dragX}px)` : undefined}
        >
          {@html result.html}
        </div>
      </div>
    </div>
    {#if paged && pages > 1}
      <div class="pager" class:above={!!set && chrome} aria-hidden="true">{page + 1} / {pages}</div>
    {/if}
  {/if}

  {#if set && chrome}
    <nav class="setnav">
      <button class="btn small" disabled={index === 0} onclick={() => changeSong(-1)}><IconBack size={16} />{t('song.prev')}</button>
      <button class="btn small" disabled={index >= setSongs.length - 1} onclick={() => changeSong(1)}>
        <span class="next-title">{nextTitle ? t('song.nextIs', { title: nextTitle }) : t('song.next')}</span><IconNext size={16} />
      </button>
    </nav>
  {/if}
</div>

<Sheet bind:open={keyOpen} title={t('song.keyAndCapo')}>
  {#if item?.key}<p class="notice small">{t('song.setKeyInfo', { key: item.key })}</p>{/if}
  <div class="field">
    <span>{t('song.key')} {songKey ? `(${t('song.original')}: ${songKey})` : ''}</span>
    <div class="row">
      <button class="icon-btn" onclick={() => transpose(-1)} aria-label={t('song.down')} disabled={!!item?.key}><IconMinus size={20} /></button>
      <select class="input grow" value={targetKey ?? ''} disabled={!!item?.key || !songKey} onchange={(e) => setPref({ key: (e.currentTarget as HTMLSelectElement).value || undefined, semitones: 0 })}>
        <option value="">{songKey ? t('song.originalKey', { key: songKey }) : t('song.noKey')}</option>
        {#each keys as k}<option value={k}>{k}</option>{/each}
      </select>
      <button class="icon-btn" onclick={() => transpose(1)} aria-label={t('song.up')} disabled={!!item?.key}><IconPlus size={20} /></button>
    </div>
    {#if !targetKey && pref.semitones}<span class="muted small">{t('song.semitones', { n: pref.semitones > 0 ? '+' + pref.semitones : pref.semitones })}</span>{/if}
  </div>
  <div class="field">
    <span>{t('song.capo')}</span>
    <div class="row">
      <select class="input grow" value={String(pref.capo ?? 0)} onchange={(e) => setPref({ capo: Number((e.currentTarget as HTMLSelectElement).value) || undefined })}>
        {#each Array(10) as _, n}<option value={String(n)}>{n === 0 ? t('song.noCapo') : t('song.capoN', { n })}</option>{/each}
      </select>
      <button class="btn small" onclick={() => setPref({ capo: suggestCapo(song, targetKey, targetKey ? 0 : (pref.semitones ?? 0)) || undefined })}>{t('song.suggestCapo')}</button>
    </div>
    {#if pref.capo}<span class="muted small">{t('song.shapes', { key: result.display.key(result.display.shapeKey) })}</span>{/if}
  </div>
  <div class="field">
    <span>{t('song.notation')}</span>
    <select class="input" value={pref.notation ?? ''} onchange={(e) => setPref({ notation: (e.currentTarget as HTMLSelectElement).value || undefined })}>
      <option value="">{t('song.notationDefault', { name: t('notation.' + settings.notation) })}</option>
      {#each ['english', 'german', 'nashville', 'roman', 'solfege'] as n}<option value={n}>{t('notation.' + n)}</option>{/each}
    </select>
  </div>
  <label class="switch">
    <span class="text">{t('song.simplify')}<small>{t('song.simplifyHint')}</small></span>
    <input type="checkbox" checked={!!pref.simplify} onchange={(e) => setPref({ simplify: (e.currentTarget as HTMLInputElement).checked || undefined })} />
  </label>
  <p class="hint personal">{t('song.personalHint')}</p>
</Sheet>

<Sheet bind:open={displayOpen} title={t('song.display')}>
  <div class="field">
    <span>{t('display.profile')}</span>
    <div class="row">
      <select class="input grow" bind:value={settings.profileId}>
        <option value="auto">{t('display.auto')}</option>
        {#each allProfiles() as p (p.id)}<option value={p.id}>{p.builtin ? t('profile.' + p.id) : p.name}</option>{/each}
      </select>
      <a class="btn small" href="/settings/style">{t('display.edit')}</a>
    </div>
  </div>
  <div class="field">
    <span>{t('display.size')}</span>
    <div class="row">
      <button class="icon-btn" onclick={() => setPref({ fontScale: Math.max(0.5, Math.round((fontScale - 0.1) * 10) / 10) })} aria-label={t('display.smaller')}><IconMinus size={20} /></button>
      <span class="grow center">{Math.round(fontScale * 100)} %</span>
      <button class="icon-btn" onclick={() => setPref({ fontScale: Math.min(2.5, Math.round((fontScale + 0.1) * 10) / 10) })} aria-label={t('display.larger')}><IconPlus size={20} /></button>
    </div>
  </div>
  <div class="field">
    <span>{t('display.layout')}</span>
    <div class="segmented">
      <button aria-pressed={settings.pageMode === 'pages'} onclick={() => (settings.pageMode = 'pages')}>{t('display.pages')}</button>
      <button aria-pressed={settings.pageMode === 'scroll'} onclick={() => (settings.pageMode = 'scroll')}>{t('display.scroll')}</button>
    </div>
  </div>
  <div class="field">
    <span>{t('display.content')}</span>
    <div class="segmented">
      {#each ['full', 'lyrics', 'chords'] as m}
        <button aria-pressed={mode === m} onclick={() => setPref({ ...({ mode: m === 'full' ? undefined : m } as any) })}>{t('display.mode.' + m)}</button>
      {/each}
    </div>
  </div>
  {#if song.flows.length || item?.flow}
    <div class="field">
      <span>{t('display.flow')}</span>
      {#if item?.flow}
        <p class="muted small">{t('display.setFlow', { flow: item.flow })}</p>
      {:else}
        <select class="input" value={pref.flow ?? ''} onchange={(e) => {
          const v = (e.currentTarget as HTMLSelectElement).value;
          setPref({ flow: v === '' ? undefined : v });
        }}>
          {#each song.flows as f}<option value={f.name}>{f.name ? f.name : t('display.flowDefault')}: {f.raw}</option>{/each}
          <option value={SOURCE}>{t('display.flowSource')}</option>
        </select>
      {/if}
    </div>
  {/if}
  {#if langs.length}
    <div class="field">
      <span>{t('display.language')}</span>
      <select class="input" value={pref.language ?? ''} onchange={(e) => setPref({ language: (e.currentTarget as HTMLSelectElement).value || undefined })}>
        <option value="">{t('display.original')}</option>
        {#each langs as l}
          <option value={l}>{l.toUpperCase()}</option>
          <option value={',' + l}>{t('display.originalPlus', { lang: l.toUpperCase() })}</option>
        {/each}
      </select>
    </div>
  {/if}
  <div class="field">
    <span>{t('display.cues')}</span>
    <select class="input" bind:value={settings.instrument}>
      <option value="">{t('display.cuesAll')}</option>
      <option value="none">{t('display.cuesNone')}</option>
      {#each ['drums', 'bass', 'guitar', 'keys', 'vocals', 'tech'] as i}<option value={i}>{t('instrument.' + i)}</option>{/each}
    </select>
  </div>
</Sheet>

<Sheet bind:open={moreOpen} title={t('common.more')}>
  <ul class="list menu">
    <li><button class="list-row" onclick={() => { moreOpen = false; addOpen = true; }}><IconPlus size={18} />{t('song.addToSet')}</button></li>
    <li class="show-sm"><button class="list-row" onclick={() => { moreOpen = false; toggleFullscreen(); }}><IconFullscreen size={18} />{t('song.fullscreen')}</button></li>
    {#if entity?.data}
      <li><button class="list-row" onclick={duplicate}><IconCopy size={18} /><span class="grow">{t('song.duplicate')}<span class="sub">{t('song.duplicateHint')}</span></span></button></li>
    {/if}
    <li><button class="list-row" onclick={print}><IconPrint size={18} />{t('song.print')}</button></li>
    <li><button class="list-row" onclick={() => exportSong(entity?.meta, text, 'chordpro')}><IconDownload size={18} />{t('song.exportChordPro')}</button></li>
    <li><button class="list-row" onclick={() => exportSong(entity?.meta, text, 'cantio')}><IconDownload size={18} />{t('song.exportCantio')}</button></li>
    {#if entity && entity.room !== 'local'}
      <li><button class="list-row" onclick={openHistory}><IconHistory size={18} />{t('song.history')}</button></li>
    {/if}
    {#if canEdit && entity?.data?.origin}
      <li><button class="list-row" onclick={restoreOriginal}><IconRestore size={18} />{t('song.restoreOriginal')}</button></li>
    {/if}
    {#if canEdit}
      <li><button class="list-row danger" onclick={() => { moreOpen = false; deleteOpen = true; }}><IconTrash size={18} />{t('common.delete')}</button></li>
    {/if}
  </ul>
  {#if entity?.by}<p class="muted small">{t('song.lastChange', { who: entity.by.name, when: formatTime(entity.at) })}</p>{/if}
</Sheet>

<Sheet bind:open={addOpen} title={t('song.addToSet')}>
  {#if writableSets.length}
    <ul class="list">
      {#each writableSets as s (s.room + s.e.id)}
        <li><button class="list-row" onclick={() => addToSet(s.room, s.e.id)}><span class="grow title">{s.e.data?.title}</span><span class="muted small">{s.e.data?.date ?? ''}</span></button></li>
      {/each}
    </ul>
  {:else}
    <p class="muted">{t('song.noSets')}</p>
  {/if}
</Sheet>

<Sheet bind:open={historyOpen} title={t('song.history')} wide>
  {#if preview}
    <pre class="rev">{preview.text}</pre>
    <div class="row">
      <button class="btn" onclick={() => (preview = null)}>{t('common.back')}</button>
      {#if canEdit}<button class="btn primary" onclick={restoreRevision}>{t('song.restoreThis')}</button>{/if}
    </div>
  {:else if history.length}
    <ul class="list">
      {#each history as h (h.rev)}
        <li><button class="list-row" onclick={() => showRevision(h.rev)}><span class="grow">{formatTime(h.at)}</span><span class="muted small">{h.by?.name ?? ''}</span></button></li>
      {/each}
    </ul>
  {:else}
    <p class="muted">{t('common.loading')}</p>
  {/if}
</Sheet>

<Sheet bind:open={deleteOpen} title={t('song.deleteTitle')}>
  <p>{t('song.deleteText')}</p>
  {#snippet footer()}
    <button class="btn" autofocus onclick={() => (deleteOpen = false)}>{t('common.cancel')}</button>
    <button class="btn danger" onclick={remove}>{t('common.delete')}</button>
  {/snippet}
</Sheet>

<style>
  .view {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }
  .view.paged {
    height: 100vh;
    overflow: hidden;
  }
  .bar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: calc(6px + env(safe-area-inset-top)) 8px 6px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
  }
  .title {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 0 6px;
    line-height: 1.25;
  }
  .title strong {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .title .small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tool {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 44px;
    height: 44px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--r);
    background: transparent;
    color: inherit;
    font-size: 0.9rem;
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
    flex: none;
  }
  .tool:hover {
    background: var(--surface-2);
  }
  .key-btn {
    border: 1px solid var(--border-strong);
    background: var(--surface);
    padding: 0 12px;
    height: 40px;
  }
  .key-btn strong {
    font-size: 1.05rem;
  }
  .capo {
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--accent);
  }
  @media (max-width: 760px) {
    .tool-label {
      display: none;
    }
  }
  .viewer {
    flex: 1;
    min-height: 0;
    position: relative;
    /* Vertical scrolling and pinch zoom stay with the browser; horizontal swipes turn
       pages and songs. Also stops the double-tap zoom. */
    touch-action: pan-y;
    touch-action: pan-y pinch-zoom;
    /* A song sliding out must not widen the page. */
    contain: paint;
  }
  .ct-view.song-anim {
    transition:
      transform 240ms cubic-bezier(0.22, 0.8, 0.3, 1),
      opacity 200ms ease-out;
  }
  .paged .viewer {
    overflow: hidden;
  }
  .ct-view {
    min-height: 100%;
    user-select: text;
  }
  .ct-view.pages-mode {
    overflow: hidden;
  }
  .pages-mode .ct-flow {
    column-fill: auto;
    transition: transform 280ms cubic-bezier(0.22, 0.8, 0.3, 1);
    will-change: transform;
  }
  .pages-mode .ct-flow.still {
    transition: none;
  }
  .ct-view.pages-mode :global(.ct-body) {
    column-count: auto;
    column-width: auto;
    columns: auto;
  }
  .pager {
    position: fixed;
    right: 0.8rem;
    bottom: calc(0.6rem + env(safe-area-inset-bottom));
    padding: 0.1rem 0.6rem;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.55);
    color: #fff;
    font-size: 0.75rem;
    font-weight: 700;
    pointer-events: none;
    z-index: 5;
  }
  .pager.above {
    bottom: calc(3.6rem + env(safe-area-inset-bottom));
  }
  .setnav {
    position: sticky;
    bottom: 0;
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.4rem 0.6rem calc(0.4rem + env(safe-area-inset-bottom));
    background: var(--surface);
    border-top: 1px solid var(--border);
  }
  .next-title {
    max-width: 40vw;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .menu .list-row {
    width: 100%;
    border: 0;
    background: transparent;
    cursor: pointer;
    font-weight: 600;
    text-align: left;
  }
  .menu .sub {
    font-weight: 400;
    white-space: normal;
  }
  .list-row {
    width: 100%;
    border: 0;
    background: transparent;
    cursor: pointer;
    text-align: left;
  }
  .danger {
    color: var(--danger);
  }
  .center {
    text-align: center;
    font-weight: 700;
  }
  .rev {
    max-height: 50vh;
    overflow: auto;
    font-size: 0.8rem;
    background: var(--surface-2);
    padding: 0.8rem;
    border-radius: var(--radius-sm);
    white-space: pre-wrap;
  }
  @media (max-width: 520px) {
    .hide-sm {
      display: none;
    }
  }
  @media (min-width: 521px) {
    .show-sm {
      display: none;
    }
  }
</style>
