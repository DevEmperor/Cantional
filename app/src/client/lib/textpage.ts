// A text page of a set (spoken words, a reading, a prayer) as chart HTML. It uses the song's frame: its
// title and details at the top (.ct-head), its text in the same column flow (.ct-body), so it turns page
// by page like a song, in the style chosen for songs, on screen and on paper.
import type { SetItem } from '@cantional/sync';
import { t, tn } from './i18n.svelte.ts';
import { markdown } from './markdown.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Who speaks, how long, and the music under it: the head of the page, and the whole of a short card. */
function head(it: SetItem): string {
  const meta = [it.who && `<span>${esc(it.who)}</span>`, it.minutes && `<span>${esc(tn('text.minutes', it.minutes))}</span>`].filter(Boolean).join('');
  return (
    `<header class="ct-head"><h1 class="ct-title">${esc(it.title || t('text.untitled'))}</h1>` +
    (meta ? `<div class="tp-meta">${meta}</div>` : '') +
    (it.music ? `<p class="tp-music"><strong>${esc(t('text.musicLabel'))}</strong> ${esc(it.music)}</p>` : '') +
    `</header>`
  );
}

/**
 * The page. `card`: only its head, for those who play the music and need to know that someone speaks now,
 * for how long and what to play under it, but not the words.
 */
export function textPageHtml(it: SetItem, card = false): string {
  const body = card ? `<p class="tp-card">${esc(t('text.cardNote'))}</p>` : markdown(it.body ?? '', { breaks: true, shift: 1 });
  return head(it) + (body ? `<div class="ct-body tp-body">${body}</div>` : '');
}

/** The first words of the text, for the line under the title in the set's list. */
export function textPreview(it: SetItem, length = 90): string {
  const plain = (it.body ?? '')
    .replace(/\(\(([^()]+)\)\)/g, '$1')
    .replace(/[*#>`]|^\s*[-•]\s|^\s*\d+[.)]\s/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > length ? plain.slice(0, length).replace(/\s+\S*$/, '') + ' …' : plain;
}

/** Text pages in the style of the chart. Scoped like the chart itself, so it serves the screen and paper. */
export const TEXT_PAGE_CSS = `
.tp-meta{display:flex;flex-wrap:wrap;gap:.15em 1.1em;margin-top:.3em;font-family:var(--ct-meta-font);font-size:var(--ct-meta-size);color:var(--ct-meta-color)}
.tp-music{margin:.55em 0 0;font-family:var(--ct-cue-font);font-size:var(--ct-cue-size);color:var(--ct-cue-color);font-style:var(--ct-cue-style)}
.tp-music strong{font-weight:700;font-style:normal}
.tp-body{font-family:var(--ct-lyr-font);font-size:var(--ct-lyr-size);color:var(--ct-lyr-color);line-height:1.5;overflow-wrap:break-word;orphans:2;widows:2}
.tp-body>*{margin:0 0 .75em}
.tp-body>:first-child{margin-top:0}
.tp-body h2,.tp-body h3,.tp-body h4{font-family:var(--ct-title-font);font-weight:var(--ct-title-weight);color:var(--ct-title-color);line-height:1.2;margin:1.1em 0 .4em;break-after:avoid;-webkit-column-break-after:avoid}
.tp-body h2{font-size:1.3em}
.tp-body h3,.tp-body h4{font-size:1.12em}
.tp-body ul,.tp-body ol{padding-left:1.4em}
.tp-body li{margin:0 0 .3em}
.tp-body blockquote,.tp-body li{break-inside:avoid;-webkit-column-break-inside:avoid}
.tp-body blockquote{margin-left:0;margin-right:0;padding:.05em 0 .05em .9em;border-left:3px solid var(--ct-meta-color);font-style:italic}
.tp-body .dir{font-style:italic;color:var(--ct-meta-color)}
.tp-body .tp-card{font-style:italic;color:var(--ct-meta-color)}
.tp-body a{color:inherit}
`;
