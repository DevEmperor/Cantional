<script lang="ts">
  // What a song's row says, in the song list and where a song is chosen for a set: title, author (or
  // first line), key. The row itself (a link or a button, `.list-row`) belongs to the list.
  import type { SongData } from '@cantional/sync';
  import { t } from '../lib/i18n.svelte.ts';
  import type { LocalEntity } from '../lib/store.svelte.ts';

  /**
   * `libs`: the libraries the song is in, for lists that show every library at once. Beside the title, or
   * (on phones, and always in a `narrow` list such as a window) under it in place of the author, where
   * several names have room; a narrow list wraps them rather than cut one off.
   */
  let { song, libs, narrow = false }: { song: LocalEntity<SongData>; libs?: string; narrow?: boolean } = $props();

  const who = $derived(song.meta?.artist || song.meta?.firstLine || '');
</script>

<span class="grow">
  <span class="title song-title">{song.meta?.title || t('song.untitled')}</span>
  <span class="sub" class:wrap={libs && narrow}
    >{#if song.meta?.version}<span class="song-version lead">{song.meta.version}</span>{/if}{#if !(libs && narrow)}<span class="who" class:swap={!!libs}>{who}</span>{/if}{#if libs}<span class="lib-under" class:narrow>{libs}</span>{/if}</span
  >
</span>
{#if libs && !narrow}<span class="lib">{libs}</span>{/if}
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
  /* Keeps its width: a long author gives way, not the name of the team. */
  .lib {
    flex: none;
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
  .lib-under.narrow {
    display: inline;
  }
  .sub.wrap {
    white-space: normal;
  }
  /* A box of its own, so the line may break between the version's name and the libraries. */
  .sub.wrap .song-version {
    display: inline-block;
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
