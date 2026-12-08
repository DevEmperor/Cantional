/**
 * Style profiles: how each element of a chart looks. A profile is plain JSON, becomes CSS
 * custom properties, and changing it never re-renders the song.
 */

export type FontId = 'hyperlegible' | 'literata' | 'system' | 'humanist' | 'serif' | 'rounded' | 'condensed' | 'mono';

export const FONTS: Record<FontId, { stack: string; stretch?: string }> = {
  // Shipped with the Cantional app; other programs fall back to the next font.
  hyperlegible: { stack: '"Atkinson Hyperlegible Next", "Atkinson Hyperlegible", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  literata: { stack: 'Literata, "Iowan Old Style", "Palatino Linotype", Georgia, serif' },
  system: { stack: 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", Ubuntu, Cantarell, "Helvetica Neue", Arial, sans-serif' },
  humanist: { stack: '"Avenir Next", Avenir, "Segoe UI", "Source Sans 3", "Source Sans Pro", "Noto Sans", "Open Sans", sans-serif' },
  serif: { stack: '"Iowan Old Style", "Palatino Linotype", Palatino, "Noto Serif", "Source Serif 4", Georgia, "Times New Roman", serif' },
  rounded: { stack: 'ui-rounded, "SF Pro Rounded", Nunito, "Varela Round", "Arial Rounded MT Bold", system-ui, sans-serif' },
  condensed: { stack: '"Roboto Condensed", "Arial Narrow", "Helvetica Neue", "Liberation Sans Narrow", "Noto Sans", sans-serif', stretch: 'condensed' },
  mono: { stack: 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", "DejaVu Sans Mono", monospace' },
};

export interface ElementStyle {
  visible: boolean;
  font: FontId;
  /** Relative to the page font size (1 = same). */
  size: number;
  color: string;
  background: string;
  weight: number;
  italic: boolean;
  uppercase: boolean;
}

export type StyledSection = 'intro' | 'verse' | 'prechorus' | 'chorus' | 'bridge' | 'interlude' | 'instrumental' | 'outro' | 'tag' | 'other';

export const STYLED_SECTIONS: StyledSection[] = ['intro', 'verse', 'prechorus', 'chorus', 'bridge', 'interlude', 'instrumental', 'outro', 'tag', 'other'];

export interface SectionStyle {
  background: string;
  /** Colour of a bar on the left edge ('' = none). */
  accent: string;
  /** Indent in em. */
  indent: number;
}

export interface StyleProfile {
  id: string;
  name: string;
  builtin?: boolean;
  page: {
    background: string;
    color: string;
    font: FontId;
    /** Base font size in px. */
    size: number;
    lineHeight: number;
    /** 0 = automatic (as many columns of `columnWidth` as fit), otherwise a fixed count. */
    columns: number;
    /** Minimum column width in em for automatic columns. */
    columnWidth: number;
    padding: number;
    /** Space between sections in em. */
    sectionGap: number;
  };
  title: ElementStyle;
  meta: ElementStyle;
  label: ElementStyle & { mode: 'full' | 'short' };
  lyrics: ElementStyle;
  chord: ElementStyle & { position: 'above' | 'inline' };
  comment: ElementStyle;
  cue: ElementStyle;
  translation: ElementStyle;
  /** The song map above the song ("I S1 R S2 …"); "visible" switches it on and off. */
  map: ElementStyle;
  /** Who sings the next lines ({voice: …}). */
  voice: ElementStyle;
  /** Dynamic markings ({dynamics: p < ff …}): the font is that of the markings "mf", "ff". */
  dynamics: ElementStyle;
  sections: Record<StyledSection, SectionStyle>;
}

const el = (o: Partial<ElementStyle> = {}): ElementStyle => ({
  visible: true,
  font: 'hyperlegible',
  size: 1,
  color: '',
  background: '',
  weight: 400,
  italic: false,
  uppercase: false,
  ...o,
});

const plainSections = (): Record<StyledSection, SectionStyle> =>
  Object.fromEntries(STYLED_SECTIONS.map((s) => [s, { background: '', accent: '', indent: 0 }])) as Record<StyledSection, SectionStyle>;

/*
 * The built-in styles share one colour language, so every kind of hint is recognised at a glance:
 * chords red (yellow on stage), section names slate, comments amber, instrument cues blue,
 * who sings teal, dynamics violet, translations grey. Chorus and bridge get a soft tinted block with a
 * bar, the parts the band returns to; pre-chorus and tags a bar only. Generous line height and space
 * between sections keep the chart calm.
 */
export function lightProfile(): StyleProfile {
  const sections = plainSections();
  sections.chorus = { background: '#fcf3f2', accent: '#c62828', indent: 0.9 };
  sections.prechorus = { background: '', accent: '#e3a008', indent: 0.9 };
  sections.bridge = { background: '#f2f5fa', accent: '#7c8db0', indent: 0.9 };
  sections.tag = { background: '', accent: '#a78bfa', indent: 0.9 };
  return {
    id: 'light',
    name: 'Hell',
    builtin: true,
    page: { background: '#ffffff', color: '#1b1b1f', font: 'hyperlegible', size: 19, lineHeight: 1.45, columns: 0, columnWidth: 24, padding: 28, sectionGap: 1.5 },
    title: el({ font: 'literata', size: 1.6, weight: 600 }),
    meta: el({ size: 0.8, color: '#6b6b76' }),
    label: { ...el({ size: 0.76, weight: 700, color: '#5b6273' }), mode: 'full' },
    lyrics: el(),
    chord: { ...el({ size: 0.92, weight: 700, color: '#c62828' }), position: 'above' },
    comment: el({ size: 0.88, italic: true, color: '#a15c07' }),
    cue: el({ size: 0.84, color: '#1d64c8' }),
    translation: el({ size: 0.92, italic: true, color: '#6b6b76' }),
    // Without its own colour the map takes the colour of the section names.
    map: el({ size: 0.72, weight: 700 }),
    voice: el({ size: 0.74, weight: 700, uppercase: true, color: '#0f766e' }),
    dynamics: el({ font: 'literata', size: 0.88, weight: 700, italic: true, color: '#7c3aed' }),
    sections,
  };
}

export function darkProfile(): StyleProfile {
  const p = lightProfile();
  p.id = 'dark';
  p.name = 'Dunkel';
  p.page.background = '#121215';
  p.page.color = '#ececf1';
  p.meta.color = '#a1a1aa';
  p.label.color = '#a3aab8';
  p.chord.color = '#ff8178';
  p.comment.color = '#f2b84b';
  p.cue.color = '#7ab4ff';
  p.translation.color = '#a1a1aa';
  p.voice.color = '#4fd1c5';
  p.dynamics.color = '#b9a2ff';
  p.sections.chorus = { background: '#21171a', accent: '#ff8178', indent: 0.9 };
  p.sections.prechorus = { background: '', accent: '#c99a2e', indent: 0.9 };
  p.sections.bridge = { background: '#171c24', accent: '#7f90b3', indent: 0.9 };
  p.sections.tag = { background: '', accent: '#8b74d9', indent: 0.9 };
  return p;
}

export function stageProfile(): StyleProfile {
  const p = darkProfile();
  p.id = 'stage';
  p.name = 'Bühne';
  p.page.background = '#000000';
  p.page.color = '#ffffff';
  p.page.size = 24;
  p.page.columnWidth = 20;
  p.page.sectionGap = 1.6;
  p.chord.color = '#ffd24a';
  p.chord.size = 1;
  p.label.color = '#ffd24a';
  p.label.mode = 'short';
  p.meta.visible = true;
  p.comment.color = '#ffb454';
  p.cue.color = '#6cb6ff';
  p.voice.color = '#5eead4';
  p.dynamics.color = '#c4b5fd';
  p.sections.chorus = { background: '#161616', accent: '#ffd24a', indent: 0.9 };
  p.sections.prechorus = { background: '', accent: '#8a6d1f', indent: 0.9 };
  p.sections.bridge = { background: '#0f1218', accent: '#ffffff', indent: 0.9 };
  p.sections.tag = { background: '', accent: '#8b74d9', indent: 0.9 };
  return p;
}

/**
 * Paper: black and grey only, so it prints well in black and white; tighter to fit the page.
 * 14 px is 10.5 pt on paper: readable from a music stand, and most lines still fit a column of an A4 page.
 */
export function printProfile(): StyleProfile {
  const p = lightProfile();
  p.id = 'print';
  p.name = 'Druck';
  p.page.size = 14;
  p.page.padding = 0;
  p.page.columns = 2;
  p.page.lineHeight = 1.35;
  p.page.sectionGap = 1.1;
  p.chord.color = '#000000';
  p.label.color = '#000000';
  p.comment.color = '#3f3f46';
  p.cue.color = '#000000';
  p.voice.color = '#000000';
  p.dynamics.color = '#000000';
  p.translation.color = '#52525b';
  p.map.visible = false;
  for (const s of STYLED_SECTIONS) p.sections[s] = { background: '', accent: s === 'chorus' ? '#000000' : s === 'bridge' ? '#8a8a93' : '', indent: s === 'chorus' || s === 'bridge' ? 0.9 : 0 };
  return p;
}

export const BUILTIN_PROFILES: StyleProfile[] = [lightProfile(), darkProfile(), stageProfile(), printProfile()];

const COLOR_RE = /^(?:#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(?:,\s*[\d.]+%?\s*)?\)|transparent|currentcolor|[a-z]{3,20})$/i;

function color(v: unknown, fallback: string): string {
  return typeof v === 'string' && COLOR_RE.test(v.trim()) ? v.trim() : fallback;
}

function num(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function font(v: unknown, fallback: FontId): FontId {
  return typeof v === 'string' && v in FONTS ? (v as FontId) : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function cleanElement<T extends ElementStyle>(v: unknown, base: T): T {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    ...base,
    visible: bool(o.visible, base.visible),
    font: font(o.font, base.font),
    size: num(o.size, 0.4, 3, base.size),
    color: o.color === '' ? '' : color(o.color, base.color),
    background: o.background === '' ? '' : color(o.background, base.background),
    weight: num(o.weight, 100, 900, base.weight),
    italic: bool(o.italic, base.italic),
    uppercase: bool(o.uppercase, base.uppercase),
  };
}

/** Validate a profile from storage or another device; unknown or unsafe values fall back. */
export function sanitizeProfile(input: unknown, base: StyleProfile = lightProfile()): StyleProfile {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, any>;
  const page = (o.page ?? {}) as Record<string, unknown>;
  const sections = { ...base.sections };
  for (const s of STYLED_SECTIONS) {
    const v = (o.sections?.[s] ?? {}) as Record<string, unknown>;
    sections[s] = {
      background: v.background === '' ? '' : color(v.background, base.sections[s].background),
      accent: v.accent === '' ? '' : color(v.accent, base.sections[s].accent),
      indent: num(v.indent, 0, 4, base.sections[s].indent),
    };
  }
  return {
    id: typeof o.id === 'string' && /^[\w-]{1,64}$/.test(o.id) ? o.id : base.id,
    name: typeof o.name === 'string' ? o.name.slice(0, 60) : base.name,
    builtin: false,
    page: {
      background: color(page.background, base.page.background),
      color: color(page.color, base.page.color),
      font: font(page.font, base.page.font),
      size: num(page.size, 8, 72, base.page.size),
      lineHeight: num(page.lineHeight, 1, 2.5, base.page.lineHeight),
      columns: Math.round(num(page.columns, 0, 4, base.page.columns)),
      columnWidth: num(page.columnWidth, 10, 60, base.page.columnWidth),
      padding: num(page.padding, 0, 80, base.page.padding),
      sectionGap: num(page.sectionGap, 0, 4, base.page.sectionGap),
    },
    title: cleanElement(o.title, base.title),
    meta: cleanElement(o.meta, base.meta),
    label: { ...cleanElement(o.label, base.label), mode: o.label?.mode === 'short' ? 'short' : o.label?.mode === 'full' ? 'full' : base.label.mode },
    lyrics: cleanElement(o.lyrics, base.lyrics),
    chord: { ...cleanElement(o.chord, base.chord), position: o.chord?.position === 'inline' ? 'inline' : o.chord?.position === 'above' ? 'above' : base.chord.position },
    comment: cleanElement(o.comment, base.comment),
    cue: cleanElement(o.cue, base.cue),
    translation: cleanElement(o.translation, base.translation),
    map: cleanElement(o.map, base.map),
    voice: cleanElement(o.voice, base.voice),
    dynamics: cleanElement(o.dynamics, base.dynamics),
    sections,
  };
}

function elementVars(prefix: string, e: ElementStyle, inheritColor = 'inherit'): string[] {
  const f = FONTS[e.font];
  return [
    `--ct-${prefix}-display:${e.visible ? 'block' : 'none'}`,
    `--ct-${prefix}-font:${f.stack}`,
    `--ct-${prefix}-stretch:${f.stretch ?? 'normal'}`,
    `--ct-${prefix}-size:${e.size}em`,
    `--ct-${prefix}-color:${e.color || inheritColor}`,
    `--ct-${prefix}-bg:${e.background || 'transparent'}`,
    `--ct-${prefix}-weight:${e.weight}`,
    `--ct-${prefix}-style:${e.italic ? 'italic' : 'normal'}`,
    `--ct-${prefix}-transform:${e.uppercase ? 'uppercase' : 'none'}`,
  ];
}

/** CSS custom properties for a profile, scoped to `scope`. */
export function profileCss(p: StyleProfile, scope = '.ct'): string {
  const page = p.page;
  const vars = [
    `--ct-bg:${page.background}`,
    `--ct-fg:${page.color}`,
    `--ct-font:${FONTS[page.font].stack}`,
    `--ct-size:${page.size}px`,
    `--ct-lh:${page.lineHeight}`,
    `--ct-cols:${page.columns || 'auto'}`,
    `--ct-colw:${page.columns ? 'auto' : page.columnWidth + 'em'}`,
    `--ct-pad:${page.padding}px`,
    `--ct-secgap:${page.sectionGap}em`,
    ...elementVars('title', p.title),
    ...elementVars('meta', p.meta),
    ...elementVars('label', p.label),
    ...elementVars('lyr', p.lyrics),
    ...elementVars('ch', p.chord),
    ...elementVars('com', p.comment),
    ...elementVars('cue', p.cue),
    ...elementVars('tr', p.translation),
    ...elementVars('vo', p.voice),
    ...elementVars('dyn', p.dynamics),
    ...elementVars('map', p.map, 'var(--ct-label-color)'),
    // After the element's own "block": the map is a row of buttons.
    `--ct-map-display:${p.map.visible ? 'flex' : 'none'}`,
  ];
  const rules = [`${scope}{${vars.join(';')}}`];
  for (const s of STYLED_SECTIONS) {
    const st = p.sections[s];
    const sv = [
      `--ct-sec-bg:${st.background || 'transparent'}`,
      `--ct-sec-accent:${st.accent || 'transparent'}`,
      `--ct-sec-indent:${st.indent}em`,
      `--ct-sec-padv:${st.background ? '.65em' : '0'}`,
    ];
    rules.push(`${scope} .ct-t-${s}{${sv.join(';')}}`);
  }
  if (p.label.mode === 'short') rules.push(`${scope} .ct-label-full{display:none}${scope} .ct-label-short{display:inline}`);
  if (p.chord.position === 'inline') {
    rules.push(
      `${scope} .ct-c{display:inline}${scope} .ct-c .ct-ch{display:inline;padding:0 .2em 0 0;line-height:inherit;text-align:left}${scope} .ct-c .ct-ch::before{content:"["}${scope} .ct-c .ct-ch::after{content:"]"}` +
        // Chords in the line: syllables and hyphens run on as plain text.
        `${scope} .ct-syl{display:inline}${scope} .ct-c.ct-mid .ct-ch,${scope} .ct-c.ct-gap .ct-ch,${scope} .ct-c.ct-join .ct-ch,${scope} .ct-c.ct-beat .ct-ch{padding:0 .2em 0 0}`,
    );
  }
  return rules.join('\n');
}

/** Static rules shared by every profile. */
export const BASE_CSS = `
.ct{background:var(--ct-bg);color:var(--ct-fg);font-family:var(--ct-font);font-size:var(--ct-size);line-height:var(--ct-lh);padding:var(--ct-pad);-webkit-text-size-adjust:100%;text-size-adjust:100%}
.ct-head{margin:0 0 1em}
.ct-title{display:var(--ct-title-display);font-family:var(--ct-title-font);font-stretch:var(--ct-title-stretch);font-size:var(--ct-title-size);color:var(--ct-title-color);background:var(--ct-title-bg);font-weight:var(--ct-title-weight);font-style:var(--ct-title-style);text-transform:var(--ct-title-transform);margin:0;line-height:1.15}
.ct-sub,.ct-meta{display:var(--ct-meta-display);font-family:var(--ct-meta-font);font-stretch:var(--ct-meta-stretch);font-size:var(--ct-meta-size);color:var(--ct-meta-color);background:var(--ct-meta-bg);font-weight:var(--ct-meta-weight);font-style:var(--ct-meta-style);text-transform:var(--ct-meta-transform);margin-top:.3em}
.ct-meta{display:flex;flex-wrap:wrap;gap:.15em 1.1em}
.ct-version{display:inline-block;margin-right:.6em;padding:0 .5em;border:1px solid currentColor;border-radius:5px;font-weight:700;line-height:1.5;white-space:nowrap}
.ct-map{display:var(--ct-map-display);flex-wrap:wrap;gap:.85em .45em;margin:0 0 1.4em}
.ct-map-item{position:relative;font-family:var(--ct-map-font);font-stretch:var(--ct-map-stretch);font-size:var(--ct-map-size);font-weight:var(--ct-map-weight);font-style:var(--ct-map-style);text-transform:var(--ct-map-transform);line-height:1.7;border-radius:5px;padding:.15em .65em;min-width:2.7em;border:1px solid currentColor;background:var(--ct-map-bg);color:var(--ct-map-color);cursor:pointer;opacity:.85}
.ct-map-item::after{content:"";position:absolute;inset:-.42em -.2em}
.ct-map-item:hover{opacity:1}
.ct-body{column-width:var(--ct-colw);column-count:var(--ct-cols);column-gap:2.75em;column-fill:balance}
.ct-sec{break-inside:avoid;-webkit-column-break-inside:avoid;page-break-inside:avoid;display:block;margin:0 0 var(--ct-secgap);padding:var(--ct-sec-padv) .8em var(--ct-sec-padv) var(--ct-sec-indent);background:var(--ct-sec-bg);box-shadow:inset 3px 0 0 var(--ct-sec-accent);border-radius:0 6px 6px 0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ct-label{display:var(--ct-label-display);font-family:var(--ct-label-font);font-stretch:var(--ct-label-stretch);font-size:var(--ct-label-size);color:var(--ct-label-color);background:var(--ct-label-bg);font-weight:var(--ct-label-weight);font-style:var(--ct-label-style);text-transform:var(--ct-label-transform);letter-spacing:.03em;line-height:1.3;margin:0 0 .35em}
.ct-label-short{display:none}
.ct-label-end{display:inline-block;width:0;height:1.3em;vertical-align:top}
.ct-repeat{margin-left:.5em}
.ct-energy{display:inline-block;margin-left:.6em;line-height:1;vertical-align:-.05em}
.ct-energy-meter{display:block;height:.85em;width:1.1em;fill:currentColor}
.ct-energy-meter .off{opacity:.25}
.ct-line{font-family:var(--ct-lyr-font);font-stretch:var(--ct-lyr-stretch);font-size:var(--ct-lyr-size);color:var(--ct-lyr-color);background:var(--ct-lyr-bg);font-weight:var(--ct-lyr-weight);font-style:var(--ct-lyr-style);text-transform:var(--ct-lyr-transform);white-space:pre-wrap;overflow-wrap:break-word;min-height:1em}
.ct-w{white-space:nowrap}
.ct-c{display:inline-block;vertical-align:baseline;white-space:pre}
.ct-ch{font-family:var(--ct-ch-font);font-stretch:var(--ct-ch-stretch);font-size:var(--ct-ch-size);color:var(--ct-ch-color);background:var(--ct-ch-bg);font-weight:var(--ct-ch-weight);font-style:var(--ct-ch-style);text-transform:none;white-space:pre}
.ct-c .ct-ch{display:block;line-height:1.2;padding-right:.5em}
.ct-chordline .ct-ch{display:inline-block;margin-right:.9em}
.ct-beats{display:inline-block;margin-left:.95em;font-size:.95em;font-weight:700;line-height:1;opacity:.85}
.ct-dot{display:inline-block}
.ct-dot+.ct-dot{margin-left:.95em}
.ct-dot+.ct-dot-bar{margin-left:1.9em}
.ct-c.ct-bare .ct-ch{padding-right:.9em}
.ct-syl{display:flex;white-space:pre}
.ct-hy{flex:1 0 auto;text-align:center}
.ct-hy-sp{padding:0 .3em}
.ct-mid .ct-ch{text-align:center;padding:0 .5em}
.ct-join .ct-ch{padding-right:.7em}
.ct-c.ct-bare.ct-gap .ct-ch{text-align:center;padding:0 .55em}
.ct-c.ct-beat .ct-ch{padding-right:.95em}
.ct-beats-n{padding:.08em .38em;border:1px solid currentColor;border-radius:.7em}
.ct-comment{font-family:var(--ct-com-font);font-stretch:var(--ct-com-stretch);font-size:var(--ct-com-size);color:var(--ct-com-color);background:var(--ct-com-bg);font-weight:var(--ct-com-weight);font-style:var(--ct-com-style);text-transform:var(--ct-com-transform);display:var(--ct-com-display);margin:.2em 0}
.ct-comment-box{display:inline-block;border:1px solid currentColor;padding:0 .35em;margin:.1em 0}
.ct-comment-highlight{font-weight:700}
.ct-cue{font-family:var(--ct-cue-font);font-stretch:var(--ct-cue-stretch);font-size:var(--ct-cue-size);color:var(--ct-cue-color);background:var(--ct-cue-bg);font-weight:var(--ct-cue-weight);font-style:var(--ct-cue-style);text-transform:var(--ct-cue-transform);display:var(--ct-cue-display);margin:.2em 0}
.ct-cue-inst{font-weight:700}
.ct-voice{display:var(--ct-vo-display);font-family:var(--ct-vo-font);font-stretch:var(--ct-vo-stretch);font-size:var(--ct-vo-size);font-weight:var(--ct-vo-weight);font-style:var(--ct-vo-style);text-transform:var(--ct-vo-transform);color:var(--ct-vo-color);background:var(--ct-vo-bg);letter-spacing:.05em;margin:.45em 0 .1em}
.ct-dyn{display:var(--ct-dyn-display);font-size:var(--ct-dyn-size);color:var(--ct-dyn-color);background:var(--ct-dyn-bg);text-transform:var(--ct-dyn-transform);line-height:1.35;margin:.3em 0 .25em}
.ct-dyn-mark{font-family:var(--ct-dyn-font);font-stretch:var(--ct-dyn-stretch);font-weight:var(--ct-dyn-weight);font-style:var(--ct-dyn-style);font-size:1.06em;letter-spacing:.03em;padding-right:.08em}
.ct-dyn-meter{display:inline-block;height:.85em;width:1.28em;margin:0 .5em 0 .45em;vertical-align:-.04em;fill:currentColor}
.ct-dyn-meter .off{opacity:.25}
.ct-dyn-hairpin{display:inline-block;height:.7em;width:2.2em;margin:0 .4em;vertical-align:0;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round}
.ct-dyn-text{font-family:var(--ct-font);font-size:.9em;font-style:normal;font-weight:600;margin-left:.35em}
.ct-trans{font-family:var(--ct-tr-font);font-stretch:var(--ct-tr-stretch);font-size:var(--ct-tr-size);color:var(--ct-tr-color);background:var(--ct-tr-bg);font-style:var(--ct-tr-style);font-weight:var(--ct-tr-weight);text-transform:var(--ct-tr-transform);display:var(--ct-tr-display)}
.ct-trans .ct-line{font-family:inherit;font-stretch:inherit;font-size:1em;color:inherit;background:none;font-weight:inherit;font-style:inherit;text-transform:inherit}
.ct-trans:not(:first-child){margin-top:.5em}
.ct-raw{font-family:${FONTS.mono.stack};font-size:.85em;white-space:pre;overflow-x:auto;margin:0}
.ct-gap{height:.8em}
.ct-again{font-size:.85em;opacity:.7;font-style:italic}
.ct-slide{display:none}
.ct-foot{margin-top:1.4em;font-size:.65em;opacity:.7;display:flex;flex-wrap:wrap;gap:.2em 1.2em;break-inside:avoid;-webkit-column-break-inside:avoid;page-break-inside:avoid}
.ct-notes{margin:0 0 .8em}
.ct-note{display:block;break-inside:avoid;-webkit-column-break-inside:avoid;margin:.3em 0 .45em;padding:.3em .6em .35em;border-left:4px solid var(--ct-note-c);border-radius:4px;background:var(--ct-note-bg);font-family:var(--ct-font);font-size:.78em;line-height:1.35;font-weight:400;font-style:normal;text-transform:none;white-space:normal;color:inherit;cursor:pointer;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ct-note-yellow{--ct-note-c:#d99a00;--ct-note-bg:rgba(240,180,0,.16)}
.ct-note-red{--ct-note-c:#d9363e;--ct-note-bg:rgba(217,54,62,.13)}
.ct-note-blue{--ct-note-c:#2f6fdb;--ct-note-bg:rgba(47,111,219,.14)}
.ct-note-green{--ct-note-c:#1f9257;--ct-note-bg:rgba(31,146,87,.14)}
.ct-note-where{font-weight:700;margin-right:.45em}
.ct-note-by{display:block;font-size:.82em;opacity:.7;margin-top:.1em}
.ct-changed{animation:ct-flash 5s ease-out 1}
@keyframes ct-flash{0%{outline:3px solid #ffb300;outline-offset:2px}70%{outline:3px solid rgba(255,179,0,.5);outline-offset:2px}100%{outline:3px solid transparent;outline-offset:2px}}
@media (prefers-reduced-motion:reduce){.ct-changed{animation:none;outline:3px solid #ffb300}}
`;
