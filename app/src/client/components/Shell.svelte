<script lang="ts">
  import type { Snippet } from 'svelte';
  import { route } from '../lib/router.svelte.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { helpUrl } from '../lib/help.ts';
  import { IconHelp, IconHome, IconSets, IconSettings, IconShield, IconSongs, IconTeam } from '../lib/icons.ts';
  import { store } from '../lib/store.svelte.ts';
  import SyncBadge from './SyncBadge.svelte';

  let { children }: { children: Snippet } = $props();

  const items = $derived([
    { href: '/', label: t('nav.home'), icon: IconHome, match: (p: string) => p === '/' },
    { href: '/library', label: t('nav.songs'), icon: IconSongs, match: (p: string) => p.startsWith('/library') || p.startsWith('/song') },
    { href: '/sets', label: t('nav.sets'), icon: IconSets, match: (p: string) => p === '/sets' || p.startsWith('/set/') },
    { href: '/team', label: t('nav.team'), icon: IconTeam, match: (p: string) => p.startsWith('/team') },
    { href: '/settings', label: t('nav.settings'), icon: IconSettings, match: (p: string) => p.startsWith('/settings') },
    ...(store.user?.admin ? [{ href: '/admin', label: t('nav.admin'), icon: IconShield, match: (p: string) => p.startsWith('/admin') }] : []),
  ]);
</script>

<div class="shell">
  <nav class="side" aria-label={t('nav.main')}>
    <a href="/" class="brand" aria-label="Cantional">
      <img src="/icon.svg" alt="" width="30" height="30" />
      <span class="word">Cantional</span>
    </a>
    <div class="items">
      {#each items as item (item.href)}
        <a href={item.href} class="nav-item" aria-current={item.match(route.path) ? 'page' : undefined}>
          <item.icon size={21} strokeWidth={1.75} />
          <span>{item.label}</span>
        </a>
      {/each}
    </div>
    <div class="side-foot">
      <!-- The guide opens in a new tab; on phones it is under Settings. -->
      <a href={helpUrl()} class="nav-item" target="_blank" rel="noopener">
        <IconHelp size={21} strokeWidth={1.75} />
        <span>{t('nav.help')}</span>
      </a>
      <div class="sync"><SyncBadge /></div>
    </div>
  </nav>

  <main class="content">
    {@render children()}
  </main>

  <nav class="tabs" aria-label={t('nav.main')}>
    {#each items.filter((i) => i.href !== '/admin') as item (item.href)}
      <a href={item.href} class="tab" aria-current={item.match(route.path) ? 'page' : undefined}>
        <item.icon size={22} strokeWidth={1.75} />
        <span>{item.label}</span>
      </a>
    {/each}
  </nav>
</div>

<style>
  .shell {
    min-height: 100vh;
  }
  .content {
    min-width: 0;
  }
  .side {
    display: none;
  }

  /* Phones: tab bar at the bottom. */
  .tabs {
    position: fixed;
    z-index: 20;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    background: var(--surface);
    border-top: 1px solid var(--border);
    padding: 4px 4px calc(4px + env(safe-area-inset-bottom));
  }
  .tab {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    justify-content: center;
    min-height: 48px;
    padding: 6px 0 4px;
    /* Five names side by side: on phones their size follows the width of the screen (about that of
       the system's own tab bars), also when the controls are set to "large", which would cut them off. */
    font-size: min(0.72rem, 2.7vw);
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--muted);
    text-decoration: none;
    border-radius: var(--r);
  }
  .tab span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* On the narrowest phones even that does not fit: there the icons stand alone (the names stay
     for screen readers), rather than cut off. */
  @media (max-width: 359px) {
    .tab span {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
  }
  .tab[aria-current='page'] {
    color: var(--accent);
  }

  /* Tablets: narrow rail with icons and short labels. */
  @media (min-width: 720px) {
    .shell {
      display: grid;
      grid-template-columns: 88px 1fr;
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
      align-items: stretch;
      padding: 16px 8px;
      border-right: 1px solid var(--border);
      background: var(--surface);
    }
    .brand {
      display: flex;
      justify-content: center;
      padding: 4px 0 20px;
    }
    .brand .word {
      display: none;
    }
    .items {
      display: grid;
      gap: 4px;
    }
    .nav-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 10px 4px;
      border-radius: var(--r);
      font-size: 0.72rem;
      font-weight: 700;
      color: var(--muted);
      text-decoration: none;
      text-align: center;
    }
    .nav-item:hover {
      background: var(--surface-2);
      color: var(--text);
    }
    .nav-item[aria-current='page'] {
      background: var(--accent-soft);
      color: var(--accent);
    }
    .side-foot {
      margin-top: auto;
      display: grid;
      gap: 8px;
    }
    .sync {
      display: flex;
      justify-content: center;
    }
    .side-foot :global(.label) {
      display: none;
    }
  }

  /* Desktop and large tablets in landscape: full sidebar. */
  @media (min-width: 1100px) {
    .shell {
      grid-template-columns: 240px 1fr;
    }
    .side {
      padding: 20px 14px;
    }
    .brand {
      justify-content: flex-start;
      align-items: center;
      gap: 10px;
      padding: 4px 10px 24px;
      text-decoration: none;
    }
    .brand .word {
      display: inline;
      font-family: var(--font-title);
      font-weight: 600;
      font-size: 1.35rem;
      letter-spacing: -0.01em;
    }
    .nav-item {
      flex-direction: row;
      gap: 12px;
      padding: 0 12px;
      min-height: 44px;
      font-size: 0.98rem;
      text-align: left;
    }
    .sync {
      justify-content: flex-start;
      padding: 8px 12px;
    }
    .side-foot :global(.label) {
      display: inline;
    }
  }
</style>
