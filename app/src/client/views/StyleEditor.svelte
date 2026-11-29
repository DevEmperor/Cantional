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
  import { t } from '../lib/i18n.svelte.ts';
  import { IconBack, IconCopy, IconDownload, IconTrash, IconUpload } from '../lib/icons.ts';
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
    store.remove(store.prefRoom, 'profile', p.id);
    if (settings.profileId === p.id) settings.profileId = 'auto';
    select('light');
  }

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
    ['lyrics', 'style.el.lyrics'],
    ['chord', 'style.el.chord'],
    ['comment', 'style.el.comment'],
    ['cue', 'style.el.cue'],
    ['translation', 'style.el.translation'],
  ];
  const editable = $derived(!p.builtin);
  const hex = (c: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : fallback);
</script>

{@html `<style>${css}</style>`}

{#snippet colorField(label: string, value: string, set: (v: string) => void, fallback: string)}
  <div class="color">
    <span>{label}</span>
    <label class="check small"><input type="checkbox" checked={!!value} disabled={!editable} onchange={(e) => set((e.currentTarget as HTMLInputElement).checked ? hex(value, fallback) : '')} />{t('style.own')}</label>
    <input type="color" value={hex(value, fallback)} disabled={!editable || !value} oninput={(e) => set((e.currentTarget as HTMLInputElement).value)} aria-label={label} />
  </div>
{/snippet}

{#snippet elementEditor(el: ElementStyle)}
  <div class="el-grid">
    <label class="check"><input type="checkbox" bind:checked={el.visible} disabled={!editable} />{t('style.visible')}</label>
    <label class="field"><span>{t('style.font')}</span>
      <select class="input" bind:value={el.font} disabled={!editable}>
        {#each Object.keys(FONTS) as f}<option value={f}>{t('font.' + f)}</option>{/each}
      </select>
    </label>
    <label class="field"><span>{t('style.size')} ({Math.round(el.size * 100)} %)</span><input type="range" min="0.5" max="2.2" step="0.05" bind:value={el.size} disabled={!editable} /></label>
    <label class="field"><span>{t('style.weight')}</span>
      <select class="input" bind:value={el.weight} disabled={!editable}>
        <option value={400}>{t('style.normal')}</option><option value={600}>{t('style.semibold')}</option><option value={700}>{t('style.bold')}</option><option value={800}>{t('style.heavy')}</option>
      </select>
    </label>
    {@render colorField(t('style.color'), el.color, (v) => (el.color = v), p.page.color)}
    {@render colorField(t('style.background'), el.background, (v) => (el.background = v), '#ffee99')}
    <label class="check"><input type="checkbox" bind:checked={el.italic} disabled={!editable} />{t('style.italic')}</label>
    <label class="check"><input type="checkbox" bind:checked={el.uppercase} disabled={!editable} />{t('style.uppercase')}</label>
  </div>
{/snippet}

<div class="wrap">
  <div class="controls">
    <header class="head">
      <button class="icon-btn" onclick={() => back('/settings')} aria-label={t('common.back')}><IconBack size={22} /></button>
      <h1 class="grow">{t('style.title')}</h1>
    </header>

    <div class="row">
      <select class="input grow" value={p.id} onchange={(e) => select((e.currentTarget as HTMLSelectElement).value)} aria-label={t('display.profile')}>
        {#each profiles as x (x.id)}<option value={x.id}>{x.builtin ? t('profile.' + x.id) : x.name}</option>{/each}
      </select>
      <button class="icon-btn" onclick={copy} title={t('style.duplicate')} aria-label={t('style.duplicate')}><IconCopy size={18} /></button>
      <button class="icon-btn" onclick={exportProfile} title={t('style.export')} aria-label={t('style.export')}><IconDownload size={18} /></button>
      <button class="icon-btn" onclick={() => fileInput?.click()} title={t('style.import')} aria-label={t('style.import')}><IconUpload size={18} /></button>
      {#if editable}<button class="icon-btn" onclick={remove} title={t('common.delete')} aria-label={t('common.delete')}><IconTrash size={18} /></button>{/if}
      <input type="file" accept=".json,application/json" hidden bind:this={fileInput} onchange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) void importProfile(f); }} />
    </div>

    {#if !editable}
      <p class="notice small">{t('style.builtinHint')} <button class="btn small primary" onclick={copy}>{t('style.duplicate')}</button></p>
    {:else}
      <label class="field"><span>{t('style.name')}</span><input class="input" bind:value={p.name} maxlength="60" /></label>
    {/if}
    <label class="check"><input type="checkbox" checked={settings.profileId === p.id} onchange={(e) => (settings.profileId = (e.currentTarget as HTMLInputElement).checked ? p.id : 'auto')} />{t('style.useOnDevice')}</label>

    <details open>
      <summary>{t('style.page')}</summary>
      <div class="el-grid">
        {@render colorField(t('style.background'), p.page.background, (v) => (p.page.background = v || '#ffffff'), '#ffffff')}
        {@render colorField(t('style.color'), p.page.color, (v) => (p.page.color = v || '#1d1a1f'), '#1d1a1f')}
        <label class="field"><span>{t('style.font')}</span>
          <select class="input" bind:value={p.page.font} disabled={!editable}>{#each Object.keys(FONTS) as f}<option value={f as FontId}>{t('font.' + f)}</option>{/each}</select>
        </label>
        <label class="field"><span>{t('style.baseSize')} ({p.page.size} px)</span><input type="range" min="12" max="40" step="1" bind:value={p.page.size} disabled={!editable} /></label>
        <label class="field"><span>{t('style.lineHeight')} ({p.page.lineHeight})</span><input type="range" min="1" max="2" step="0.05" bind:value={p.page.lineHeight} disabled={!editable} /></label>
        <label class="field"><span>{t('style.columns')}</span>
          <select class="input" bind:value={p.page.columns} disabled={!editable}>
            <option value={0}>{t('style.columnsAuto')}</option><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option>
          </select>
        </label>
        {#if !p.page.columns}
          <label class="field"><span>{t('style.columnWidth')} ({p.page.columnWidth} em)</span><input type="range" min="12" max="40" step="1" bind:value={p.page.columnWidth} disabled={!editable} /></label>
        {/if}
        <label class="field"><span>{t('style.padding')} ({p.page.padding} px)</span><input type="range" min="0" max="48" step="2" bind:value={p.page.padding} disabled={!editable} /></label>
        <label class="field"><span>{t('style.sectionGap')} ({p.page.sectionGap} em)</span><input type="range" min="0" max="2.5" step="0.1" bind:value={p.page.sectionGap} disabled={!editable} /></label>
        <label class="check"><input type="checkbox" bind:checked={p.map.visible} disabled={!editable} />{t('style.map')}</label>
      </div>
    </details>

    {#each elements as [k, label]}
      <details>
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

    <details>
      <summary>{t('style.sections')}</summary>
      {#each STYLED_SECTIONS as s}
        <div class="sec-row">
          <strong>{t('type.' + s)}</strong>
          {@render colorField(t('style.background'), p.sections[s].background, (v) => (p.sections[s].background = v), '#f3f0f2')}
          {@render colorField(t('style.accent'), p.sections[s].accent, (v) => (p.sections[s].accent = v), '#d64545')}
          <label class="field"><span>{t('style.indent')} ({p.sections[s].indent} em)</span><input type="range" min="0" max="3" step="0.1" bind:value={p.sections[s].indent} disabled={!editable} /></label>
        </div>
      {/each}
    </details>
  </div>

  <div class="preview ct ct-style-prev" aria-label={t('style.preview')}>{@html preview}</div>
</div>

<style>
  .wrap {
    display: grid;
    grid-template-columns: 1fr;
    min-height: 100vh;
  }
  @media (min-width: 720px) {
    .wrap {
      grid-template-columns: minmax(300px, 400px) 1fr;
    }
    .controls {
      height: 100vh;
      overflow-y: auto;
      position: sticky;
      top: 0;
    }
    .preview {
      position: sticky;
      top: 0;
      height: 100vh;
      overflow: auto;
    }
  }
  .controls {
    padding: 1rem 1rem 6rem;
    border-right: 1px solid var(--border);
    background: var(--surface);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: -0.4rem 0 0.6rem -0.5rem;
  }
  .head h1 {
    margin: 0;
    font-size: 1.3rem;
  }
  details {
    border-top: 1px solid var(--border);
    padding: 0.6rem 0;
  }
  summary {
    cursor: pointer;
    font-weight: 700;
    padding: 0.3rem 0;
  }
  .el-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 0.8rem;
    margin-top: 0.5rem;
  }
  .el-grid .field {
    margin-bottom: 0.6rem;
  }
  .color {
    display: grid;
    gap: 0.1rem;
    margin-bottom: 0.6rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--muted);
  }
  .color .check {
    min-height: 28px;
    font-weight: 500;
  }
  .color input[type='color'] {
    width: 100%;
    height: 34px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    padding: 2px;
  }
  input[type='range'] {
    width: 100%;
    accent-color: var(--accent);
  }
  .sec-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 0.8rem;
    padding: 0.5rem 0;
    border-bottom: 1px dashed var(--border);
  }
  .sec-row strong {
    grid-column: 1 / -1;
  }
  .preview {
    min-height: 60vh;
  }
</style>
