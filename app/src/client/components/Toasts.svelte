<script lang="ts">
  import type { SetData } from '@cantional/sync';
  import { dismiss, toasts } from '../lib/toasts.svelte.ts';
  import { IconAlert, IconCheck, IconClose, IconLead, IconTeam } from '../lib/icons.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { navigate, route } from '../lib/router.svelte.ts';
  import { playIndexOf } from '../lib/setplay.ts';
  import { store } from '../lib/store.svelte.ts';

  // Someone leads a set ("Band folgt mir") and this device is somewhere else, perhaps in the editor: no one
  // is pulled away, a notice says where the leader is and takes along on request. It stays while they lead
  // and follows their songs; closed, it comes back only when a new leading begins.
  let closed = $state<Record<string, number>>({});
  const leads = $derived.by(() => {
    store.version;
    return Object.entries(store.leads).flatMap(([room, lead]) => {
      if (!lead || closed[room] === lead.since) return [];
      if (route.path.startsWith(`/set/${room}/${lead.set}/play/`)) return [];
      const set = store.get<SetData>(room, 'set', lead.set)?.data;
      const item = set?.items.find((i) => i.id === lead.item);
      if (!set || !item) return [];
      const what = item.type === 'text' ? item.title || t('text.untitled') : (store.findSong(item.songId ?? '', item.roomId)?.meta?.title ?? '');
      return [{ room, lead, set, text: t('lead.elsewhere', { name: lead.by.name, what, set: set.title }) }];
    });
  });
  function follow(room: string, setId: string, set: SetData, itemId: string) {
    const n = playIndexOf(set, itemId);
    navigate(`/set/${room}/${setId}/play/${Math.max(0, n)}`);
  }
</script>

<div class="toasts" role="status" aria-live="polite">
  {#each leads as l (l.room)}
    <div class="toast lead">
      <span class="sign"><IconLead size={18} /></span>
      <span class="text">{l.text}</span>
      <button type="button" class="act" onclick={() => follow(l.room, l.lead.set, l.set, l.lead.item)}>{t('lead.join')}</button>
      <button type="button" class="x" aria-label={t('common.close')} onclick={() => (closed[l.room] = l.lead.since)}><IconClose size={18} /></button>
    </div>
  {/each}
  {#each toasts as item (item.id)}
    <div class="toast {item.kind}">
      <!-- What kind of message it is shows as a small sign in front, not as a coloured edge. -->
      {#if item.kind === 'success'}<span class="sign"><IconCheck size={18} /></span>
      {:else if item.kind === 'error'}<span class="sign"><IconAlert size={18} /></span>
      {:else if item.kind === 'change'}<span class="sign"><IconTeam size={18} /></span>{/if}
      <span class="text">{item.text}</span>
      {#if item.action}
        <button
          type="button"
          class="act"
          onclick={() => {
            item.action?.run();
            dismiss(item.id);
          }}>{item.action.label}</button
        >
      {/if}
      <button type="button" class="x" aria-label={t('common.close')} onclick={() => dismiss(item.id)}><IconClose size={18} /></button>
    </div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    z-index: 50;
    left: 50%;
    transform: translateX(-50%);
    bottom: calc(5.2rem + env(safe-area-inset-bottom));
    display: grid;
    gap: 0.5rem;
    width: min(480px, calc(100vw - 24px));
    pointer-events: none;
  }
  @media (min-width: 900px) {
    .toasts {
      bottom: 1.5rem;
    }
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: var(--s3);
    padding: 4px 4px 4px 16px;
    border-radius: var(--r);
    background: #232327;
    color: #f1f1f3;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28);
    font-size: 0.95rem;
    line-height: 1.35;
    animation: in var(--mid) ease-out;
  }
  .sign {
    flex: none;
    display: flex;
    color: #a1a1aa;
  }
  .toast.change .sign {
    color: #e8b04a;
  }
  .toast.lead .sign {
    color: #f58a7e;
  }
  .toast.error .sign {
    color: #f58a7e;
  }
  .toast.success .sign {
    color: #5cc79b;
  }
  .text {
    flex: 1;
    padding: 8px 0;
  }
  .act {
    border: 0;
    background: transparent;
    color: #ffffff;
    text-decoration: underline;
    text-underline-offset: 3px;
    font-weight: 700;
    cursor: pointer;
    min-height: 40px;
    padding: 0 8px;
    border-radius: 6px;
  }
  /* As large as a finger needs, though the cross itself stays small. */
  .x {
    flex: none;
    border: 0;
    border-radius: var(--r-sm);
    background: transparent;
    color: inherit;
    opacity: 0.7;
    cursor: pointer;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
  }
  .x:hover {
    opacity: 1;
    background: rgba(255, 255, 255, 0.08);
  }
  @keyframes in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
</style>
