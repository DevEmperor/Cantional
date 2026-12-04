<script lang="ts">
  import { IconCloud, IconOffline, IconSync } from '../lib/icons.ts';
  import { syncState } from '../lib/syncState.ts';

  /** Compact: the icon alone (the text stays as its name for screen readers and as tooltip). */
  let { compact = false }: { compact?: boolean } = $props();

  const state = $derived.by(() => syncState());
  const size = $derived(compact ? 20 : 16);
</script>

<span class="sync {state.kind}" class:compact title={state.text} role="status" aria-label={compact ? state.text : undefined}>
  {#if state.kind === 'offline' || state.kind === 'local'}
    <IconOffline {size} />
  {:else if state.kind === 'busy'}
    <span class="spin"><IconSync {size} /></span>
  {:else}
    <IconCloud {size} />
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
