<script lang="ts">
  import type { SetData } from '@cantional/sync';
  import RoomChips from '../components/RoomChips.svelte';
  import { isArchived, isHidden, isPast } from '../lib/archive.ts';
  import { formatDate, t, tn } from '../lib/i18n.svelte.ts';
  import { IconPlus } from '../lib/icons.ts';
  import { navigate } from '../lib/router.svelte.ts';
  import { roomLabel } from '../lib/rooms.ts';
  import { createSet } from '../lib/songs.ts';
  import { ALL_ROOMS, store, type LocalEntity } from '../lib/store.svelte.ts';
  import { todayIso } from '../lib/util.ts';

  const today = todayIso();
  const room = $derived(store.activeRoom);
  const all = $derived(room === ALL_ROOMS);
  // With "All", a new set goes into the personal library (it can be moved to a team later).
  const target = $derived(all ? store.prefRoom : room);
  const canWrite = $derived(store.canWrite(target, 'set'));

  const sets = $derived.by(() => {
    store.version;
    const list = all ? store.rooms.flatMap((r) => store.list<SetData>(r.id, 'set')) : store.list<SetData>(room, 'set');
    return list.sort((a, b) => (a.data?.date ?? '9999').localeCompare(b.data?.date ?? '9999') || (a.data?.time ?? '').localeCompare(b.data?.time ?? ''));
  });
  const upcoming = $derived(sets.filter((s) => !isArchived(s, today)));
  // Archive: past sets (newest first) and those hidden by this person.
  const archive = $derived(sets.filter((s) => isArchived(s, today)).reverse());

  function add() {
    navigate(`/set/${target}/${createSet(target, t('sets.newTitle'), today)}`);
  }
</script>

<div class="page">
  <header class="page-head">
    <h1>{t('nav.sets')}</h1>
    {#if canWrite}<div class="actions"><button class="btn primary" onclick={add}><IconPlus size={18} />{t('sets.new')}</button></div>{/if}
  </header>
  <RoomChips bind:value={store.activeRoom} all />

  {#snippet row(s: LocalEntity<SetData>, archived = false)}
    {@const past = isPast(s, today)}
    <li>
      <a class="list-row set" class:dim={archived} href={`/set/${s.room}/${s.id}`}>
        <span class="date">
          {#if s.data?.date}
            <span class="d">{formatDate(s.data.date, { day: 'numeric' })}</span>
            <span class="m">{formatDate(s.data.date, { month: 'short' })}</span>
          {:else}
            <span class="m">{t('sets.noDateShort')}</span>
          {/if}
        </span>
        <span class="grow">
          <span class="title set-title" class:done={past}>{s.data?.title}</span>
          <span class="sub">
            {s.data?.date ? formatDate(s.data.date, past ? { day: 'numeric', month: 'long', year: 'numeric' } : { weekday: 'long' }) : t('sets.noDate')}{s.data?.time ? `, ${s.data.time}` : ''}{#if all}<span class="lib">{roomLabel(s.room)}</span>{/if}{#if !past && isHidden(s.room, s.id)}<span class="lib">{t('sets.hiddenTag')}</span>{/if}
          </span>
        </span>
        <span class="muted small count">{tn('sets.songs', s.data?.items.filter((i) => i.type === 'song').length ?? 0)}</span>
      </a>
    </li>
  {/snippet}

  <section class="section first">
    <h2>{t('sets.upcoming')}</h2>
    {#if upcoming.length}
      <ul class="list divided">{#each upcoming as s (s.room + s.id)}{@render row(s)}{/each}</ul>
    {:else}
      <!-- The button for a new set is right above; here one sentence says what is missing. -->
      <p class="empty">{canWrite ? t('sets.noneHint') : t('sets.none')}</p>
    {/if}
  </section>

  {#if archive.length}
    <details class="section archive fold">
      <summary><span class="archive-title">{t('sets.archive')}</span><span class="muted small count-all">{tn('count.sets', archive.length)}</span></summary>
      <p class="hint">{t('sets.archiveHint')}</p>
      <ul class="list divided">{#each archive as s (s.room + s.id)}{@render row(s, true)}{/each}</ul>
    </details>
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
  /* A set whose date is over steps back in grey (struck through, it would read as called off). */
  .set-title.done {
    color: var(--muted);
  }
  .lib {
    margin-left: var(--s2);
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--surface-2);
    font-size: 0.78rem;
    white-space: nowrap;
  }
  .count {
    white-space: nowrap;
  }
  .archive {
    margin-top: var(--s6);
  }
  .archive-title {
    font-size: 1.05rem;
  }
  .count-all {
    font-weight: 400;
  }
  .archive .hint {
    margin: 0 0 var(--s2);
  }
  @media (max-width: 420px) {
    .count {
      display: none;
    }
  }
</style>
