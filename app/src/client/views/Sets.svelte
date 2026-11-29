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
    const id = createSet(room, t('sets.newTitle'), today);
    navigate(`/set/${room}/${id}`);
  }
</script>

<div class="page">
  <header class="head">
    <h1>{t('nav.sets')}</h1>
    {#if canWrite}<button class="btn primary" onclick={add}><IconPlus size={18} />{t('sets.new')}</button>{/if}
  </header>
  <RoomChips bind:value={store.activeRoom} />

  {#snippet row(s: (typeof sets)[number])}
    <li>
      <a class="list-row" href={`/set/${room}/${s.id}`}>
        <span class="date">
          {#if s.data?.date}
            <span class="d">{formatDate(s.data.date, { day: 'numeric' })}</span>
            <span class="m">{formatDate(s.data.date, { month: 'short' })}</span>
          {:else}
            <span class="m">–</span>
          {/if}
        </span>
        <span class="grow">
          <span class="title">{s.data?.title}</span><br />
          <span class="sub">{s.data?.date ? formatDate(s.data.date) : t('sets.noDate')}{s.data?.time ? ' · ' + s.data.time : ''} · {tn('sets.songs', s.data?.items.filter((i) => i.type === 'song').length ?? 0)}</span>
        </span>
      </a>
    </li>
  {/snippet}

  <section>
    <h2>{t('sets.upcoming')}</h2>
    {#if upcoming.length}
      <ul class="list">{#each upcoming as s (s.id)}{@render row(s)}{/each}</ul>
    {:else}
      <p class="muted">{t('sets.none')}</p>
    {/if}
  </section>

  {#if past.length}
    <section>
      <button class="btn ghost small" onclick={() => (showPast = !showPast)}>{showPast ? t('sets.hidePast') : t('sets.showPast', { n: past.length })}</button>
      {#if showPast}<ul class="list">{#each past as s (s.id)}{@render row(s)}{/each}</ul>{/if}
    </section>
  {/if}
</div>

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.8rem;
  }
  .head h1 {
    margin: 0;
  }
  section {
    margin-top: 1.4rem;
  }
  .date {
    display: grid;
    place-items: center;
    width: 3rem;
    height: 3rem;
    border-radius: 12px;
    background: var(--surface-2);
    line-height: 1;
    flex: none;
  }
  .d {
    font-weight: 800;
    font-size: 1.15rem;
  }
  .m {
    font-size: 0.7rem;
    text-transform: uppercase;
    color: var(--accent);
    font-weight: 700;
  }
</style>
