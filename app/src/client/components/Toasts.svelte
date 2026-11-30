<script lang="ts">
  import { dismiss, toasts } from '../lib/toasts.svelte.ts';
  import { IconClose } from '../lib/icons.ts';
  import { t } from '../lib/i18n.svelte.ts';
</script>

<div class="toasts" role="status" aria-live="polite">
  {#each toasts as item (item.id)}
    <div class="toast {item.kind}">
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
      <button type="button" class="x" aria-label={t('common.close')} onclick={() => dismiss(item.id)}><IconClose size={16} /></button>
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
    padding: 12px 10px 12px 16px;
    border-radius: var(--r);
    background: #232327;
    color: #f1f1f3;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28);
    font-size: 0.95rem;
    line-height: 1.35;
    border-left: 4px solid #76767f;
    animation: in var(--mid) ease-out;
  }
  .toast.change {
    border-left-color: #e8b04a;
  }
  .toast.error {
    border-left-color: #f07467;
  }
  .toast.success {
    border-left-color: #4cb48b;
  }
  .text {
    flex: 1;
  }
  .act {
    border: 0;
    background: transparent;
    color: #ffffff;
    text-decoration: underline;
    text-underline-offset: 3px;
    font-weight: 700;
    cursor: pointer;
    padding: 6px 8px;
    border-radius: 6px;
  }
  .x {
    border: 0;
    background: transparent;
    color: inherit;
    opacity: 0.6;
    cursor: pointer;
    display: inline-flex;
    padding: 0.3rem;
  }
  @keyframes in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
</style>
