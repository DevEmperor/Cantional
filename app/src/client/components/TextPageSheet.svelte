<script lang="ts">
  // A text page of a set, written and read in a window: its title, the text with a formatting bar, who
  // speaks, how long and the music under it. Planners write; everyone else reads it here as it will look.
  // What is typed is saved shortly after the typing stops and when the window closes, so the others see it
  // without anyone pressing "save", and nothing is lost if the tab closes.
  import { tick } from 'svelte';
  import { BASE_CSS, profileCss } from '@cantional/render';
  import type { SetItem } from '@cantional/sync';
  import Sheet from './Sheet.svelte';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconBold, IconDirection, IconHeading, IconItalic, IconList, IconListOrdered, IconPlay, IconQuote, IconTrash } from '../lib/icons.ts';
  import { currentProfile } from '../lib/profiles.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { IS_MAC, withMod } from '../lib/shortcuts.svelte.ts';
  import { TEXT_PAGE_CSS, textPageHtml } from '../lib/textpage.ts';

  let {
    open = $bindable(false),
    item,
    canEdit,
    playHref,
    onsave,
    onremove,
    onclose,
  }: {
    open?: boolean;
    /** The page as stored when the window opened. */
    item: SetItem | null;
    canEdit: boolean;
    /** Where the page is played in the set, if this device plays text pages. */
    playHref?: string;
    onsave: (patch: Partial<SetItem>) => void;
    onremove: () => void;
    onclose?: () => void;
  } = $props();

  type Draft = { title: string; body: string; who: string; minutes: string; music: string };
  let draft = $state<Draft>({ title: '', body: '', who: '', minutes: '', music: '' });
  let loadedId = '';
  let saved = '';
  let preview = $state(false);
  let titleInput: HTMLInputElement | undefined = $state();
  let area: HTMLTextAreaElement | undefined = $state();

  // A new page (or another one) fills the fields; a page without a title opens with the cursor in it.
  $effect(() => {
    if (!open || !item || item.id === loadedId) return;
    loadedId = item.id;
    draft = { title: item.title ?? '', body: item.body ?? '', who: item.who ?? '', minutes: item.minutes ? String(item.minutes) : '', music: item.music ?? '' };
    saved = JSON.stringify(draft);
    preview = !canEdit;
    if (canEdit && !item.title) void tick().then(() => titleInput?.focus());
  });

  const patchOf = (d: Draft): Partial<SetItem> => {
    const n = Math.round(Number(d.minutes));
    return { title: d.title.trim() || undefined, body: d.body.trimEnd() || undefined, who: d.who.trim() || undefined, minutes: n > 0 ? Math.min(n, 240) : undefined, music: d.music.trim() || undefined };
  };

  function save() {
    if (!canEdit) return;
    const now = JSON.stringify(draft);
    if (now === saved) return;
    saved = now;
    onsave(patchOf(draft));
  }

  // Saved a moment after the typing stops.
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    JSON.stringify(draft);
    if (!canEdit || !loadedId) return;
    clearTimeout(timer);
    timer = setTimeout(save, 1200);
    return () => clearTimeout(timer);
  });

  function closed() {
    clearTimeout(timer);
    save();
    loadedId = '';
    onclose?.();
  }

  // ---------- Formatting bar ----------
  // Through the browser's own typing ("insertText"), so Ctrl+Z still undoes it; plain assignment where
  // that is missing.
  function replace(start: number, end: number, text: string, select: [number, number]) {
    if (!area) return;
    area.focus();
    area.setSelectionRange(start, end);
    if (!document.execCommand?.('insertText', false, text)) {
      draft.body = draft.body.slice(0, start) + text + draft.body.slice(end);
    }
    void tick().then(() => area?.setSelectionRange(start + select[0], start + select[1]));
  }

  /** Around the selection (or a placeholder word): bold, italics, a direction. */
  function wrap(before: string, after: string, placeholder: string) {
    if (!area) return;
    const { selectionStart: s, selectionEnd: e } = area;
    const inner = draft.body.slice(s, e) || placeholder;
    replace(s, e, before + inner + after, [before.length, before.length + inner.length]);
  }

  /** At the start of every selected line: a heading, list or quote mark; again to take it away. */
  function prefix(kind: 'heading' | 'list' | 'numbered' | 'quote') {
    if (!area) return;
    const v = draft.body;
    const { selectionStart: s0, selectionEnd: e0 } = area;
    // From the start of the first selected line to the end of the last one; a selection that ends right
    // after a line break does not take in the next line.
    const s = s0 === 0 ? 0 : v.lastIndexOf('\n', s0 - 1) + 1;
    const endAt = e0 > s0 && v[e0 - 1] === '\n' ? e0 - 1 : e0;
    const nl = v.indexOf('\n', endAt);
    const e = nl < 0 ? v.length : nl;
    const lines = v.slice(s, e).split('\n');
    const marks: Record<typeof kind, RegExp> = { heading: /^#{1,3} /, list: /^[-•] /, numbered: /^\d{1,3}[.)] /, quote: /^> ?/ };
    const has = lines.every((l) => marks[kind].test(l));
    const out = lines.map((l, i) => {
      const bare = l.replace(/^(#{1,3} |[-•] |\d{1,3}[.)] |> ?)/, '');
      if (has) return bare;
      return (kind === 'heading' ? '## ' : kind === 'list' ? '- ' : kind === 'numbered' ? `${i + 1}. ` : '> ') + bare;
    });
    const text = out.join('\n');
    replace(s, e, text, [text.length, text.length]);
  }

  function onAreaKey(e: KeyboardEvent) {
    if (!withMod(e) || e.shiftKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'b') wrap('**', '**', t('text.bold'));
    else if (k === 'i') wrap('*', '*', t('text.italic'));
    else return;
    e.preventDefault();
  }

  const TOOLS = [
    { label: 'text.bold', icon: IconBold, keys: 'B', run: () => wrap('**', '**', t('text.bold')) },
    { label: 'text.italic', icon: IconItalic, keys: 'I', run: () => wrap('*', '*', t('text.italic')) },
    { label: 'text.heading', icon: IconHeading, run: () => prefix('heading') },
    { label: 'text.list', icon: IconList, run: () => prefix('list') },
    { label: 'text.numbered', icon: IconListOrdered, run: () => prefix('numbered') },
    { label: 'text.quote', icon: IconQuote, run: () => prefix('quote') },
    { label: 'text.direction', icon: IconDirection, run: () => wrap('((', '))', t('text.directionExample')) },
  ];

  // The preview in the style chosen for songs on this device.
  const previewCss = $derived.by(() => {
    settings.profileId;
    settings.theme;
    return BASE_CSS + profileCss(currentProfile(), '.tp-preview') + TEXT_PAGE_CSS;
  });
  const previewItem = $derived<SetItem>({ id: item?.id ?? '', type: 'text', ...patchOf(draft) });
</script>

<Sheet bind:open title={canEdit ? t('text.editTitle') : draft.title || t('text.untitled')} wide onclose={closed}>
  {#if canEdit}
    <label class="field"><span>{t('text.title')}</span><input class="input" bind:this={titleInput} bind:value={draft.title} placeholder={t('text.titlePlaceholder')} maxlength="120" /></label>

    <div class="field">
      <div class="text-head">
        <span class="label" id="tp-text-label">{t('text.text')}</span>
        <div class="segmented">
          <button type="button" aria-pressed={!preview} onclick={() => (preview = false)}>{t('text.write')}</button>
          <button type="button" aria-pressed={preview} onclick={() => (preview = true)}>{t('text.preview')}</button>
        </div>
      </div>
      {#if !preview}
        <div class="tools" role="toolbar" aria-label={t('text.formatting')}>
          {#each TOOLS as tool}
            {@const Icon = tool.icon}
            <button type="button" class="icon-btn" onclick={tool.run} aria-label={t(tool.label)} title={tool.keys ? `${t(tool.label)} (${IS_MAC ? '⌘' : t('key.ctrl') + '+'}${tool.keys})` : t(tool.label)}><Icon size={19} /></button>
          {/each}
        </div>
        <textarea class="input area" bind:this={area} bind:value={draft.body} onkeydown={onAreaKey} rows="12" aria-labelledby="tp-text-label" placeholder={t('text.placeholder')}></textarea>
        <span class="hint">{t('text.hint')}</span>
      {/if}
    </div>
  {/if}

  {#if preview}
    {@html `<style>${previewCss}</style>`}
    <div class="ct tp-preview" style:--ct-size="17px">{@html textPageHtml(previewItem)}</div>
  {/if}

  {#if canEdit}
    <div class="details">
      <label class="field"><span>{t('text.who')}</span><input class="input" bind:value={draft.who} placeholder={t('text.whoPlaceholder')} maxlength="80" /></label>
      <label class="field minutes"><span>{t('text.duration')}</span><input class="input" type="number" inputmode="numeric" min="1" max="240" bind:value={draft.minutes} /></label>
      <label class="field music"><span>{t('text.music')}</span><input class="input" bind:value={draft.music} placeholder={t('text.musicPlaceholder')} maxlength="160" /></label>
    </div>
    <button class="btn small danger" onclick={onremove}><IconTrash size={16} />{t('text.remove')}</button>
  {/if}

  {#snippet footer()}
    {#if playHref}<a class="btn" href={playHref} onclick={() => (open = false)}><IconPlay size={18} />{t('sets.play')}</a>{/if}
    <button class="btn primary" onclick={() => (open = false)}>{canEdit ? t('common.done') : t('common.close')}</button>
  {/snippet}
</Sheet>

<style>
  .text-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s2);
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--border);
    border-bottom: 0;
    border-radius: var(--r) var(--r) 0 0;
    background: var(--surface-2);
    margin-bottom: -6px;
  }
  .area {
    min-height: 14rem;
    resize: vertical;
    line-height: 1.5;
    border-top-left-radius: 0;
    border-top-right-radius: 0;
  }
  .tp-preview {
    border: 1px solid var(--border);
    border-radius: var(--r);
    margin-bottom: var(--s4);
    min-height: 10rem;
  }
  .details {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 7.5rem;
    gap: 0 var(--s4);
  }
  .music {
    grid-column: 1 / -1;
  }
</style>
