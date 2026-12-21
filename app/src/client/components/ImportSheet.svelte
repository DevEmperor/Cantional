<script lang="ts">
  import { BASE_CSS, profileCss, renderSong } from '@cantional/render';
  import { tick } from 'svelte';
  import { t, tn } from '../lib/i18n.svelte.ts';
  import { IconExternal, IconSearch, IconUpload } from '../lib/icons.ts';
  import { endPdf, isPdf, isPicture, NoPictureReading, readChartFile, TextRecognition, type ReadStep } from '../lib/pdfimport.ts';
  import { currentProfile } from '../lib/profiles.ts';
  import { navigate } from '../lib/router.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { analyzeImport, commitImport, readFiles, renderTexts, type ImportItem } from '../lib/songs.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import Sheet from './Sheet.svelte';

  let { open = $bindable(false), room, files = $bindable<File[] | null>(null) }: { open?: boolean; room: string; files?: File[] | null } = $props();

  let items = $state<ImportItem[]>([]);
  let pasted = $state('');
  let busy = $state(false);
  let input: HTMLInputElement | undefined = $state();

  // ---------- PDF files and photos ----------
  /** Files being read, with how far each has come (text recognition takes a while). */
  let reading = $state<Array<{ name: string; step: ReadStep | null; done?: boolean }>>([]);
  /** Files that gave no song, and why. */
  let skipped = $state<Array<{ file: string; reason: 'notation' | 'empty' | 'failed' | 'picture' }>>([]);
  let abort: AbortController | null = null;
  let recognition: TextRecognition | null = null;

  /** The files of the reading under way, in the order of `reading`; more added meanwhile join it. */
  let queue: File[] = [];

  async function readCharts(list: File[]) {
    if (abort && !abort.signal.aborted) {
      queue.push(...list);
      reading = [...reading, ...list.map((f) => ({ name: f.name, step: null }))];
      return;
    }
    const run = new AbortController();
    abort = run;
    const signal = run.signal;
    const files = (queue = [...list]);
    const ocr = (recognition = new TextRecognition());
    reading = list.map((f) => ({ name: f.name, step: null }));
    try {
      for (let i = 0; i < files.length && !signal.aborted; i++) {
        const f = files[i];
        try {
          // Word from a reading stopped meanwhile changes nothing on screen.
          const { read, recognized } = await readChartFile(f, ocr, (s) => !signal.aborted && (reading[i] = { name: f.name, step: s }), signal);
          if (signal.aborted) break;
          if (read.kind === 'chart' && read.text) {
            const it = analyzeImport(f.name, read.text, room);
            items = [...items, { ...it, kind: isPicture(f) ? 'photo' : recognized ? 'scan' : 'pdf', unsure: read.unsure }];
            void showFound();
          } else skipped = [...skipped, { file: f.name, reason: read.kind === 'notation' ? 'notation' : 'empty' }];
        } catch (e) {
          if ((e as Error).name === 'AbortError' || signal.aborted) break;
          console.error(e);
          skipped = [...skipped, { file: f.name, reason: e instanceof NoPictureReading ? 'picture' : 'failed' }];
        }
        if (signal.aborted) break;
        reading[i] = { name: f.name, step: null, done: true };
      }
    } finally {
      ocr.end();
      // A new reading may have begun after this one was stopped: its list stays.
      if (abort === run) {
        abort = null;
        reading = [];
        queue = [];
        recognition = null;
      }
      await endPdf();
    }
  }

  function stopReading() {
    abort?.abort();
    recognition?.end();
    recognition = null;
    reading = [];
  }

  function stepText(s: ReadStep | null): string {
    if (!s) return t('import.read.wait');
    const pct = Math.round(s.progress * 100);
    if (s.phase === 'load') return t('import.read.load', { pct });
    if (s.phase === 'recognize') return s.pages > 1 ? t('import.read.recognizePage', { page: s.page, pages: s.pages, pct }) : t('import.read.recognize', { pct });
    return t('import.read.open', { page: s.page, pages: s.pages });
  }
  /** How far the whole file has come, 0 to 1. */
  const stepValue = (s: ReadStep | null) => (!s ? 0 : s.phase === 'load' ? s.progress * 0.1 : (s.page - 1 + (s.phase === 'recognize' ? s.progress : 0.5)) / s.pages);

  // A look at a song before importing it, in the reader's own style.
  let shown = $state<number | null>(null);
  const css = $derived(BASE_CSS + profileCss(currentProfile(), '.ct-imp'));
  const previewHtml = (it: ImportItem) => renderSong(it.result.song, { texts: renderTexts(), notation: settings.notation, unicode: settings.unicode, map: false }).html;

  $effect(() => {
    if (files && files.length) {
      const f = files;
      files = null;
      void load(f);
    }
  });

  // The songs found stand at the top of the window. After adding some, the window scrolls back up
  // to them: on a phone the place they were added from lies a screen further down.
  let found: HTMLElement | undefined = $state();
  let readingBox: HTMLElement | undefined = $state();
  async function showFound() {
    await tick();
    // While more files are read, their progress stays in sight above the songs found.
    (readingBox ?? found)?.scrollIntoView({ block: 'start' });
  }

  async function load(list: Iterable<File>) {
    const all = [...list];
    // PDF files and photos are read page by page (text recognition where there is no text).
    const charts = all.filter((f) => isPdf(f) || isPicture(f));
    const texts = all.filter((f) => !charts.includes(f));
    busy = true;
    try {
      if (texts.length) {
        const read = await readFiles(texts);
        if (!read.length && !charts.length) toast(t('import.noFiles'), 'error');
        items = [...items, ...read.map((r) => analyzeImport(r.name, r.text, room))];
        if (read.length) void showFound();
      }
      if (charts.length) await readCharts(charts);
    } catch (e) {
      console.error(e);
      toast(t('import.failed'), 'error');
    }
    busy = false;
  }

  // SongSelect has no open interface: the search opens there, the user downloads the
  // ChordPro file and drops it here. The sheet stays open in the meantime.
  let ssQuery = $state('');
  let ssOpened = $state(false);
  function searchSongSelect(ev: SubmitEvent) {
    ev.preventDefault();
    const q = ssQuery.trim();
    if (!q) return;
    window.open(`https://songselect.ccli.com/search/results?search=${encodeURIComponent(q)}`, '_blank', 'noopener');
    ssOpened = true;
  }

  function addPasted() {
    if (!pasted.trim()) return;
    items = [...items, analyzeImport(t('import.pasted'), pasted, room)];
    pasted = '';
    void showFound();
  }

  function commit() {
    const ids = commitImport(room, items);
    toast(tn('import.done', ids.length), 'success');
    items = [];
    open = false;
    if (ids.length === 1) navigate(`/song/${room}/${ids[0]}`);
  }

  const count = $derived(items.filter((i) => i.include).length);
  const dialectName: Record<string, string> = { songselect: 'SongSelect', chordpro: 'ChordPro', canti: 'Canti', plain: 'Text' };
</script>

<Sheet
  bind:open
  title={t('import.title')}
  wide
  onclose={() => {
    stopReading();
    items = [];
    skipped = [];
    shown = null;
  }}
>
  {#if shown !== null}{@html `<style>${css}</style>`}{/if}
  {#if reading.some((r) => !r.done)}
    <!-- Reading PDF files and photos: one line per file, as far as it has come. -->
    <section class="reading" aria-live="polite" bind:this={readingBox}>
      <div class="reading-head">
        <h2 class="small-h">{t('import.reading')}</h2>
        <button class="btn small quiet" onclick={stopReading}>{t('import.read.stop')}</button>
      </div>
      <ul>
        <!-- By place, not by name: photos from a phone's camera often all come as "image.jpg". -->
        {#each reading as r, i (i)}
          {#if !r.done}
            <li>
              <span class="name">{r.name}</span>
              <span class="muted small">{stepText(r.step)}</span>
              <progress max="1" value={stepValue(r.step)}></progress>
            </li>
          {/if}
        {/each}
      </ul>
    </section>
  {/if}
  {#if items.length || skipped.length}
    <section class="found" bind:this={found}>
      <h2 class="small-h">{t('import.preview')}</h2>
      <ul class="list">
        {#each items as it, i (i)}
          <li class="item">
            <label class="check">
              <input type="checkbox" bind:checked={it.include} />
              <span class="grow">
                <strong>{it.title}</strong>
                <span class="from"
                  ><span class="tag">{it.kind ? t('import.kind.' + it.kind) : (dialectName[it.result.dialect] ?? it.result.dialect)}</span><span class="muted small file"
                    >{it.file}</span
                  ></span
                >
                {#if it.kind === 'scan' || it.kind === 'photo'}
                  <span class="diag warning">{t('import.recognized')}{it.unsure ? ' ' + tn('import.unsure', it.unsure) : ''}</span>
                {/if}
                {#each it.result.diagnostics.filter((d) => d.severity !== 'info' || d.code === 'songselect-footer') as d}
                  <span class="diag {d.severity}">{t('diag.' + d.code, d.params)}{d.line ? ` (${t('diag.line', { n: d.line })})` : ''}</span>
                {/each}
                {#if it.duplicate}<span class="diag warning">{t('import.duplicate')}</span>{/if}
              </span>
            </label>
            <button class="btn small quiet look" aria-expanded={shown === i} onclick={() => (shown = shown === i ? null : i)}>{shown === i ? t('import.hide') : t('import.look')}</button>
            {#if shown === i}
              <div class="look-at ct ct-imp">{@html previewHtml(it)}</div>
            {/if}
          </li>
        {/each}
        {#each skipped as s, i (i)}
          <li class="item skipped">
            <span class="grow">
              <strong>{s.file}</strong>
              <span class="diag {s.reason === 'failed' ? 'error' : 'warning'}">{t('import.skip.' + s.reason)}</span>
            </span>
          </li>
        {/each}
      </ul>
      <h2 class="small-h more">{t('import.more')}</h2>
    </section>
  {:else if !reading.length}
    <p class="muted small">{t('import.hint')}</p>
  {/if}
  <div
    class="drop"
    class:waiting={ssOpened && !items.length}
    role="button"
    tabindex="0"
    onclick={() => input?.click()}
    onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && input?.click()}
    ondragover={(e) => e.preventDefault()}
    ondrop={(e) => {
      e.preventDefault();
      if (e.dataTransfer?.files.length) void load(e.dataTransfer.files);
    }}
  >
    <IconUpload size={26} />
    <span>{busy ? t('common.loading') : ssOpened && !items.length ? t('import.ssDrop') : t('import.choose')}</span>
    <span class="muted small">{t('import.formats')}</span>
  </div>

  <form class="songselect" onsubmit={searchSongSelect}>
    <div class="field">
      <label class="label" for="ss-query">{t('import.ssTitle')}</label>
      <div class="row">
        <input id="ss-query" class="input grow" type="search" bind:value={ssQuery} placeholder={t('import.ssPlaceholder')} enterkeyhint="search" />
        <button class="btn" disabled={!ssQuery.trim()} aria-label={t('import.ssSearch')}><IconSearch size={18} /><span class="hide-sm">{t('import.ssSearch')}</span><IconExternal size={16} /></button>
      </div>
    </div>
    <p class="hint">{t('import.ssHint')}</p>
  </form>
  <input
    bind:this={input}
    type="file"
    multiple
    accept=".cho,.chordpro,.chopro,.crd,.pro,.txt,.canti,.cantio,.onsong,.zip,text/plain,.pdf,application/pdf,image/*"
    hidden
    onchange={(e) => {
      const fl = (e.currentTarget as HTMLInputElement).files;
      if (fl) void load(fl);
      (e.currentTarget as HTMLInputElement).value = '';
    }}
  />

  <details class="paste fold">
    <summary>{t('import.paste')}</summary>
    <textarea class="input" bind:value={pasted} placeholder={t('import.pastePlaceholder')} rows="8"></textarea>
    <button class="btn small" onclick={addPasted} disabled={!pasted.trim()}>{t('import.check')}</button>
  </details>

  {#snippet footer()}
    <button class="btn" onclick={() => (open = false)}>{t('common.cancel')}</button>
    <!-- A count only once there is something to count: "Import 0 songs" would read like a result. -->
    <button class="btn primary" disabled={!count} onclick={commit}>{count ? tn('import.commit', count) : t('library.import')}</button>
  {/snippet}
</Sheet>

<style>
  .drop {
    display: grid;
    justify-items: center;
    gap: 0.3rem;
    padding: 1.6rem 1rem;
    border: 2px dashed var(--border-strong);
    border-radius: var(--r-lg);
    cursor: pointer;
    text-align: center;
    font-weight: 600;
  }
  .drop:hover,
  .drop.waiting {
    border-color: var(--accent);
  }
  .drop.waiting {
    background: var(--accent-soft);
  }
  .songselect {
    margin-top: var(--s5);
    padding-top: var(--s4);
    border-top: 1px solid var(--border);
  }
  .songselect .field {
    margin-bottom: var(--s2);
  }
  .songselect .row {
    flex-wrap: nowrap;
  }
  .songselect .hint {
    margin: 0;
  }
  .paste {
    margin: var(--s3) 0 0;
  }
  .paste textarea {
    font-family: ui-monospace, Menlo, Consolas, monospace;
    font-size: 0.85rem;
    margin-bottom: var(--s2);
  }
  .small-h {
    font-size: 0.95rem;
  }
  .small-h.more {
    margin: var(--s5) 0 var(--s3);
  }
  .item {
    border-bottom: 1px solid var(--border);
  }
  .item .check {
    align-items: flex-start;
    padding: var(--s3) 0;
  }
  .item .check input {
    margin-top: 2px;
  }
  .item .grow {
    display: grid;
    gap: 3px;
    justify-items: start;
  }
  .from {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s1) var(--s2);
  }
  .file {
    word-break: break-all;
  }
  .diag {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .diag.warning {
    color: var(--warn);
  }
  .diag.error {
    color: var(--danger);
  }
  /* Reading PDF files and photos. */
  .reading {
    margin-bottom: var(--s4);
  }
  .reading-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s2);
  }
  .reading ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: var(--s3);
  }
  .reading li {
    display: grid;
    gap: 4px;
  }
  .reading .name {
    font-weight: 600;
    word-break: break-all;
  }
  .reading progress {
    width: 100%;
    height: 6px;
    accent-color: var(--accent);
  }
  .item {
    position: relative;
  }
  .item .look {
    margin: 0 0 var(--s3) calc(var(--s3) + 18px);
  }
  /* Small buttons, but a finger's room to tap them (40 px). */
  .item .look,
  .reading-head .btn {
    position: relative;
  }
  .item .look::after,
  .reading-head .btn::after {
    content: '';
    position: absolute;
    inset: calc(-3px * var(--ui)) 0;
  }
  /* The song as it will look, so a PDF or photo read can be checked before importing it. */
  .look-at {
    margin: 0 0 var(--s3);
    padding: var(--s3);
    border: 1px solid var(--border);
    border-radius: var(--r);
    background: var(--ct-bg, var(--surface));
    max-height: 60vh;
    overflow: auto;
  }
  .skipped .grow {
    display: grid;
    gap: 3px;
    padding: var(--s3) 0;
  }
</style>
