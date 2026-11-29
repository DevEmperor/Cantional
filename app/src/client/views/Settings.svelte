<script lang="ts">
  import { onMount } from 'svelte';
  import Sheet from '../components/Sheet.svelte';
  import { api, ApiError } from '../lib/api.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconDownload, IconLogout, IconPalette } from '../lib/icons.ts';
  import { allProfiles } from '../lib/profiles.ts';
  import { navigate } from '../lib/router.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { LOCAL_ROOM, store } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import { downloadFile } from '../lib/util.ts';

  const ACCENTS = ['#d93a3a', '#e0691f', '#c79a00', '#2e8b57', '#1f7ae0', '#6f4bd8', '#c2378a', '#4a4a4a'];

  let name = $state(store.user?.name ?? '');
  let pwOpen = $state(false);
  let current = $state('');
  let next = $state('');
  let delOpen = $state(false);
  let delPw = $state('');
  let persisted = $state<boolean | null>(null);
  let usage = $state('');

  function err(e: unknown) {
    if (e instanceof ApiError) {
      const k = 'error.' + e.code;
      toast(t(k) === k ? e.message : t(k), 'error');
    } else toast(t('error.unknown'), 'error');
  }

  async function saveName() {
    try {
      await api('auth/profile', { method: 'PATCH', body: { name, locale: settings.locale } });
      await store.refreshSession();
      toast(t('common.saved'), 'success');
    } catch (e) {
      err(e);
    }
  }

  async function changePassword(ev: SubmitEvent) {
    ev.preventDefault();
    try {
      await api('auth/password', { body: { current, password: next } });
      pwOpen = false;
      current = next = '';
      toast(t('auth.passwordChanged'), 'success');
    } catch (e) {
      err(e);
    }
  }

  async function deleteAccount(ev: SubmitEvent) {
    ev.preventDefault();
    try {
      await api('auth/account', { method: 'DELETE', body: { password: delPw } });
      delOpen = false;
      await store.logout();
      navigate('/', { replace: true });
      toast(t('settings.accountDeleted'), 'success');
    } catch (e) {
      err(e);
    }
  }

  async function exportRoom(id: string) {
    try {
      let data: unknown;
      if (id === LOCAL_ROOM) {
        data = { format: 'cantional-export', version: 1, room: 'device', exportedAt: new Date().toISOString(), entities: [...store.list(LOCAL_ROOM, 'song'), ...store.list(LOCAL_ROOM, 'set'), ...store.list(LOCAL_ROOM, 'pref'), ...store.list(LOCAL_ROOM, 'profile')].map((e) => ({ kind: e.kind, id: e.id, data: e.data })) };
      } else {
        data = await api(`rooms/${id}/export`);
      }
      const r = store.room(id);
      const label = id === LOCAL_ROOM ? 'device' : r?.personal ? 'personal' : (r?.name ?? id);
      downloadFile(`cantional-${label.replace(/[^\w-]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1), 'application/json');
    } catch (e) {
      err(e);
    }
  }

  async function askPersist() {
    try {
      persisted = (await navigator.storage?.persist?.()) ?? false;
    } catch {
      persisted = false;
    }
  }

  onMount(async () => {
    try {
      persisted = (await navigator.storage?.persisted?.()) ?? null;
      const est = await navigator.storage?.estimate?.();
      if (est?.usage !== undefined) usage = `${(est.usage / 1024 / 1024).toFixed(1)} MB`;
    } catch {
      // not available
    }
  });

  function roomLabel(id: string) {
    const r = store.room(id);
    if (id === LOCAL_ROOM) return t('library.device');
    return r?.personal ? t('library.personal') : (r?.name ?? id);
  }
</script>

<div class="page">
  <h1>{t('nav.settings')}</h1>

  <section class="card">
    <h2>{t('settings.account')}</h2>
    {#if store.user}
      <label class="field"><span>{t('auth.name')}</span>
        <div class="row"><input class="input grow" bind:value={name} maxlength="80" /><button class="btn" onclick={saveName} disabled={name === store.user.name}>{t('common.save')}</button></div>
      </label>
      <p class="small">{store.user.email} · {store.user.emailVerified ? t('settings.verified') : t('settings.notVerified')}</p>
      <div class="row">
        {#if store.user.admin}<a class="btn" href="/admin">{t('nav.admin')}</a>{/if}
        <button class="btn" onclick={() => (pwOpen = true)}>{t('settings.changePassword')}</button>
        <button class="btn" onclick={() => store.logout()}><IconLogout size={18} />{t('auth.logout')}</button>
        <button class="btn danger" onclick={() => (delOpen = true)}>{t('settings.deleteAccount')}</button>
      </div>
    {:else}
      <p>{t('settings.noAccount')}</p>
      <div class="row"><a class="btn primary" href="/register">{t('auth.register')}</a><a class="btn" href="/login">{t('auth.login')}</a></div>
    {/if}
  </section>

  <section class="card">
    <h2>{t('settings.display')}</h2>
    <label class="field"><span>{t('display.profile')}</span>
      <div class="row">
        <select class="input grow" bind:value={settings.profileId}>
          <option value="auto">{t('display.auto')}</option>
          {#each allProfiles() as p (p.id)}<option value={p.id}>{p.builtin ? t('profile.' + p.id) : p.name}</option>{/each}
        </select>
        <a class="btn" href="/settings/style"><IconPalette size={18} />{t('settings.editStyles')}</a>
      </div>
    </label>
    <label class="field"><span>{t('settings.layout')}</span>
      <select class="input" bind:value={settings.pageMode}><option value="pages">{t('display.pages')}</option><option value="scroll">{t('display.scroll')}</option></select>
    </label>
    <label class="check"><input type="checkbox" bind:checked={settings.tapZones} />{t('settings.tapZones')}</label>
    <label class="check"><input type="checkbox" bind:checked={settings.leftHanded} />{t('settings.leftHanded')}</label>
    <label class="check"><input type="checkbox" bind:checked={settings.keepAwake} />{t('settings.keepAwake')}</label>
    <p class="muted small">{t('settings.pedalHint')}</p>
  </section>

  <section class="card">
    <h2>{t('settings.music')}</h2>
    <label class="field"><span>{t('song.notation')}</span>
      <select class="input" bind:value={settings.notation}>
        {#each ['english', 'german', 'nashville', 'roman', 'solfege'] as n}<option value={n}>{t('notation.' + n)}</option>{/each}
      </select>
    </label>
    <label class="check"><input type="checkbox" bind:checked={settings.unicode} />{t('settings.unicode')}</label>
  </section>

  <section class="card">
    <h2>{t('settings.interface')}</h2>
    <label class="field"><span>{t('settings.language')}</span>
      <select class="input" bind:value={settings.locale}><option value="de">Deutsch</option><option value="en">English</option></select>
    </label>
    <label class="field"><span>{t('settings.theme')}</span>
      <select class="input" bind:value={settings.theme}>
        <option value="system">{t('settings.themeSystem')}</option><option value="light">{t('settings.themeLight')}</option><option value="dark">{t('settings.themeDark')}</option>
      </select>
    </label>
    <div class="field"><span>{t('settings.accent')}</span>
      <div class="swatches">
        {#each ACCENTS as c}<button class="swatch" style:background={c} aria-label={c} aria-pressed={settings.accent === c} onclick={() => (settings.accent = c)}></button>{/each}
      </div>
    </div>
    <label class="field"><span>{t('settings.uiScale')}</span>
      <select class="input" bind:value={settings.uiScale}>
        <option value={0.9}>90 %</option><option value={1}>100 %</option><option value={1.15}>115 %</option><option value={1.3}>130 %</option>
      </select>
    </label>
    <label class="check"><input type="checkbox" bind:checked={settings.reduceMotion} />{t('settings.reduceMotion')}</label>
  </section>

  <section class="card">
    <h2>{t('settings.data')}</h2>
    <p class="muted small">{t('settings.exportHint')}</p>
    <div class="row">
      {#each store.rooms as r (r.id)}
        <button class="btn small" onclick={() => exportRoom(r.id)}><IconDownload size={16} />{roomLabel(r.id)}</button>
      {/each}
    </div>
    <p class="small">
      {t('settings.storage')}: {usage || '–'} ·
      {persisted ? t('settings.persisted') : t('settings.notPersisted')}
      {#if !persisted}<button class="btn small" onclick={askPersist}>{t('settings.persist')}</button>{/if}
    </p>
  </section>

  <section class="card">
    <h2>{t('settings.about')}</h2>
    <p class="small">Cantional 0.1.0 · {t('settings.license')}</p>
    <p class="small muted">{t('settings.aboutText')}</p>
  </section>
</div>

<Sheet bind:open={pwOpen} title={t('settings.changePassword')}>
  <form onsubmit={changePassword}>
    <label class="field"><span>{t('settings.currentPassword')}</span><input class="input" type="password" bind:value={current} autocomplete="current-password" required /></label>
    <label class="field"><span>{t('auth.newPassword')}</span><input class="input" type="password" bind:value={next} autocomplete="new-password" minlength="8" required /></label>
    <button class="btn primary">{t('common.save')}</button>
  </form>
</Sheet>

<Sheet bind:open={delOpen} title={t('settings.deleteAccount')}>
  <form onsubmit={deleteAccount}>
    <p>{t('settings.deleteText')}</p>
    <label class="field"><span>{t('auth.password')}</span><input class="input" type="password" bind:value={delPw} autocomplete="current-password" required /></label>
    <div class="row"><button type="button" class="btn" autofocus onclick={() => (delOpen = false)}>{t('common.cancel')}</button><button class="btn danger">{t('settings.deleteAccount')}</button></div>
  </form>
</Sheet>

<style>
  section {
    margin-bottom: 1rem;
  }
  .swatches {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .swatch {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: 3px solid transparent;
    cursor: pointer;
  }
  .swatch[aria-pressed='true'] {
    border-color: var(--text);
  }
  .danger {
    color: var(--danger);
  }
</style>
