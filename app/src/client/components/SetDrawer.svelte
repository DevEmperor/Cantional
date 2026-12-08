<script lang="ts">
  // The whole set at the left edge while playing: every song (with its key), headings and notes. A tap on a
  // song goes there. By default the panel lies over the song and closes again with ✕, Escape or a tap
  // beside it. Pinned (wide screens only), it stands as a column beside the song, which moves over and
  // becomes narrower; the pin unpins it again.
  import type { SetData } from '@cantional/sync';
  import { formatDate, t } from '../lib/i18n.svelte.ts';
  import { IconClose, IconPin, IconPinOff, IconTextPage } from '../lib/icons.ts';
  import { navigate } from '../lib/router.svelte.ts';
  import { playItems } from '../lib/setplay.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { store } from '../lib/store.svelte.ts';

  let {
    open = $bindable(false),
    pinned = false,
    canPin = false,
    set,
    setRoom,
    setId,
    index,
  }: { open?: boolean; pinned?: boolean; canPin?: boolean; set: SetData; setRoom: string; setId: string; index: number } = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  let aside: HTMLElement | undefined = $state();

  $effect(() => {
    if (!dialog) return;
    if (open && !pinned && !dialog.open) {
      dialog.showModal();
      // The current song in view, also in a long set.
      dialog.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: 'center' });
    } else if ((!open || pinned) && dialog.open) dialog.close();
  });

  // Pinned, the list follows the song being played.
  $effect(() => {
    index;
    aside?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  });

  // Pinning closes the overlay dialog; its "close" event must not close the list itself.
  let pinning = false;
  function togglePin() {
    if (pinned) {
      // Unpinned, the song gets the whole width back.
      settings.setListPinned = false;
      open = false;
      return;
    }
    pinning = true;
    setTimeout(() => (pinning = false), 400);
    settings.setListPinned = true;
    open = true;
  }

  // Every entry with its place in play order (-1: not played). Songs are numbered, text pages are not.
  const rows = $derived.by(() => {
    store.version;
    const order = playItems(set).map((x) => x.id);
    let num = 0;
    return set.items.map((it) => {
      const n = order.indexOf(it.id);
      if (it.type === 'text') return { it, n, num: 0, title: it.title || t('text.untitled'), version: undefined, key: '' };
      if (it.type !== 'song' || !it.songId) return { it, n: -1, num: 0, title: it.title ?? '', version: undefined, key: '' };
      const song = store.findSong(it.songId, it.roomId);
      return { it, n, num: ++num, title: song?.meta?.title || t('sets.missingSong'), version: song?.meta?.version, key: it.key ?? song?.meta?.key ?? '' };
    });
  });

  function go(n: number) {
    if (!pinned) open = false;
    if (n !== index) navigate(`/set/${setRoom}/${setId}/play/${n}`, { replace: true });
  }
</script>

{#if pinned}
  {#if open}
    <aside class="drawer pinned" bind:this={aside} aria-label={t('sets.list')}>
      {@render panel()}
    </aside>
  {/if}
{:else}
  <dialog
    bind:this={dialog}
    class="drawer"
    aria-label={t('sets.list')}
    onclose={() => {
      if (!pinning) open = false;
    }}
    onclick={(e) => {
      if (e.target === dialog) open = false;
    }}
  >
    {@render panel()}
  </dialog>
{/if}

{#snippet panel()}
  <!-- Not "panel": that is the app's card surface (border all round, rounded corners, padding). -->
  <div class="set-panel">
    <div class="head">
      <div class="grow">
        <strong class="set-title">{set.title}</strong>
        <!-- The short weekday, so date and time stay on one line of this narrow column. -->
        {#if set.date}<span class="muted small">{formatDate(set.date, { weekday: 'short', day: 'numeric', month: 'long' })}{set.time ? `, ${set.time}` : ''}</span>{/if}
      </div>
      {#if canPin || pinned}
        <button class="icon-btn" class:on={pinned} onclick={togglePin} aria-pressed={pinned} aria-label={pinned ? t('sets.unpin') : t('sets.pin')} title={pinned ? t('sets.unpin') : t('sets.pin')}>
          {#if pinned}<IconPinOff size={19} />{:else}<IconPin size={19} />{/if}
        </button>
      {/if}
      {#if !pinned}
        <button class="icon-btn" onclick={() => (open = false)} aria-label={t('common.close')}><IconClose size={20} /></button>
      {/if}
    </div>
    <ol class="items">
      {#each rows as r (r.it.id)}
        {#if r.n >= 0}
          <li>
            <button class="song" class:text={r.it.type === 'text'} aria-current={r.n === index} onclick={() => go(r.n)}>
              {#if r.it.type === 'text'}<span class="n" aria-hidden="true"><IconTextPage size={16} /></span>{:else}<span class="n">{r.num}</span>{/if}
              <span class="title grow">{r.title}{#if r.version}<span class="song-version">{r.version}</span>{/if}</span>
              {#if r.key}<span class="key">{r.key}</span>{/if}
            </button>
          </li>
        {:else if r.it.type === 'text'}
          <li class="note">{r.title}</li>
        {:else if r.it.type === 'heading'}
          <li class="heading">{r.title}</li>
        {:else if r.title}
          <li class="note">{r.title}</li>
        {/if}
      {/each}
    </ol>
    <a class="overview" href={`/set/${setRoom}/${setId}`} onclick={() => (open = false)}>{t('sets.overview')}</a>
  </div>
{/snippet}

<style>
  .drawer {
    position: fixed;
    inset: 0 auto 0 0;
    width: min(340px, 86vw);
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text);
    overflow: visible;
  }
  .drawer::backdrop {
    background: rgba(0, 0, 0, 0.32);
  }
  /* Pinned: a column of its own; the song view leaves this width free (--set-list-w). */
  .drawer.pinned {
    z-index: 15;
    width: var(--set-list-w);
  }
  .pinned .set-panel {
    box-shadow: none;
    animation: none;
  }
  .icon-btn.on {
    color: var(--accent);
  }
  .set-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--surface);
    border-right: 1px solid var(--border);
    box-shadow: 0 0 32px rgba(0, 0, 0, 0.18);
    padding-left: env(safe-area-inset-left);
  }
  .drawer[open] .set-panel {
    animation: slide-in 0.18s ease-out;
  }
  @keyframes slide-in {
    from {
      transform: translateX(-100%);
    }
  }
  :global(.reduce-motion) .drawer[open] .set-panel {
    animation: none;
  }
  .head {
    display: flex;
    align-items: flex-start;
    gap: var(--s3);
    padding: calc(var(--s4) + env(safe-area-inset-top)) var(--s4) var(--s3) var(--s5);
    border-bottom: 1px solid var(--border);
  }
  .head .grow {
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .set-title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.15rem;
    line-height: 1.25;
  }
  .items {
    flex: 1;
    overflow-y: auto;
    list-style: none;
    margin: 0;
    padding: var(--s2) var(--s2) var(--s4);
  }
  .song {
    display: flex;
    align-items: center;
    gap: var(--s3);
    width: 100%;
    min-height: 48px;
    padding: var(--s2) var(--s3);
    border: 0;
    border-radius: var(--r);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .song:hover {
    background: var(--surface-2);
  }
  .song[aria-current='true'] {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 700;
  }
  .n {
    flex: none;
    width: 1.6em;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .song[aria-current='true'] .n {
    color: inherit;
  }
  /* A text page: its mark where a song has its number, its title in italics like the spoken word. */
  .song.text .n {
    display: flex;
    justify-content: flex-end;
  }
  .song.text .title {
    font-style: italic;
  }
  /* A long title takes a second line instead of being cut off after a few words. */
  .title {
    min-width: 0;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    line-height: 1.3;
  }
  .key {
    flex: none;
    min-width: 2em;
    padding: 2px 6px;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    font-size: 0.8rem;
    font-weight: 700;
    text-align: center;
  }
  .heading {
    padding: var(--s4) var(--s3) var(--s1);
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--muted);
  }
  .note {
    padding: var(--s1) var(--s3) var(--s1) calc(var(--s3) + 1.6em + var(--s3));
    font-size: 0.88rem;
    font-style: italic;
    color: var(--muted);
  }
  .overview {
    padding: var(--s3) var(--s5) calc(var(--s4) + env(safe-area-inset-bottom));
    border-top: 1px solid var(--border);
    font-weight: 600;
  }
</style>
