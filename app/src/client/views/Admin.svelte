<script lang="ts">
  import { ROLES, type Role } from '@cantional/sync';
  import Sheet from '../components/Sheet.svelte';
  import { api, ApiError } from '../lib/api.ts';
  import { formatTime, t } from '../lib/i18n.svelte.ts';
  import { IconCopy, IconRestore, IconSearch, IconTrash } from '../lib/icons.ts';
  import { store } from '../lib/store.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';

  type Tab = 'overview' | 'users' | 'orgs' | 'sql';
  let tab = $state<Tab>('overview');

  function err(e: unknown) {
    if (e instanceof ApiError) {
      const k = 'error.' + e.code;
      toast(t(k) === k ? e.message : t(k), 'error');
    } else toast(t('error.unknown'), 'error');
  }

  // ---------- Overview ----------
  let stats = $state<Record<string, number> | null>(null);
  async function loadStats() {
    try {
      stats = await api('admin/stats');
    } catch (e) {
      err(e);
    }
  }

  // ---------- Users ----------
  type UserRow = { id: string; name: string; email: string; email_verified: number; locale: string; created_at: number; teams: number; last_login: number | null };
  let users = $state<UserRow[]>([]);
  let userQuery = $state('');
  async function loadUsers() {
    try {
      users = (await api<{ users: UserRow[] }>(`admin/users?q=${encodeURIComponent(userQuery)}`)).users;
    } catch (e) {
      err(e);
    }
  }

  let userOpen = $state(false);
  let user = $state<any>(null);
  let editName = $state('');
  let editEmail = $state('');
  let editVerified = $state(false);
  let resetLink = $state('');
  async function openUser(id: string) {
    try {
      user = await api(`admin/users/${id}`);
      editName = user.user.name;
      editEmail = user.user.email;
      editVerified = !!user.user.email_verified;
      resetLink = '';
      userOpen = true;
    } catch (e) {
      err(e);
    }
  }
  async function saveUser() {
    try {
      await api(`admin/users/${user.user.id}`, { method: 'PATCH', body: { name: editName, email: editEmail, emailVerified: editVerified } });
      toast(t('common.saved'), 'success');
      await loadUsers();
    } catch (e) {
      err(e);
    }
  }
  async function signOutUser() {
    try {
      await api(`admin/users/${user.user.id}/sessions`, { method: 'DELETE' });
      toast(t('admin.signedOut'), 'success');
      await openUser(user.user.id);
    } catch (e) {
      err(e);
    }
  }
  async function makeResetLink() {
    try {
      resetLink = (await api<{ link: string }>(`admin/users/${user.user.id}/reset-link`, { method: 'POST' })).link;
    } catch (e) {
      err(e);
    }
  }
  let confirmDelete = $state<{ kind: 'user' | 'org'; id: string; name: string } | null>(null);
  async function doDelete() {
    if (!confirmDelete) return;
    try {
      await api(`admin/${confirmDelete.kind === 'user' ? 'users' : 'orgs'}/${confirmDelete.id}`, { method: 'DELETE' });
      toast(t('admin.deleted'), 'success');
      if (confirmDelete.kind === 'user') {
        userOpen = false;
        await loadUsers();
      } else {
        orgOpen = false;
        await loadOrgs();
      }
      confirmDelete = null;
      await store.refreshSession();
    } catch (e) {
      err(e);
    }
  }

  // ---------- Teams ----------
  type OrgRow = { id: string; name: string; ccli_license: string | null; created_at: number; members: number; owners: string | null };
  let orgs = $state<OrgRow[]>([]);
  let orgQuery = $state('');
  async function loadOrgs() {
    try {
      orgs = (await api<{ orgs: OrgRow[] }>(`admin/orgs?q=${encodeURIComponent(orgQuery)}`)).orgs;
    } catch (e) {
      err(e);
    }
  }
  let orgOpen = $state(false);
  let org = $state<any>(null);
  let orgName = $state('');
  let orgCcli = $state('');
  async function openOrg(id: string) {
    try {
      org = await api(`admin/orgs/${id}`);
      orgName = org.org.name;
      orgCcli = org.org.ccli_license ?? '';
      orgOpen = true;
    } catch (e) {
      err(e);
    }
  }
  async function saveOrg() {
    try {
      await api(`admin/orgs/${org.org.id}`, { method: 'PATCH', body: { name: orgName, ccliLicense: orgCcli } });
      toast(t('common.saved'), 'success');
      await loadOrgs();
    } catch (e) {
      err(e);
    }
  }
  async function setRole(uid: string, role: Role) {
    try {
      await api(`admin/orgs/${org.org.id}/members/${uid}`, { method: 'PATCH', body: { role } });
      await openOrg(org.org.id);
    } catch (e) {
      err(e);
    }
  }
  async function removeMember(uid: string) {
    try {
      await api(`admin/orgs/${org.org.id}/members/${uid}`, { method: 'DELETE' });
      await openOrg(org.org.id);
    } catch (e) {
      err(e);
    }
  }

  // ---------- Library contents ----------
  type Item = { kind: string; id: string; rev: number; deleted: boolean; at: number; by: string | null; title?: string; size: number };
  let libOpen = $state(false);
  let libRoom = $state('');
  let libTitle = $state('');
  let items = $state<Item[]>([]);
  let kindFilter = $state('song');
  async function openLibrary(room: string, title: string) {
    try {
      libRoom = room;
      libTitle = title;
      items = (await api<{ entities: Item[] }>(`admin/rooms/${room}/entities`)).entities;
      libOpen = true;
    } catch (e) {
      err(e);
    }
  }
  let entOpen = $state(false);
  let ent = $state<{ kind: string; id: string; deleted: boolean } | null>(null);
  let entText = $state('');
  async function openEntity(it: Item) {
    try {
      const r = await api<{ entity: { data: any; deleted: boolean } }>(`admin/rooms/${libRoom}/entities/${it.kind}/${it.id}`);
      ent = { kind: it.kind, id: it.id, deleted: r.entity.deleted };
      entText = it.kind === 'song' ? (r.entity.data?.text ?? '') : JSON.stringify(r.entity.data, null, 2);
      entOpen = true;
    } catch (e) {
      err(e);
    }
  }
  async function saveEntity() {
    if (!ent) return;
    let data: unknown;
    try {
      if (ent.kind === 'song') {
        const cur = await api<{ entity: { data: any } }>(`admin/rooms/${libRoom}/entities/song/${ent.id}`);
        data = { ...(cur.entity.data ?? {}), text: entText };
      } else data = JSON.parse(entText);
    } catch {
      toast(t('admin.invalidJson'), 'error');
      return;
    }
    try {
      await api(`admin/rooms/${libRoom}/entities/${ent.kind}/${ent.id}`, { method: 'PUT', body: { data } });
      toast(t('common.saved'), 'success');
      entOpen = false;
      await openLibrary(libRoom, libTitle);
    } catch (e) {
      err(e);
    }
  }
  async function toggleDeleted(it: { kind: string; id: string; deleted: boolean }) {
    try {
      await api(`admin/rooms/${libRoom}/entities/${it.kind}/${it.id}${it.deleted ? '?restore=1' : ''}`, { method: it.deleted ? 'POST' : 'DELETE' });
      entOpen = false;
      await openLibrary(libRoom, libTitle);
    } catch (e) {
      err(e);
    }
  }
  const shown = $derived(items.filter((i) => i.kind === kindFilter));

  // ---------- SQL ----------
  let sql = $state('SELECT id, name, email, email_verified, created_at FROM users ORDER BY created_at DESC LIMIT 50');
  let rows = $state<Record<string, unknown>[]>([]);
  let sqlCount = $state<number | null>(null);
  async function runSql() {
    try {
      const r = await api<{ rows: Record<string, unknown>[]; count: number }>('admin/sql', { body: { sql } });
      rows = r.rows;
      sqlCount = r.count;
    } catch (e) {
      err(e);
    }
  }
  const columns = $derived(rows.length ? Object.keys(rows[0]) : []);

  $effect(() => {
    if (tab === 'overview') void loadStats();
    if (tab === 'users') void loadUsers();
    if (tab === 'orgs') void loadOrgs();
  });

  function date(ts: number | null | undefined) {
    return ts ? formatTime(ts) : '–';
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast(t('team.copied'), 'success');
    } catch {
      toast(text, 'info', { ms: 15000 });
    }
  }
</script>

<div class="page wide">
  <header class="page-head"><h1>{t('nav.admin')}</h1></header>
  {#if !store.user?.admin}
    <p class="empty">{t('error.forbidden')}</p>
  {:else}
    <div class="chips tabs" role="tablist">
      {#each ['overview', 'users', 'orgs', 'sql'] as k}
        <button class="chip" role="tab" aria-selected={tab === k} onclick={() => (tab = k as Tab)}>{t('admin.tab.' + k)}</button>
      {/each}
    </div>

    {#if tab === 'overview'}
      {#if stats}
        <!-- Plain figures, one per line: this is a list to look something up in, not a dashboard. -->
        <dl class="stats">
          {#each Object.entries(stats) as [k, v]}
            <div><dt>{t('admin.stat.' + k)}</dt><dd>{v}</dd></div>
          {/each}
        </dl>
      {/if}
      <p class="muted small">{t('admin.hint')}</p>
    {:else if tab === 'users'}
      <form class="search" onsubmit={(e) => { e.preventDefault(); void loadUsers(); }}>
        <IconSearch size={18} />
        <input class="input" type="search" bind:value={userQuery} placeholder={t('admin.searchUsers')} />
      </form>
      <div class="table-wrap">
        <table>
          <thead><tr><th>{t('auth.name')}</th><th>{t('auth.email')}</th><th>{t('admin.verified')}</th><th>{t('nav.team')}</th><th>{t('admin.created')}</th><th>{t('admin.lastLogin')}</th></tr></thead>
          <tbody>
            {#each users as u (u.id)}
              <tr onclick={() => openUser(u.id)} class="click">
                <td>{u.name}</td><td>{u.email}</td><td>{u.email_verified ? '✓' : '–'}</td><td>{u.teams}</td><td>{date(u.created_at)}</td><td>{date(u.last_login)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else if tab === 'orgs'}
      <form class="search" onsubmit={(e) => { e.preventDefault(); void loadOrgs(); }}>
        <IconSearch size={18} />
        <input class="input" type="search" bind:value={orgQuery} placeholder={t('admin.searchOrgs')} />
      </form>
      <div class="table-wrap">
        <table>
          <thead><tr><th>{t('team.name')}</th><th>{t('team.members')}</th><th>{t('role.owner')}</th><th>CCLI</th><th>{t('admin.created')}</th></tr></thead>
          <tbody>
            {#each orgs as o (o.id)}
              <tr onclick={() => openOrg(o.id)} class="click"><td>{o.name}</td><td>{o.members}</td><td>{o.owners ?? '–'}</td><td>{o.ccli_license ?? '–'}</td><td>{date(o.created_at)}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted small">{t('admin.sqlHint')}</p>
      <textarea class="input mono" rows="4" bind:value={sql} aria-label={t('admin.tab.sql')}></textarea>
      <div class="row gap run"><button class="btn primary" onclick={runSql}>{t('admin.run')}</button>{#if sqlCount !== null}<span class="muted small">{t('admin.rows', { n: sqlCount })}</span>{/if}</div>
      {#if rows.length}
        <div class="table-wrap">
          <table>
            <thead><tr>{#each columns as c}<th>{c}</th>{/each}</tr></thead>
            <tbody>{#each rows as r}<tr>{#each columns as c}<td>{String(r[c] ?? '')}</td>{/each}</tr>{/each}</tbody>
          </table>
        </div>
      {/if}
    {/if}
  {/if}
</div>

<Sheet bind:open={userOpen} title={user?.user?.name ?? ''} wide>
  {#if user}
    <section class="block">
      <div class="grid2">
        <label class="field"><span>{t('auth.name')}</span><input class="input" bind:value={editName} /></label>
        <label class="field"><span>{t('auth.email')}</span><input class="input" type="email" bind:value={editEmail} /></label>
      </div>
      <label class="check"><input type="checkbox" bind:checked={editVerified} />{t('admin.verified')}</label>
      <div class="row save"><button class="btn primary" onclick={saveUser}>{t('common.save')}</button></div>
    </section>

    <section class="block">
      <dl class="facts">
        <div><dt>ID</dt><dd class="mono">{user.user.id}</dd></div>
        <div><dt>{t('admin.created')}</dt><dd>{date(user.user.created_at)}</dd></div>
        <div><dt>{t('admin.sessions')}</dt><dd>{user.sessions.length}</dd></div>
      </dl>
    </section>

    <section class="block">
      <h2>{t('nav.team')}</h2>
      {#if user.teams.length}
        <ul class="list">{#each user.teams as tm}<li class="list-row"><span class="grow">{tm.name}</span><span class="tag">{t('role.' + tm.role)}</span><button class="btn small" onclick={() => { userOpen = false; void openOrg(tm.id); }}>{t('common.open')}</button></li>{/each}</ul>
      {:else}<p class="muted">{t('admin.noTeam')}</p>{/if}
    </section>

    <section class="block">
      <h2>{t('library.personal')}</h2>
      <dl class="facts">
        <div><dt>{t('admin.kind.song')}</dt><dd>{user.library.counts.song ?? 0}</dd></div>
        <div><dt>{t('admin.kind.set')}</dt><dd>{user.library.counts.set ?? 0}</dd></div>
        <div><dt>{t('admin.size')}</dt><dd>{Math.round(user.library.bytes / 1024)} kB</dd></div>
      </dl>
      <div class="row after"><button class="btn small" onclick={() => openLibrary(user.room, user.user.name)}>{t('admin.openLibrary')}</button></div>
    </section>

    <section class="block">
      <h2>{t('admin.actions')}</h2>
      <div class="row">
        <button class="btn small" onclick={signOutUser}>{t('admin.signOutAll')}</button>
        <button class="btn small" onclick={makeResetLink}>{t('admin.resetLink')}</button>
        <button class="btn small danger" onclick={() => (confirmDelete = { kind: 'user', id: user.user.id, name: user.user.name })}><IconTrash size={16} />{t('admin.deleteUser')}</button>
      </div>
      {#if resetLink}
        <div class="linkbox"><code>{resetLink}</code><button class="btn small" onclick={() => copy(resetLink)}><IconCopy size={16} />{t('team.copy')}</button></div>
        <p class="muted small after">{t('admin.resetLinkHint')}</p>
      {/if}
    </section>
  {/if}
</Sheet>

<Sheet bind:open={orgOpen} title={org?.org?.name ?? ''} wide>
  {#if org}
    <section class="block">
      <div class="grid2">
        <label class="field"><span>{t('team.name')}</span><input class="input" bind:value={orgName} /></label>
        <label class="field"><span>{t('team.ccli')}</span><input class="input" bind:value={orgCcli} /></label>
      </div>
      <div class="row"><button class="btn primary" onclick={saveOrg}>{t('common.save')}</button></div>
    </section>

    <section class="block">
      <h2>{t('admin.library')}</h2>
      <dl class="facts">
        <div><dt>{t('admin.kind.song')}</dt><dd>{org.library.counts.song ?? 0}</dd></div>
        <div><dt>{t('admin.kind.set')}</dt><dd>{org.library.counts.set ?? 0}</dd></div>
        <div><dt>{t('admin.size')}</dt><dd>{Math.round(org.library.bytes / 1024)} kB</dd></div>
        <div><dt>{t('admin.connections')}</dt><dd>{org.library.connections}</dd></div>
      </dl>
      <div class="row after"><button class="btn small" onclick={() => openLibrary(org.room, org.org.name)}>{t('admin.openLibrary')}</button></div>
    </section>

    <section class="block">
      <h2>{t('team.members')}</h2>
      <ul class="list">
        {#each org.members as mb (mb.id)}
          <li class="list-row">
            <span class="grow"><span class="title">{mb.name}</span><span class="sub">{mb.email}</span></span>
            <select class="input role" value={mb.role} onchange={(e) => setRole(mb.id, (e.currentTarget as HTMLSelectElement).value as Role)} aria-label={t('team.role')}>
              {#each ROLES as r}<option value={r}>{t('role.' + r)}</option>{/each}
            </select>
            <button class="icon-btn" onclick={() => removeMember(mb.id)} aria-label={t('team.remove')}><IconTrash size={18} /></button>
          </li>
        {/each}
      </ul>
    </section>

    <section class="block">
      <h2>{t('admin.actions')}</h2>
      <div class="row"><button class="btn small danger" onclick={() => (confirmDelete = { kind: 'org', id: org.org.id, name: org.org.name })}><IconTrash size={16} />{t('team.delete')}</button></div>
    </section>
  {/if}
</Sheet>

<Sheet bind:open={libOpen} title={libTitle} wide>
  <div class="chips lib-filter">
    {#each ['song', 'set', 'note', 'pref', 'profile'] as k}
      <button class="chip" aria-pressed={kindFilter === k} onclick={() => (kindFilter = k)}>{t('admin.kind.' + k)} ({items.filter((i) => i.kind === k).length})</button>
    {/each}
  </div>
  <ul class="list">
    {#each shown as it (it.kind + it.id)}
      <li class="list-row">
        <button class="grow plain" onclick={() => openEntity(it)}>
          <span class="title" class:gone={it.deleted}>{it.title || it.id}</span>
          <span class="sub">{t('admin.rev', { n: it.rev })}, {date(it.at)}, {it.by ?? '–'}, {Math.max(1, Math.round(it.size / 1024))} kB</span>
        </button>
        <button class="icon-btn" onclick={() => toggleDeleted(it)} aria-label={it.deleted ? t('library.restore') : t('common.delete')}>
          {#if it.deleted}<IconRestore size={18} />{:else}<IconTrash size={18} />{/if}
        </button>
      </li>
    {:else}
      <li class="muted">–</li>
    {/each}
  </ul>
</Sheet>

<Sheet bind:open={entOpen} title={ent ? `${t('admin.kind.' + ent.kind)} ${ent.id}` : ''} wide>
  {#if ent}
    <p class="muted small">{ent.kind === 'song' ? t('admin.editSongHint') : t('admin.editJsonHint')}</p>
    <textarea class="input mono" rows="18" bind:value={entText}></textarea>
  {/if}
  {#snippet footer()}
    {#if ent}<button class="btn" onclick={() => ent && toggleDeleted(ent)}>{ent.deleted ? t('library.restore') : t('common.delete')}</button>{/if}
    <button class="btn primary" onclick={saveEntity}>{t('common.save')}</button>
  {/snippet}
</Sheet>

<Sheet open={!!confirmDelete} title={t('admin.confirmDelete')} onclose={() => (confirmDelete = null)}>
  <p>{confirmDelete?.kind === 'user' ? t('admin.confirmDeleteUser', { name: confirmDelete?.name ?? '' }) : t('team.deleteText', { team: confirmDelete?.name ?? '' })}</p>
  {#snippet footer()}
    <button class="btn" onclick={() => (confirmDelete = null)}>{t('common.cancel')}</button>
    <button class="btn danger" onclick={doDelete}>{t('common.delete')}</button>
  {/snippet}
</Sheet>

<style>
  .wide {
    max-width: 1200px;
  }
  .tabs {
    margin-bottom: var(--s5);
  }
  .stats {
    max-width: 34rem;
    margin: 0 0 var(--s4);
    padding: 0 var(--s4);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--surface);
  }
  .stats > div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--s4);
    padding: var(--s3) 0;
  }
  .stats > div + div {
    border-top: 1px solid var(--border);
  }
  .stats dt {
    color: var(--muted);
  }
  .stats dt::first-letter {
    text-transform: uppercase;
  }
  .stats dd {
    margin: 0;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .search {
    position: relative;
    display: flex;
    align-items: center;
    margin-bottom: var(--s3);
  }
  .search :global(svg) {
    position: absolute;
    left: var(--s3);
    color: var(--muted);
  }
  .search .input {
    padding-left: 40px;
  }
  .table-wrap {
    overflow-x: auto;
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--surface);
  }
  .run {
    margin-top: var(--s3);
  }
  .run + .table-wrap {
    margin-top: var(--s4);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.88rem;
  }
  th,
  td {
    text-align: left;
    padding: var(--s2) var(--s3);
    border-bottom: 1px solid var(--border);
    white-space: nowrap;
  }
  tbody tr:last-child td {
    border-bottom: 0;
  }
  th {
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--muted);
    background: var(--surface-2);
  }
  tr.click {
    cursor: pointer;
  }
  tr.click:hover {
    background: var(--surface-2);
  }
  .mono {
    font-family: ui-monospace, Menlo, Consolas, monospace;
    font-size: 0.85rem;
  }

  /* Detail sheets: equal sections, separated by a line. */
  .block + .block {
    margin-top: var(--s5);
    padding-top: var(--s5);
    border-top: 1px solid var(--border);
  }
  .block > h2 {
    margin-bottom: var(--s3);
  }
  .block > :last-child,
  .block .list:last-child {
    margin-bottom: 0;
  }
  .grid2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
    gap: 0 var(--s4);
  }
  .check {
    margin-top: calc(-1 * var(--s2));
  }
  .save {
    margin-top: var(--s3);
  }
  .after {
    margin-top: var(--s4);
  }
  p.after {
    margin-bottom: 0;
  }
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr));
    gap: var(--s3) var(--s4);
    margin: 0;
  }
  .facts dt {
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--muted);
  }
  .facts dd {
    margin: 2px 0 0;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .block .list-row {
    padding-left: 0;
    padding-right: 0;
  }
  .role {
    width: auto;
    min-height: calc(36px * var(--ui));
    padding: 0 var(--s6) 0 var(--s3);
  }
  .lib-filter {
    margin-bottom: var(--s3);
  }
  .plain {
    border: 0;
    background: transparent;
    text-align: left;
    cursor: pointer;
    padding: 0;
  }
  .gone {
    text-decoration: line-through;
    opacity: 0.6;
  }
  .linkbox {
    display: flex;
    gap: var(--s2);
    align-items: center;
    margin-top: var(--s4);
  }
  .linkbox code {
    flex: 1;
    word-break: break-all;
    font-size: 0.8rem;
    padding: var(--s2) var(--s3);
    background: var(--surface-2);
    border-radius: var(--r-sm);
  }
  .linkbox + .after {
    margin-top: var(--s2);
  }
  .danger {
    color: var(--danger);
  }
</style>
