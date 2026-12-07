<script lang="ts">
  import { tick } from 'svelte';
  import { t, tn } from '../lib/i18n.svelte.ts';
  import { IconExternal, IconSearch, IconUpload } from '../lib/icons.ts';
  import { navigate } from '../lib/router.svelte.ts';
  import { analyzeImport, commitImport, readFiles, type ImportItem } from '../lib/songs.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import Sheet from './Sheet.svelte';

  let { open = $bindable(false), room, files = $bindable<File[] | null>(null) }: { open?: boolean; room: string; files?: File[] | null } = $props();

  let items = $state<ImportItem[]>([]);
  let pasted = $state('');
  let busy = $state(false);
  let input: HTMLInputElement | undefined = $state();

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
  async function showFound() {
    await tick();
    found?.scrollIntoView({ block: 'start' });
  }

  async function load(list: Iterable<File>) {
    busy = true;
    try {
      const read = await readFiles(list);
      if (!read.length) toast(t('import.noFiles'), 'error');
      items = [...items, ...read.map((r) => analyzeImport(r.name, r.text, room))];
      if (read.length) void showFound();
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

<Sheet bind:open title={t('import.title')} wide onclose={() => (items = [])}>
  {#if items.length}
    <section class="found" bind:this={found}>
      <h2 class="small-h">{t('import.preview')}</h2>
      <ul class="list">
        {#each items as it, i (i)}
          <li class="item">
            <label class="check">
              <input type="checkbox" bind:checked={it.include} />
              <span class="grow">
                <strong>{it.title}</strong>
                <span class="from"><span class="tag">{dialectName[it.result.dialect] ?? it.result.dialect}</span><span class="muted small file">{it.file}</span></span>
                {#each it.result.diagnostics.filter((d) => d.severity !== 'info' || d.code === 'songselect-footer') as d}
                  <span class="diag {d.severity}">{t('diag.' + d.code, d.params)}{d.line ? ` (${t('diag.line', { n: d.line })})` : ''}</span>
                {/each}
                {#if it.duplicate}<span class="diag warning">{t('import.duplicate')}</span>{/if}
              </span>
            </label>
          </li>
        {/each}
      </ul>
      <h2 class="small-h more">{t('import.more')}</h2>
    </section>
  {:else}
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
    <span class="muted small">.cho .chordpro .pro .txt .canti .zip</span>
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
    accept=".cho,.chordpro,.chopro,.crd,.pro,.txt,.canti,.cantio,.onsong,.zip,text/plain"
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
</style>
