<script lang="ts">
  // Cantional's own colour window (instead of the browser's colour input, which looks different on every
  // system): a field for saturation and brightness, a hue bar, the hex code and the colours used last.
  import { untrack } from 'svelte';
  import { HEX_COLOR, hexToHsv, hsvToHex, normalizeHex } from '../lib/color.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import Sheet from './Sheet.svelte';

  let {
    open = $bindable(false),
    value = '#e53935',
    title,
    onpick,
  }: {
    open?: boolean;
    /** Colour to start from ("#rrggbb"). */
    value?: string;
    title?: string;
    onpick: (hex: string) => void;
  } = $props();

  let h = $state(0);
  let s = $state(1);
  let v = $state(1);
  let text = $state('');
  let start = $state('#000000');
  const current = $derived(hsvToHex(h, s, v));
  const recent = $derived(settings.recentColors.filter((c) => HEX_COLOR.test(c)));

  // Every opening starts from the colour that is in use.
  $effect(() => {
    if (open) untrack(() => load(normalizeHex(value) ?? '#e53935'));
  });

  function load(hex: string) {
    const c = hexToHsv(hex);
    // Greys have no hue: keep the hue bar where it was.
    if (c.s > 0) h = c.h;
    s = c.s;
    v = c.v;
    start = hex;
    text = hex;
  }

  function set(next: { h?: number; s?: number; v?: number }) {
    if (next.h !== undefined) h = Math.min(360, Math.max(0, next.h));
    if (next.s !== undefined) s = Math.min(1, Math.max(0, next.s));
    if (next.v !== undefined) v = Math.min(1, Math.max(0, next.v));
    text = hsvToHex(h, s, v);
  }

  function typed() {
    const hex = normalizeHex(text);
    if (!hex) return;
    const c = hexToHsv(hex);
    if (c.s > 0) h = c.h;
    s = c.s;
    v = c.v;
  }

  // ---------- Dragging ----------
  let field: HTMLDivElement | undefined = $state();
  let bar: HTMLDivElement | undefined = $state();
  let drag: 'field' | 'bar' | null = null;

  function move(e: PointerEvent) {
    if (drag === 'field' && field) {
      const r = field.getBoundingClientRect();
      set({ s: (e.clientX - r.left) / r.width, v: 1 - (e.clientY - r.top) / r.height });
    } else if (drag === 'bar' && bar) {
      const r = bar.getBoundingClientRect();
      set({ h: ((e.clientX - r.left) / r.width) * 360 });
    }
  }
  function down(e: PointerEvent, what: 'field' | 'bar') {
    drag = what;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus();
    move(e);
  }
  function up() {
    drag = null;
  }

  // Arrow keys: small steps, with Shift large ones.
  function fieldKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => set({ s: s - step }),
      ArrowRight: () => set({ s: s + step }),
      ArrowUp: () => set({ v: v + step }),
      ArrowDown: () => set({ v: v - step }),
    };
    if (moves[e.key]) {
      e.preventDefault();
      moves[e.key]();
    }
  }
  function barKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 30 : 3;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') set({ h: h - step });
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') set({ h: h + step });
    else return;
    e.preventDefault();
  }

  function apply() {
    const hex = current;
    settings.recentColors = [hex, ...settings.recentColors.filter((c) => c !== hex)].slice(0, 10);
    onpick(hex);
    open = false;
  }
</script>

<Sheet bind:open title={title ?? t('color.title')}>
  <div class="picker">
    <div
      class="field"
      bind:this={field}
      style:--hue={`hsl(${h} 100% 50%)`}
      role="slider"
      tabindex="0"
      aria-label={t('color.shade')}
      aria-valuetext={`${Math.round(s * 100)} %, ${Math.round(v * 100)} %`}
      aria-valuenow={Math.round(s * 100)}
      onpointerdown={(e) => down(e, 'field')}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      onkeydown={fieldKey}
    >
      <span class="knob" style:left="{s * 100}%" style:top="{(1 - v) * 100}%" style:background={current}></span>
    </div>

    <div
      class="bar"
      bind:this={bar}
      role="slider"
      tabindex="0"
      aria-label={t('color.hue')}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(h)}
      onpointerdown={(e) => down(e, 'bar')}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      onkeydown={barKey}
    >
      <span class="knob" style:left="{(h / 360) * 100}%" style:background={`hsl(${h} 100% 50%)`}></span>
    </div>

    <div class="row">
      <div class="preview" aria-hidden="true"><span style:background={start}></span><span style:background={current}></span></div>
      <label class="field-label">
        <span>{t('color.hex')}</span>
        <input class="input hex" bind:value={text} oninput={typed} onblur={() => (text = current)} maxlength="7" spellcheck="false" autocomplete="off" />
      </label>
    </div>

    {#if recent.length}
      <div class="recent">
        <span class="label">{t('color.recent')}</span>
        <div class="swatches">
          {#each recent as c (c)}
            <button type="button" class="sw" style:--c={c} aria-label={c} title={c} aria-pressed={c === current} onclick={() => load(c)}></button>
          {/each}
        </div>
      </div>
    {/if}
  </div>

  {#snippet footer()}
    <button class="btn" onclick={() => (open = false)}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={apply}>{t('color.apply')}</button>
  {/snippet}
</Sheet>

<style>
  .picker {
    display: grid;
    gap: var(--s4);
  }
  .field {
    position: relative;
    height: 190px;
    border-radius: var(--r);
    background:
      linear-gradient(to top, #000, rgba(0, 0, 0, 0)),
      linear-gradient(to right, #fff, rgba(255, 255, 255, 0)),
      var(--hue);
    touch-action: none;
    cursor: crosshair;
  }
  .bar {
    position: relative;
    height: 18px;
    margin: 0 9px;
    border-radius: 9px;
    background: linear-gradient(to right, #f00 0%, #ff0 16.7%, #0f0 33.3%, #0ff 50%, #00f 66.7%, #f0f 83.3%, #f00 100%);
    touch-action: none;
    cursor: pointer;
  }
  /* The bar is wider than it looks, so the ends are easy to reach. */
  .bar::before {
    content: '';
    position: absolute;
    inset: -12px -9px;
  }
  .field:focus-visible,
  .bar:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
  }
  .knob {
    position: absolute;
    width: 22px;
    height: 22px;
    margin: -11px 0 0 -11px;
    border-radius: 50%;
    border: 3px solid #fff;
    box-shadow:
      0 0 0 1px rgba(0, 0, 0, 0.3),
      0 1px 4px rgba(0, 0, 0, 0.35);
    pointer-events: none;
  }
  .bar .knob {
    top: 50%;
  }
  .row {
    display: flex;
    align-items: flex-end;
    gap: var(--s4);
  }
  .preview {
    display: flex;
    flex: none;
    width: 64px;
    height: var(--tap);
    border-radius: var(--r);
    overflow: hidden;
    box-shadow: inset 0 0 0 1px var(--border-strong);
  }
  .preview span {
    flex: 1;
  }
  .field-label {
    display: grid;
    gap: 6px;
    flex: 1;
    min-width: 0;
    font-size: 0.88rem;
    font-weight: 700;
  }
  .hex {
    font-family: inherit;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.02em;
  }
  .recent {
    display: grid;
    gap: var(--s2);
  }
  .label {
    font-size: 0.88rem;
    font-weight: 700;
  }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s2);
  }
  .sw {
    width: 32px;
    height: 32px;
    padding: 0;
    border-radius: 50%;
    border: 2px solid var(--surface);
    background: var(--c);
    box-shadow: 0 0 0 1px var(--border-strong);
    cursor: pointer;
  }
  .sw[aria-pressed='true'] {
    box-shadow: 0 0 0 2px var(--text);
  }
</style>
