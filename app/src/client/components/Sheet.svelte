<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconClose } from '../lib/icons.ts';

  let {
    open = $bindable(false),
    title,
    children,
    footer,
    wide = false,
    onclose,
  }: {
    open?: boolean;
    title: string;
    children: Snippet;
    footer?: Snippet;
    wide?: boolean;
    onclose?: () => void;
  } = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  const titleId = 'sheet-' + Math.random().toString(36).slice(2);

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });

  function closed() {
    open = false;
    onclose?.();
  }

  // Light dismiss (tap outside). Safari has no `closedby`, so test the pointer position.
  let downOutside = false;
  function outside(e: PointerEvent): boolean {
    if (!dialog) return false;
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }
</script>

<dialog
  bind:this={dialog}
  class="sheet"
  class:wide
  aria-labelledby={titleId}
  closedby="any"
  onclose={closed}
  onpointerdown={(e) => (downOutside = outside(e))}
  onpointerup={(e) => {
    if (downOutside && outside(e)) dialog?.close();
    downOutside = false;
  }}
>
  {#if open}
    <div class="head">
      <h1 id={titleId}>{title}</h1>
      <button type="button" class="icon-btn" onclick={() => dialog?.close()} aria-label={t('common.close')}>
        <IconClose size={20} />
      </button>
    </div>
    <div class="body">{@render children()}</div>
    {#if footer}<div class="foot">{@render footer()}</div>{/if}
  {/if}
</dialog>

<style>
  dialog.wide {
    width: min(820px, calc(100vw - 24px));
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--s2);
    padding: var(--s3) var(--s3) var(--s2) var(--s5);
  }
  h1 {
    flex: 1;
    font-size: 1.3rem;
    margin: 0;
  }
  .body {
    padding: var(--s2) var(--s5) var(--s5);
    overflow: auto;
    -webkit-overflow-scrolling: touch;
  }
  .foot {
    display: flex;
    justify-content: flex-end;
    gap: var(--s2);
    flex-wrap: wrap;
    padding: var(--s3) var(--s5);
    border-top: 1px solid var(--border);
    background: var(--surface);
  }
  @media (max-width: 520px) {
    .head {
      padding-left: var(--s4);
    }
    .body {
      padding: var(--s2) var(--s4) var(--s4);
    }
    .foot {
      padding: var(--s3) var(--s4);
    }
  }
</style>
