<script lang="ts">
  import { onMount } from 'svelte';
  import { api, ApiError } from '../lib/api.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { navigate, route } from '../lib/router.svelte.ts';
  import { store } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';

  const token = route.hash;
  let info = $state<{ orgName: string; role: string; valid: boolean } | null>(null);
  let error = $state('');
  let busy = $state(false);

  onMount(async () => {
    try {
      info = await api(`invites/${encodeURIComponent(token)}`);
    } catch {
      error = t('invite.invalid');
    }
  });

  async function accept() {
    busy = true;
    try {
      const r = await api<{ room: string; rooms: any[] }>(`invites/${encodeURIComponent(token)}/accept`, { method: 'POST' });
      store.setRooms(r.rooms);
      store.activeRoom = r.room;
      toast(t('invite.joined', { team: info?.orgName ?? '' }), 'success');
      navigate('/library', { replace: true });
    } catch (e) {
      error = e instanceof ApiError ? e.message : t('error.unknown');
    }
    busy = false;
  }

  const back = $derived(encodeURIComponent('/invite#' + token));
</script>

<div class="page narrow">
  <div class="panel">
    <h1>{t('invite.title')}</h1>
    {#if error}
      <p class="error">{error}</p>
    {:else if !info}
      <p class="muted">{t('common.loading')}</p>
    {:else if !info.valid}
      <p>{t('invite.expired', { team: info.orgName })}</p>
    {:else}
      <p>{t('invite.text', { team: info.orgName, role: t('role.' + info.role) })}</p>
      {#if store.user}
        <button class="btn primary" disabled={busy} onclick={accept}>{t('invite.accept')}</button>
      {:else}
        <p class="muted small">{t('invite.needAccount')}</p>
        <div class="row">
          <a class="btn primary" href={`/register?next=${back}`}>{t('auth.register')}</a>
          <a class="btn" href={`/login?next=${back}`}>{t('auth.login')}</a>
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .narrow {
    max-width: 480px;
    padding-top: 3rem;
  }
  .error {
    color: var(--danger);
  }
</style>
