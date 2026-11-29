<script lang="ts">
  import { onMount } from 'svelte';
  import Shell from './components/Shell.svelte';
  import Toasts from './components/Toasts.svelte';
  import { t, tn } from './lib/i18n.svelte.ts';
  import { match, navigate, route } from './lib/router.svelte.ts';
  import { effectiveTheme, settings } from './lib/settings.svelte.ts';
  import { LOCAL_ROOM, store } from './lib/store.svelte.ts';
  import { toast } from './lib/toasts.svelte.ts';
  import Home from './views/Home.svelte';
  import Library from './views/Library.svelte';
  import SetEdit from './views/SetEdit.svelte';
  import Sets from './views/Sets.svelte';
  import SongView from './views/SongView.svelte';

  // Rarely used or heavy views are loaded on demand.
  const lazy = {
    editor: () => import('./views/Editor.svelte'),
    settings: () => import('./views/Settings.svelte'),
    style: () => import('./views/StyleEditor.svelte'),
    team: () => import('./views/Team.svelte'),
    auth: () => import('./views/Auth.svelte'),
    invite: () => import('./views/Invite.svelte'),
    admin: () => import('./views/Admin.svelte'),
  };

  type View =
    | { name: 'home' | 'library' | 'sets' | 'settings' | 'invite' | 'admin' }
    | { name: 'song'; room: string; id: string }
    | { name: 'editor'; room: string; id: string }
    | { name: 'set'; room: string; id: string }
    | { name: 'play'; room: string; id: string; index: number }
    | { name: 'team'; roomId?: string }
    | { name: 'style'; profileId?: string }
    | { name: 'auth'; mode: 'login' | 'register' | 'forgot' | 'reset' | 'verify' }
    | { name: 'notfound' };

  const view = $derived.by((): View => {
    const p = route.path;
    let m: Record<string, string> | null;
    if (p === '/') return { name: 'home' };
    if (p === '/library') return { name: 'library' };
    if (p === '/sets') return { name: 'sets' };
    if (p === '/settings') return { name: 'settings' };
    if (p === '/admin') return { name: 'admin' };
    if (p === '/settings/style') return { name: 'style' };
    if ((m = match('/settings/style/:id'))) return { name: 'style', profileId: m.id };
    if (p === '/team') return { name: 'team' };
    if ((m = match('/team/:room'))) return { name: 'team', roomId: m.room };
    if ((m = match('/song/:room/:id'))) return { name: 'song', room: m.room, id: m.id };
    if ((m = match('/song/:room/:id/edit'))) return { name: 'editor', room: m.room, id: m.id };
    if ((m = match('/set/:room/:id'))) return { name: 'set', room: m.room, id: m.id };
    if ((m = match('/set/:room/:id/play/:index'))) return { name: 'play', room: m.room, id: m.id, index: Number(m.index) || 0 };
    if (p === '/invite') return { name: 'invite' };
    for (const mode of ['login', 'register', 'forgot', 'reset', 'verify'] as const) if (p === '/' + mode) return { name: 'auth', mode };
    return { name: 'notfound' };
  });

  const fullscreen = $derived(view.name === 'song' || view.name === 'play' || view.name === 'editor' || view.name === 'style');

  // Theme, accent and interface size.
  $effect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
    root.style.setProperty('--accent', settings.accent);
    root.style.setProperty('--ui', String(settings.uiScale));
    root.classList.toggle('reduce-motion', settings.reduceMotion);
    root.lang = settings.locale;
    const meta = document.querySelector('meta[name="theme-color"]:not([media])');
    meta?.setAttribute('content', effectiveTheme() === 'dark' ? '#0e0c0f' : '#f7f5f6');
  });

  onMount(() => {
    void store.init();
    return store.on((e) => {
      if (e.type === 'error') {
        const key = 'error.' + (e.code ?? 'unknown');
        toast(t(key) === key ? t('error.syncRejected') : t(key), 'error');
      } else if (e.type === 'synced' && e.count) {
        toast(tn('change.whileAway', e.count, { library: roomName(e.room) }), 'change');
      } else if (e.type === 'change' && e.summary && e.kind === 'set') {
        // Song changes are announced by the song view; set changes everywhere.
        const who = e.by?.name ?? '?';
        if (e.summary.created) toast(t('change.setCreated', { who, title: e.summary.title ?? '' }), 'change');
        else if (e.summary.deleted) toast(t('change.setDeleted', { who, title: e.summary.title ?? '' }), 'change');
        else toast(t('change.setChanged', { who, title: e.summary.title ?? '' }), 'change', { action: { label: t('common.open'), run: () => navigate(`/set/${e.room}/${e.id}`) } });
      } else if (e.type === 'change' && e.summary && e.kind === 'song' && view.name !== 'song' && view.name !== 'play' && view.name !== 'editor') {
        const who = e.by?.name ?? '?';
        if (e.summary.created) toast(t('change.songCreated', { who, title: e.summary.title ?? '' }), 'change');
        else if (!e.summary.deleted) toast(t('change.songChanged', { who, title: e.summary.title ?? '' }), 'change', { action: { label: t('common.open'), run: () => navigate(`/song/${e.room}/${e.id}`) } });
      } else if (e.type === 'merged') {
        toast(t('change.merged'), 'info');
      }
    });
  });

  function roomName(id: string) {
    const r = store.room(id);
    if (id === LOCAL_ROOM) return t('library.device');
    return r?.personal ? t('library.personal') : (r?.name ?? '');
  }

  // Start page preference on first load.
  let started = false;
  $effect(() => {
    if (started || !store.ready) return;
    started = true;
    if (route.path === '/' && settings.startPage !== 'home') navigate(settings.startPage === 'library' ? '/library' : '/sets', { replace: true });
  });
</script>

{#snippet lazyView(loader: () => Promise<{ default: any }>, props: Record<string, unknown>)}
  {#await loader()}
    <div class="loading" aria-busy="true"></div>
  {:then m}
    <m.default {...props} />
  {:catch}
    <div class="page"><p class="empty">{t('error.loadFailed')}</p></div>
  {/await}
{/snippet}

{#if !store.ready}
  <div class="loading" aria-busy="true"></div>
{:else if fullscreen}
  {#if view.name === 'song'}
    {#key view.room + view.id}<SongView room={view.room} id={view.id} />{/key}
  {:else if view.name === 'play'}
    <SongView room={view.room} id="" setRoom={view.room} setId={view.id} index={view.index} />
  {:else if view.name === 'editor'}
    {#key view.room + view.id}{@render lazyView(lazy.editor, { room: view.room, id: view.id })}{/key}
  {:else if view.name === 'style'}
    {@render lazyView(lazy.style, { profileId: view.profileId })}
  {/if}
{:else}
  <Shell>
    {#if view.name === 'home'}
      <Home />
    {:else if view.name === 'library'}
      <Library />
    {:else if view.name === 'sets'}
      <Sets />
    {:else if view.name === 'set'}
      {#key view.room + view.id}<SetEdit room={view.room} id={view.id} />{/key}
    {:else if view.name === 'settings'}
      {@render lazyView(lazy.settings, {})}
    {:else if view.name === 'team'}
      {#key view.roomId}{@render lazyView(lazy.team, { roomId: view.roomId })}{/key}
    {:else if view.name === 'auth'}
      {#key view.mode}{@render lazyView(lazy.auth, { mode: view.mode })}{/key}
    {:else if view.name === 'invite'}
      {@render lazyView(lazy.invite, {})}
    {:else if view.name === 'admin'}
      {@render lazyView(lazy.admin, {})}
    {:else}
      <div class="page"><p class="empty">{t('error.notFound')}</p><a class="btn" href="/">{t('nav.home')}</a></div>
    {/if}
  </Shell>
{/if}

<Toasts />

<style>
  .loading {
    min-height: 60vh;
  }
</style>
