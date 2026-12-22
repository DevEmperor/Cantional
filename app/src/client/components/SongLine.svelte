<script lang="ts">
  // What a song's row says, in the song list and where a song is chosen for a set: title, author (or
  // first line), key. The row itself (a link or a button, `.list-row`) belongs to the list.
  import type { SongData } from '@cantional/sync';
  import { t } from '../lib/i18n.svelte.ts';
  import type { LocalEntity } from '../lib/store.svelte.ts';

  /** `libs`: the libraries the song is in, for lists that show every library at once. */
  let { song, libs }: { song: LocalEntity<SongData>; libs?: string } = $props();

  const who = $derived(song.meta?.artist || song.meta?.firstLine || '');
</script>

<span class="grow">
  <span class="title song-title">{song.meta?.title || t('song.untitled')}</span>
  <!-- With every library on a phone, the library stands here instead of beside the title, which it would squeeze. -->
  <span class="sub">{#if song.meta?.version}<span class="song-version lead">{song.meta.version}</span>{/if}<span class="who" class:swap={!!libs}>{who}</span>{#if libs}<span class="lib-under">{libs}</span>{/if}</span>
</span>
{#if libs}<span class="lib">{libs}</span>{/if}
{#if song.pending}<span class="dot" title={t('sync.pendingOne')}></span>{/if}
{#if song.meta?.key}<span class="key">{song.meta.key}</span>{/if}

<style>
  .song-title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--warn);
    flex: none;
  }
  .lib {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 40%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .lib-under {
    display: none;
  }
  @media (max-width: 600px) {
    .lib,
    .who.swap {
      display: none;
    }
    .lib-under {
      display: inline;
    }
  }
</style>
