<script lang="ts">
  import { store, LOCAL_ROOM } from '../lib/store.svelte.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconCloud, IconOffline, IconSync } from '../lib/icons.ts';

  let { compact = false }: { compact?: boolean } = $props();

  const state = $derived.by(() => {
    store.version;
    if (!store.user) return { kind: 'local', text: t('sync.local') };
    const rooms = store.rooms.filter((r) => r.id !== LOCAL_ROOM);
    const pending = store.pendingCount();
    if (rooms.some((r) => r.status === 'connecting' || r.status === 'syncing')) return { kind: 'busy', text: t('sync.syncing') };
    if (rooms.some((r) => r.status === 'offline')) {
      return { kind: 'offline', text: pending ? t('sync.offlinePending', { n: pending }) : t('sync.offline') };
    }
    if (pending) return { kind: 'busy', text: t('sync.sending') };
    return { kind: 'ok', text: t('sync.synced') };
  });
</script>

<span class="sync {state.kind}" class:compact title={state.text} role="status">
  {#if state.kind === 'offline' || state.kind === 'local'}
    <IconOffline size={16} />
  {:else if state.kind === 'busy'}
    <span class="spin"><IconSync size={16} /></span>
  {:else}
    <IconCloud size={16} />
  {/if}
  {#if !compact}<span class="label">{state.text}</span>{/if}
</span>

<style>
  .sync {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.8rem;
    color: var(--muted);
  }
  .sync.ok {
    color: var(--ok);
  }
  .sync.offline {
    color: var(--warn);
  }
  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .spin {
    display: inline-flex;
    animation: spin 1.2s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }
</style>
