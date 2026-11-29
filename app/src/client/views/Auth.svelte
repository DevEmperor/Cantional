<script lang="ts">
  import { onMount } from 'svelte';
  import { api, ApiError } from '../lib/api.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { navigate, route } from '../lib/router.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { store } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';

  let { mode }: { mode: 'login' | 'register' | 'forgot' | 'reset' | 'verify' } = $props();

  let name = $state('');
  let email = $state('');
  let password = $state('');
  let busy = $state(false);
  let error = $state('');
  let done = $state(false);

  // After sign-in, go back to where the user came from (e.g. an invitation).
  const next = $derived(route.search.get('next') ?? '/');

  function message(e: unknown): string {
    if (e instanceof ApiError) {
      const key = 'error.' + e.code;
      const tr = t(key);
      return tr === key ? e.message : tr;
    }
    return t('error.unknown');
  }

  async function submit(ev: SubmitEvent) {
    ev.preventDefault();
    busy = true;
    error = '';
    try {
      if (mode === 'login') {
        await store.login(email, password);
        navigate(next, { replace: true });
      } else if (mode === 'register') {
        await store.register(name, email, password, settings.locale);
        toast(t('auth.registered'), 'success');
        navigate(next, { replace: true });
      } else if (mode === 'forgot') {
        await api('auth/request-reset', { body: { email } });
        done = true;
      } else if (mode === 'reset') {
        await api('auth/reset', { body: { token: route.hash, password } });
        toast(t('auth.passwordChanged'), 'success');
        navigate('/login', { replace: true });
      }
    } catch (e) {
      error = message(e);
    }
    busy = false;
  }

  onMount(async () => {
    if (mode === 'verify') {
      try {
        await api('auth/verify', { body: { token: route.hash } });
        done = true;
        await store.refreshSession();
      } catch (e) {
        error = message(e);
      }
    }
  });

  const titles = { login: 'auth.login', register: 'auth.register', forgot: 'auth.forgot', reset: 'auth.reset', verify: 'auth.verifyTitle' };
</script>

<div class="page narrow">
  <div class="panel">
    <a href="/" class="brand"><img src="/icon.svg" alt="" width="36" height="36" /><span>Cantional</span></a>
    <h1>{t(titles[mode])}</h1>

    {#if mode === 'verify'}
      {#if done}
        <p>{t('auth.verified')}</p>
        <a class="btn primary" href="/">{t('common.continue')}</a>
      {:else if error}
        <p class="error">{error}</p>
      {:else}
        <p class="muted">{t('common.loading')}</p>
      {/if}
    {:else if mode === 'forgot' && done}
      <p>{t('auth.resetSent')}</p>
      <a class="btn" href="/login">{t('auth.login')}</a>
    {:else}
      {#if mode === 'register'}<p class="muted small">{t('auth.registerHint')}</p>{/if}
      <form onsubmit={submit}>
        {#if mode === 'register'}
          <label class="field"><span>{t('auth.name')}</span><input class="input" bind:value={name} autocomplete="name" required maxlength="80" /></label>
        {/if}
        {#if mode !== 'reset'}
          <label class="field"><span>{t('auth.email')}</span><input class="input" type="email" bind:value={email} autocomplete="email" required /></label>
        {/if}
        {#if mode !== 'forgot'}
          <label class="field">
            <span>{mode === 'reset' ? t('auth.newPassword') : t('auth.password')}</span>
            <input class="input" type="password" bind:value={password} autocomplete={mode === 'login' ? 'current-password' : 'new-password'} required minlength={mode === 'login' ? 1 : 8} />
            {#if mode !== 'login'}<span class="muted small">{t('auth.passwordRule')}</span>{/if}
          </label>
        {/if}
        {#if error}<p class="error" role="alert">{error}</p>{/if}
        <button class="btn primary wide" disabled={busy}>{busy ? t('common.loading') : t(titles[mode])}</button>
      </form>

      <div class="links small">
        {#if mode === 'login'}
          <a href={`/register${next !== '/' ? '?next=' + encodeURIComponent(next) : ''}`}>{t('auth.noAccount')}</a>
          <a href="/forgot">{t('auth.forgotLink')}</a>
        {:else if mode === 'register'}
          <a href={`/login${next !== '/' ? '?next=' + encodeURIComponent(next) : ''}`}>{t('auth.haveAccount')}</a>
        {:else}
          <a href="/login">{t('auth.login')}</a>
        {/if}
      </div>
      {#if mode === 'register'}<p class="muted small">{t('auth.privacyNote')}</p>{/if}
    {/if}
  </div>
</div>

<style>
  .narrow {
    max-width: 460px;
    padding-top: var(--s7);
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: var(--s2);
    margin-bottom: var(--s5);
    text-decoration: none;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.25rem;
  }
  h1 {
    margin-bottom: var(--s3);
  }
  form {
    margin-top: var(--s4);
  }
  .wide {
    width: 100%;
    margin-top: var(--s2);
  }
  .links {
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--s3);
    margin-top: var(--s4);
  }
  .links a {
    color: var(--accent);
    font-weight: 700;
  }
  .error {
    color: var(--danger);
    font-weight: 600;
  }
</style>
