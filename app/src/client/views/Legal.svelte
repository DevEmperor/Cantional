<script lang="ts">
  // The files themselves, from the repository's legal/ folder: one text for GitHub and for the app.
  import impressum from '../../../../legal/impressum.md?raw';
  import imprint from '../../../../legal/imprint.md?raw';
  import datenschutz from '../../../../legal/datenschutz.md?raw';
  import privacy from '../../../../legal/privacy.md?raw';
  import nutzungsbedingungen from '../../../../legal/nutzungsbedingungen.md?raw';
  import terms from '../../../../legal/terms.md?raw';
  import { LEGAL_PATHS, type LegalDoc } from '../lib/legal.ts';
  import { markdown } from '../lib/markdown.ts';

  let { doc, lang }: { doc: LegalDoc; lang: 'de' | 'en' } = $props();

  const TEXTS: Record<LegalDoc, { de: string; en: string }> = {
    imprint: { de: impressum, en: imprint },
    privacy: { de: datenschutz, en: privacy },
    terms: { de: nutzungsbedingungen, en: terms },
  };
  const html = $derived(markdown(TEXTS[doc][lang]));
  const other = $derived(lang === 'de' ? 'en' : 'de');
</script>

<div class="page legal" lang={lang}>
  <!-- The other language: written in that language, so its readers find it. -->
  <p class="switch-lang"><a class="text-link" href={LEGAL_PATHS[doc][other]} hreflang={other} lang={other}>{other === 'en' ? 'English' : 'Deutsch'}</a></p>
  <article class="text">{@html html}</article>
</div>

<style>
  .legal {
    max-width: 760px;
  }
  .switch-lang {
    display: flex;
    justify-content: flex-end;
    margin: 0;
  }
  /* German legal words are long ("Auftragsverarbeitungsvertrag"): break them at syllables on phones. */
  .text {
    line-height: 1.6;
    -webkit-hyphens: auto;
    hyphens: auto;
    overflow-wrap: break-word;
  }
  .text :global(h1) {
    font-family: var(--font-title);
    font-size: clamp(1.4rem, 7vw, 1.8rem);
    line-height: 1.2;
    margin: 0 0 var(--s4);
  }
  .text :global(h2) {
    font-size: 1.15rem;
    margin: var(--s6) 0 var(--s2);
  }
  .text :global(p),
  .text :global(ul) {
    margin: 0 0 var(--s3);
  }
  .text :global(ul) {
    padding-left: 1.3em;
  }
  .text :global(li) {
    margin-bottom: var(--s2);
  }
  .text :global(a) {
    color: var(--accent);
    text-underline-offset: 3px;
    overflow-wrap: anywhere;
    /* An address must not gain a hyphen that is not part of it. */
    -webkit-hyphens: manual;
    hyphens: manual;
  }
  .text :global(code) {
    font-size: 0.92em;
    padding: 0.05em 0.3em;
    border-radius: 4px;
    background: var(--surface-2);
  }
</style>
