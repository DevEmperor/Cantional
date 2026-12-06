<script lang="ts">
  import { onDestroy } from 'svelte';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconMetronome, IconMinus, IconPlus } from '../lib/icons.ts';
  import { METERS, MetronomeEngine, TapTempo, accentPattern, groupingsFor, meterText, parseMeter } from '../lib/metronome.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import Sheet from './Sheet.svelte';

  let {
    songKey,
    tempo,
    time,
    bpm: ownBpm,
    meter: ownMeter,
    onchange,
    compact = false,
  }: {
    /** Identifies the song: a new song stops the click. */
    songKey: string;
    /** Tempo and time signature written in the song. */
    tempo?: number;
    time?: string;
    /** Personal values, if set. */
    bpm?: number;
    meter?: string;
    onchange: (patch: { bpm?: number; meter?: string }) => void;
    /** Small screens: the toolbar button only shows while the click runs. */
    compact?: boolean;
  } = $props();

  const songBpm = $derived(tempo ?? 100);
  const songMeter = $derived(meterText(parseMeter(time)));
  const bpm = $derived(ownBpm ?? songBpm);
  const meter = $derived(parseMeter(ownMeter ?? time));
  const pattern = $derived(accentPattern(meter));
  const beats = $derived(pattern.length);
  /** Offered signatures, plus the song's own if it is an unusual one. */
  const meters = $derived([...METERS, ...(METERS.includes(`${meter.n}/${meter.d}` as (typeof METERS)[number]) ? [] : [`${meter.n}/${meter.d}`])]);
  const groupings = $derived(groupingsFor(meter.n, meter.d));

  function setMeter(text: string) {
    const v = meterText(parseMeter(text));
    onchange({ meter: v === songMeter && time ? undefined : v });
  }

  const engine = new MetronomeEngine();
  const tapper = new TapTempo();
  let running = $state(false);
  let counting = $state(false);
  let beat = $state(-1);
  let flash = $state(0);
  let open = $state(false);

  engine.onBeat = (b) => {
    beat = b;
    if (settings.metroFlash) flash = pattern[b] === 2 ? 2 : 1;
    setTimeout(() => (flash = 0), 110);
  };
  engine.onEnd = () => {
    running = false;
    counting = false;
    beat = -1;
  };
  $effect(() => {
    engine.bpm = bpm;
    engine.pattern = pattern;
    engine.sound = settings.metroSound;
  });

  async function start(countIn = false) {
    counting = countIn;
    running = true;
    await engine.start(countIn ? beats : 0);
  }
  function stop() {
    engine.stop();
    running = false;
    counting = false;
    beat = -1;
  }
  function setBpm(v: number) {
    const n = Math.round(Math.min(300, Math.max(20, v)));
    onchange({ bpm: n === songBpm && tempo ? undefined : n });
  }
  function tap() {
    const v = tapper.tap();
    if (v) setBpm(v);
  }

  // Another song: the click stops, so nobody plays on in the wrong tempo.
  let lastSong = '';
  $effect(() => {
    if (lastSong && songKey !== lastSong) stop();
    lastSong = songKey;
  });
  onDestroy(stop);

  export function openSheet() {
    open = true;
  }
</script>

<button class="tool metro" class:running class:hide-sm={compact && !running} onclick={() => (open = true)} aria-label={t('metro.title')}>
  <IconMetronome size={20} />
  {#if running && beats <= 6}
    <span class="dots" aria-hidden="true">{#each { length: beats } as _, i}<span class="dot" class:on={beat === i} class:one={i === 0}></span>{/each}</span>
  {:else if running}
    <span class="beat-no" class:strong={pattern[beat] === 2} aria-hidden="true">{beat + 1}</span>
  {:else}
    <!-- A value like the key, not a name: it stays when the bar shows icons only (but not on phones). -->
    <span class="tool-label tool-value">{bpm}</span>
  {/if}
</button>

{#if flash}<div class="flash" class:strong={flash === 2} aria-hidden="true"></div>{/if}

<Sheet bind:open title={t('metro.title')}>
  <div class="tempo">
    <button class="icon-btn big" onclick={() => setBpm(bpm - 1)} aria-label={t('metro.slower')}><IconMinus size={24} /></button>
    <div class="value"><strong>{bpm}</strong><span>{t('metro.bpm')}</span></div>
    <button class="icon-btn big" onclick={() => setBpm(bpm + 1)} aria-label={t('metro.faster')}><IconPlus size={24} /></button>
  </div>
  <input class="slider" type="range" min="30" max="240" step="1" value={bpm} oninput={(e) => setBpm(Number((e.currentTarget as HTMLInputElement).value))} aria-label={t('metro.tempo')} />
  <div class="row tap-row">
    <button class="btn grow" onclick={tap}>{t('metro.tap')}</button>
    {#if ownBpm !== undefined && tempo}
      <button class="btn quiet" onclick={() => onchange({ bpm: undefined })}>{t('metro.songTempo', { n: tempo })}</button>
    {/if}
  </div>

  <div class="field">
    <span>{t('metro.meter')}</span>
    <div class="meters" role="radiogroup" aria-label={t('metro.meter')}>
      {#each meters as m}
        <button role="radio" aria-checked={`${meter.n}/${meter.d}` === m} onclick={() => setMeter(m)}>{m}</button>
      {/each}
    </div>
  </div>
  {#if groupings.length > 1}
    <div class="field">
      <span>{t('metro.grouping')}</span>
      <div class="segmented">
        {#each groupings as g}
          <button aria-pressed={meter.groups.join('+') === g.join('+')} onclick={() => setMeter(`${meter.n}/${meter.d}:${g.join('+')}`)}>{g.join(' + ')}</button>
        {/each}
      </div>
    </div>
  {/if}
  <div class="beats" aria-hidden="true">
    {#each meter.groups as g, gi}
      <span class="group">
        {#each { length: g } as _, i}
          {@const idx = meter.groups.slice(0, gi).reduce((a, b) => a + b, 0) + i}
          <span class="beat" class:on={beat === idx} class:one={pattern[idx] === 2} class:accent={pattern[idx] === 1}></span>
        {/each}
      </span>
    {/each}
  </div>
  <p class="hint unit">{t('metro.unit', { unit: t(meter.d === 8 ? 'metro.eighths' : meter.d === 2 ? 'metro.halves' : 'metro.quarters') })}</p>

  <label class="switch"><span class="text">{t('metro.sound')}<small>{t('metro.soundHint')}</small></span><input type="checkbox" bind:checked={settings.metroSound} /></label>
  <label class="switch"><span class="text">{t('metro.flash')}<small>{t('metro.flashHint')}</small></span><input type="checkbox" bind:checked={settings.metroFlash} /></label>

  {#snippet footer()}
    {#if running}
      <button class="btn primary" onclick={stop}>{counting ? t('metro.countingIn') : t('metro.stop')}</button>
    {:else}
      <button class="btn" onclick={() => start(true)}>{t('metro.countIn')}</button>
      <button class="btn primary" onclick={() => start()}>{t('metro.start')}</button>
    {/if}
  {/snippet}
</Sheet>

<style>
  .metro {
    font-variant-numeric: tabular-nums;
  }
  .metro.running {
    color: var(--accent);
  }
  .dots {
    display: inline-flex;
    gap: 3px;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--border-strong);
  }
  .dot.on {
    background: var(--accent);
  }
  .dot.one.on {
    transform: scale(1.3);
  }
  .beat-no {
    min-width: 2ch;
    font-variant-numeric: tabular-nums;
  }
  .beat-no.strong {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .flash {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: calc(5px + env(safe-area-inset-top));
    background: var(--accent);
    opacity: 0.6;
    z-index: 50;
    pointer-events: none;
  }
  .flash.strong {
    height: calc(9px + env(safe-area-inset-top));
    opacity: 1;
  }
  .tempo {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--s5);
    margin: var(--s2) 0 var(--s3);
  }
  .big {
    width: 56px;
    height: 56px;
    border: 1px solid var(--border-strong);
    border-radius: 50%;
  }
  .value {
    display: grid;
    justify-items: center;
    min-width: 5ch;
  }
  .value strong {
    font-size: 3rem;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .value span {
    color: var(--muted);
    font-size: 0.85rem;
    font-weight: 700;
  }
  .slider {
    width: 100%;
    min-height: 32px;
    margin: 0 0 var(--s3);
    accent-color: var(--accent);
  }
  .tap-row {
    margin-bottom: var(--s5);
  }
  .meters {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
    padding: 3px;
    border-radius: var(--r);
    background: var(--surface-2);
    border: 1px solid var(--border);
  }
  .meters button {
    min-height: calc(36px * var(--ui));
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--muted);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }
  .meters button[aria-checked='true'] {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
  }
  .beats {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--s2) var(--s5);
    margin: var(--s2) 0 var(--s2);
  }
  .group {
    display: flex;
    gap: var(--s2);
  }
  .beat {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid var(--border-strong);
  }
  .beat.one,
  .beat.accent {
    border-color: var(--accent);
  }
  .beat.accent:not(.on) {
    border-style: dashed;
  }
  .unit {
    text-align: center;
    margin: 0 0 var(--s4);
  }
  .beat.on {
    background: var(--accent);
    border-color: var(--accent);
  }
</style>
