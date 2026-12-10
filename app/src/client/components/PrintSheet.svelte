<script lang="ts" module>
  import { storageGet, storageSet } from '../lib/util.ts';

  /** CCLI licence numbers of the teams, kept on the device so they are also printed without a connection. */
  const LICENSES = 'cantional.ccli';
  function savedLicense(team: string): string {
    return storageGet<Record<string, string>>(LICENSES, {})[team] ?? '';
  }
  function saveLicense(team: string, n: string) {
    storageSet(LICENSES, { ...storageGet<Record<string, string>>(LICENSES, {}), [team]: n });
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../lib/api.ts';
  import { t, tn } from '../lib/i18n.svelte.ts';
  import { IconMinus, IconPlus, IconPrint } from '../lib/icons.ts';
  import { currentChoice, layOut, PAPER, printPages, type Laid, type PrintJob } from '../lib/print.ts';
  import { allProfiles } from '../lib/profiles.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { store } from '../lib/store.svelte.ts';
  import Sheet from './Sheet.svelte';

  // `setJob`: opened from a song of a set, the window can also print the whole set ("Ganzes Set").
  let { open = $bindable(false), job, setJob = null, team }: { open?: boolean; job: PrintJob | null; setJob?: PrintJob | null; team?: string } = $props();

  let wholeSet = $state(false);
  // Each time the window opens it starts with what it was opened for: the song.
  $effect(() => {
    if (open) wholeSet = false;
  });
  const active = $derived(wholeSet && setJob ? setJob : job);
  const isSet = $derived(!!active?.set);
  const songCount = $derived(active?.songs.filter((s) => !s.page).length ?? 0);
  const hasTextPages = $derived(!!active?.songs.some((s) => s.page));
  let license = $state('');
  let laid = $state<Laid | null>(null);
  let busy = $state(false);
  let preview: HTMLElement | undefined = $state();
  /** The pages are laid out here, unscaled and out of sight, so they can be measured. */
  let host: HTMLElement | undefined;

  onMount(() => {
    host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none';
    document.body.append(host);
    return () => host?.remove();
  });

  // The team's licence number for the foot of the pages: the saved one at once, then a fresh one when
  // online, so a number the owner changed is printed too.
  $effect(() => {
    if (!open || !team?.startsWith('o_')) {
      license = '';
      return;
    }
    const id = team;
    license = savedLicense(id);
    if (!store.online) return;
    api<{ org: { ccli_license: string | null } }>(`orgs/${id.slice(2)}`)
      .then((r) => {
        const n = r.org.ccli_license ?? '';
        saveLicense(id, n);
        if (team === id) license = n;
      })
      .catch(() => {});
  });

  // Lay the pages out again whenever a choice changes; a short pause collects quick clicks.
  $effect(() => {
    if (!open || !active) return;
    const choice = currentChoice();
    settings.printProfileId;
    const full = { ...active, license: license || undefined };
    busy = true;
    const timer = setTimeout(async () => {
      if (!host) return;
      laid = await layOut(host, full, choice);
      busy = false;
      show();
    }, 120);
    return () => clearTimeout(timer);
  });

  /** Small copies of the pages in the preview: one whole page in view at a time (narrow windows: a row to swipe). */
  function show() {
    if (!preview || !laid) return;
    const [pw, ph] = PAPER[laid.paper];
    const px = 96 / 25.4;
    const cs = getComputedStyle(preview);
    const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const strip = matchMedia('(max-width: 759px)').matches;
    // Pinned above the controls on tall phones, so it has to stay low there.
    const pinned = strip && matchMedia('(min-height: 700px)').matches;
    const s = strip
      ? Math.min(0.42, (pinned ? 200 : 260) / (ph * px))
      : Math.min(0.62, (preview.clientWidth - padX) / (pw * px), ((parseFloat(cs.maxHeight) || Infinity) - padY) / (ph * px));
    const style = document.createElement('style');
    style.textContent = laid.css;
    const thumbs = laid.pages.map((p) => {
      const frame = document.createElement('div');
      frame.className = 'thumb';
      frame.style.width = `${pw * px * s}px`;
      frame.style.height = `${ph * px * s}px`;
      const copy = p.cloneNode(true) as HTMLElement;
      copy.style.transform = `scale(${s})`;
      copy.style.transformOrigin = '0 0';
      frame.append(copy);
      return frame;
    });
    preview.replaceChildren(style, ...thumbs);
  }

  $effect(() => {
    if (!preview) return;
    const ro = new ResizeObserver(() => show());
    ro.observe(preview);
    return () => ro.disconnect();
  });

  function go() {
    if (!laid) return;
    printPages(laid);
  }

  const MODES = ['full', 'lyrics', 'chords'] as const;
  const MARGINS = ['narrow', 'normal', 'wide'] as const;
  const PAPERS = ['a4', 'letter'] as const;
  const scaleText = $derived(`${Math.round(settings.printScale * 100)} %`);
  function step(d: number) {
    settings.printScale = Math.min(1.6, Math.max(0.6, Math.round((settings.printScale + d) * 10) / 10));
  }
</script>

<Sheet bind:open title={t('song.print')} wide>
  <div class="print">
    <div class="preview-wrap">
      <div class="preview" bind:this={preview} aria-label={t('print.preview')}></div>
      <p class="muted small count" aria-live="polite">{busy || !laid ? t('print.preparing') : tn('print.pages', laid.pages.length)}</p>
    </div>

    <div class="controls">
      {#if setJob}
        <div class="field">
          <span>{t('print.scope')}</span>
          <div class="segmented">
            <button type="button" aria-pressed={!wholeSet} onclick={() => (wholeSet = false)}>{t('print.scope.song')}</button>
            <button type="button" aria-pressed={wholeSet} onclick={() => (wholeSet = true)}>{t('print.scope.set')}</button>
          </div>
        </div>
      {/if}
      {#if isSet}
        <label class="field">
          <span>{t('print.what')}</span>
          <select class="input" bind:value={settings.printWhat}>
            <option value="all">{t('print.what.all')}</option>
            <option value="songs">{t('print.what.songs')}</option>
            <option value="overview">{t('print.what.overview')}</option>
          </select>
          <span class="hint">{t('print.whatHint')}</span>
        </label>
      {/if}
      <div class="field">
        <span>{t('display.content')}</span>
        <div class="segmented">
          {#each MODES as m}
            <button type="button" aria-pressed={settings.printMode === m} onclick={() => (settings.printMode = m)}>{t('display.mode.' + m)}</button>
          {/each}
        </div>
      </div>
      <label class="field">
        <span>{t('print.style')}</span>
        <select class="input" bind:value={settings.printProfileId}>
          {#each allProfiles() as p (p.id)}<option value={p.id}>{p.builtin ? t('profile.' + p.id) : p.name}</option>{/each}
        </select>
      </label>
      <div class="field">
        <span>{t('display.size')}</span>
        <div class="row">
          <button type="button" class="icon-btn" onclick={() => step(-0.1)} aria-label={t('display.smaller')}><IconMinus size={20} /></button>
          <span class="grow center">{scaleText}</span>
          <button type="button" class="icon-btn" onclick={() => step(0.1)} aria-label={t('display.larger')}><IconPlus size={20} /></button>
        </div>
      </div>
      <div class="field">
        <span>{t('print.columns')}</span>
        <div class="segmented">
          {#each [0, 1, 2, 3] as c}
            <button type="button" aria-pressed={settings.printColumns === c} onclick={() => (settings.printColumns = c)}>{c ? c : t('print.columnsStyle')}</button>
          {/each}
        </div>
      </div>
      <label class="switch"><span class="text">{t('print.fit')}<small>{t('print.fitHint')}</small></span><input type="checkbox" bind:checked={settings.printFit} /></label>
      {#if isSet && songCount > 1}
        <label class="switch" class:off={settings.printFit}>
          <span class="text">{t('print.continuous')}<small>{settings.printFit ? t('print.continuousOff') : t('print.continuousHint')}</small></span>
          <input type="checkbox" bind:checked={settings.printContinuous} disabled={settings.printFit} />
        </label>
      {/if}
      {#if hasTextPages && settings.printWhat !== 'overview'}
        <label class="switch"><span class="text">{t('print.textPages')}<small>{t('print.textPagesHint')}</small></span><input type="checkbox" bind:checked={settings.printTextPages} /></label>
      {/if}
      <label class="switch"><span class="text">{t('print.header')}<small>{isSet ? t('print.headerHintSet') : t('print.headerHint')}</small></span><input type="checkbox" bind:checked={settings.printHeader} /></label>
      <label class="switch"><span class="text">{t('notes.print')}<small>{t('print.notesHint')}</small></span><input type="checkbox" bind:checked={settings.printNotes} /></label>
      <div class="pair">
        <div class="field">
          <span>{t('print.margins')}</span>
          <div class="segmented">
            {#each MARGINS as m}
              <button type="button" aria-pressed={settings.printMargin === m} onclick={() => (settings.printMargin = m)}>{t('print.margin.' + m)}</button>
            {/each}
          </div>
        </div>
        <div class="field">
          <span>{t('print.paper')}</span>
          <div class="segmented">
            {#each PAPERS as p}
              <button type="button" aria-pressed={settings.printPaper === p} onclick={() => (settings.printPaper = p)}>{t('print.paper.' + p)}</button>
            {/each}
          </div>
        </div>
      </div>
      <p class="hint">{t('print.paperHint')}</p>
    </div>
  </div>
  {#snippet footer()}
    <button class="btn" onclick={() => (open = false)}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={go} disabled={!laid || busy}><IconPrint size={18} />{t('print.go')}</button>
  {/snippet}
</Sheet>

<style>
  /* Wide windows: the controls at the left, the pages at the right. Phones: the pages as a row on top. */
  .print {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s4);
  }
  @media (min-width: 760px) {
    .print {
      grid-template-columns: minmax(280px, 360px) minmax(0, 1fr);
      gap: var(--s5);
    }
    .preview-wrap {
      order: 2;
    }
    .preview {
      flex-direction: column;
      align-items: center;
      max-height: 62vh;
      overflow-y: auto;
      overflow-x: hidden;
    }
  }
  .preview {
    display: flex;
    gap: var(--s3);
    overflow-x: auto;
    padding: var(--s3);
    border-radius: var(--r);
    background: var(--surface-3);
    min-height: 120px;
  }
  .preview :global(.thumb) {
    flex: none;
    overflow: hidden;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  }
  /* Tall phones: the pages stay in view while the options below scroll, so each change shows at once.
     The negative offset covers the sheet body's top padding, whichever edge the browser sticks to. */
  @media (max-width: 759px) and (min-height: 700px) {
    .preview-wrap {
      position: sticky;
      top: calc(-1 * var(--s2));
      z-index: 2;
      margin-top: calc(-1 * var(--s2));
      padding: var(--s2) 0;
      background: var(--surface);
    }
    .count {
      margin-top: var(--s1);
    }
  }
  /* Auto margins centre a short row without cutting off the start of a long one (unlike justify-content). */
  @media (max-width: 759px) {
    .preview :global(.thumb:first-of-type) {
      margin-left: auto;
    }
    .preview :global(.thumb:last-of-type) {
      margin-right: auto;
    }
  }
  .count {
    margin: var(--s2) 0 0;
    text-align: center;
  }
  .controls .field {
    margin-bottom: var(--s3);
  }
  .controls .switch {
    padding: var(--s2) 0;
  }
  /* Very narrow phones: the choices share the width and may wrap, instead of scrolling sideways. */
  @media (max-width: 400px) {
    .controls .segmented {
      width: 100%;
    }
    .controls .segmented button {
      white-space: normal;
      padding: var(--s1) var(--s2);
      line-height: 1.2;
    }
  }
  .switch.off .text {
    color: var(--muted);
  }
  .pair {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s4);
  }
  .center {
    text-align: center;
    font-weight: 700;
  }
  .controls > .hint:last-child {
    margin: 0;
  }
</style>
