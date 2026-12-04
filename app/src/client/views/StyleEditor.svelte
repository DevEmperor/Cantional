<script lang="ts">
  import { parse } from '@cantional/cantio';
  import {
    BASE_CSS,
    FONTS,
    STYLED_SECTIONS,
    profileCss,
    renderSong,
    sanitizeProfile,
    type ElementStyle,
    type FontId,
    type StyleProfile,
  } from '@cantional/render';
  import sample from '../../../../spec/examples/grosser-gott.cantio?raw';
  import ColorPicker from '../components/ColorPicker.svelte';
  import Sheet from '../components/Sheet.svelte';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconBack, IconCopy, IconDownload, IconMore, IconTrash, IconUpload } from '../lib/icons.ts';
  import { allProfiles, currentProfile } from '../lib/profiles.ts';
  import { back, navigate } from '../lib/router.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { renderTexts } from '../lib/songs.ts';
  import { store } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import { debounce, downloadFile, fileSafe, uid } from '../lib/util.ts';

  let { profileId }: { profileId?: string } = $props();

  const profiles = $derived.by(() => {
    store.version;
    return allProfiles();
  });
  const startId = profileId ?? (settings.profileId === 'auto' ? currentProfile().id : settings.profileId);
  let p = $state<StyleProfile>(structuredClone($state.snapshot(allProfiles().find((x) => x.id === startId) ?? currentProfile())));

  function select(id: string) {
    const found = allProfiles().find((x) => x.id === id);
    if (found) p = structuredClone(found);
    navigate(`/settings/style/${id}`, { replace: true });
  }

  const persist = debounce((value: StyleProfile) => {
    if (value.builtin) return;
    const { builtin: _, ...data } = sanitizeProfile(value);
    store.put(store.prefRoom, 'profile', value.id, data);
  }, 400);

  $effect(() => {
    const snap = $state.snapshot(p) as StyleProfile;
    if (!snap.builtin) persist(snap);
  });

  function copy() {
    const id = uid(12);
    const name = `${p.builtin ? t('profile.' + p.id) : p.name} (${t('style.copy')})`;
    p = { ...structuredClone($state.snapshot(p) as StyleProfile), id, name, builtin: false };
    persist.flush();
    navigate(`/settings/style/${id}`, { replace: true });
  }

  function remove() {
    if (p.builtin) return;
    persist.flush();
    const { id, name } = p;
    const used = settings.profileId === id;
    const printed = settings.printProfileId === id;
    store.remove(store.prefRoom, 'profile', id);
    if (used) settings.profileId = 'auto';
    if (printed) settings.printProfileId = 'print';
    select('light');
    // A style is hours of fiddling: like songs and notes, it can be brought back right away.
    toast(t('style.deleted', { name }), 'info', {
      ms: 8000,
      action: {
        label: t('common.undo'),
        run: () => {
          store.restore(store.prefRoom, 'profile', id);
          if (used) settings.profileId = id;
          if (printed) settings.printProfileId = id;
          select(id);
        },
      },
    });
  }

  let menuOpen = $state(false);

  function exportProfile() {
    const { builtin: _, ...data } = $state.snapshot(p) as StyleProfile;
    downloadFile(`${fileSafe(p.name)}.cantional-style.json`, JSON.stringify(data, null, 2), 'application/json');
  }

  let fileInput: HTMLInputElement | undefined = $state();
  async function importProfile(file: File) {
    try {
      const data = JSON.parse(await file.text());
      const clean = sanitizeProfile({ ...data, id: uid(12) });
      store.put(store.prefRoom, 'profile', clean.id, { ...clean, builtin: undefined });
      p = clean;
      navigate(`/settings/style/${clean.id}`, { replace: true });
      toast(t('style.imported'), 'success');
    } catch {
      toast(t('style.importFailed'), 'error');
    }
  }

  const song = parse(sample);
  const preview = $derived(renderSong(song, { texts: renderTexts(), notation: settings.notation, unicode: settings.unicode, map: p.map.visible, languages: ['', 'en'] }).html);
  const css = $derived(BASE_CSS + profileCss(sanitizeProfile($state.snapshot(p)), '.ct-style-prev'));
  const elements: Array<[keyof StyleProfile, string]> = [
    ['title', 'style.el.title'],
    ['meta', 'style.el.meta'],
    ['label', 'style.el.label'],
    ['map', 'style.el.map'],
    ['lyrics', 'style.el.lyrics'],
    ['chord', 'style.el.chord'],
    ['comment', 'style.el.comment'],
    ['cue', 'style.el.cue'],
    ['voice', 'style.el.voice'],
    ['dynamics', 'style.el.dynamics'],
    ['translation', 'style.el.translation'],
  ];
  const editable = $derived(!p.builtin);
  const hex = (c: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : fallback);

  // The colour field being changed in the colour window.
  let picking = $state<{ label: string; value: string; set: (v: string) => void } | null>(null);
</script>

{@html `<style>${css}</style>`}

{#snippet colorField(label: string, value: string, set: (v: string) => void, fallback: string)}
  <div class="color">
    <div class="color-head">
      <span class="label">{label}</span>
      <label class="own"><input type="checkbox" checked={!!value} disabled={!editable} onchange={(e) => set((e.currentTarget as HTMLInputElement).checked ? hex(value, fallback) : '')} />{t('style.own')}</label>
    </div>
    <button type="button" class="color-btn" disabled={!editable || !value} onclick={() => (picking = { label, value: hex(value, fallback), set })} aria-label={label}>
      <span class="sample" style:background={hex(value, fallback)}></span>
      <span class="code">{hex(value, fallback)}</span>
    </button>
  </div>
{/snippet}

{#snippet elementEditor(el: ElementStyle)}
  <label class="switch"><span class="text">{t('style.visible')}</span><input type="checkbox" bind:checked={el.visible} disabled={!editable} /></label>
  <div class="el-grid">
    <!-- Font names are long: the choice takes the full width, so none is cut off. -->
    <label class="field full"><span>{t('style.font')}</span>
      <select class="input" bind:value={el.font} disabled={!editable}>
        {#each Object.keys(FONTS) as f}<option value={f}>{t('font.' + f)}</option>{/each}
      </select>
    </label>
    <label class="range"><span class="range-head"><span>{t('style.size')}</span><span class="val">{Math.round(el.size * 100)} %</span></span><input type="range" min="0.5" max="2.2" step="0.05" bind:value={el.size} disabled={!editable} /></label>
    <label class="field full"><span>{t('style.weight')}</span>
      <select class="input" bind:value={el.weight} disabled={!editable}>
        <option value={400}>{t('style.normal')}</option><option value={600}>{t('style.semibold')}</option><option value={700}>{t('style.bold')}</option><option value={800}>{t('style.heavy')}</option>
      </select>
    </label>
    {@render colorField(t('style.color'), el.color, (v) => (el.color = v), p.page.color)}
    {@render colorField(t('style.background'), el.background, (v) => (el.background = v), '#ffee99')}
  </div>
  <div class="checks">
    <label class="check"><input type="checkbox" bind:checked={el.italic} disabled={!editable} />{t('style.italic')}</label>
    <label class="check"><input type="checkbox" bind:checked={el.uppercase} disabled={!editable} />{t('style.uppercase')}</label>
  </div>
{/snippet}

<div class="wrap">
  <header class="head">
    <button class="icon-btn" onclick={() => back('/settings')} aria-label={t('common.back')}><IconBack size={22} /></button>
    <h1 class="grow">{t('style.title')}</h1>
  </header>

  <!-- Before the controls: on phones the preview stays pinned at the top while the controls scroll under it. -->
  <div class="preview ct ct-style-prev" aria-label={t('style.preview')}>{@html preview}</div>

  <div class="controls">
    <div class="row picker">
      <select class="input grow" value={p.id} onchange={(e) => select((e.currentTarget as HTMLSelectElement).value)} aria-label={t('display.profile')}>
        {#each profiles as x (x.id)}<option value={x.id}>{x.builtin ? t('profile.' + x.id) : x.name}</option>{/each}
      </select>
      <button class="icon-btn" onclick={() => (menuOpen = true)} title={t('common.more')} aria-label={t('common.more')}><IconMore size={22} /></button>
      <input type="file" accept=".json,application/json" hidden bind:this={fileInput} onchange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) void importProfile(f); }} />
    </div>
    <label class="switch use"><span class="text">{t('style.useOnDevice')}</span><input type="checkbox" checked={settings.profileId === p.id} onchange={(e) => (settings.profileId = (e.currentTarget as HTMLInputElement).checked ? p.id : 'auto')} /></label>

    {#if !editable}
      <!-- A built-in style has nothing to set: instead of a long list of greyed-out controls, one way on. -->
      <div class="builtin">
        <p>{t('style.builtinHint')}</p>
        <button class="btn primary" onclick={copy}><IconCopy size={18} />{t('style.customize')}</button>
      </div>
    {:else}
    <label class="field name"><span>{t('style.name')}</span><input class="input" bind:value={p.name} maxlength="60" /></label>

    <details class="fold" open>
      <summary>{t('style.page')}</summary>
      <div class="el-grid">
        {@render colorField(t('style.background'), p.page.background, (v) => (p.page.background = v || '#ffffff'), '#ffffff')}
        {@render colorField(t('style.color'), p.page.color, (v) => (p.page.color = v || '#1d1a1f'), '#1d1a1f')}
        <label class="field full"><span>{t('style.font')}</span>
          <select class="input" bind:value={p.page.font} disabled={!editable}>{#each Object.keys(FONTS) as f}<option value={f as FontId}>{t('font.' + f)}</option>{/each}</select>
        </label>
        <label class="field full"><span>{t('style.columns')}</span>
          <select class="input" bind:value={p.page.columns} disabled={!editable}>
            <option value={0}>{t('style.columnsAuto')}</option><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option>
          </select>
        </label>
        <label class="range"><span class="range-head"><span>{t('style.baseSize')}</span><span class="val">{p.page.size} px</span></span><input type="range" min="12" max="40" step="1" bind:value={p.page.size} disabled={!editable} /></label>
        <label class="range"><span class="range-head"><span>{t('style.lineHeight')}</span><span class="val">{p.page.lineHeight}</span></span><input type="range" min="1" max="2" step="0.05" bind:value={p.page.lineHeight} disabled={!editable} /></label>
        {#if !p.page.columns}
          <label class="range"><span class="range-head"><span>{t('style.columnWidth')}</span><span class="val">{p.page.columnWidth} em</span></span><input type="range" min="12" max="40" step="1" bind:value={p.page.columnWidth} disabled={!editable} /></label>
        {/if}
        <label class="range"><span class="range-head"><span>{t('style.padding')}</span><span class="val">{p.page.padding} px</span></span><input type="range" min="0" max="48" step="2" bind:value={p.page.padding} disabled={!editable} /></label>
        <label class="range"><span class="range-head"><span>{t('style.sectionGap')}</span><span class="val">{p.page.sectionGap} em</span></span><input type="range" min="0" max="2.5" step="0.1" bind:value={p.page.sectionGap} disabled={!editable} /></label>
      </div>
    </details>

    {#each elements as [k, label]}
      <details class="fold">
        <summary>{t(label)}</summary>
        {#if k === 'label'}
          <label class="field"><span>{t('style.labelMode')}</span>
            <select class="input" bind:value={p.label.mode} disabled={!editable}><option value="full">{t('style.labelFull')}</option><option value="short">{t('style.labelShort')}</option></select>
          </label>
        {/if}
        {#if k === 'chord'}
          <label class="field"><span>{t('style.chordPosition')}</span>
            <select class="input" bind:value={p.chord.position} disabled={!editable}><option value="above">{t('style.above')}</option><option value="inline">{t('style.inline')}</option></select>
          </label>
        {/if}
        {@render elementEditor(p[k] as ElementStyle)}
      </details>
    {/each}

    <details class="fold">
      <summary>{t('style.sections')}</summary>
      {#each STYLED_SECTIONS as s}
        <div class="sec-row">
          <h3>{t('type.' + s)}</h3>
          <div class="el-grid">
            {@render colorField(t('style.background'), p.sections[s].background, (v) => (p.sections[s].background = v), '#f3f0f2')}
            {@render colorField(t('style.accent'), p.sections[s].accent, (v) => (p.sections[s].accent = v), '#d64545')}
            <label class="range"><span class="range-head"><span>{t('style.indent')}</span><span class="val">{p.sections[s].indent} em</span></span><input type="range" min="0" max="3" step="0.1" bind:value={p.sections[s].indent} disabled={!editable} /></label>
          </div>
        </div>
      {/each}
    </details>
    {/if}
  </div>
</div>

<Sheet bind:open={menuOpen} title={p.builtin ? t('profile.' + p.id) : p.name}>
  <ul class="list menu">
    <li><button class="list-row" onclick={() => { menuOpen = false; copy(); }}><IconCopy size={18} />{t('style.duplicate')}</button></li>
    <li><button class="list-row" onclick={() => { menuOpen = false; exportProfile(); }}><IconDownload size={18} />{t('style.export')}</button></li>
    <li><button class="list-row" onclick={() => { menuOpen = false; fileInput?.click(); }}><IconUpload size={18} />{t('style.import')}</button></li>
    {#if editable}<li><button class="list-row danger" onclick={() => { menuOpen = false; remove(); }}><IconTrash size={18} />{t('style.delete')}</button></li>{/if}
  </ul>
</Sheet>

<ColorPicker
  bind:open={() => !!picking, (o) => { if (!o) picking = null; }}
  value={picking?.value}
  title={picking?.label}
  onpick={(c) => picking?.set(c)}
/>

<style>
  /* Phones: title, then the preview pinned to the top edge, then the controls, which scroll under it. */
  .wrap {
    min-height: 100vh;
    background: var(--surface);
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--s2);
    padding: var(--s2) var(--s4) var(--s2) var(--s2);
  }
  .head h1 {
    margin: 0;
    font-size: 1.4rem;
  }
  .preview {
    position: sticky;
    top: 0;
    z-index: 2;
    height: 38vh;
    overflow: auto;
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
  }
  .controls {
    padding: var(--s4) var(--s4) var(--s7);
  }
  /* Wider screens: the controls in a column of their own at the left, the preview fills the rest. */
  @media (min-width: 720px) {
    .wrap {
      display: grid;
      grid-template-columns: minmax(300px, 400px) 1fr;
      grid-template-rows: auto minmax(0, 1fr);
      height: 100vh;
    }
    .head {
      grid-column: 1;
      grid-row: 1;
      padding: var(--s4) var(--s5) var(--s2) var(--s3);
      border-right: 1px solid var(--border);
    }
    .controls {
      grid-column: 1;
      grid-row: 2;
      overflow-y: auto;
      padding: var(--s3) var(--s5) var(--s7);
      border-right: 1px solid var(--border);
    }
    .preview {
      grid-column: 2;
      grid-row: 1 / -1;
      position: static;
      height: auto;
      border: 0;
    }
  }
  .picker {
    flex-wrap: nowrap;
    gap: var(--s1);
  }
  .builtin {
    display: grid;
    justify-items: start;
    gap: var(--s3);
    padding-top: var(--s4);
    border-top: 1px solid var(--border);
  }
  .builtin p {
    margin: 0;
    color: var(--muted);
  }
  .use {
    margin-bottom: var(--s2);
  }
  .name {
    padding-top: var(--s4);
    border-top: 1px solid var(--border);
  }
  /* Background stays with the global button.list-row rules, so hovering shows the row. */
  .menu .list-row {
    font-weight: 600;
  }
  .menu .danger {
    color: var(--danger);
  }
  details {
    border-top: 1px solid var(--border);
  }
  details[open] {
    padding-bottom: var(--s4);
  }
  summary {
    padding: var(--s1) 0;
  }
  details > .field {
    margin-top: var(--s1);
  }
  /* Two columns for short controls; sliders take the full width. */
  .el-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--s4) var(--s4);
  }
  .el-grid .field {
    margin: 0;
  }
  .el-grid .full {
    grid-column: 1 / -1;
  }
  details > .switch {
    margin-top: var(--s2);
  }
  details > .switch:first-of-type {
    padding-top: 0;
  }
  .range {
    grid-column: 1 / -1;
    display: grid;
    gap: var(--s1);
  }
  .range-head,
  .color-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s2);
    font-size: 0.88rem;
    font-weight: 700;
  }
  .val {
    color: var(--muted);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  .color {
    display: grid;
    gap: 6px;
    min-width: 0;
  }
  .own {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 400;
    color: var(--muted);
    cursor: pointer;
  }
  .own input {
    width: 16px;
    height: 16px;
    margin: 0;
    accent-color: var(--accent);
  }
  .color-btn {
    display: flex;
    align-items: center;
    gap: var(--s2);
    width: 100%;
    height: var(--tap);
    border: 1px solid var(--field-border);
    border-radius: var(--r);
    background: var(--surface);
    color: var(--text);
    padding: 5px;
    font: inherit;
    font-size: 0.88rem;
    cursor: pointer;
  }
  .color-btn:hover:not(:disabled) {
    background: var(--surface-2);
  }
  .color-btn:disabled {
    opacity: 0.45;
    cursor: default;
  }
  /* The colour itself, inset evenly on all sides. Not ".chip": that global class (the filter buttons)
     would add its minimum height and border. The corner follows the button's (radius minus inset), and
     an edge in the border colour keeps a colour visible that is close to the surface. */
  .sample {
    flex: none;
    align-self: stretch;
    width: 40px;
    border-radius: calc(var(--r) - 6px);
    box-shadow: inset 0 0 0 1px var(--border-strong);
  }
  .code {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    text-transform: uppercase;
  }
  input[type='range'] {
    width: 100%;
    margin: 0;
    min-height: 32px;
    accent-color: var(--accent);
  }
  .checks {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s5);
    margin-top: var(--s2);
  }
  .sec-row + .sec-row {
    margin-top: var(--s4);
    padding-top: var(--s4);
    border-top: 1px dashed var(--border);
  }
  .sec-row h3 {
    margin-bottom: var(--s3);
  }
</style>
