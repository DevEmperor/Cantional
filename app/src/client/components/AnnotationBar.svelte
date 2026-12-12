<script lang="ts">
  import { ANNOTATION_COLORS } from '@cantional/sync';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconCheck, IconEraser, IconGroup, IconHighlighter, IconLock, IconPen, IconRedo, IconSelect, IconText, IconTrash, IconUndo, IconUngroup } from '../lib/icons.ts';
  import { ANNOTATION_HEX, PEN_WIDTHS, annotationColor, type AnnotationEditor, type Tool } from '../lib/annotations.svelte.ts';
  import { HEX_COLOR } from '../lib/color.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import ColorPicker from './ColorPicker.svelte';

  let { editor, teamName, ondone }: { editor: AnnotationEditor; teamName?: string; ondone: () => void } = $props();

  let pickOpen = $state(false);
  const own = $derived(HEX_COLOR.test(editor.color));

  const tools: Array<{ id: Tool; label: string }> = [
    { id: 'select', label: 'ann.select' },
    { id: 'pen', label: 'ann.pen' },
    { id: 'marker', label: 'ann.marker' },
    { id: 'text', label: 'ann.text' },
    { id: 'eraser', label: 'ann.eraser' },
  ];
  const widthIndex = $derived(Math.max(0, PEN_WIDTHS.indexOf(editor.penWidth as (typeof PEN_WIDTHS)[number])));

  function clear() {
    if (editor.clear()) toast(t('ann.cleared'), 'info', { action: { label: t('common.undo'), run: () => editor.undo() } });
  }

  const groupLabel = $derived(editor.canMerge ? 'ann.merge' : 'ann.split');
  const grouping = () => (editor.canMerge ? editor.merge() : editor.split());
</script>

<div class="annbar" role="toolbar" aria-label={t('ann.title')}>
  <div class="group">
    {#each tools as tl (tl.id)}
      <button class="tb" aria-pressed={editor.tool === tl.id} onclick={() => editor.setTool(tl.id)} aria-label={t(tl.label)} title={t(tl.label)}>
        {#if tl.id === 'select'}<IconSelect size={20} />{:else if tl.id === 'pen'}<IconPen size={20} />{:else if tl.id === 'marker'}<IconHighlighter size={20} />{:else if tl.id === 'text'}<IconText size={20} />{:else}<IconEraser size={20} />{/if}
      </button>
    {/each}
  </div>

  <div class="group">
    <button class="tb" onclick={() => editor.undo()} disabled={!editor.canUndo} aria-label={t('ann.undo')} title={t('ann.undo')}><IconUndo size={20} /></button>
    <button class="tb" onclick={() => editor.redo()} disabled={!editor.canRedo} aria-label={t('ann.redo')} title={t('ann.redo')}><IconRedo size={20} /></button>
    <!-- Several notes chosen: join them into one; one note of several strokes: split it. (On phones in the
         second row, where the line width stands with the pen.) -->
    {#if editor.canMerge || editor.canSplit}
      <button class="tb hide-sm" onclick={grouping} aria-label={t(groupLabel)} title={t(groupLabel)}>
        {#if editor.canMerge}<IconGroup size={20} />{:else}<IconUngroup size={20} />{/if}
      </button>
    {/if}
    {#if editor.selected.length}
      <button class="tb danger" onclick={() => editor.deleteSelected()} aria-label={t('ann.deleteSelected')} title={t('ann.deleteSelected')}><IconTrash size={20} /></button>
    {:else}
      <button class="tb" onclick={clear} aria-label={t('ann.clear')} title={t('ann.clear')}><IconTrash size={20} /></button>
    {/if}
  </div>

  <button class="btn small primary done" onclick={ondone} aria-label={t('notes.done')}><IconCheck size={18} /><span class="hide-sm">{t('notes.done')}</span></button>

  <span class="break" aria-hidden="true"></span>

  <!-- The second row keeps its place for every tool: nothing jumps when switching. -->
  <div class="group colors" class:off={editor.tool === 'eraser'} role="radiogroup" aria-label={t('ann.color')}>
    {#each ANNOTATION_COLORS as c}
      <button
        class="sw"
        class:ink={c === 'ink'}
        role="radio"
        aria-checked={editor.color === c}
        disabled={editor.tool === 'eraser'}
        style:--c={ANNOTATION_HEX[c]}
        onclick={() => editor.recolor(c)}
        aria-label={t('ann.c.' + c)}
      ></button>
    {/each}
    <!-- Own colour: a rainbow until one is chosen, then that colour; a tap opens the colour window. -->
    <button
      class="sw own"
      class:set={own}
      role="radio"
      aria-checked={own}
      disabled={editor.tool === 'eraser'}
      style:--c={own ? editor.color : undefined}
      onclick={() => (pickOpen = true)}
      aria-label={t('color.custom')}
      title={t('color.custom')}
    ></button>
  </div>

  <!-- One button cycles through thin, medium and thick (pen only). On phones the same place joins or
       splits the chosen notes. -->
  {#if editor.canMerge || editor.canSplit}
    <button class="tb width show-sm" onclick={grouping} aria-label={t(groupLabel)} title={t(groupLabel)}>
      {#if editor.canMerge}<IconGroup size={20} />{:else}<IconUngroup size={20} />{/if}
    </button>
  {/if}
  <button
    class="tb width"
    class:hidden={editor.tool !== 'pen'}
    class:hide-sm={editor.canMerge || editor.canSplit}
    onclick={() => (editor.penWidth = PEN_WIDTHS[(widthIndex + 1) % PEN_WIDTHS.length])}
    aria-label={`${t('ann.width')}: ${t('ann.w' + widthIndex)}`}
    title={`${t('ann.width')}: ${t('ann.w' + widthIndex)}`}
  >
    <span class="dot" style:width="{5 + widthIndex * 4}px" style:height="{5 + widthIndex * 4}px"></span>
  </button>

  {#if teamName}
    <div class="segmented layer" role="group" aria-label={t('ann.visibleFor')}>
      <button aria-pressed={editor.layer === 'me'} title={t('ann.meHint')} onclick={() => ((editor.layer = 'me'), (editor.selected = []))}>{t('ann.me')}</button>
      <button aria-pressed={editor.layer === 'team'} title={t('ann.teamHint', { team: teamName })} onclick={() => ((editor.layer = 'team'), (editor.selected = []))}>
        <span class="hide-sm">{t('ann.team', { team: teamName })}</span><span class="show-sm">{t('ann.teamShort')}</span>
      </button>
    </div>
  {:else}
    <span class="layer only-me" title={t('ann.meHint')}><IconLock size={15} />{t('ann.onlyYou')}</span>
  {/if}
</div>

<!-- Outside the bar: a window of its own, which in the bar would take a gap of the second row. -->
<ColorPicker
  bind:open={pickOpen}
  value={editor.color === 'ink' ? '#1d1a1f' : annotationColor(editor.color)}
  onpick={(hex) => editor.recolor(hex as `#${string}`)}
/>

<style>
  .annbar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s2) var(--s3);
    padding: var(--s2) var(--s3);
    background: var(--surface);
    border-bottom: 1px solid var(--border);
  }
  /* Two rows: tools and actions, then colours and layer. */
  .break {
    flex-basis: 100%;
    height: 0;
  }
  .group {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .layer {
    margin-left: auto;
  }
  .layer button {
    min-height: calc(36px * var(--ui));
  }
  .only-me {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--muted);
    font-size: 0.9em;
    white-space: nowrap;
  }
  .hidden {
    visibility: hidden;
  }
  .tb {
    display: inline-grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border: 0;
    border-radius: var(--r);
    background: transparent;
    color: var(--text);
    cursor: pointer;
  }
  .tb:hover {
    background: var(--surface-2);
  }
  .tb[aria-pressed='true'] {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .tb:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .tb.danger {
    color: var(--danger);
  }
  .dot {
    display: block;
    border-radius: 50%;
    background: currentColor;
  }
  .colors {
    gap: 5px;
  }
  .colors.off {
    opacity: 0.3;
  }
  .sw:disabled {
    cursor: default;
  }
  .sw {
    position: relative;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 2px solid var(--surface);
    box-shadow: 0 0 0 1px var(--border-strong);
    background: var(--c);
    cursor: pointer;
    padding: 0;
  }
  /* The dot stays small so eight fit a phone's row; what the finger hits is as tall as a button. */
  .sw::after {
    content: '';
    position: absolute;
    inset: -10px -3px;
  }
  .sw.ink {
    background: var(--text);
  }
  .sw.own:not(.set) {
    background: conic-gradient(#e53935, #f6c000, #2e9e4f, #1e9fd9, #1e6fd9, #8e44ad, #e53935);
  }
  .sw[aria-checked='true'] {
    box-shadow: 0 0 0 2px var(--text);
  }
  .done {
    margin-left: auto;
  }
  /* Phones down to 360 px: two rows of at most 352 px. */
  @media (max-width: 520px) {
    .annbar {
      gap: var(--s2) 6px;
      padding: 6px;
    }
    .tb {
      width: 34px;
      height: 40px;
    }
    .done {
      padding: 0 var(--s2);
    }
    .colors {
      gap: 4px;
    }
    .sw {
      width: 22px;
      height: 22px;
    }
    .sw::after {
      inset: -9px -2px;
    }
    .layer button {
      padding: 0 var(--s2);
    }
  }
  /* The narrowest phones: eight colours, line width and layer still share the second row. */
  @media (max-width: 400px) {
    .colors {
      gap: 2px;
    }
    .sw::after {
      inset: -9px -1px;
    }
    .tb.width {
      width: 28px;
    }
    .layer button {
      padding: 0 5px;
    }
  }
</style>
