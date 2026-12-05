import { settings } from './settings.svelte.ts';

// The user guide is the repository's GitHub wiki (written in docs/wiki/), one page per topic in English
// and in German. Keep these names in step with the page files there.
const WIKI = 'https://github.com/DevEmperor/Cantional/wiki/';
const PAGES = {
  start: ['Home', 'Anleitung'],
  gettingStarted: ['Getting-started', 'Erste-Schritte'],
  cantio: ['Cantio-format', 'Das-Cantio-Format'],
  keys: ['Keyboard', 'Tastatur'],
} as const;

export type HelpTopic = keyof typeof PAGES;

/** Link to a page of the guide in the language of the interface. */
export function helpUrl(topic: HelpTopic = 'start'): string {
  const [en, de] = PAGES[topic];
  return WIKI + (settings.locale === 'de' ? de : en);
}
