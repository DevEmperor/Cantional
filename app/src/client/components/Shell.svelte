<script lang="ts">
  import type { Snippet } from 'svelte';
  import { route } from '../lib/router.svelte.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconHome, IconSets, IconSettings, IconShield, IconSongs, IconTeam } from '../lib/icons.ts';
  import { store } from '../lib/store.svelte.ts';
  import SyncBadge from './SyncBadge.svelte';

  let { children }: { children: Snippet } = $props();

  const items = $derived([
    { href: '/', label: t('nav.home'), icon: IconHome, match: (p: string) => p === '/' },
    { href: '/library', label: t('nav.songs'), icon: IconSongs, match: (p: string) => p.startsWith('/library') || p.startsWith('/song') },
    { href: '/sets', label: t('nav.sets'), icon: IconSets, match: (p: string) => p.startsWith('/set') },
    { href: '/team', label: t('nav.team'), icon: IconTeam, match: (p: string) => p.startsWith('/team') },
    { href: '/settings', label: t('nav.settings'), icon: IconSettings, match: (p: string) => p.startsWith('/settings') },
  ]);
  const isAdmin = $derived(!!store.user?.admin);
</script>

<div class="shell">
  <nav class="side" aria-label={t('nav.main')}>
    <a href="/" class="brand"><img src="/icon.svg" alt="" width="28" height="28" /><span>Cantional</span></a>
    {#each items as item (item.href)}
      <a href={item.href} class="nav-item" aria-current={item.match(route.path) ? 'page' : undefined}>
        <item.icon size={20} strokeWidth={1.8} />
        <span>{item.label}</span>
      </a>
    {/each}
    {#if isAdmin}
      <a href="/admin" class="nav-item" aria-current={route.path.startsWith('/admin') ? 'page' : undefined}>
        <IconShield size={20} strokeWidth={1.8} />
        <span>{t('nav.admin')}</span>
      </a>
    {/if}
    <div class="side-foot"><SyncBadge /></div>
  </nav>

  <main class="content">
    {@render children()}
  </main>

  <nav class="tabs" aria-label={t('nav.main')}>
    {#each items as item (item.href)}
      <a href={item.href} class="tab" aria-current={item.match(route.path) ? 'page' : undefined}>
        <item.icon size={22} strokeWidth={1.8} />
        <span>{item.label}</span>
      </a>
    {/each}
  </nav>
</div>

<style>
  .shell {
    min-height: 100vh;
  }
  .side {
    display: none;
  }
  .content {
    min-width: 0;
  }
  .tabs {
    position: fixed;
    z-index: 20;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    justify-content: space-around;
    background: var(--surface);
    border-top: 1px solid var(--border);
    padding: 0.25rem 0.25rem calc(0.25rem + env(safe-area-inset-bottom));
  }
  .tab {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.1rem;
    padding: 0.35rem 0;
    font-size: 0.7rem;
    font-weight: 600;
    color: var(--muted);
    text-decoration: none;
    border-radius: 10px;
  }
  .tab[aria-current='page'] {
    color: var(--accent);
  }

  @media (min-width: 900px) {
    .shell {
      display: grid;
      grid-template-columns: 232px 1fr;
    }
    .tabs {
      display: none;
    }
    .side {
      position: sticky;
      top: 0;
      height: 100vh;
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      padding: 1rem 0.75rem;
      border-right: 1px solid var(--border);
      background: var(--surface);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.3rem 0.6rem 1.1rem;
      font-weight: 800;
      font-size: 1.15rem;
      letter-spacing: -0.01em;
      text-decoration: none;
    }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 42px;
      padding: 0 0.75rem;
      border-radius: 10px;
      text-decoration: none;
      font-weight: 600;
      color: var(--muted);
      transition:
        background var(--fast),
        color var(--fast);
    }
    .nav-item:hover {
      background: var(--surface-2);
      color: var(--text);
    }
    .nav-item[aria-current='page'] {
      background: var(--surface-2);
      color: var(--accent);
    }
    .side-foot {
      margin-top: auto;
      padding: 0.6rem;
    }
  }
</style>
