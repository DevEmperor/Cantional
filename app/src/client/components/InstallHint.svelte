<script lang="ts">
  import { t } from '../lib/i18n.svelte.ts';
  import { IconInstall, IconShareIos } from '../lib/icons.ts';
  import { dismissInstall, install, promptInstall } from '../lib/install.svelte.ts';

  let { dismissible = false }: { dismissible?: boolean } = $props();
</script>

<div class="notice install">
  <span class="icon" aria-hidden="true"><IconInstall size={22} /></span>
  <div class="grow">
    <strong>{t('install.title')}</strong>
    {#if install.prompt}
      <p>{t('install.text')}</p>
    {:else}
      <p>
        {t('install.ios1')}<span class="share"><IconShareIos size={15} />{t('install.share')}</span>{t('install.ios2')}
      </p>
    {/if}
  </div>
  <div class="row">
    {#if dismissible}<button class="btn small" onclick={dismissInstall}>{t('install.later')}</button>{/if}
    {#if install.prompt}<button class="btn small primary" onclick={promptInstall}>{t('install.button')}</button>{/if}
  </div>
</div>

<style>
  /* Icon beside the text, buttons under the text, at every width. */
  .install {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    gap: var(--s3) var(--s4);
  }
  .icon {
    flex: none;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: var(--r);
    background: var(--accent-soft);
    color: var(--accent);
  }
  p {
    margin: 2px 0 0;
  }
  .share {
    font-weight: 700;
    white-space: nowrap;
  }
  .share :global(svg) {
    margin-right: 3px;
    vertical-align: -2px;
  }
  .row {
    grid-column: 2;
    justify-self: start;
  }
</style>
