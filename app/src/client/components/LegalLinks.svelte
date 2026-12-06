<script lang="ts">
  import { t } from '../lib/i18n.svelte.ts';
  import { legalHref } from '../lib/legal.ts';
</script>

<!-- Imprint, privacy policy and terms of use: at the foot of the start page and the sign-in pages. -->
<nav class="legal-links" aria-label={t('legal.title')}>
  <a href={legalHref('imprint')}>{t('legal.imprint')}</a>
  <a href={legalHref('privacy')}>{t('legal.privacy')}</a>
  <a href={legalHref('terms')}>{t('legal.terms')}</a>
</nav>

<style>
  .legal-links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 var(--s4);
    margin-top: var(--s6);
    font-size: 0.85rem;
  }
  /* Tall enough to tap, quiet enough not to compete with the page. */
  .legal-links a {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    color: var(--muted);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .legal-links a:hover {
    color: var(--text);
  }
</style>
