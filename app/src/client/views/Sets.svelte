<script lang="ts">
  import type { SetData } from '@cantional/sync';
  import RoomChips from '../components/RoomChips.svelte';
  import { formatDate, t, tn } from '../lib/i18n.svelte.ts';
  import { IconPlus } from '../lib/icons.ts';
  import { navigate } from '../lib/router.svelte.ts';
  import { createSet } from '../lib/songs.ts';
  import { store } from '../lib/store.svelte.ts';
  import { todayIso } from '../lib/util.ts';

  const today = todayIso();
  let showPast = $state(false);
  const room = $derived(store.activeRoom);
  const canWrite = $derived(store.canWrite(room, 'set'));

  const sets = $derived.by(() => {
    store.version;
    return store.list<SetData>(room, 'set').sort((a, b) => (a.data?.date ?? '9999').localeCompare(b.data?.date ?? '9999'));
  });
  const upcoming = $derived(sets.filter((s) => !s.data?.date || s.data.date >= today));
  const past = $derived(sets.filter((s) => s.data?.date && s.data.date < today).reverse());

  function add() {
    navigate(`/set/${room}/${createSet(room, t('sets.newTitle'), today)}`);
  }
</script>

<div class="page">
  <header class="page-head">
    <h1>{t('nav.sets')}</h1>
    {#if canWrite}<div class="actions"><button class="btn primary" onclick={add}><IconPlus size={18} />{t('sets.new')}</button></div>{/if}
  </header>
  <RoomChips bind:value={store.activeRoom} />

  {#snippet row(s: (typeof sets)[number], dim = false)}
    <li>
      <a class="list-row set" class:dim href={`/set/${room}/${s.id}`}>
        <span class="date">
          {#if s.data?.date}
            <span class="d">{formatDate(s.data.date, { day: 'numeric' })}</span>
            <span class="m">{formatDate(s.data.date, { month: 'short' })}</span>
          {:else}
            <span class="m">{t('sets.noDateShort')}</span>
          {/if}
        </span>
        <span class="grow">
          <span class="title set-title">{s.data?.title}</span>
          <span class="sub">
            {s.data?.date ? formatDate(s.data.date, { weekday: 'long' }) : t('sets.noDate')}{s.data?.time ? `, ${s.data.time}` : ''}
          </span>
        </span>
        <span class="muted small count">{tn('sets.songs', s.data?.items.filter((i) => i.type === 'song').length ?? 0)}</span>
      </a>
    </li>
  {/snippet}

  <section class="section first">
    <h2>{t('sets.upcoming')}</h2>
    {#if upcoming.length}
      <ul class="list divided">{#each upcoming as s (s.id)}{@render row(s)}{/each}</ul>
    {:else}
      <div class="empty">
        <h2>{t('sets.noneTitle')}</h2>
        <p>{t('sets.none')}</p>
        {#if canWrite}<div class="row"><button class="btn primary" onclick={add}><IconPlus size={18} />{t('sets.new')}</button></div>{/if}
      </div>
    {/if}
  </section>

  {#if past.length}
    <section class="section">
      <button class="btn quiet" onclick={() => (showPast = !showPast)} aria-expanded={showPast}>{showPast ? t('sets.hidePast') : t('sets.showPast', { n: past.length })}</button>
      {#if showPast}<ul class="list divided">{#each past as s (s.id)}{@render row(s, true)}{/each}</ul>{/if}
    </section>
  {/if}
</div>

<style>
  .first {
    margin-top: var(--s5);
  }
  .set {
    min-height: 76px;
  }
  .set.dim .date {
    background: var(--surface-2);
    color: var(--muted);
  }
  .date {
    display: grid;
    place-items: center;
    align-content: center;
    width: 52px;
    height: 52px;
    border-radius: var(--r);
    background: var(--accent-soft);
    color: var(--accent);
    line-height: 1;
    gap: 3px;
    flex: none;
  }
  .d {
    font-weight: 700;
    font-size: 1.25rem;
  }
  .m {
    font-size: 0.75rem;
    font-weight: 700;
  }
  .set-title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.08rem;
  }
  .count {
    white-space: nowrap;
  }
  @media (max-width: 420px) {
    .count {
      display: none;
    }
  }
</style>
