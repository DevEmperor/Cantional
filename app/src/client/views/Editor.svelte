<script lang="ts">
  import {
    LETTERS,
    LETTER_PC,
    chordToString,
    keyToString,
    letterIndex,
    commentEnd,
    mod12,
    noteToString,
    parse,
    parseChord,
    parseKey,
    pitchClass,
    transposeChord,
    transposeKey,
    type Key,
  } from '@cantional/canti';
  import { BASE_CSS, profileCss, renderSong } from '@cantional/render';
  import type { SongData } from '@cantional/sync';
  import { onMount } from 'svelte';
  import { createEditor, insertAtCursor, replaceDoc, type EditorView } from '../lib/cm.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import CantiReference from '../components/CantiReference.svelte';
  import { IconBack, IconCheck, IconHelp, IconLink, IconMinus, IconPlus } from '../lib/icons.ts';
  import { roomLabel } from '../lib/rooms.ts';
  import { currentProfile } from '../lib/profiles.ts';
  import { back } from '../lib/router.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { renameOldMarker, renderTexts } from '../lib/songs.ts';
  import { store } from '../lib/store.svelte.ts';
  import { debounce } from '../lib/util.ts';
  import { IS_MAC, withMod } from '../lib/shortcuts.svelte.ts';

  let { room, id }: { room: string; id: string } = $props();

  const entity = $derived.by(() => {
    store.version;
    return store.get<SongData>(room, 'song', id);
  });

  let host: HTMLElement | undefined = $state();
  let view: EditorView | undefined;
  let text = $state('');
  let dirty = $state(false);
  let tab = $state<'text' | 'preview'>('text');
  let refOpen = $state(false);

  // Typing is saved on this device as a draft; the others get the song once, with one notice, when the
  // editor is done (Done, back, or leaving it any other way).
  const save = debounce((value: string) => {
    const e = store.get<SongData>(room, 'song', id);
    if (!e?.data) return;
    store.put<SongData>(room, 'song', id, { ...e.data, text: value }, { hold: true });
    dirty = false;
  }, 700);
  function finish() {
    save.flush();
    store.release(room, 'song', id);
  }
  /** Done: the others get the song now, and the editor closes. */
  function done() {
    finish();
    back(`/song/${room}/${id}`);
  }

  // Ctrl+S (⌘S) shares the changes at once and keeps the editor open; Ctrl+Enter is Done. Both also
  // while typing, which is where they are pressed. Caught before the text field sees them: CodeMirror
  // would otherwise also insert a blank line on Ctrl+Enter.
  function onKey(e: KeyboardEvent) {
    if (!withMod(e) || document.querySelector('dialog[open]')) return;
    if (e.key.toLowerCase() === 's' && !e.shiftKey) finish();
    else if (e.key === 'Enter') done();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  const held = $derived.by(() => {
    store.version;
    return store.isHeld(room, 'song', id);
  });

  onMount(() => {
    // An old song still marked {cantio: 1} gets the format's new name before it is edited.
    renameOldMarker(room, id);
    text = store.get<SongData>(room, 'song', id)?.data?.text ?? '';
    if (host)
      view = createEditor(host, text, (value) => {
        text = value;
        dirty = true;
        save(value);
      });
    return () => {
      finish();
      view?.destroy();
    };
  });

  // Changes from others (or merged results) flow into the editor when we are not typing.
  $effect(() => {
    const e = entity;
    if (!view || !e?.data || dirty || e.pending) return;
    if (e.data.text !== view.state.doc.toString()) {
      replaceDoc(view, e.data.text);
      text = e.data.text;
      dirty = false;
      save.cancel();
    }
  });

  const song = $derived(parse(text));
  const diagnostics = $derived(song.diagnostics.filter((d) => d.severity !== 'info'));

  // The same song in other libraries: changes go there too (where this person may edit).
  const linked = $derived.by(() => {
    store.version;
    return store.linkedRooms(id, room);
  });
  const linkedReadonly = $derived(linked.filter((r) => !store.canWrite(r, 'song')));
  const profile = $derived.by(() => {
    store.version;
    settings.profileId;
    return currentProfile();
  });
  const preview = $derived(renderSong(song, { texts: renderTexts(), notation: settings.notation, unicode: settings.unicode, map: false }).html);
  const css = $derived(BASE_CSS + profileCss(profile, '.ct-prev'));

  const songKey = $derived(parseKey(song.meta.find((m) => m.name === 'key')?.value) as Key | null);
  // Diatonic chords of the key, spelled by scale degree (E major: E F#m G#m A B C#m).
  const palette = $derived.by(() => {
    if (!songKey) return ['C', 'Dm', 'Em', 'F', 'G', 'Am'];
    const qualities = songKey.minor ? ['m', 'dim', '', 'm', 'm', '', ''] : ['', 'm', 'm', '', '', 'm', 'dim'];
    const steps = songKey.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
    const tonicPc = pitchClass(songKey.tonic);
    return steps.map((s, i) => {
      const letter = LETTERS[(letterIndex(songKey.tonic.letter) + i) % 7];
      let acc = mod12(tonicPc + s - LETTER_PC[letter]);
      if (acc > 6) acc -= 12;
      return noteToString({ letter, acc }) + qualities[i];
    });
  });

  const SECTIONS = [
    ['intro', 'Intro'],
    ['verse', 'Verse'],
    ['prechorus', 'Pre-Chorus'],
    ['chorus', 'Chorus'],
    ['bridge', 'Bridge'],
    ['interlude', 'Interlude'],
    ['outro', 'Outro'],
    ['tag', 'Tag'],
  ] as const;

  function insertSection(type: string) {
    if (!view) return;
    const label = t('type.' + type);
    insertAtCursor(view, `\n{start_of_${type}: ${label}}\n\n{end_of_${type}}\n`);
  }

  /** Rewrite all chords of the source in another key. */
  function transposeSource(semis: number) {
    if (!view) return;
    const key = songKey;
    const target = key ? transposeKey(key, semis) : null;
    const lines = view.state.doc.toString().split('\n');
    // The further lines of a comment over several lines are its text, not lyrics with chords.
    const inComment = new Set<number>();
    for (let i = 0; i < lines.length; i++) {
      const end = commentEnd(lines, i);
      for (let j = i + 1; j <= end; j++) inComment.add(j);
      if (end > i) i = end;
    }
    const out = lines
      .map((line, i) => {
        if (/^\s*\{\s*key\s*:/i.test(line)) return target ? line.replace(/(\{\s*key\s*:\s*)([^}]*)(\})/i, `$1${keyToString(target)}$3`) : line;
        if (/^\s*[{#]/.test(line) || inComment.has(i)) return line;
        return line.replace(/\[([^\]*][^\]]*)\]/g, (m, inner: string) => {
          const [name, beats] = inner.split(':');
          const c = parseChord(name);
          if (!c) return m;
          return `[${chordToString(transposeChord(c, key, target, semis))}${beats ? ':' + beats : ''}]`;
        });
      })
      .join('\n');
    replaceDoc(view, out);
  }
</script>

{@html `<style>${css}</style>`}
<svelte:window onkeydowncapture={onKey} />

<div class="editor">
  <header class="bar">
    <button class="icon-btn" onclick={done} aria-label={t('common.back')}><IconBack size={22} /></button>
    <strong class="grow name">{song.meta.find((m) => m.name === 'title')?.value || t('song.untitled')}</strong>
    <span class="muted small status" title={held ? t('editor.draftHint') : undefined}>{dirty ? t('editor.saving') : held ? t('editor.draft') : entity?.pending ? t('editor.saving') : t('editor.saved')}</span>
    <button class="btn small primary" onclick={done} title={t('keys.tip', { what: t('editor.done'), key: IS_MAC ? '⌘ Enter' : t('key.ctrl') + '+' + t('key.enter') })} aria-keyshortcuts="Control+Enter Meta+Enter"><IconCheck size={16} />{t('editor.done')}</button>
  </header>

  <!-- One line of tools: the switch between text and preview keeps its place at the left, the rest
       is a strip that scrolls sideways when the screen is narrow (and simply wraps when it is wide). -->
  <div class="tools">
    <div class="tabs-sm segmented">
      <button aria-pressed={tab === 'text'} onclick={() => (tab = 'text')}>{t('editor.text')}</button>
      <button aria-pressed={tab === 'preview'} onclick={() => (tab = 'preview')}>{t('editor.preview')}</button>
    </div>
    <div class="strip">
      <select class="input section-menu" onchange={(e) => { const v = (e.currentTarget as HTMLSelectElement).value; if (v) insertSection(v); (e.currentTarget as HTMLSelectElement).value = ''; }} aria-label={t('editor.insertSection')}>
        <option value="">{t('editor.insertSection')}</option>
        {#each SECTIONS as [type]}<option value={type}>{t('type.' + type)}</option>{/each}
      </select>
      <div class="chords" role="group" aria-label={t('editor.chords')}>
        {#each palette as c}<button class="chip" onclick={() => view && insertAtCursor(view, `[${c}]`)}>{c}</button>{/each}
      </div>
      <div class="transpose" role="group" aria-label={t('editor.transpose')}>
        <button class="icon-btn" onclick={() => transposeSource(-1)} aria-label={t('song.down')} title={t('song.down')}><IconMinus size={18} /></button>
        <span class="muted small">{t('editor.transposeShort')}</span>
        <button class="icon-btn" onclick={() => transposeSource(1)} aria-label={t('song.up')} title={t('song.up')}><IconPlus size={18} /></button>
      </div>
      <button class="btn small help-btn" onclick={() => (refOpen = true)} title={t('editor.helpTitle')}><IconHelp size={16} />{t('editor.help')}</button>
    </div>
  </div>

  {#if linked.length}
    <p class="linked">
      <IconLink size={15} />
      <span>
        {t('editor.linked', { rooms: linked.map(roomLabel).join(', ') })}
        {#if linkedReadonly.length}{t('editor.linkedReadonly', { rooms: linkedReadonly.map(roomLabel).join(', ') })}{/if}
      </span>
    </p>
  {/if}

  {#if diagnostics.length}
    <ul class="diags">
      {#each diagnostics.slice(0, 5) as d}
        <li class={d.severity}>{t('diag.' + d.code, d.params)}{d.line ? ` (${t('diag.line', { n: d.line })})` : ''}</li>
      {/each}
    </ul>
  {/if}

  <div class="split" data-tab={tab}>
    <div class="code" bind:this={host}></div>
    <div class="prev ct ct-prev">{@html preview}</div>
  </div>
</div>

<CantiReference bind:open={refOpen} oninsert={(text) => view && insertAtCursor(view, text)} />

<style>
  .editor {
    height: 100vh;
    height: 100dvh;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: calc(0.3rem + env(safe-area-inset-top)) 0.8rem 0.3rem 0.3rem;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .status {
    white-space: nowrap;
    margin: 0 0.6rem 0 0.4rem;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: var(--s2);
    padding: var(--s2) var(--s3);
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }
  .tabs-sm {
    flex: none;
  }
  .strip {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--s2);
    overflow-x: auto;
    scrollbar-width: none;
    /* Room for the focus ring, which the scrolling box would cut off. */
    padding: 3px;
    margin: -3px;
  }
  .strip::-webkit-scrollbar {
    display: none;
  }
  .strip > * {
    flex: none;
  }
  /* A menu, and it looks like one: the arrow of a dropdown stays. */
  .section-menu {
    width: auto;
    min-height: calc(40px * var(--ui));
    padding-top: 0;
    padding-bottom: 0;
    font-weight: 700;
    font-size: 0.9rem;
  }
  .chords {
    display: flex;
    gap: var(--s1);
  }
  .chords .chip {
    min-height: calc(40px * var(--ui));
    min-width: 40px;
    justify-content: center;
    padding: 0 var(--s2);
    color: var(--accent);
  }
  .transpose {
    display: flex;
    align-items: center;
  }
  .help-btn {
    min-height: calc(40px * var(--ui));
  }
  .linked {
    display: flex;
    gap: 0.45rem;
    align-items: flex-start;
    margin: 0;
    padding: 0.4rem 0.9rem;
    font-size: 0.82rem;
    color: var(--muted);
    background: var(--surface);
    border-bottom: 1px solid var(--border);
  }
  .linked :global(svg) {
    flex: none;
    margin-top: 0.15em;
  }
  .diags {
    list-style: none;
    margin: 0;
    padding: 0.4rem 0.9rem;
    font-size: 0.82rem;
    background: var(--surface-2);
  }
  .diags .warning {
    color: var(--warn);
  }
  .diags .error {
    color: var(--danger);
  }
  .split {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr;
  }
  .code {
    min-height: 0;
    overflow: hidden;
  }
  .prev {
    overflow: auto;
    border-left: 1px solid var(--border);
  }
  .split[data-tab='text'] .prev,
  .split[data-tab='preview'] .code {
    display: none;
  }
  /* From a tablet held upright: text and preview side by side, and room for the tools to wrap. */
  @media (min-width: 760px) {
    .split {
      grid-template-columns: 1fr 1fr;
    }
    .split[data-tab] .prev,
    .split[data-tab] .code {
      display: block;
    }
    .tabs-sm {
      display: none;
    }
    .strip {
      flex-wrap: wrap;
      overflow: visible;
    }
  }
</style>
