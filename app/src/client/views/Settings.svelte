<script lang="ts">
  import { onMount } from 'svelte';
  import Sheet from '../components/Sheet.svelte';
  import { api } from '../lib/api.ts';
  import { errorText } from '../lib/errors.ts';
  import { t, tn } from '../lib/i18n.svelte.ts';
  import { helpUrl } from '../lib/help.ts';
  import { IconDownload, IconExternal, IconHelp, IconKeyboard, IconLogout, IconPalette } from '../lib/icons.ts';
  import { shortcuts } from '../lib/shortcuts.svelte.ts';
  import { legalHref } from '../lib/legal.ts';
  import { allProfiles } from '../lib/profiles.ts';
  import { navigate } from '../lib/router.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { LOCAL_ROOM, store } from '../lib/store.svelte.ts';
  import { ACCENTS, accentName, accentPalette } from '../lib/theme.svelte.ts';
  import ColorPicker from '../components/ColorPicker.svelte';
  import InstallHint from '../components/InstallHint.svelte';
  import { canInstall } from '../lib/install.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import { downloadFile } from '../lib/util.ts';

  let name = $state(store.user?.name ?? '');
  let pwOpen = $state(false);
  let current = $state('');
  let next = $state('');
  let mailOpen = $state(false);
  let newEmail = $state('');
  let mailPw = $state('');
  let delOpen = $state(false);
  let delPw = $state('');
  let usage = $state('');
  let accentOpen = $state(false);

  const counts = $derived.by(() => {
    store.version;
    return store.offlineCounts();
  });

  function err(e: unknown) {
    toast(errorText(e), 'error');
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

  async function resetByMail() {
    try {
      await api('auth/request-reset', { body: { email: store.user!.email } });
      pwOpen = false;
      toast(t('settings.resetMailSent', { email: store.user!.email }), 'success', { ms: 7000 });
    } catch (e) {
      err(e);
    }
  }

  async function changeEmail(ev: SubmitEvent) {
    ev.preventDefault();
    try {
      await api('auth/email', { body: { email: newEmail, password: mailPw } });
      mailOpen = false;
      mailPw = '';
      await store.refreshSession();
      toast(t('settings.emailSent', { email: newEmail }), 'success', { ms: 7000 });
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
        const all = [...store.list(LOCAL_ROOM, 'song'), ...store.list(LOCAL_ROOM, 'set'), ...store.list(LOCAL_ROOM, 'pref'), ...store.list(LOCAL_ROOM, 'profile')];
        data = { format: 'cantional-export', version: 1, room: 'device', exportedAt: new Date().toISOString(), entities: all.map((e) => ({ kind: e.kind, id: e.id, data: e.data })) };
      } else {
        data = await api(`rooms/${id}/export`);
      }
      downloadFile(`cantional-${roomLabel(id).replace(/[^\w-]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1), 'application/json');
    } catch (e) {
      err(e);
    }
  }

  onMount(async () => {
    void store.ensurePersistentStorage(false);
    try {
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
  <header class="page-head"><h1>{t('nav.settings')}</h1></header>

  <div class="layout">
    <section class="panel" aria-labelledby="s-account">
      <h2 id="s-account">{t('settings.account')}</h2>
      {#if store.user}
        <label class="field">
          <span>{t('auth.name')}</span>
          <div class="row"><input class="input grow" bind:value={name} maxlength="80" /><button class="btn" onclick={saveName} disabled={name.trim() === store.user.name || !name.trim()}>{t('common.save')}</button></div>
        </label>
        <div class="field">
          <span>{t('auth.email')}</span>
          <div class="row">
            <span class="grow">{store.user.email}</span>
            <button class="btn small" onclick={() => { newEmail = ''; mailOpen = true; }}>{t('settings.changeEmail')}</button>
          </div>
          {#if store.user.pendingEmail}<span class="hint">{t('settings.pendingEmail', { email: store.user.pendingEmail })}</span>{/if}
        </div>
        <div class="row gap">
          <button class="btn" onclick={() => (pwOpen = true)}>{t('settings.changePassword')}</button>
          <button class="btn" onclick={() => store.logout()}><IconLogout size={18} />{t('auth.logout')}</button>
          {#if store.user.admin}<a class="btn" href="/admin">{t('nav.admin')}</a>{/if}
        </div>
        <button class="text-link delete" onclick={() => { delPw = ''; delOpen = true; }}>{t('settings.deleteAccount')}</button>
      {:else}
        <p class="hint">{t('settings.noAccount')}</p>
        <div class="row gap"><a class="btn primary" href="/register">{t('auth.register')}</a><a class="btn" href="/login">{t('auth.login')}</a></div>
      {/if}
    </section>

    <section class="panel" aria-labelledby="s-display">
      <h2 id="s-display">{t('settings.display')}</h2>
      <p class="hint">{t('settings.displayHint')}</p>
      <label class="field">
        <span>{t('display.profile')}</span>
        <div class="row profile-row">
          <select class="input grow" bind:value={settings.profileId}>
            <option value="auto">{t('display.auto')}</option>
            {#each allProfiles() as p (p.id)}<option value={p.id}>{p.builtin ? t('profile.' + p.id) : p.name}</option>{/each}
          </select>
          <a class="btn" href="/settings/style"><IconPalette size={18} />{t('settings.editStyles')}</a>
        </div>
      </label>
      <label class="field">
        <span>{t('settings.printProfile')}</span>
        <select class="input" bind:value={settings.printProfileId}>
          {#each allProfiles() as p (p.id)}<option value={p.id}>{p.builtin ? t('profile.' + p.id) : p.name}</option>{/each}
        </select>
        <span class="hint">{t('settings.printProfileHint')}</span>
      </label>
      <div class="field">
        <span>{t('settings.layout')}</span>
        <div class="segmented">
          <button aria-pressed={settings.pageMode === 'pages'} onclick={() => (settings.pageMode = 'pages')}>{t('display.pages')}</button>
          <button aria-pressed={settings.pageMode === 'scroll'} onclick={() => (settings.pageMode = 'scroll')}>{t('display.scroll')}</button>
        </div>
        <span class="hint">{settings.pageMode === 'pages' ? t('settings.pagesHint') : t('settings.scrollHint')}</span>
      </div>
      {#if settings.pageMode === 'pages'}
        <label class="switch"><span class="text">{t('settings.keepColumn')}<small>{t('settings.keepColumnHint')}</small></span><input type="checkbox" bind:checked={settings.keepColumn} /></label>
      {/if}
      <label class="field">
        <span>{t('settings.textPages')}</span>
        <select class="input" bind:value={settings.textPages}>
          <option value="full">{t('settings.textPages.full')}</option>
          <option value="card">{t('settings.textPages.card')}</option>
          <option value="skip">{t('settings.textPages.skip')}</option>
        </select>
        <span class="hint">{t('settings.textPagesHint')}</span>
      </label>
      <label class="switch"><span class="text">{t('settings.tapZones')}<small>{t('settings.tapZonesHint')}</small></span><input type="checkbox" bind:checked={settings.tapZones} /></label>
      <label class="switch"><span class="text">{t('settings.leftHanded')}<small>{t('settings.leftHandedHint')}</small></span><input type="checkbox" bind:checked={settings.leftHanded} /></label>
      <label class="switch"><span class="text">{t('settings.trackpadInvert')}<small>{t('settings.trackpadInvertHint')}</small></span><input type="checkbox" bind:checked={settings.trackpadInvert} /></label>
      <label class="switch"><span class="text">{t('settings.keepAwake')}<small>{t('settings.keepAwakeHint')}</small></span><input type="checkbox" bind:checked={settings.keepAwake} /></label>
      <p class="hint after-hint">{t('settings.pedalHint')}</p>
    </section>

    <section class="panel" aria-labelledby="s-music">
      <h2 id="s-music">{t('settings.music')}</h2>
      <label class="field">
        <span>{t('song.notation')}</span>
        <select class="input" bind:value={settings.notation}>
          {#each ['english', 'german', 'nashville', 'roman', 'solfege'] as n}<option value={n}>{t('notation.' + n)}</option>{/each}
        </select>
        <span class="hint">{t('settings.notationHint')}</span>
      </label>
      <label class="switch"><span class="text">{t('settings.unicode')}<small>{t('settings.unicodeHint')}</small></span><input type="checkbox" bind:checked={settings.unicode} /></label>
    </section>

    <section class="panel" aria-labelledby="s-ui">
      <h2 id="s-ui">{t('settings.interface')}</h2>
      <div class="form-grid">
        <label class="field">
          <span>{t('settings.language')}</span>
          <select class="input" bind:value={settings.locale}><option value="de">Deutsch</option><option value="en">English</option></select>
        </label>
        <label class="field">
          <span>{t('settings.uiScale')}</span>
          <select class="input" bind:value={settings.uiScale}>
            <option value={0.9}>{t('settings.sizeSmall')}</option><option value={1}>{t('settings.sizeNormal')}</option><option value={1.15}>{t('settings.sizeLarge')}</option><option value={1.3}>{t('settings.sizeXLarge')}</option>
          </select>
        </label>
      </div>
      <div class="field">
        <span>{t('settings.theme')}</span>
        <div class="segmented">
          <button aria-pressed={settings.theme === 'system'} onclick={() => (settings.theme = 'system')}>{t('settings.themeSystem')}</button>
          <button aria-pressed={settings.theme === 'light'} onclick={() => (settings.theme = 'light')}>{t('settings.themeLight')}</button>
          <button aria-pressed={settings.theme === 'dark'} onclick={() => (settings.theme = 'dark')}>{t('settings.themeDark')}</button>
        </div>
      </div>
      <div class="field">
        <span>{t('settings.accent')}</span>
        <div class="swatches" role="radiogroup" aria-label={t('settings.accent')}>
          {#each Object.entries(ACCENTS) as [id, colors]}
            <button class="swatch" role="radio" aria-checked={accentName() === id} aria-label={t('accent.' + id)} title={t('accent.' + id)} style:--c={colors[0]} onclick={() => (settings.accent = id)}></button>
          {/each}
          <button
            class="swatch own"
            class:set={accentName() === 'custom'}
            role="radio"
            aria-checked={accentName() === 'custom'}
            aria-label={t('color.custom')}
            title={t('color.custom')}
            style:--c={accentName() === 'custom' ? settings.accent : undefined}
            onclick={() => (accentOpen = true)}
          ></button>
        </div>
        <ColorPicker bind:open={accentOpen} value={accentName() === 'custom' ? settings.accent : accentPalette()[0]} title={t('settings.accent')} onpick={(hex) => (settings.accent = hex)} />
      </div>
      <label class="switch"><span class="text">{t('settings.reduceMotion')}<small>{t('settings.reduceMotionHint')}</small></span><input type="checkbox" bind:checked={settings.reduceMotion} /></label>
    </section>

    <section class="panel" aria-labelledby="s-data">
      <h2 id="s-data">{t('settings.data')}</h2>
      <div class="offline">
        <div class="grow">
          <strong>{t('settings.offlineTitle', { songs: tn('count.songs', counts.songs), sets: tn('count.sets', counts.sets) })}</strong>
          <p class="hint">
            {#if store.persisted === true}{t('settings.persisted')}{:else if store.persisted === false}{t('settings.notPersisted')}{:else}{t('settings.persistUnknown')}{/if}
            {#if usage}{t('settings.usage', { size: usage })}{/if}
          </p>
        </div>
        {#if store.persisted === false}<button class="btn small" onclick={() => store.ensurePersistentStorage()}>{t('settings.persist')}</button>{/if}
      </div>
      {#if canInstall()}<InstallHint />{/if}
      <h3>{t('settings.export')}</h3>
      <p class="hint">{t('settings.exportHint')}</p>
      <div class="row">
        {#each store.rooms as r (r.id)}
          <button class="btn small" onclick={() => exportRoom(r.id)}><IconDownload size={16} />{store.rooms.length > 1 ? t('settings.exportRoom', { name: roomLabel(r.id) }) : t('settings.exportOne')}</button>
        {/each}
      </div>
    </section>

    <section class="panel" aria-labelledby="s-help">
      <h2 id="s-help">{t('help.title')}</h2>
      <p class="hint">{t('help.text')}</p>
      <div class="row">
        <a class="btn" href={helpUrl()} target="_blank" rel="noopener"><IconHelp size={18} />{t('help.open')}<IconExternal size={14} /></a>
        <button class="btn" onclick={() => (shortcuts.open = true)} title={t('keys.tip', { what: t('keys.title'), key: '?' })}><IconKeyboard size={18} />{t('keys.title')}</button>
      </div>
    </section>

    <section class="panel" aria-labelledby="s-about">
      <h2 id="s-about">{t('settings.about')}</h2>
      <p>{t('settings.aboutText')}</p>
      <p class="hint">{t('settings.version', { v: __APP_VERSION__ })}<br />{t('settings.license')}</p>
      <div class="row links">
        <a class="btn small" href="https://github.com/DevEmperor/Cantional" target="_blank" rel="noopener">{t('settings.sourceCode')}<IconExternal size={14} /></a>
        <a class="btn small" href="https://github.com/DevEmperor/Cantional/blob/main/CHANGELOG.md" target="_blank" rel="noopener">{t('settings.whatsNew')}<IconExternal size={14} /></a>
      </div>
      <div class="row legal">
        <a class="text-link" href={legalHref('imprint')}>{t('legal.imprint')}</a>
        <a class="text-link" href={legalHref('privacy')}>{t('legal.privacy')}</a>
        <a class="text-link" href={legalHref('terms')}>{t('legal.terms')}</a>
      </div>
    </section>
  </div>
</div>

<!-- In every dialog the action sits at the bottom right and "Cancel" to its left. -->
<Sheet bind:open={pwOpen} title={t('settings.changePassword')}>
  <form id="pw-form" onsubmit={changePassword}>
    <label class="field"><span>{t('settings.currentPassword')}</span><input class="input" type="password" bind:value={current} autocomplete="current-password" required /></label>
    <label class="field"><span>{t('auth.newPassword')}</span><input class="input" type="password" bind:value={next} autocomplete="new-password" minlength="8" required /><span class="hint">{t('auth.passwordRule')}</span></label>
  </form>
  <div class="alt">
    <p class="hint">{t('settings.forgotCurrent')}</p>
    <button class="btn small" onclick={resetByMail}>{t('settings.sendResetMail')}</button>
  </div>
  {#snippet footer()}
    <button class="btn" onclick={() => (pwOpen = false)}>{t('common.cancel')}</button>
    <button class="btn primary" type="submit" form="pw-form">{t('settings.savePassword')}</button>
  {/snippet}
</Sheet>

<Sheet bind:open={mailOpen} title={t('settings.changeEmailTitle')}>
  <form id="mail-form" onsubmit={changeEmail}>
    <p class="hint">{t('settings.changeEmailHint')}</p>
    <label class="field"><span>{t('settings.newEmail')}</span><input class="input" type="email" bind:value={newEmail} autocomplete="email" required /></label>
    <label class="field"><span>{t('auth.password')}</span><input class="input" type="password" bind:value={mailPw} autocomplete="current-password" required /></label>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={() => (mailOpen = false)}>{t('common.cancel')}</button>
    <button class="btn primary" type="submit" form="mail-form">{t('settings.sendConfirmation')}</button>
  {/snippet}
</Sheet>

<Sheet bind:open={delOpen} title={t('settings.deleteAccount')}>
  <form id="del-form" onsubmit={deleteAccount}>
    <p>{t('settings.deleteText')}</p>
    <label class="field"><span>{t('auth.password')}</span><input class="input" type="password" bind:value={delPw} autocomplete="current-password" required /></label>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={() => (delOpen = false)}>{t('common.cancel')}</button>
    <button class="btn danger solid" type="submit" form="del-form">{t('settings.deleteAccount')}</button>
  {/snippet}
</Sheet>

<style>
  .layout {
    display: grid;
    gap: var(--s4);
    grid-template-columns: 1fr;
    align-items: start;
  }
  /* Wide screens: two columns that each stack their boxes, so a short box beside a tall one leaves no hole. */
  @media (min-width: 1000px) {
    .layout {
      display: block;
      columns: 2;
      column-gap: var(--s4);
    }
    .layout > .panel {
      break-inside: avoid;
      -webkit-column-break-inside: avoid;
      margin-bottom: var(--s4);
    }
  }
  .panel h2 {
    margin-bottom: var(--s4);
  }
  .panel h3 {
    margin-bottom: var(--s1);
  }
  /* The style choice keeps its full name; the button moves under it when the line gets tight.
     (As specific as the general rule for a field that shares its row, which it has to beat.) */
  .profile-row > select.input.grow {
    flex-basis: 14rem;
  }
  .delete {
    margin-top: var(--s3);
    color: var(--danger);
    font-weight: 600;
  }
  /* Explanation right under a panel heading sits close to it. */
  .panel > h2 + .hint {
    margin-top: calc(-1 * var(--s2));
  }
  .swatches {
    display: flex;
    gap: var(--s2);
    flex-wrap: wrap;
  }
  .swatch {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 2px solid var(--surface);
    background: var(--c);
    box-shadow: 0 0 0 1px var(--border-strong);
    cursor: pointer;
  }
  .swatch[aria-checked='true'] {
    box-shadow: 0 0 0 3px var(--text);
  }
  .swatch.own:not(.set) {
    background: conic-gradient(#c62828, #b35400, #e0b000, #1f7a4d, #1f5fbf, #6741b8, #c62828);
  }
  .offline {
    display: flex;
    align-items: center;
    gap: var(--s3) var(--s4);
    flex-wrap: wrap;
    padding: var(--s4);
    margin-bottom: var(--s5);
    border-radius: var(--r);
    background: var(--surface-2);
  }
  .offline strong {
    display: block;
    line-height: 1.3;
  }
  .offline p {
    margin: var(--s1) 0 0;
  }
  .legal {
    gap: 0 var(--s4);
    margin-top: var(--s2);
  }
  .links :global(svg),
  #s-help ~ .row a.btn :global(svg:last-child) {
    color: var(--muted);
  }
  .alt {
    margin-top: var(--s5);
    padding-top: var(--s4);
    border-top: 1px solid var(--border);
  }
  .alt p {
    margin-bottom: var(--s2);
  }
</style>
