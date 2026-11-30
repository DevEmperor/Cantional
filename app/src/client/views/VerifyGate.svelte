<script lang="ts">
  import { api, ApiError } from '../lib/api.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconMail } from '../lib/icons.ts';
  import { store } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';

  let changing = $state(false);
  let email = $state('');
  let password = $state('');
  let busy = $state(false);
  let checking = $state(false);

  function err(e: unknown) {
    if (e instanceof ApiError) {
      const k = 'error.' + e.code;
      toast(t(k) === k ? e.message : t(k), 'error');
    } else toast(t('error.unknown'), 'error');
  }

  async function resend() {
    busy = true;
    try {
      await api('auth/resend-verification', { method: 'POST' });
      toast(t('gate.sent'), 'success');
    } catch (e) {
      err(e);
    }
    busy = false;
  }

  async function check() {
    checking = true;
    await store.refreshSession();
    checking = false;
    if (store.user && !store.user.emailVerified) toast(t('gate.notYet'), 'info');
  }

  async function change(ev: SubmitEvent) {
    ev.preventDefault();
    busy = true;
    try {
      await api('auth/email', { body: { email, password } });
      await store.refreshSession();
      changing = false;
      password = '';
      toast(t('gate.sent'), 'success');
    } catch (e) {
      err(e);
    }
    busy = false;
  }
</script>

<svelte:window onfocus={() => void store.refreshSession()} />

<div class="gate">
  <div class="box">
    <span class="icon"><IconMail size={28} strokeWidth={1.75} /></span>
    <h1>{t('gate.title')}</h1>
    <p>{t('gate.text', { email: store.user?.email ?? '' })}</p>
    <p class="hint">{t('gate.spam')}</p>

    {#if changing}
      <form onsubmit={change} class="change">
        <label class="field"><span>{t('gate.newEmail')}</span><input class="input" type="email" bind:value={email} required autocomplete="email" /></label>
        <label class="field"><span>{t('auth.password')}</span><input class="input" type="password" bind:value={password} required autocomplete="current-password" /></label>
        <div class="row">
          <button class="btn primary" disabled={busy}>{t('gate.changeSubmit')}</button>
          <button type="button" class="btn" onclick={() => (changing = false)}>{t('common.cancel')}</button>
        </div>
      </form>
    {:else}
      <div class="actions">
        <button class="btn primary block" onclick={check} disabled={checking}>{t('gate.done')}</button>
        <button class="btn block" onclick={resend} disabled={busy}>{t('gate.resend')}</button>
      </div>
      <div class="links">
        <button type="button" onclick={() => { changing = true; email = store.user?.email ?? ''; }}>{t('gate.change')}</button>
        <button type="button" onclick={() => store.logout()}>{t('auth.logout')}</button>
      </div>
    {/if}
    <p class="hint offline">{t('gate.offline')}</p>
  </div>
</div>

<style>
  .gate {
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: var(--s4);
  }
  .box {
    width: min(480px, 100%);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    padding: var(--s6) var(--s5);
  }
  .icon {
    display: inline-grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 14px;
    background: var(--accent-soft);
    color: var(--accent);
    margin-bottom: var(--s4);
  }
  h1 {
    margin-bottom: var(--s3);
  }
  .hint {
    margin: 0;
  }
  .actions {
    display: grid;
    gap: var(--s2);
    margin-top: var(--s5);
  }
  /* Secondary actions as text links, like on the sign-in page. */
  .links {
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0 var(--s4);
    margin-top: var(--s2);
  }
  .links button {
    min-height: var(--tap);
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font-weight: 700;
    cursor: pointer;
  }
  .links button:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .change {
    margin-top: var(--s5);
  }
  @media (max-width: 420px) {
    .gate {
      padding: var(--s3);
    }
    .box {
      padding: var(--s5) var(--s4);
    }
  }
  .offline {
    margin: var(--s5) 0 0;
    padding-top: var(--s4);
    border-top: 1px solid var(--border);
  }
</style>
