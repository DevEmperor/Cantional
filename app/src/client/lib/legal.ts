import { settings } from './settings.svelte.ts';

/**
 * Imprint, privacy policy and terms of use. The texts are Markdown files in the repository's legal/
 * folder (the German ones are binding); the app shows the same files as its own pages.
 */
export type LegalDoc = 'imprint' | 'privacy' | 'terms';

/** The page addresses: German and English for each text. */
export const LEGAL_PATHS: Record<LegalDoc, { de: string; en: string }> = {
  imprint: { de: '/impressum', en: '/imprint' },
  privacy: { de: '/datenschutz', en: '/privacy' },
  terms: { de: '/nutzungsbedingungen', en: '/terms' },
};

/** Which text and language a path shows, or null. */
export function legalRoute(path: string): { doc: LegalDoc; lang: 'de' | 'en' } | null {
  for (const [doc, p] of Object.entries(LEGAL_PATHS) as Array<[LegalDoc, { de: string; en: string }]>) {
    if (path === p.de) return { doc, lang: 'de' };
    if (path === p.en) return { doc, lang: 'en' };
  }
  return null;
}

/** The address of a text in the language of the interface. */
export function legalHref(doc: LegalDoc): string {
  return LEGAL_PATHS[doc][settings.locale === 'de' ? 'de' : 'en'];
}
