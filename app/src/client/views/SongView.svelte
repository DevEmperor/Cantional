<script lang="ts">
  import { importText, keyChoices, parse, parseKey, setMetaInText, songInfo, suggestCapo, sungText, languages as songLanguages, type Notation } from '@cantional/canti';
  import { BASE_CSS, profileCss, renderSong, sectionLabel, type RenderMode, type RenderNote } from '@cantional/render';
  import { NOTE_COLORS, layerId, type Annotation, type NoteColor, type NoteData, type PrefData, type SetData, type SongData } from '@cantional/sync';
  import AnnotationBar from '../components/AnnotationBar.svelte';
  import AnnotationLayer from '../components/AnnotationLayer.svelte';
  import { AnnotationEditor, isDarkColor, type Layer } from '../lib/annotations.svelte.ts';
  import { onMount, untrack } from 'svelte';
  import Sheet from '../components/Sheet.svelte';
  import { formatDate, formatTime, t } from '../lib/i18n.svelte.ts';
  import {
    IconBack,
    IconCheck,
    IconCopy,
    IconDisplay,
    IconDownload,
    IconEdit,
    IconExitFullscreen,
    IconFullscreen,
    IconHistory,
    IconKeyboard,
    IconLead,
    IconMinus,
    IconMore,
    IconMoveTo,
    IconNext,
    IconPlus,
    IconPrint,
    IconMetronome,
    IconNote,
    IconRestore,
    IconSets,
    IconTextLarger,
    IconTextSmaller,
    IconTrash,
  } from '../lib/icons.ts';
  import SetDrawer from '../components/SetDrawer.svelte';
  import { playIndexOf, playItems } from '../lib/setplay.ts';
  import { TEXT_PAGE_CSS, textPageHtml } from '../lib/textpage.ts';
  import { allProfiles, currentProfile } from '../lib/profiles.ts';
  import { back, navigate } from '../lib/router.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { exportSong, flowText, renameOldMarker, renderTexts } from '../lib/songs.ts';
  import type { PrintJob } from '../lib/print.ts';
  import PrintSheet from '../components/PrintSheet.svelte';
  import SetExportList from '../components/SetExportList.svelte';
  import { setPrintJob } from '../lib/setfiles.ts';
  import { squeezeFoot, unsqueeze } from '../lib/squeeze.ts';
  import { dialogOpen, plain, shortcuts, typing, withMod } from '../lib/shortcuts.svelte.ts';
  import { store } from '../lib/store.svelte.ts';
  import { annotationLayers, renderNotesOf, teamRoomOf, textNotes, type NoteEntry } from '../lib/notes.ts';
  import { roomLabel } from '../lib/rooms.ts';
  import Metronome from '../components/Metronome.svelte';
  import { toast } from '../lib/toasts.svelte.ts';
  import { uid } from '../lib/util.ts';

  let { room, id, setRoom, setId, index = 0 }: { room: string; id: string; setRoom?: string; setId?: string; index?: number } = $props();

  // ---------- Data ----------
  const set = $derived.by(() => {
    store.version;
    return setId && setRoom ? store.get<SetData>(setRoom, 'set', setId) : undefined;
  });
  /** What is played of the set, one after another: its songs and text pages (see lib/setplay). */
  const played = $derived(playItems(set?.data));
  const item = $derived(played[index]);
  /** A text page of the set in this place instead of a song: shown in the same frame, turned the same way. */
  const textPage = $derived(item?.type === 'text' ? item : undefined);
  const songRoom = $derived(item?.roomId ?? room);
  const songId = $derived(textPage ? '' : (item?.songId ?? id));
  /** The entry on screen; a new one starts at the top. */
  const viewKey = $derived(item?.id ?? songId);
  const canEditSet = $derived(!!setRoom && store.canWrite(setRoom, 'set'));

  // ---------- "Band folgt mir": one device leads, the others in the library follow ----------
  /**
   * This device leads: every entry it goes to reaches the others who play this set. Kept in the store, so
   * it stays on while the leader edits a song or is elsewhere in the app, until the button ends it.
   */
  const leading = $derived(!!setRoom && !!setId && store.leading?.room === setRoom && store.leading?.set === setId);
  /** Someone else leads this set (or this person on another device). */
  const lead = $derived(setRoom && setId && !leading ? store.leads[setRoom] : null);
  const leadHere = $derived(lead && lead.set === setId ? lead : null);
  /** "Nicht folgen" was chosen for the leading that began at this time. */
  let unfollowed = $state(0);
  const following = $derived(!!leadHere && unfollowed !== leadHere.since);

  /** The button in the bar: its words for this device's part (leading, following, not following). */
  const leadText = $derived.by(() => {
    // `short` is what the bar shows; `label` says it in full for screen readers.
    if (leading) return { short: t('lead.short'), label: t('lead.start'), title: t('lead.leading') };
    const name = leadHere?.by.name ?? '';
    if (leadHere && following) return { short: t('lead.followingShort', { name }), label: t('lead.followingShort', { name }), title: t('lead.following', { name }) };
    if (leadHere) return { short: t('lead.follow'), label: t('lead.follow'), title: t('lead.notFollowing', { name }) };
    return { short: t('lead.short'), label: t('lead.start'), title: t('lead.startTitle') };
  });
  function toggleLead() {
    if (leading) stopLeading();
    else if (leadHere) unfollowed = following ? leadHere.since : 0;
    else startLeading();
  }

  function startLeading() {
    if (!setRoom || !setId || !item) return;
    if (!store.lead(setRoom, setId, item.id)) toast(t('lead.offline'), 'error');
  }
  function stopLeading() {
    if (leading) store.stopLeading();
  }
  // Each entry the leader goes to, also when coming back to the set from the editor or elsewhere.
  $effect(() => {
    const id = item?.id;
    const online = setRoom ? store.room(setRoom)?.status : undefined;
    if (!leading || !setRoom || !setId || !id || online === 'offline' || online === 'connecting') return;
    untrack(() => store.lead(setRoom, setId, id));
  });
  // Another device took over (the store then ends this device's leading): say who leads now.
  let wasLeading = untrack(() => leading);
  $effect(() => {
    const now = leading;
    const other = setRoom ? store.leads[setRoom] : null;
    untrack(() => {
      if (wasLeading && !now && other && other.by.id !== store.user?.id) toast(t('lead.taken', { name: other.by.name }), 'info');
      wasLeading = now;
    });
  });
  // Following: go where the leader is (an entry this device skips, such as a text page, keeps it where it is).
  $effect(() => {
    if (!following || !leadHere || !set?.data || !setRoom || !setId) return;
    const n = playIndexOf(set.data, leadHere.item);
    if (n >= 0 && n !== untrack(() => index)) navigate(`/set/${setRoom}/${setId}/play/${n}`, { replace: true });
  });
  const entity = $derived.by(() => {
    store.version;
    if (textPage) return undefined;
    return store.findSong(songId, songRoom);
  });
  const text = $derived(entity?.data?.text ?? '');
  const song = $derived(parse(text));
  const canEdit = $derived(!!entity && store.canWrite(entity.room, 'song'));
  // An old song still marked {cantio: 1} gets the format's new name when it is opened.
  $effect(() => {
    const room = entity?.room;
    if (room && songId) untrack(() => renameOldMarker(room, songId));
  });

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

  // ---------- Notes ----------
  /** Team library of this song (team notes live there); none for personal songs. */
  const teamRoom = $derived(teamRoomOf(entity?.room));
  const notes = $derived.by((): NoteEntry[] => {
    store.version;
    return textNotes(songId, teamRoom?.id);
  });
  /** Drawing mode: the toolbar is open and the finger or pencil draws instead of swiping. */
  let noteMode = $state(false);
  const renderNotes = $derived<RenderNote[]>(settings.showNotes || noteMode ? renderNotesOf(notes) : []);

  // Annotation layers: one per library (personal and the song's team), anchored to words.
  const annLayers = $derived.by((): Record<Layer, Annotation[]> => {
    store.version;
    return annotationLayers(songId, teamRoom?.id);
  });
  const editor = new AnnotationEditor(
    (layer) => annLayers[layer],
    (layer, items) => {
      const room = layer === 'team' && teamRoom ? teamRoom.id : store.prefRoom;
      store.put<NoteData>(room, 'note', layerId(songId), { songId, items });
    },
  );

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
      hide: { dynamics: !settings.hintDynamics, energy: !settings.hintEnergy, voices: !settings.hintVoices, comments: !settings.hintComments },
      texts: renderTexts(),
      map: profile.map.visible,
      mode,
      changed,
      notes: renderNotes,
      anchors: true,
    }),
  );
  const css = $derived(BASE_CSS + profileCss(profile, '.ct-view') + TEXT_PAGE_CSS);
  // Text pages have one text size on the device, songs one each.
  const fontScale = $derived(textPage ? settings.textScale : (pref.fontScale ?? 1));
  /** What fills the chart: the song, or the text page (in full or as a short card, as set on this device). */
  const chartHtml = $derived(textPage ? textPageHtml(textPage, settings.textPages === 'card') : result.html);

  // ---------- Paging ----------
  let viewer: HTMLElement | undefined = $state();
  let chart: HTMLElement | undefined = $state();
  let flow: HTMLElement | undefined = $state();
  /**
   * The viewer's size as laid out, with its fractions: on a scaled screen (125 %, browser zoom) it is
   * 1092.8 px wide, not the 1093 that clientWidth rounds to. The columns are counted from it, and a column
   * worked out for a slightly wider screen than the real one did not fit as often as counted.
   */
  let box = $state<DOMRectReadOnly>();
  const vw = $derived(box?.width ?? 0);
  const vh = $derived(box?.height ?? 0);
  let page = $state(0);
  let pages = $state(1);
  /** How far the song is set tighter so its source line fits (see lib/squeeze.ts); 0 = as designed. */
  let squeeze = $state(0);
  let chrome = $state(true);
  const paged = $derived(settings.pageMode === 'pages');
  const pad = $derived(profile.page.padding);
  const gap = 32;
  const fontPx = $derived(profile.page.size * fontScale);
  const contentW = $derived(Math.max(100, vw - 2 * pad));
  /** As many columns as the style's column width allows on the screen. */
  const fitCols = $derived(profile.page.columns || Math.max(1, Math.floor((contentW + gap) / (profile.page.columnWidth * fontPx + gap))));
  /** Fewer, wider columns when the whole song fits on one page with columns to spare (see measure). */
  let fewerCols = $state<number | null>(null);
  const cols = $derived(fewerCols && fewerCols < fitCols ? fewerCols : fitCols);
  const widthOf = (n: number) => (contentW - (n - 1) * gap) / n;
  const colW = $derived(widthOf(cols));
  const step = $derived(contentW + gap);
  /** Columns get at most this much wider than the style's column width when there are fewer of them. */
  const WIDEST = 1.6;
  /**
   * Columns one turn moves on: a whole screen, or with "keep the last column" (Settings) one less, so the
   * column read last comes to the front and the page can be turned before its last line is sung.
   */
  const perTurn = $derived(settings.keepColumn && cols > 1 ? cols - 1 : cols);
  /** The last column the song reaches on the strip of pages (0 = the first), measured in `measure`. */
  let lastCol = $state(0);
  /** How far the flow is moved for the page on screen; with whole screens a multiple of `step`. */
  const shift = $derived(page * perTurn * (colW + gap));

  /**
   * How far right a part of the song stands on the strip of pages: its first piece, or with `end` its
   * last one (a section can run over into the next column or page). Measured from the flow itself, whose
   * left edge is where the first page begins; both move together with the pages, so the shift cancels out.
   */
  function offsetOf(el: HTMLElement, end = false): number {
    if (!flow) return 0;
    const rects = el.getClientRects();
    const r = rects.length ? rects[end ? rects.length - 1 : 0] : el.getBoundingClientRect();
    return r.left - flow.getBoundingClientRect().left;
  }

  /** The column a part of the song stands in (see offsetOf). */
  function columnOf(el: HTMLElement, end = false): number {
    return Math.max(0, Math.floor((offsetOf(el, end) + 1) / (colW + gap)));
  }

  /** The page that shows a part of the song, as far to the left as it can stand. */
  function pageOf(el: HTMLElement): number {
    return Math.min(pages - 1, Math.floor(columnOf(el) / perTurn));
  }

  /** How many pages the song needs when it reaches column `last`: every turn moves on by `perTurn`. */
  function pagesTo(last: number): number {
    return last < cols ? 1 : 1 + Math.ceil((last + 1 - cols) / perTurn);
  }

  /** The last part of the song: the end of the last section, or the source line under it (or the last paragraph of a text page). */
  function lastPart(): HTMLElement | undefined {
    const secs = chart?.querySelectorAll<HTMLElement>('.ct-sec, .ct-foot, .tp-body > *');
    return secs?.[secs.length - 1];
  }

  /** How many screens full of columns the song needs, from where it ends (scrollWidth can lag behind). */
  function countPages(): number {
    const last = lastPart();
    return last ? Math.max(0, Math.floor((offsetOf(last, true) + 1) / step)) + 1 : 1;
  }

  /**
   * How many columns of the first page the song reaches, with columns `width` wide. Measured from its
   * last text: a section that runs over can leave just its bottom padding in the next column.
   */
  function usedColumns(width: number): number {
    const last = lastPart();
    if (!flow || !last) return 1;
    const range = document.createRange();
    range.selectNodeContents(last);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    const r = rects[rects.length - 1] ?? last.getBoundingClientRect();
    return Math.floor((r.left - flow.getBoundingClientRect().left + 1) / (width + gap)) + 1;
  }

  /**
   * Tries the song with `n` columns, set right on the flow so it can be measured at once; Svelte sets the
   * same count afterwards through `cols`. Returns the number of pages.
   *
   * The flow gets a number of columns, not a column width: from a width the browser works out the number
   * itself, and where the columns just fit, rounding gave one column less than counted here (Firefox on a
   * scaled screen), so every turn and every page count that goes by columns was off.
   */
  function tryCols(n: number): number {
    if (!flow) return 1;
    flow.style.columnCount = String(n);
    squeezeFoot(flow, widthOf(n) + gap);
    return countPages();
  }

  function measure() {
    if (!chart || !paged) {
      if (flow) unsqueeze(flow);
      squeeze = 0;
      fewerCols = null;
      pages = 1;
      return;
    }
    // A song that fits on one page and leaves whole columns empty gets fewer, wider columns instead
    // (a wider window, full screen, must not make it more cramped). Not wider than WIDEST times the
    // style's column width, so a short song does not run across the whole screen. The source line is
    // pulled under the song first (tryCols), so it never claims a column of its own here.
    let fewer: number | null = null;
    if (flow && !profile.page.columns && fitCols > 1 && tryCols(fitCols) === 1) {
      const widest = profile.page.columnWidth * fontPx * WIDEST;
      const n = Math.max(usedColumns(widthOf(fitCols)), Math.ceil((contentW + gap) / (widest + gap)));
      if (n < fitCols && tryCols(n) === 1) fewer = n;
      flow.style.columnCount = String(fewer ?? fitCols);
    }
    fewerCols = fewer;
    // The source line never gets a column of its own: the song is set a little tighter instead.
    if (flow) squeeze = squeezeFoot(flow, colW + gap);
    const last = lastPart();
    lastCol = last ? columnOf(last, true) : 0;
    pages = pagesTo(lastCol);
    if (page > pages - 1) page = pages - 1;
  }

  function goPage(p: number) {
    page = Math.max(0, Math.min(pages - 1, p));
  }

  // Turning "keep the last column" on or off (or a new number of columns) changes how far a turn goes:
  // the page on screen keeps its first column where it can, and the pages are counted again.
  let perTurnWas = untrack(() => perTurn);
  $effect(() => {
    const now = perTurn;
    untrack(() => {
      if (now === perTurnWas) return;
      page = Math.floor((page * perTurnWas) / now);
      perTurnWas = now;
      measure();
    });
  });

  // Keep the reading position when the song changes under us.
  let anchor: { sid: string; step: string; top: number } | null = null;
  $effect.pre(() => {
    chartHtml;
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
    chartHtml;
    vw;
    vh;
    cols;
    // Size and style change the layout without changing the HTML.
    fontPx;
    profile;
    untrack(() => {
      measure();
      requestAnimationFrame(() => measure());
      if (!anchor || !chart) return;
      const el =
        chart.querySelector<HTMLElement>(`.ct-sec[data-step="${anchor.step}"][data-sid="${CSS.escape(anchor.sid)}"]`) ??
        chart.querySelector<HTMLElement>(`.ct-sec[data-sid="${CSS.escape(anchor.sid)}"]`);
      if (el) {
        if (paged) goPage(pageOf(el));
        else window.scrollBy(0, el.getBoundingClientRect().top - anchor.top);
      }
      anchor = null;
    });
  });

  $effect(() => {
    // New song or text page in the set: start at the top. A text page has nothing to draw on.
    viewKey;
    untrack(() => {
      page = 0;
      window.scrollTo(0, 0);
      editor.reset();
      if (textPage) noteMode = false;
    });
  });

  // ---------- Navigation ----------
  // Keys, pedals, tap zones and the trackpad line their turns up. A press that comes while a page or song
  // is still moving waits for it, then plays its own turn, a little faster. So every press is seen moving,
  // and none is lost; a held key keeps turning the same way.
  // 'next'/'prev': reading order (in scroll mode first down the song); 'right'/'left': sideways, as a
  // swipe turns (pages, then songs); 'song+'/'song-': straight to the next or previous song.
  type Turn = 'next' | 'prev' | 'right' | 'left' | 'song+' | 'song-';
  const turns: Array<{ turn: Turn; waited: boolean }> = [];
  let turning = false;
  /** Length of a page turn and of the song slide; shorter while presses are waiting. */
  let turnMs = $state(280);
  let slideMs = $state(240);

  function press(turn: Turn) {
    // A held key repeats about 30 times a second: a few waiting turns keep it going without overrunning.
    if (turns.length >= 3) return;
    turns.push({ turn, waited: turning });
    if (!turning) void playTurns();
  }

  async function playTurns() {
    turning = true;
    while (turns.length) {
      const next = turns.shift()!;
      await play(next.turn, next.waited || turns.length > 0);
    }
    turning = false;
    turnMs = 280;
    slideMs = 240;
  }

  /** One turn. Resolves once it has been seen through. `hurry`: other presses wait, so it moves faster. */
  async function play(turn: Turn, hurry: boolean) {
    const d: 1 | -1 = turn === 'next' || turn === 'right' || turn === 'song+' ? 1 : -1;
    measure();
    if (turn !== 'song+' && turn !== 'song-') {
      if (paged && (d > 0 ? page < pages - 1 : page > 0)) {
        turnMs = hurry ? 160 : 280;
        goPage(page + d);
        if (motion) await wait(turnMs);
        return;
      }
      if (!paged && (turn === 'next' || turn === 'prev')) {
        const room = d > 0 ? innerHeight + scrollY < document.documentElement.scrollHeight - 8 : scrollY > 4;
        if (room) {
          window.scrollBy({ top: d * innerHeight * 0.8, behavior: motion ? 'smooth' : 'auto' });
          if (motion) await wait(hurry ? 180 : 320);
          return;
        }
      }
    }
    await changeSong(d, hurry);
  }

  // ---------- Moving between songs and pages (slide, like turning cards) ----------
  const motion = $derived(!settings.reduceMotion && !(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches));
  const canSong = (d: number) => !!set && index + d >= 0 && index + d < played.length;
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
  /** Two frames, so a change without transition is drawn before the next one animates. A hidden page
   *  draws no frames: then it goes on after a moment anyway, or waiting turns would never be played. */
  const frame = () =>
    new Promise<void>((r) => {
      let done = false;
      const go = () => {
        if (!done) {
          done = true;
          r();
        }
      };
      requestAnimationFrame(() => requestAnimationFrame(go));
      setTimeout(go, 50);
    });

  async function changeSong(d: 1 | -1, hurry = false) {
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
    slideMs = hurry ? 150 : 240;
    // Out: the song leaves towards the side the finger went.
    songAnim = true;
    songX = -d * Math.max(vw, 320);
    songOpacity = 0;
    await wait(hurry ? 100 : 170);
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
    await wait(slideMs);
    songAnim = false;
    busy = false;
  }

  // ---------- Two-finger swipes on a trackpad ----------
  // A sideways swipe arrives as a stream of wheel events with deltaX, followed by a tail of ever smaller
  // ones (inertia). The first swipe far enough turns once, and the rest of that stream is ignored. A new
  // swipe shows itself by a pause or by deltas that grow again.
  const wheel = { sum: 0, locked: false, lockedAt: 0, at: 0, last: 0, before: 0 };
  function onWheel(e: WheelEvent) {
    // Ctrl with the wheel is a pinch (zoom); open windows and the pinned list keep their own scrolling.
    if (e.ctrlKey || anyOpen || (e.target as Element | null)?.closest?.('dialog, aside')) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerWidth : 1;
    const dx = e.deltaX * unit;
    if (Math.abs(dx) <= Math.abs(e.deltaY * unit)) return;
    // Sideways is ours: not the browser's back and forward gesture, nor a shift of the hidden columns.
    e.preventDefault();
    const size = Math.abs(dx);
    const pause = e.timeStamp - wheel.at > 160;
    const growing = wheel.locked && e.timeStamp - wheel.lockedAt > 300 && size > wheel.last && wheel.last > wheel.before && size >= 4;
    if (pause || growing) {
      wheel.locked = false;
      wheel.sum = 0;
    }
    wheel.before = wheel.last;
    wheel.last = size;
    wheel.at = e.timeStamp;
    if (wheel.locked) return;
    if (wheel.sum && Math.sign(dx) !== Math.sign(wheel.sum)) wheel.sum = 0;
    wheel.sum += dx;
    if (Math.abs(wheel.sum) < 50) return;
    // Which way is "forward" depends on the system's scrolling direction, so it can be turned around.
    const forward = wheel.sum > 0 !== settings.trackpadInvert;
    wheel.locked = true;
    wheel.lockedAt = e.timeStamp;
    wheel.sum = 0;
    press(forward ? 'right' : 'left');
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
    // While drawing, the finger belongs to the pen, not to page turning.
    if (e.pointerType === 'mouse' || busy || anyOpen || noteMode) return;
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
    if (typing(e)) return;
    // Ctrl+P / ⌘P opens Cantional's print window; the browser's own would print the screen as it is.
    const open = anyOpen || dialogOpen();
    if (withMod(e) && !e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      if (!open && entity) print();
      return;
    }
    if (open) return;
    if (noteMode && noteKey(e)) return;
    if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      // Shift with ← or → goes straight to the previous or next song, past the remaining pages.
      e.preventDefault();
      press(e.key === 'ArrowRight' ? 'song+' : 'song-');
    } else if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) {
      e.preventDefault();
      press('next');
    } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) {
      e.preventDefault();
      press('prev');
    } else if (e.key === 'Escape' && !chrome) chrome = true;
    else if (plain(e) && (entity || textPage)) letterKey(e);
  }

  // ---------- Bar ----------

  let barEl: HTMLElement | undefined = $state();
  /** The tools show icons only, so the song's title has room. */
  let barCompact = $state(false);

  /**
   * Tries the bar with the tools' names and keeps them only if the song's title still fits whole. Set
   * on the element at once, so the measurement and the result happen in one frame without flicker.
   */
  function fitBar() {
    const bar = barEl;
    if (!bar || bar.hidden) return;
    bar.classList.remove('compact');
    const title = bar.querySelector<HTMLElement>('.title strong');
    // A title hidden on purpose (phones in a set) does not count; one squeezed to nothing does, and so
    // does a bar whose tools run over its edge.
    const shown = !!title && getComputedStyle(title).display !== 'none';
    const cut = (shown && title.scrollWidth > title.clientWidth + 1) || bar.scrollWidth > bar.clientWidth + 1;
    bar.classList.toggle('compact', cut);
    barCompact = cut;
  }

  // Again when the bar changes its width (window, full screen, set list) …
  $effect(() => {
    if (!barEl) return;
    const ro = new ResizeObserver(() => fitBar());
    ro.observe(barEl);
    return () => ro.disconnect();
  });
  // … and when the title, the set, the language or the tools change.
  $effect(() => {
    song;
    set?.data?.title;
    settings.locale;
    canEdit;
    entity;
    textPage;
    leadText.short;
    untrack(() => fitBar());
  });

  /** A tool's name with its key, as its tooltip ("Display (D)"). */
  const tip = (what: string, key: string) => t('keys.tip', { what: t(what), key });

  /** Directions besides the instrument cues, each switched on or off in the Display window. */
  const HINTS = [
    ['hintDynamics', 'display.hint.dynamics'],
    ['hintEnergy', 'display.hint.energy'],
    ['hintVoices', 'display.hint.voices'],
    ['hintComments', 'display.hint.comments'],
  ] as const;

  /** The tools of the bar on single keys (listed in the overview, see lib/shortcuts). */
  function letterKey(e: KeyboardEvent) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const size = (f: number) => {
      const v = Math.min(2.5, Math.max(0.5, Math.round(f * 10) / 10));
      if (textPage) settings.textScale = v;
      else setPref({ fontScale: v });
    };
    if (k === 'Home' || k === 'End') {
      // Scrolling leaves these keys to the browser, which does the same.
      if (!paged) return;
      goPage(k === 'Home' ? 0 : pages - 1);
    } else if (k === 'f') toggleFullscreen();
    else if (k === 'l' && set?.data) listOpen = listPinned ? !listOpen : true;
    else if (k === '+' || k === '=') size(fontScale + 0.1);
    else if (k === '-' || k === '−') size(fontScale - 0.1);
    else if (k === '0') size(1);
    // A text page: only its text size, full screen, the list, and "edit" for those who plan the set.
    else if (textPage) {
      if (k === 'e' && canEditSet) navigate(textEditHref);
      else return;
    } else if (k === 't') keyOpen = true;
    else if (k === 'd') displayOpen = true;
    else if (k === 'n') toggleNoteMode();
    else if (k === 'm') metro?.openSheet();
    else if (k === 'e' && canEdit) navigate(`/song/${entity?.room}/${songId}/edit`);
    else return;
    e.preventDefault();
  }

  /** Keyboard while drawing: undo, redo, select all, delete the selection. True if handled. */
  function noteKey(e: KeyboardEvent): boolean {
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && k === 'z') editor[e.shiftKey ? 'redo' : 'undo']();
    else if (mod && k === 'y') editor.redo();
    else if (mod && k === 'a') editor.selectAll();
    else if (mod && k === 'g') editor[e.shiftKey ? 'split' : 'merge']();
    else if ((e.key === 'Delete' || e.key === 'Backspace') && editor.selected.length) editor.deleteSelected();
    else if (e.key === 'Escape' && editor.selected.length) editor.selected = [];
    else return false;
    e.preventDefault();
    return true;
  }

  function onTap(e: MouseEvent) {
    const target = e.target as HTMLElement;
    const mapBtn = target.closest<HTMLElement>('.ct-map-item');
    if (mapBtn) {
      const el = chart?.querySelector<HTMLElement>(`.ct-sec[data-step="${mapBtn.dataset.step}"]`);
      if (el) {
        if (paged) goPage(pageOf(el));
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
    // A note opens when tapped, in any mode.
    const noteEl = target.closest<HTMLElement>('.ct-note');
    if (noteEl) {
      const [nRoom, nId] = (noteEl.dataset.note ?? '').split('|');
      const n = notes.find((x) => x.room === nRoom && x.id === nId);
      if (n) openNote({}, n);
      return;
    }
    // Drawing mode: the annotation layer handles every touch.
    if (noteMode) return;
    // Tapping never hides anything; it only brings hidden bars back.
    if (!chrome) {
      chrome = true;
      return;
    }
    if (!settings.tapZones) return;
    // Measured on the song area, which is narrower beside the pinned list of the set.
    const box = viewer?.getBoundingClientRect();
    const x = box ? (e.clientX - box.left) / box.width : e.clientX / innerWidth;
    const left = settings.leftHanded ? x > 0.7 : x < 0.3;
    const right = settings.leftHanded ? x < 0.3 : x > 0.7;
    if (left) press('prev');
    else if (right) press('next');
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
    // Not passive: a sideways swipe on the trackpad must not reach the browser as "back" or "forward".
    addEventListener('wheel', onWheel, { passive: false });
    const root = document.documentElement;
    const overscroll = root.style.overscrollBehaviorX;
    root.style.overscrollBehaviorX = 'none';
    const off = store.on((e) => {
      // Annotations of others simply appear in the song; no notice, which would also pop up while drawing.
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
          toast(t('change.songBy', { who, what: parts.join(', ') || t('change.details') }), 'change');
          setTimeout(() => (changed = new Set()), 5000);
        }
      }
    });
    return () => {
      document.removeEventListener('visibilitychange', vis);
      document.removeEventListener('fullscreenchange', fs);
      document.removeEventListener('webkitfullscreenchange', fs);
      removeEventListener('wheel', onWheel);
      root.style.overscrollBehaviorX = overscroll;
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
  let printOpen = $state(false);
  // The list of the set's songs can be pinned beside the song on wide screens (tablets, computers);
  // pinned, it does not block swiping or the keys, and it comes back shown or hidden as it was left
  // (after editing a song, when opening a set again).
  const WIDE = '(min-width: 720px)';
  let wideScreen = $state(typeof matchMedia !== 'undefined' && matchMedia(WIDE).matches);
  $effect(() => {
    const mq = matchMedia(WIDE);
    const update = () => (wideScreen = mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  });
  const listPinned = $derived(settings.setListPinned && wideScreen);
  let listOpen = $state(untrack(() => settings.setListPinned && settings.setListShown && wideScreen));
  $effect(() => {
    if (listPinned) settings.setListShown = listOpen;
  });
  const anyOpen = $derived(keyOpen || displayOpen || moreOpen || historyOpen || addOpen || deleteOpen || printOpen || (listOpen && !listPinned));

  const minor = $derived(parseKey(songKey)?.minor ?? false);
  const keys = $derived(keyChoices(minor));
  const sounding = $derived(result.display.key(result.display.soundingKey));

  function transpose(delta: number) {
    if (item?.key) return toast(t('song.setKeyHint'), 'info');
    setPref({ key: undefined, semitones: (((pref.semitones ?? 0) + delta + 18) % 12) - 6 });
  }

  let history = $state<Array<{ rev: number; by: { name: string } | null; at: number }>>([]);
  let preview = $state<{ rev: number; text: string } | null>(null);
  const previewOf = $derived(preview ? history.find((h) => h.rev === preview!.rev) : undefined);
  /** An earlier version, shown the way the song looks (not as its source text). */
  const previewHtml = $derived(
    preview ? renderSong(parse(preview.text), { notation: (pref.notation as Notation) || settings.notation, unicode: settings.unicode, texts: renderTexts(), map: false }).html : '',
  );
  async function openHistory() {
    moreOpen = false;
    historyOpen = true;
    preview = null;
    history = [];
    // Songs only on this device have no history on the server (only, maybe, their imported original).
    if (entity?.room === 'local') return;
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
    historyOpen = false;
    toast(t('song.originalRestored'), 'success');
  }

  const writableSets = $derived.by(() => {
    store.version;
    return store.rooms.flatMap((r) => (store.canWrite(r.id, 'set') ? store.list<SetData>(r.id, 'set').map((s) => ({ room: r.id, e: s })) : []));
  });
  function addToSet(sRoom: string, sId: string) {
    const s = store.get<SetData>(sRoom, 'set', sId);
    if (!s?.data || !entity?.data) return;
    // A team set gets the song itself (same id, so it stays the same song): otherwise the
    // team could not open a song from the personal library.
    let roomId = entity.room;
    const r = store.room(sRoom);
    if (sRoom !== entity.room && r && !r.personal && store.canWrite(sRoom, 'song')) {
      const there = store.get<SongData>(sRoom, 'song', songId);
      if (!there?.data || there.deleted) store.put<SongData>(sRoom, 'song', songId, $state.snapshot(entity.data) as SongData);
      roomId = sRoom;
    }
    store.put<SetData>(sRoom, 'set', sId, {
      ...s.data,
      items: [...s.data.items, { id: uid(10), type: 'song', songId, roomId }],
    });
    addOpen = false;
    toast(t('song.addedToSet', { set: s.data.title }), 'success');
  }

  /**
   * A new version of this song (another arrangement for another occasion): a copy with the same title
   * and a name of its own ({version: Akustisch}), independent of this one from then on. It goes into the
   * same library, or the personal one if the user may not add songs there.
   */
  let versionOpen = $state(false);
  let versionName = $state('');
  let exportOpen = $state(false);
  function newVersion() {
    const name = versionName.replace(/[{}]/g, '').trim();
    if (!entity?.data || !name) return;
    versionOpen = false;
    const target = store.canWrite(entity.room, 'song') ? entity.room : store.prefRoom;
    const { origin: _, ...data } = $state.snapshot(entity.data) as SongData;
    const newId = uid();
    // A draft: the team sees the new version when the editor is done.
    store.put<SongData>(target, 'song', newId, { ...data, text: setMetaInText(data.text, 'version', name) }, { hold: true });
    toast(t(target === entity.room ? 'song.versionMade' : 'song.versionMadePersonal', { version: name }), 'success');
    navigate(`/song/${target}/${newId}/edit`);
  }

  // ---------- Move to another library ----------
  /** Libraries the song can go to: those where this person may add songs. */
  const moveTargets = $derived.by(() => {
    store.version;
    const from = entity?.room;
    return from ? store.rooms.filter((r) => r.id !== from && store.canWrite(r.id, 'song')) : [];
  });
  let moveOpen = $state(false);
  let moveTo = $state<string | null>(null);
  /** Whether a library already holds this song (the same song, linked). */
  const holds = (roomId: string) => {
    const e = store.get<SongData>(roomId, 'song', songId);
    return !!e?.data && !e.deleted;
  };
  /**
   * The song goes to another library and leaves this one. It keeps its id, so it stays the same song:
   * sets that use it find it there, and personal notes and capo choices still apply.
   */
  function moveSong() {
    const target = moveTo;
    if (!entity?.data || !target || target === entity.room) return;
    const source = entity.room;
    const created = !holds(target);
    if (created) store.put<SongData>(target, 'song', songId, $state.snapshot(entity.data) as SongData);
    store.remove(source, 'song', songId);
    moveOpen = false;
    moveTo = null;
    const title = song.meta.find((m) => m.name === 'title')?.value || t('song.untitled');
    toast(t('song.moved', { song: title, target: roomLabel(target) }), 'success', {
      action: {
        label: t('common.undo'),
        run: () => {
          store.restore(source, 'song', songId);
          if (created) store.remove(target, 'song', songId);
          if (!item) navigate(`/song/${source}/${songId}`, { replace: true });
        },
      },
    });
    // In a set the song stays where it is in the list; on its own page the address names its library.
    if (!item) navigate(`/song/${target}/${songId}`, { replace: true });
  }

  /** A team's library (not the personal one, not this device's). */
  const isTeamRoom = (id: string) => {
    const r = store.room(id);
    return !!r && !r.personal && id !== 'local';
  };

  /** Other libraries that keep the song when it is deleted here. */
  const keptIn = $derived.by(() => {
    store.version;
    return entity ? store.linkedRooms(songId, entity.room).map(roomLabel) : [];
  });

  function remove() {
    if (!entity) return;
    store.remove(entity.room, 'song', songId);
    deleteOpen = false;
    toast(t('song.deleted'), 'info', { action: { label: t('common.undo'), run: () => store.restore(entity!.room, 'song', songId) } });
    back('/library');
  }

  // The print window gets the song as it is played here; whether notes go on paper is chosen there.
  let printJob = $state<PrintJob | null>(null);
  /** Playing a set: the print window can also take the whole set (all songs, its running order). */
  let printSetJob = $state<PrintJob | null>(null);
  function print() {
    moreOpen = false;
    printSetJob = set?.data ? setPrintJob(set.data) : null;
    printJob = {
      songs: [
        {
          text,
          opts: {
            targetKey,
            semitones: targetKey ? 0 : pref.semitones,
            capo: pref.capo,
            notation: (pref.notation as Notation) || settings.notation,
            unicode: settings.unicode,
            flow: item?.flow ? item.flow : pref.flow === SOURCE ? null : (pref.flow ?? ''),
            notes: renderNotesOf(notes),
          },
          // The team's marks first, your own on top.
          annotations: [...annLayers.team, ...annLayers.me],
        },
      ],
    };
    printOpen = true;
  }

  // ---------- Metronome ----------
  const info = $derived(songInfo(song));
  let metro: ReturnType<typeof Metronome> | undefined = $state();

  // ---------- Note editor ----------
  /** Sections as written (no translations, no references), for "where does the note go". */
  const noteSections = $derived(song.sections.filter((s) => !s.lang && s.ref === undefined));
  function sectionName(id: string): string {
    const s = noteSections.find((x) => x.id === id);
    return s ? sectionLabel(s, renderTexts()) || s.id : id;
  }
  function lineChoices(id: string): Array<{ i: number; text: string }> {
    const s = noteSections.find((x) => x.id === id);
    if (!s) return [];
    const out: Array<{ i: number; text: string }> = [];
    s.lines.forEach((l, i) => {
      let text = '';
      if (l.kind === 'lyrics') text = sungText(l.segments) || l.segments.map((g) => g.chord ?? '').join(' ').trim();
      else if (l.kind === 'comment' || l.kind === 'cue') text = l.text;
      if (text) out.push({ i, text: text.length > 42 ? text.slice(0, 41) + '…' : text });
    });
    return out;
  }

  let noteOpen = $state(false);
  let noteEdit = $state<NoteEntry | null>(null);
  let noteText = $state('');
  let noteSection = $state('');
  let noteLine = $state(-1);
  let noteColor = $state<NoteColor>('yellow');
  let noteScope = $state<'me' | 'team'>('me');
  // The last choices are kept for the next note.
  let lastColor: NoteColor = 'yellow';
  let lastScope: 'me' | 'team' = 'me';
  const canTeamNote = $derived(!!teamRoom && store.canWrite(teamRoom.id, 'note'));
  /** Team notes can only be changed by those who may change the songs. */
  const noteReadonly = $derived(!!noteEdit && noteEdit.scope === 'team' && !canTeamNote);

  function toggleNoteMode() {
    moreOpen = false;
    noteMode = !noteMode;
    if (noteMode && !canTeamNote) editor.layer = 'me';
    if (!noteMode) editor.selected = [];
  }

  function openNote(anchor: { section?: string; line?: number }, existing?: NoteEntry) {
    noteEdit = existing ?? null;
    noteText = existing?.data.text ?? '';
    noteSection = (existing ? existing.data.section : anchor.section) ?? '';
    noteLine = (existing ? existing.data.line : anchor.line) ?? -1;
    noteColor = existing?.data.color ?? lastColor;
    noteScope = existing?.scope ?? (canTeamNote && lastScope === 'team' ? 'team' : 'me');
    noteOpen = true;
  }

  function saveNote(ev?: SubmitEvent) {
    ev?.preventDefault();
    const text = noteText.trim();
    if (!text || noteReadonly) return;
    const room = noteScope === 'team' && teamRoom && canTeamNote ? teamRoom.id : store.prefRoom;
    const data: NoteData = { songId, text, color: noteColor };
    if (noteSection) {
      data.section = noteSection;
      if (noteLine >= 0) data.line = noteLine;
    }
    const id = noteEdit?.id ?? uid();
    // Visibility changed: the note moves to the other library.
    if (noteEdit && noteEdit.room !== room) store.remove(noteEdit.room, 'note', noteEdit.id);
    store.put<NoteData>(room, 'note', id, data);
    lastColor = noteColor;
    lastScope = noteScope;
    noteOpen = false;
    if (!settings.showNotes && !noteMode) toast(t('notes.hiddenHint'), 'info');
  }

  function deleteNote() {
    const n = noteEdit;
    if (!n) return;
    store.remove(n.room, 'note', n.id);
    noteOpen = false;
    toast(t('notes.deleted'), 'info', { action: { label: t('common.undo'), run: () => store.restore(n.room, 'note', n.id) } });
  }

  const backHref = $derived(set ? `/set/${setRoom}/${setId}` : '/library');
  /** A text page is written in the set: its window opens there. */
  const textEditHref = $derived(textPage ? `/set/${setRoom}/${setId}?text=${textPage.id}` : '');
  const nextTitle = $derived.by(() => {
    const n = played[index + 1];
    if (n?.type === 'text') return n.title || t('text.untitled');
    if (!n?.songId) return '';
    return store.findSong(n.songId, n.roomId)?.meta?.title ?? '';
  });
</script>

<svelte:window onkeydown={onKey} />

{@html `<style>${css}</style>`}

<div class="view" class:paged class:beside-list={!!set?.data && listPinned && listOpen} style:background={profile.page.background}>
  <!-- Hidden instead of removed, so a running metronome keeps going while the bars are away. -->
  <header class="bar" class:compact={barCompact} hidden={!chrome} bind:this={barEl}>
      <button class="icon-btn" onclick={() => back(backHref)} aria-label={t('common.back')}><IconBack size={22} /></button>
      {#if set?.data}
        <!-- In a set the title opens the list of all its songs at the left edge. On phones there is
             no room for names beside the tools: the place in the set ("2 / 4") says enough there, the
             song's title heads the chart right below. -->
        <button class="title grow set-list" onclick={() => (listOpen = listPinned ? !listOpen : true)} aria-label={t('sets.list')} aria-expanded={listOpen} title={tip('sets.list', 'L')} aria-keyshortcuts="L">
          <IconSets size={18} />
          <span class="title-text">
            <strong>{textPage ? textPage.title || t('text.untitled') : entity ? (song.meta.find((m) => m.name === 'title')?.value ?? t('song.untitled')) : t('sets.missingSong')}</strong>
            <span class="place"><span class="count">{index + 1} / {played.length}</span><span class="muted small set-name">{set.data.title}</span></span>
          </span>
        </button>
      {:else if entity}
        <div class="title grow">
          <strong>{song.meta.find((m) => m.name === 'title')?.value ?? t('song.untitled')}</strong>
        </div>
      {:else}
        <span class="grow"></span>
      {/if}
      <!-- "Band folgt mir" in the bar itself: those who plan the set start and end leading here; while
           someone else leads, the same button says whom this device follows and stops or resumes it. -->
      {#if set && (leading || leadHere || canEditSet)}
        <button class="tool lead" class:on={leading || following} aria-pressed={leading || following} onclick={toggleLead} aria-label={leadText.label} title={leadText.title}>
          <IconLead size={18} /><span class="tool-label">{leadText.short}</span>
        </button>
      {/if}
      <!-- A text page: its text size, "edit" for those who plan the set, and full screen. -->
      {#if textPage}
      <button class="tool" onclick={() => (settings.textScale = Math.max(0.5, Math.round((settings.textScale - 0.1) * 10) / 10))} aria-label={t('display.smaller')} title={tip('display.smaller', '−')}>
        <IconTextSmaller size={20} />
      </button>
      <button class="tool" onclick={() => (settings.textScale = Math.min(2.5, Math.round((settings.textScale + 0.1) * 10) / 10))} aria-label={t('display.larger')} title={tip('display.larger', '+')}>
        <IconTextLarger size={20} />
      </button>
      {#if canEditSet}
        <a class="tool" href={textEditHref} aria-label={t('common.edit')} title={tip('common.edit', 'E')} aria-keyshortcuts="E">
          <IconEdit size={20} /><span class="tool-label">{t('common.edit')}</span>
        </a>
      {/if}
      <button class="tool" onclick={toggleFullscreen} aria-label={t('song.fullscreen')} title={tip('song.fullscreen', 'F')} aria-keyshortcuts="F">
        {#if fullscreen}<IconExitFullscreen size={20} />{:else}<IconFullscreen size={20} />{/if}
      </button>
      <!-- A song that is gone has nothing to transpose, show or print: only the way back stays. -->
      {:else if entity}
      <button class="tool key-btn" onclick={() => (keyOpen = true)} aria-label={t('song.keyAndCapo')} title={tip('song.keyAndCapo', 'T')} aria-keyshortcuts="T">
        <span class="tool-label">{t('song.key')}</span>
        <strong>{sounding || '–'}</strong>
        {#if pref.capo}<span class="capo">{t('song.capoShort', { n: pref.capo })}</span>{/if}
      </button>
      <button class="tool" onclick={() => (displayOpen = true)} aria-label={t('song.display')} title={tip('song.display', 'D')} aria-keyshortcuts="D">
        <IconDisplay size={20} /><span class="tool-label">{t('song.display')}</span>
      </button>
      {#if canEdit}
        <a class="tool" href={`/song/${entity?.room}/${songId}/edit`} aria-label={t('common.edit')} title={tip('common.edit', 'E')} aria-keyshortcuts="E">
          <IconEdit size={20} /><span class="tool-label">{t('common.edit')}</span>
        </a>
      {/if}
      <button class="tool hide-sm" class:on={noteMode} aria-pressed={noteMode} onclick={toggleNoteMode} aria-label={t('notes.title')} title={tip('notes.title', 'N')} aria-keyshortcuts="N">
        <IconNote size={20} /><span class="tool-label">{t('notes.title')}</span>
      </button>
      <Metronome
        bind:this={metro}
        songKey={songId}
        tempo={info.tempo}
        time={info.time}
        bpm={pref.bpm}
        meter={pref.meter}
        onchange={(p) => setPref(p)}
        compact
      />
      <button class="tool hide-sm" onclick={toggleFullscreen} aria-label={t('song.fullscreen')} title={tip('song.fullscreen', 'F')} aria-keyshortcuts="F">
        {#if fullscreen}<IconExitFullscreen size={20} />{:else}<IconFullscreen size={20} />{/if}
      </button>
      <button class="tool" onclick={() => (moreOpen = true)} aria-label={t('common.more')}><IconMore size={20} /></button>
      {/if}
  </header>
  {#if noteMode && entity}
    <AnnotationBar {editor} teamName={canTeamNote && teamRoom ? roomLabel(teamRoom.id) : undefined} ondone={toggleNoteMode} />
  {/if}

  {#if !entity && !textPage}
    <div class="missing">
      <p>{t('song.notFound')}</p>
      {#if !set}<a class="btn" href="/library">{t('library.backToSongs')}</a>{/if}
    </div>
  {:else}
    <div
      class="viewer"
      class:notemode={noteMode}
      bind:this={viewer}
      bind:contentRect={box}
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
        style:--slide="{slideMs}ms"
        style:--ct-size="{fontPx}px"
        style:--ct-cols={paged ? undefined : String(profile.page.columns || 1)}
        style:--ct-colw={paged ? undefined : 'auto'}
        style:height={paged ? `${vh}px` : undefined}
        style:transform={songX ? `translateX(${songX}px)` : undefined}
        style:opacity={songOpacity < 1 ? songOpacity : undefined}
        onscroll={(e) => {
          // Pages move by transform; a scroll (focus, find in page) would shift them.
          const el = e.currentTarget as HTMLElement;
          if (el.scrollLeft) el.scrollLeft = 0;
        }}
      >
        <div
          bind:this={flow}
          class="ct-flow"
          class:still={dragging || swapping || !motion}
          style:--turn="{turnMs}ms"
          style:height={paged ? `${Math.max(100, vh - 2 * pad)}px` : undefined}
          style:column-count={paged ? String(cols) : undefined}
          style:column-gap={paged ? `${gap}px` : undefined}
          style:transform={paged && (page || dragX) ? `translateX(${-shift + dragX}px)` : undefined}
        >
          {@html chartHtml}
          {#if (settings.showNotes || noteMode) && !textPage}
            <AnnotationLayer
              {flow}
              layers={annLayers}
              editable={{ me: true, team: canTeamNote }}
              {editor}
              editing={noteMode}
              em={fontPx}
              layoutKey={[result.html, vw, vh, cols, colW, paged, squeeze]}
              scrollMode={!paged}
              dark={isDarkColor(profile.page.background)}
              column={paged ? { step: colW + gap, width: colW } : null}
              pageClip={!paged
                ? null
                : perTurn < cols
                  ? { index: page * perTurn, count: cols, step: colW + gap, width: colW, over: Math.max(0, gap - pad) }
                  : { index: page, count: 1, step, width: contentW, over: Math.max(0, gap - pad) }}
            />
          {/if}
        </div>
      </div>
    </div>
    {#if paged && pages > 1 && noteMode}
      <!-- While drawing there is no swiping: turn the pages here. -->
      <div class="pager nav" class:above={!!set && chrome}>
        <button onclick={() => goPage(page - 1)} disabled={page === 0} aria-label={t('song.prevPage')}><IconBack size={18} /></button>
        <span>{page + 1} / {pages}</span>
        <button onclick={() => goPage(page + 1)} disabled={page >= pages - 1} aria-label={t('song.nextPage')}><IconNext size={18} /></button>
      </div>
    {:else if paged && pages > 1}
      <div class="pager" class:above={!!set && chrome} aria-hidden="true">{page + 1} / {pages}</div>
    {/if}
  {/if}

  {#if set && chrome}
    <nav class="setnav">
      <button class="btn small" disabled={index === 0} onclick={() => press('song-')}><IconBack size={16} />{t('song.prev')}</button>
      <button class="btn small" disabled={index >= played.length - 1} onclick={() => press('song+')}>
        <span class="next-title">{nextTitle ? t('song.nextIs', { title: nextTitle }) : t('song.next')}</span><IconNext size={16} />
      </button>
    </nav>
  {/if}
</div>

{#if set?.data && setRoom && setId}
  <SetDrawer bind:open={listOpen} pinned={listPinned} canPin={wideScreen} set={set.data} {setRoom} {setId} {index} />
{/if}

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
      <option value="">{t('song.notationDefault', { name: t('notation.short.' + settings.notation) })}</option>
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
  {#if paged}
    <label class="switch"><span class="text">{t('settings.keepColumn')}<small>{t('settings.keepColumnHint')}</small></span><input type="checkbox" bind:checked={settings.keepColumn} /></label>
  {/if}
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
          {#each song.flows as f}<option value={f.name}>{f.name ? f.name : t('display.flowDefault')}: {flowText(song, f)}</option>{/each}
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
  <!-- "Lyrics only" shows no directions at all, so there is nothing to choose. -->
  {#if mode !== 'lyrics'}
    <div class="field">
      <span>{t('display.cues')}</span>
      <select class="input" bind:value={settings.instrument}>
        <option value="">{t('display.cuesAll')}</option>
        <option value="none">{t('display.cuesNone')}</option>
        {#each ['drums', 'bass', 'guitar', 'keys', 'vocals', 'tech'] as i}<option value={i}>{t('instrument.' + i)}</option>{/each}
      </select>
    </div>
    <div class="field">
      <span id="hints-label">{t('display.hints')}</span>
      <div class="row hints" role="group" aria-labelledby="hints-label">
        {#each HINTS as [key, label]}
          <button type="button" class="chip" aria-pressed={settings[key]} onclick={() => (settings[key] = !settings[key])}>
            {#if settings[key]}<IconCheck size={16} />{/if}{t(label)}
          </button>
        {/each}
      </div>
      <span class="hint">{t('display.hintsHint')}</span>
    </div>
  {/if}
  <label class="switch"><span class="text">{t('notes.show')}<small>{t('notes.showHint')}</small></span><input type="checkbox" bind:checked={settings.showNotes} /></label>
</Sheet>

<Sheet bind:open={noteOpen} title={noteReadonly ? t('notes.teamNote') : noteEdit ? t('notes.edit') : t('notes.new')}>
  {#if noteReadonly && noteEdit}
    <p class="note-read">{noteEdit.data.text}</p>
    <p class="hint">{t('notes.readonly', { who: noteEdit.by ?? '?', team: teamRoom ? roomLabel(teamRoom.id) : '' })}</p>
  {:else}
    <form id="note-form" onsubmit={saveNote}>
      <label class="field"><span>{t('notes.text')}</span>
        <!-- svelte-ignore a11y_autofocus -->
        <textarea class="input" rows="4" bind:value={noteText} placeholder={t('notes.placeholder')} maxlength="2000" autofocus></textarea>
      </label>
      <div class="field">
        <span>{t('notes.where')}</span>
        <div class="row where">
          <select class="input grow" bind:value={noteSection} onchange={() => (noteLine = -1)} aria-label={t('notes.section')}>
            <option value="">{t('notes.wholeSong')}</option>
            {#each noteSections as s (s.id)}<option value={s.id}>{sectionName(s.id)}</option>{/each}
          </select>
          {#if noteSection}
            <select class="input grow" bind:value={noteLine} aria-label={t('notes.line')}>
              <option value={-1}>{t('notes.above')}</option>
              {#each lineChoices(noteSection) as l (l.i)}<option value={l.i}>{t('notes.after', { text: l.text })}</option>{/each}
            </select>
          {/if}
        </div>
      </div>
      <div class="field">
        <span>{t('notes.color')}</span>
        <div class="note-colors" role="radiogroup" aria-label={t('notes.color')}>
          {#each NOTE_COLORS as c}
            <button type="button" class="note-color note-{c}" role="radio" aria-checked={noteColor === c} aria-label={t('notes.c.' + c)} onclick={() => (noteColor = c)}></button>
          {/each}
        </div>
      </div>
      {#if canTeamNote && teamRoom}
        <div class="field">
          <span>{t('notes.visible')}</span>
          <div class="segmented">
            <button type="button" aria-pressed={noteScope === 'me'} onclick={() => (noteScope = 'me')}>{t('notes.onlyMe')}</button>
            <button type="button" aria-pressed={noteScope === 'team'} onclick={() => (noteScope = 'team')}>{t('notes.forTeam', { team: roomLabel(teamRoom.id) })}</button>
          </div>
        </div>
      {:else if teamRoom}
        <p class="hint">{t('notes.onlyMeHint')}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    {#if noteEdit && !noteReadonly}<button class="btn danger" onclick={deleteNote} aria-label={t('common.delete')}><IconTrash size={16} /><span class="hide-sm">{t('common.delete')}</span></button><span class="grow"></span>{/if}
    <button class="btn" onclick={() => (noteOpen = false)}>{noteReadonly ? t('common.close') : t('common.cancel')}</button>
    {#if !noteReadonly}<button class="btn primary" type="submit" form="note-form" disabled={!noteText.trim()}>{t('common.save')}</button>{/if}
  {/snippet}
</Sheet>

<Sheet bind:open={moreOpen} title={t('common.more')}>
  <ul class="list menu">
    <li><button class="list-row" onclick={() => { moreOpen = false; addOpen = true; }}><IconPlus size={18} />{t('song.addToSet')}</button></li>
    <li class="show-sm"><button class="list-row" onclick={toggleNoteMode}><IconNote size={18} />{noteMode ? t('notes.done') : t('notes.title')}</button></li>
    <li class="show-sm"><button class="list-row" onclick={() => { moreOpen = false; metro?.openSheet(); }}><IconMetronome size={18} />{t('metro.title')}</button></li>
    <li class="show-sm"><button class="list-row" onclick={() => { moreOpen = false; toggleFullscreen(); }}><IconFullscreen size={18} />{t('song.fullscreen')}</button></li>
    {#if entity?.data}
      <li><button class="list-row" onclick={() => { moreOpen = false; versionName = ''; versionOpen = true; }}><IconCopy size={18} />{t('song.newVersion')}</button></li>
    {/if}
    {#if canEdit && moveTargets.length}
      <li><button class="list-row" onclick={() => { moreOpen = false; moveTo = null; moveOpen = true; }}><IconMoveTo size={18} />{t('song.move')}</button></li>
    {/if}
    <li><button class="list-row" onclick={print}><IconPrint size={18} />{t('song.print')}</button></li>
    <li class="keys-only"><button class="list-row" onclick={() => { moreOpen = false; shortcuts.open = true; }}><IconKeyboard size={18} />{t('keys.title')}</button></li>
    <li><button class="list-row" onclick={() => { moreOpen = false; exportOpen = true; }}><IconDownload size={18} />{t('song.export')}</button></li>
    {#if entity && (entity.room !== 'local' || (canEdit && entity.data?.origin))}
      <li><button class="list-row" onclick={openHistory}><IconHistory size={18} />{t('song.history')}</button></li>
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
        <li><button class="list-row" onclick={() => addToSet(s.room, s.e.id)}><span class="grow title">{s.e.data?.title}</span><span class="muted small">{s.e.data?.date ? formatDate(s.e.data.date, { weekday: 'short', day: 'numeric', month: 'short' }) : t('sets.noDate')}</span></button></li>
      {/each}
    </ul>
  {:else}
    <p class="muted">{t('song.noSets')}</p>
  {/if}
</Sheet>

{#snippet historyFoot()}
  <button class="btn" onclick={() => (preview = null)}>{t('common.back')}</button>
  {#if canEdit}<button class="btn primary" onclick={restoreRevision}>{t('song.restoreThis')}</button>{/if}
{/snippet}
<Sheet bind:open={historyOpen} title={t('song.history')} wide footer={preview ? historyFoot : undefined}>
  {#if preview}
    {#if previewOf}<p class="muted small">{previewOf.by?.name ? t('song.versionBy', { when: formatTime(previewOf.at), who: previewOf.by.name }) : formatTime(previewOf.at)}</p>{/if}
    <div class="rev ct ct-view" style:--ct-size="16px" style:--ct-cols="1" style:--ct-colw="auto">{@html previewHtml}</div>
  {:else}
    {#if entity?.room !== 'local'}
      {#if history.length}
        <ul class="list">
          {#each history as h (h.rev)}
            <li><button class="list-row" onclick={() => showRevision(h.rev)}><span class="grow">{formatTime(h.at)}</span><span class="muted small">{h.by?.name ?? ''}</span></button></li>
          {/each}
        </ul>
      {:else}
        <p class="muted">{t('common.loading')}</p>
      {/if}
    {/if}
    <!-- The song as it was imported, before anyone changed it here. -->
    {#if canEdit && entity?.data?.origin}
      <div class="origin">
        <p class="hint">{t('song.originalHint')}</p>
        <button class="btn" onclick={restoreOriginal}><IconRestore size={16} />{t('song.restoreOriginal')}</button>
      </div>
    {/if}
  {/if}
</Sheet>

<PrintSheet bind:open={printOpen} job={printJob} setJob={printSetJob} team={setRoom ?? entity?.room} />

<Sheet bind:open={exportOpen} title={set?.data ? t('export.title') : t('song.exportTitle')}>
  {#if set?.data}<h3 class="export-head">{t('export.thisSong')}</h3>{/if}
  <ul class="list menu">
    <li>
      <button class="list-row export" onclick={() => { exportOpen = false; exportSong(entity?.meta, text, 'canti'); }}>
        <IconDownload size={18} />
        <span class="grow"><span class="title">{t('song.exportCanti')}</span><span class="sub">{t('song.exportCantiHint')}</span></span>
      </button>
    </li>
    <li>
      <button class="list-row export" onclick={() => { exportOpen = false; exportSong(entity?.meta, text, 'chordpro'); }}>
        <IconDownload size={18} />
        <span class="grow"><span class="title">{t('song.exportChordPro')}</span><span class="sub">{t('song.exportChordProHint')}</span></span>
      </button>
    </li>
  </ul>
  <!-- In a set: all its songs at once, for instance the lyrics for whoever makes the slides. -->
  {#if set?.data}
    <h3 class="export-head">{t('export.wholeSet', { set: set.data.title })}</h3>
    <SetExportList set={set.data} ondone={() => (exportOpen = false)} />
  {/if}
</Sheet>

<Sheet bind:open={versionOpen} title={t('song.newVersion')}>
  <form id="new-version" onsubmit={(e) => { e.preventDefault(); newVersion(); }}>
    <p>{t('song.newVersionText', { title: song.meta.find((m) => m.name === 'title')?.value || t('song.untitled') })}</p>
    <label class="field"><span>{t('song.versionName')}</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input class="input" bind:value={versionName} placeholder={t('song.versionPlaceholder')} maxlength="60" autofocus />
    </label>
    {#if info.version}<p class="hint">{t('song.versionOf', { version: info.version })}</p>{/if}
  </form>
  {#snippet footer()}
    <button class="btn" onclick={() => (versionOpen = false)}>{t('common.cancel')}</button>
    <button class="btn primary" type="submit" form="new-version" disabled={!versionName.trim()}>{t('song.versionCreate')}</button>
  {/snippet}
</Sheet>

<Sheet bind:open={moveOpen} title={t('song.moveTitle')}>
  {#if entity}
    <p>{t('song.moveText', { source: roomLabel(entity.room) })}</p>
    <ul class="list targets" role="radiogroup" aria-label={t('song.moveTitle')}>
      {#each moveTargets as r (r.id)}
        <li>
          <button class="list-row" role="radio" aria-checked={moveTo === r.id} onclick={() => (moveTo = r.id)}>
            <span class="grow title">{roomLabel(r.id)}</span>
            {#if holds(r.id)}<span class="muted small">{t('song.moveThere')}</span>{/if}
            {#if moveTo === r.id}<IconCheck size={18} />{/if}
          </button>
        </li>
      {/each}
    </ul>
    {#if isTeamRoom(entity.room)}<p class="hint">{t('song.moveTeamGone', { source: roomLabel(entity.room) })}</p>{/if}
  {/if}
  {#snippet footer()}
    <button class="btn" onclick={() => (moveOpen = false)}>{t('common.cancel')}</button>
    <button class="btn primary" disabled={!moveTo} onclick={moveSong}>{t('song.moveConfirm')}</button>
  {/snippet}
</Sheet>

<Sheet bind:open={deleteOpen} title={t('song.deleteTitle')}>
  <p>
    {t('song.deleteText')}
    {#if entity && isTeamRoom(entity.room)}{t('song.deleteTeam')}{/if}
    {#if keptIn.length}{t('song.deleteKept', { rooms: keptIn.join(', ') })}{/if}
  </p>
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
  /* Beside the pinned list of the set's songs: the song moves over and becomes narrower. */
  .view.beside-list {
    margin-left: var(--set-list-w);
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
  .bar[hidden] {
    display: none;
  }
  /* The song's title in the bar (only there: list rows in the windows have titles of their own). */
  .bar .title {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 0 6px;
    line-height: 1.25;
  }
  .bar .title strong {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bar .title .small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* In a set: the title is a button that opens the list of the set's songs. */
  .bar .set-list {
    flex-direction: row;
    align-items: center;
    gap: 8px;
    height: 44px;
    border: 0;
    border-radius: var(--r);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .set-list:hover {
    background: var(--surface-2);
  }
  .set-list :global(svg) {
    flex: none;
    color: var(--muted);
  }
  .title-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .place {
    display: flex;
    align-items: baseline;
    gap: var(--s2);
    min-width: 0;
  }
  .count {
    flex: none;
    font-size: 0.88rem;
    font-weight: 700;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .set-name {
    min-width: 0;
  }
  @media (max-width: 520px) {
    .set-list strong,
    .set-name {
      display: none;
    }
    .count {
      font-size: 1rem;
      color: var(--text);
    }
  }
  .missing {
    display: grid;
    justify-items: center;
    gap: var(--s3);
    margin: var(--s7) auto;
    padding: 0 var(--s4);
    color: var(--muted);
    text-align: center;
  }
  .missing p {
    margin: 0;
  }
  /* Global inside the bar: the metronome component renders its own tool button. */
  .bar :global(.tool) {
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
  .bar :global(.tool:hover) {
    background: var(--surface-2);
  }
  .bar .tool.on {
    background: var(--accent-soft);
    color: var(--accent);
  }
  /* "Band folgt": a little narrower than the other tools, and its highlight a low pill inside the full
     tap height, so it does not stand out more than it needs to. */
  .bar :global(.tool.lead) {
    position: relative;
    gap: 5px;
    padding: 0 8px;
    font-size: 0.85rem;
  }
  .bar .tool.lead.on {
    background: transparent;
  }
  .bar .tool.lead.on::before {
    content: '';
    position: absolute;
    inset: 8px 0;
    z-index: -1;
    border-radius: var(--r);
    background: var(--accent-soft);
  }
  /* The annotation layer is placed inside the flow, so it moves with the pages. */
  .ct-flow {
    position: relative;
  }
  /* Drawing mode: no text selection while the pen moves. */
  .notemode {
    user-select: none;
    -webkit-user-select: none;
  }
  .notemode :global(.ct-view) {
    user-select: none;
    -webkit-user-select: none;
  }
  .note-read {
    white-space: pre-wrap;
    padding: var(--s3) var(--s4);
    background: var(--surface-2);
    border-radius: var(--r-sm);
  }
  .where {
    flex-wrap: wrap;
  }
  .where select {
    flex: 1 1 12rem;
  }
  .note-colors {
    display: flex;
    gap: var(--s3);
  }
  .note-color {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    border: 2px solid var(--surface);
    box-shadow: 0 0 0 1px var(--border-strong);
    cursor: pointer;
  }
  .note-color[aria-checked='true'] {
    box-shadow: 0 0 0 3px var(--text);
  }
  .note-yellow {
    background: #f0b400;
  }
  .note-red {
    background: #d9363e;
  }
  .note-blue {
    background: #2f6fdb;
  }
  .note-green {
    background: #1f9257;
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
  /* The tools' names give way to the song's title: on phones always, elsewhere when the title would not
     fit whole (measured, see fitBar). The names stay in the tooltips, with the keys. */
  @media (max-width: 760px) {
    .bar :global(.tool-label) {
      display: none;
    }
  }
  .bar.compact :global(.tool-label:not(.tool-value)) {
    display: none;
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
  /* --slide and --turn are shorter while presses queue up (see play). */
  .ct-view.song-anim {
    transition:
      transform var(--slide, 240ms) cubic-bezier(0.22, 0.8, 0.3, 1),
      opacity calc(var(--slide, 240ms) * 0.83) ease-out;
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
    transition: transform var(--turn, 280ms) cubic-bezier(0.22, 0.8, 0.3, 1);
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
  /* The direction switches: tap targets as tall as the other controls. */
  .hints .chip {
    min-height: 40px;
  }
  /* The keyboard overview only where a keyboard is likely (a mouse or trackpad pointer). */
  .keys-only {
    display: none;
  }
  @media (hover: hover) and (pointer: fine) {
    .keys-only {
      display: list-item;
    }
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
  .pager.nav {
    display: flex;
    align-items: center;
    gap: var(--s2);
    padding: 2px;
    font-size: 0.85rem;
    pointer-events: auto;
  }
  .pager.nav button {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .pager.nav button:disabled {
    opacity: 0.35;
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
  /* Background stays with the global button.list-row rules, so hovering shows the row. */
  .menu .list-row {
    width: 100%;
    border: 0;
    cursor: pointer;
    font-weight: 600;
    text-align: left;
  }
  .list-row {
    width: 100%;
    border: 0;
    cursor: pointer;
    text-align: left;
  }
  .danger {
    color: var(--danger);
  }
  /* Restoring the imported original, under the version history. */
  .origin {
    display: grid;
    justify-items: start;
    gap: var(--s2);
    margin-top: var(--s4);
    padding-top: var(--s4);
    border-top: 1px solid var(--border);
  }
  /* In a set the export window has two parts: this song, and the whole set. */
  .export-head {
    margin: var(--s2) 0 var(--s1);
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--muted);
  }
  .export-head + .list {
    margin-bottom: var(--s3);
  }
  /* Export: the format and, under it, what it is for, in full (list rows otherwise cut their lines). */
  .export {
    align-items: flex-start;
    padding-block: var(--s3);
  }
  .export :global(svg) {
    flex: none;
    margin-top: 0.15em;
  }
  .export .grow {
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .export .sub {
    font-weight: 400;
    white-space: normal;
  }
  /* The library chosen to move the song to. */
  .targets .list-row[aria-checked='true'] {
    color: var(--accent);
    font-weight: 700;
  }
  .center {
    text-align: center;
    font-weight: 700;
  }
  /* An earlier version in the history: the chart itself, small, in a frame. */
  .rev.ct-view {
    min-height: 0;
    padding: var(--s4);
    border: 1px solid var(--border);
    border-radius: var(--r);
    overflow-x: auto;
  }
</style>
