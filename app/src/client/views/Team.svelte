<script lang="ts">
  import { ROLES, canManageMembers, type Role } from '@cantional/sync';
  import Sheet from '../components/Sheet.svelte';
  import { api } from '../lib/api.ts';
  import { errorText } from '../lib/errors.ts';
  import { formatDay, t } from '../lib/i18n.svelte.ts';
  import { IconBack, IconCopy, IconLink, IconNext, IconPlus, IconTrash } from '../lib/icons.ts';
  import { back, navigate } from '../lib/router.svelte.ts';
  import { store } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';

  let { roomId }: { roomId?: string } = $props();

  const teams = $derived(store.rooms.filter((r) => !r.personal));
  const team = $derived(roomId ? store.room(roomId) : undefined);
  const orgId = $derived(roomId?.replace(/^o_/, '') ?? '');
  const manage = $derived(!!team && canManageMembers(team.role));

  let createOpen = $state(false);
  let newName = $state('');

  function err(e: unknown) {
    toast(errorText(e), 'error');
  }

  async function create(ev: SubmitEvent) {
    ev.preventDefault();
    try {
      const r = await api<{ room: { id: string }; rooms: any[] }>('orgs', { body: { name: newName } });
      store.setRooms(r.rooms);
      createOpen = false;
      newName = '';
      navigate(`/team/${r.room.id}`);
    } catch (e) {
      err(e);
    }
  }

  // ---------- Team detail ----------
  type Member = { id: string; name: string; email: string; role: Role };
  type Invite = { id: string; role: Role; expires_at: number; max_uses: number; uses: number };
  let members = $state<Member[]>([]);
  let invites = $state<Invite[]>([]);
  let ccli = $state('');
  let teamName = $state('');
  let link = $state('');
  let inviteRole = $state<Role>('musician');
  let leaveOpen = $state(false);
  let deleteOpen = $state(false);
  // Deleting a team takes its songs and sets from everyone and cannot be undone: the name has to be
  // typed first, so it never happens by a slip of the finger.
  let deleteName = $state('');
  const deleteSure = $derived(!!team && deleteName.trim().toLowerCase() === team.name.trim().toLowerCase());
  let removing = $state<Member | null>(null);

  async function load() {
    if (!orgId || !store.online) return;
    try {
      const [m, o] = await Promise.all([api<{ members: Member[] }>(`orgs/${orgId}/members`), api<{ org: { name: string; ccli_license: string | null } }>(`orgs/${orgId}`)]);
      members = m.members;
      ccli = o.org.ccli_license ?? '';
      teamName = o.org.name;
      if (manage) invites = (await api<{ invites: Invite[] }>(`orgs/${orgId}/invites`)).invites;
    } catch (e) {
      err(e);
    }
  }
  $effect(() => {
    orgId;
    manage;
    link = '';
    void load();
  });

  async function invite() {
    try {
      const r = await api<{ token: string }>(`orgs/${orgId}/invites`, { body: { role: inviteRole } });
      link = `${location.origin}/invite#${r.token}`;
      void load();
    } catch (e) {
      err(e);
    }
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      toast(t('team.copied'), 'success');
    } catch {
      toast(link, 'info', { ms: 15000 });
    }
  }
  async function share() {
    if ((navigator as any).share) {
      try {
        await (navigator as any).share({ title: t('team.shareTitle', { team: team?.name ?? '' }), url: link });
      } catch {
        // cancelled
      }
    } else void copyLink();
  }
  async function revoke(id: string) {
    try {
      await api(`orgs/${orgId}/invites/${id}`, { method: 'DELETE' });
      void load();
    } catch (e) {
      err(e);
    }
  }
  async function setRole(m: Member, role: Role) {
    try {
      await api(`orgs/${orgId}/members/${m.id}`, { method: 'PATCH', body: { role } });
      void load();
    } catch (e) {
      err(e);
      void load();
    }
  }
  async function removeMember() {
    const m = removing;
    removing = null;
    if (!m) return;
    try {
      await api(`orgs/${orgId}/members/${m.id}`, { method: 'DELETE' });
      void load();
    } catch (e) {
      err(e);
    }
  }
  async function saveSettings() {
    try {
      const r = await api<{ rooms: any[] }>(`orgs/${orgId}`, { method: 'PATCH', body: { name: teamName, ccliLicense: ccli } });
      store.setRooms(r.rooms);
      toast(t('common.saved'), 'success');
    } catch (e) {
      err(e);
    }
  }
  async function leave() {
    try {
      const r = await api<{ rooms: any[] }>(`orgs/${orgId}/members/${store.user!.id}`, { method: 'DELETE' });
      store.setRooms(r.rooms);
      leaveOpen = false;
      navigate('/team', { replace: true });
    } catch (e) {
      err(e);
    }
  }
  async function destroy(ev?: SubmitEvent) {
    ev?.preventDefault();
    if (!deleteSure) return;
    try {
      const r = await api<{ rooms: any[] }>(`orgs/${orgId}`, { method: 'DELETE' });
      store.setRooms(r.rooms);
      deleteOpen = false;
      navigate('/team', { replace: true });
    } catch (e) {
      err(e);
    }
  }
</script>

<div class="page">
  {#if !store.user}
    <header class="head"><h1>{t('nav.team')}</h1></header>
    <div class="panel">
      <p>{t('team.needAccount')}</p>
      <div class="row">
        <a class="btn primary" href="/register">{t('auth.register')}</a>
        <a class="btn" href="/login">{t('auth.login')}</a>
      </div>
    </div>
  {:else if !roomId}
    <header class="head">
      <h1>{t('nav.team')}</h1>
      <button class="btn primary" onclick={() => (createOpen = true)}><IconPlus size={18} />{t('team.create')}</button>
    </header>
    {#if teams.length}
      <ul class="list teams">
        {#each teams as r (r.id)}
          <li>
            <a class="team-card" href={`/team/${r.id}`}>
              <span class="grow title">{r.name}</span>
              <span class="tag">{t('role.' + r.role)}</span>
              <IconNext size={18} />
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="empty"><p>{t('team.none')}</p></div>
    {/if}
    <p class="muted small after-hint">{t('team.explain')}</p>
  {:else if !team}
    <div class="empty">
      <p>{t('team.notFound')}</p>
      <div class="row"><a class="btn" href="/team">{t('team.all')}</a></div>
    </div>
  {:else}
    <header class="head">
      <button class="icon-btn" onclick={() => back('/team')} aria-label={t('common.back')}><IconBack size={22} /></button>
      <h1 class="grow">{team.name}</h1>
      <span class="tag">{t('role.' + team.role)}</span>
    </header>
    {#if !store.online}<p class="notice">{t('team.offline')}</p>{/if}

    {#if manage}
      <section class="panel">
        <h2>{t('team.invite')}</h2>
        <p class="muted small">{t('team.inviteHint')}</p>
        <div class="row">
          <select class="input role" bind:value={inviteRole} aria-label={t('team.role')}>
            {#each ROLES.filter((r) => r !== 'owner' && (team.role === 'owner' || r !== 'admin')) as r}<option value={r}>{t('role.' + r)}</option>{/each}
          </select>
          <button class="btn primary" onclick={invite}><IconLink size={18} />{t('team.createLink')}</button>
        </div>
        {#if link}
          <div class="link">
            <code>{link}</code>
            <div class="row">
              <button class="btn small" onclick={copyLink}><IconCopy size={16} />{t('team.copy')}</button>
              <button class="btn small" onclick={share}>{t('team.share')}</button>
            </div>
            <p class="muted small">{t('team.linkOnce')}</p>
          </div>
        {/if}
        {#if invites.length}
          <h3>{t('team.openInvites')}</h3>
          <ul class="list">
            {#each invites as inv (inv.id)}
              <li class="list-row">
                <span class="grow">
                  <span class="title">{t('role.' + inv.role)}</span>
                  <span class="sub wrap">{t('team.inviteState', { used: inv.uses, max: inv.max_uses, date: formatDay(inv.expires_at) })}</span>
                </span>
                <button class="btn small" onclick={() => revoke(inv.id)}>{t('team.revoke')}</button>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}

    <section>
      <h2>{t('team.members')} ({members.length})</h2>
      <ul class="list">
        {#each members as m (m.id)}
          <li class="list-row">
            <span class="grow"><span class="title">{m.name}{#if m.id === store.user.id} <span class="you">({t('team.you')})</span>{/if}</span><span class="sub">{m.email}</span></span>
            {#if manage && m.id !== store.user.id && (team.role === 'owner' || m.role !== 'owner')}
              <select class="input role" value={m.role} onchange={(e) => setRole(m, (e.currentTarget as HTMLSelectElement).value as Role)} aria-label={t('team.role')}>
                {#each ROLES.filter((r) => team.role === 'owner' || (r !== 'owner' && r !== 'admin') || r === m.role) as r}<option value={r}>{t('role.' + r)}</option>{/each}
              </select>
              <button class="icon-btn" onclick={() => (removing = m)} aria-label={t('team.remove')} title={t('team.remove')}><IconTrash size={18} /></button>
            {:else}
              <span class="tag">{t('role.' + m.role)}</span>
            {/if}
          </li>
        {/each}
      </ul>
      <details class="roles small fold">
        <summary>{t('team.rolesTitle')}</summary>
        <ul>{#each ROLES as r}<li><strong>{t('role.' + r)}:</strong> {t('role.' + r + '.desc')}</li>{/each}</ul>
      </details>
    </section>

    {#if manage}
      <section class="panel">
        <h2>{t('team.settings')}</h2>
        <label class="field"><span>{t('team.name')}</span><input class="input" bind:value={teamName} maxlength="80" /></label>
        <label class="field"><span>{t('team.ccli')}</span><input class="input" bind:value={ccli} inputmode="numeric" maxlength="12" /><span class="muted small">{t('team.ccliHint')}</span></label>
        <button class="btn" onclick={saveSettings}>{t('common.save')}</button>
      </section>
    {/if}

    <section class="row danger-zone">
      <button class="btn" onclick={() => (leaveOpen = true)}>{t('team.leave')}</button>
      {#if team.role === 'owner'}<button class="btn danger" onclick={() => { deleteName = ''; deleteOpen = true; }}>{t('team.delete')}</button>{/if}
    </section>
  {/if}
</div>

{#snippet createFoot()}
  <button class="btn" onclick={() => (createOpen = false)}>{t('common.cancel')}</button>
  <button class="btn primary" type="submit" form="team-form">{t('team.create')}</button>
{/snippet}
<Sheet bind:open={createOpen} title={t('team.create')} footer={store.user?.emailVerified ? createFoot : undefined}>
  {#if store.user && !store.user.emailVerified}
    <p class="notice warn">{t('team.verifyFirst')}</p>
  {:else}
    <form id="team-form" onsubmit={create}>
      <label class="field"><span>{t('team.name')}</span><input class="input" bind:value={newName} required maxlength="80" placeholder={t('team.namePlaceholder')} autofocus /></label>
    </form>
  {/if}
</Sheet>

<Sheet open={!!removing} title={t('team.removeTitle')} onclose={() => (removing = null)}>
  <p>{t('team.removeText', { name: removing?.name ?? '', team: team?.name ?? '' })}</p>
  {#snippet footer()}
    <button class="btn" autofocus onclick={() => (removing = null)}>{t('common.cancel')}</button>
    <button class="btn danger" onclick={removeMember}>{t('common.remove')}</button>
  {/snippet}
</Sheet>

<Sheet bind:open={leaveOpen} title={t('team.leave')}>
  <p>{t('team.leaveText', { team: team?.name ?? '' })}</p>
  {#snippet footer()}
    <button class="btn" autofocus onclick={() => (leaveOpen = false)}>{t('common.cancel')}</button>
    <button class="btn danger" onclick={leave}>{t('team.leave')}</button>
  {/snippet}
</Sheet>

<Sheet bind:open={deleteOpen} title={t('team.deleteTitle')}>
  <form id="team-delete" onsubmit={destroy}>
    <p>{t('team.deleteText', { team: team?.name ?? '' })}</p>
    <label class="field"><span>{t('team.deleteConfirm', { team: team?.name ?? '' })}</span><input class="input" bind:value={deleteName} autocomplete="off" autocapitalize="off" spellcheck="false" /></label>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={() => (deleteOpen = false)}>{t('common.cancel')}</button>
    <button class="btn danger solid" type="submit" form="team-delete" disabled={!deleteSure}>{t('team.deleteForAll')}</button>
  {/snippet}
</Sheet>

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s3);
    margin-bottom: var(--s5);
  }
  .head h1 {
    margin: 0;
  }
  section {
    margin-bottom: var(--s5);
  }
  section:not(.panel) > h2 {
    margin-bottom: var(--s2);
  }
  /* Rows line up with the section heading instead of being indented. */
  section .list-row {
    padding-left: 0;
    padding-right: 0;
  }
  .you {
    margin-left: 0.3em;
    font-weight: 400;
    color: var(--muted);
  }
  h3 {
    margin: var(--s5) 0 var(--s2);
  }
  /* Same height as the buttons next to it. */
  .role {
    width: auto;
    min-height: var(--tap);
    padding: 0 var(--s6) 0 var(--s3);
  }
  .teams {
    display: grid;
    gap: var(--s2);
  }
  .team-card {
    display: flex;
    align-items: center;
    gap: var(--s3);
    min-height: calc(64px * var(--ui));
    padding: var(--s3) var(--s4);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--surface);
    color: inherit;
    text-decoration: none;
    transition: border-color var(--fast);
  }
  .team-card:hover {
    border-color: var(--border-strong);
  }
  .team-card .title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.08rem;
  }
  .team-card :global(svg) {
    color: var(--muted);
    flex: none;
  }
  .link {
    margin-top: var(--s4);
    display: grid;
    gap: var(--s2);
  }
  .link p {
    margin: 0;
  }
  code {
    display: block;
    padding: var(--s3);
    border-radius: var(--r-sm);
    background: var(--surface-2);
    word-break: break-all;
    font-size: 0.85rem;
  }
  /* Several facts in one line may take a second line on a phone instead of being cut off. */
  .sub.wrap {
    white-space: normal;
  }
  .roles {
    margin-top: var(--s2);
  }
  .roles ul {
    margin: 0 0 var(--s2);
    padding-left: var(--s5);
  }
  .roles li + li {
    margin-top: var(--s1);
  }
  .danger-zone {
    margin-top: var(--s6);
    padding-top: var(--s5);
    border-top: 1px solid var(--border);
  }
  .danger {
    color: var(--danger);
  }
</style>
