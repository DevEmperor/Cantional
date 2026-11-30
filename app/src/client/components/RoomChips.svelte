<script lang="ts">
  import { t } from '../lib/i18n.svelte.ts';
  import { roomLabel } from '../lib/rooms.ts';
  import { ALL_ROOMS, store } from '../lib/store.svelte.ts';

  let { value = $bindable(), writableFor, all = false }: { value: string; writableFor?: 'song' | 'set'; all?: boolean } = $props();

  const rooms = $derived(store.rooms.filter((r) => !writableFor || store.canWrite(r.id, writableFor)));
</script>

{#if rooms.length > 1}
  <div class="chips" role="group" aria-label={t('library.choose')}>
    {#if all}<button type="button" class="chip" aria-pressed={value === ALL_ROOMS} onclick={() => (value = ALL_ROOMS)}>{t('library.all')}</button>{/if}
    {#each rooms as r (r.id)}
      <button type="button" class="chip" aria-pressed={value === r.id} onclick={() => (value = r.id)}>{roomLabel(r.id)}</button>
    {/each}
  </div>
{/if}
