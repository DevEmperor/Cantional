<script lang="ts">
  import { t, tn } from '../lib/i18n.svelte.ts';
  import { IconUpload } from '../lib/icons.ts';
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

  async function load(list: Iterable<File>) {
    busy = true;
    try {
      const read = await readFiles(list);
      if (!read.length) toast(t('import.noFiles'), 'error');
      items = [...items, ...read.map((r) => analyzeImport(r.name, r.text, room))];
    } catch (e) {
      console.error(e);
      toast(t('import.failed'), 'error');
    }
    busy = false;
  }

  function addPasted() {
    if (!pasted.trim()) return;
    items = [...items, analyzeImport(t('import.pasted'), pasted, room)];
    pasted = '';
  }

  function commit() {
    const ids = commitImport(room, items);
    toast(tn('import.done', ids.length), 'success');
    items = [];
    open = false;
    if (ids.length === 1) navigate(`/song/${room}/${ids[0]}`);
  }

  const count = $derived(items.filter((i) => i.include).length);
  const dialectName: Record<string, string> = { songselect: 'SongSelect', chordpro: 'ChordPro', cantio: 'Cantio', plain: 'Text' };
</script>

<Sheet bind:open title={t('import.title')} wide onclose={() => (items = [])}>
  <p class="muted small">{t('import.hint')}</p>
  <div
    class="drop"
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
    <span>{busy ? t('common.loading') : t('import.choose')}</span>
    <span class="muted small">.cho .chordpro .pro .txt .cantio .zip</span>
  </div>
  <input
    bind:this={input}
    type="file"
    multiple
    accept=".cho,.chordpro,.chopro,.crd,.pro,.txt,.cantio,.onsong,.zip,text/plain"
    hidden
    onchange={(e) => {
      const fl = (e.currentTarget as HTMLInputElement).files;
      if (fl) void load(fl);
      (e.currentTarget as HTMLInputElement).value = '';
    }}
  />

  <details class="paste">
    <summary>{t('import.paste')}</summary>
    <textarea class="input" bind:value={pasted} placeholder={t('import.pastePlaceholder')} rows="8"></textarea>
    <button class="btn small" onclick={addPasted} disabled={!pasted.trim()}>{t('import.check')}</button>
  </details>

  {#if items.length}
    <h2 class="small-h">{t('import.preview')}</h2>
    <ul class="list">
      {#each items as it, i (i)}
        <li class="item">
          <label class="check">
            <input type="checkbox" bind:checked={it.include} />
            <span class="grow">
              <strong>{it.title}</strong>
              <span class="muted small"> · {it.file}</span><br />
              <span class="badge">{dialectName[it.result.dialect] ?? it.result.dialect}</span>
              {#each it.result.diagnostics.filter((d) => d.severity !== 'info' || d.code === 'songselect-footer') as d}
                <span class="diag {d.severity}">{t('diag.' + d.code, d.params)}{d.line ? ` (${t('diag.line', { n: d.line })})` : ''}</span>
              {/each}
              {#if it.duplicate}<span class="diag warning">{t('import.duplicate')}</span>{/if}
            </span>
          </label>
        </li>
      {/each}
    </ul>
  {/if}

  {#snippet footer()}
    <button class="btn" onclick={() => (open = false)}>{t('common.cancel')}</button>
    <button class="btn primary" disabled={!count} onclick={commit}>{tn('import.commit', count)}</button>
  {/snippet}
</Sheet>

<style>
  .drop {
    display: grid;
    justify-items: center;
    gap: 0.3rem;
    padding: 1.6rem 1rem;
    border: 2px dashed var(--border);
    border-radius: var(--radius);
    cursor: pointer;
    text-align: center;
    font-weight: 600;
  }
  .drop:hover {
    border-color: var(--accent);
  }
  .paste {
    margin: 1rem 0;
  }
  .paste summary {
    cursor: pointer;
    font-weight: 600;
    margin-bottom: 0.5rem;
  }
  .paste textarea {
    font-family: ui-monospace, Menlo, Consolas, monospace;
    font-size: 0.85rem;
    margin-bottom: 0.5rem;
  }
  .small-h {
    font-size: 0.95rem;
    margin-top: 1rem;
  }
  .item {
    border-bottom: 1px solid var(--border);
  }
  .item .check {
    align-items: flex-start;
    padding: 0.5rem 0;
  }
  .diag {
    display: inline-block;
    margin: 0.2rem 0.4rem 0 0;
    font-size: 0.78rem;
    color: var(--muted);
  }
  .diag.warning {
    color: var(--warn);
  }
  .diag.error {
    color: var(--danger);
  }
</style>
