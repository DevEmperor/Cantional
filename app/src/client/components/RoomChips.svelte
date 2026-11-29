<script lang="ts">
  import { t } from '../lib/i18n.svelte.ts';
  import { LOCAL_ROOM, store } from '../lib/store.svelte.ts';

  let { value = $bindable(), writableFor }: { value: string; writableFor?: 'song' | 'set' } = $props();

  const rooms = $derived(store.rooms.filter((r) => !writableFor || store.canWrite(r.id, writableFor)));

  export function roomLabel(id: string): string {
    const r = store.room(id);
    if (!r) return '';
    if (id === LOCAL_ROOM) return t('library.device');
    return r.personal ? t('library.personal') : r.name;
  }
</script>

{#if rooms.length > 1}
  <div class="chips" role="group" aria-label={t('library.choose')}>
    {#each rooms as r (r.id)}
      <button type="button" class="chip" aria-pressed={value === r.id} onclick={() => (value = r.id)}>{roomLabel(r.id)}</button>
    {/each}
  </div>
{/if}
