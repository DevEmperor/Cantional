<script lang="ts">
  // The whole set as files: the lyrics for whoever makes the slides, or the songs for other apps.
  import type { SetData } from '@cantional/sync';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconDownload } from '../lib/icons.ts';
  import { exportSetLyrics, exportSetSongs } from '../lib/setfiles.ts';

  let { set, ondone }: { set: SetData; ondone?: () => void } = $props();

  const choices = [
    { key: 'lyrics', run: () => exportSetLyrics(set) },
    { key: 'canti', run: () => exportSetSongs(set, 'canti') },
    { key: 'chordpro', run: () => exportSetSongs(set, 'chordpro') },
  ] as const;
</script>

<ul class="list menu">
  {#each choices as c (c.key)}
    <li>
      <button class="list-row export" onclick={() => { ondone?.(); void c.run(); }}>
        <IconDownload size={18} />
        <span class="grow"><span class="title">{t(`export.set.${c.key}`)}</span><span class="sub">{t(`export.set.${c.key}Hint`)}</span></span>
      </button>
    </li>
  {/each}
</ul>

<style>
  /* The format and, under it, what it is for, in full (list rows otherwise cut their lines). */
  .list-row {
    width: 100%;
    border: 0;
    cursor: pointer;
    text-align: left;
    font-weight: 600;
  }
  .export {
    align-items: flex-start;
    padding-block: var(--s3);
  }
  .export :global(svg) {
    flex: none;
    margin-top: 0.15em;
  }
  .export .grow {
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .export .sub {
    font-weight: 400;
    white-space: normal;
  }
</style>
