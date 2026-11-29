import { LIMITS, ROLES, canManageMembers, type Role } from '@cantional/sync';
import { orgRoomId, rateLimit, requireUser, roomsFor, type User } from './auth.ts';
import type { Env } from './env.ts';
import { roomStub } from './rooms.ts';
import { HttpError, json, now, randomId, randomToken, readJson, sha256, str } from './util.ts';

async function membership(env: Env, orgId: string, userId: string): Promise<Role | null> {
  const row = await env.DB.prepare('SELECT role FROM memberships WHERE org_id = ? AND user_id = ?').bind(orgId, userId).first<{ role: Role }>();
  return row?.role ?? null;
}

async function requireRole(env: Env, orgId: string, user: User, check: (r: Role) => boolean): Promise<Role> {
  const role = await membership(env, orgId, user.id);
  if (!role) throw new HttpError(404, 'not-found');
  if (!check(role)) throw new HttpError(403, 'forbidden');
  return role;
}

function parseRole(v: unknown): Role {
  if (typeof v !== 'string' || !(ROLES as readonly string[]).includes(v)) throw new HttpError(400, 'invalid-role');
  return v as Role;
}

const ROLE_RANK: Record<Role, number> = { owner: 5, admin: 4, planner: 3, editor: 2, musician: 1, viewer: 0 };

export async function handleOrgs(req: Request, env: Env, rest: string[]): Promise<Response> {
  const user = await requireUser(req, env);
  const [orgId, sub, subId] = rest;

  if (!orgId && req.method === 'POST') {
    if (!user.email_verified) throw new HttpError(403, 'verify-email', 'Please confirm your e-mail address first');
    await rateLimit(env.AUTH_LIMIT, `org:${user.id}`);
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM memberships WHERE user_id = ?').bind(user.id).first<{ n: number }>();
    if ((count?.n ?? 0) >= LIMITS.orgsPerUser) throw new HttpError(409, 'limit', 'Too many teams');
    const body = await readJson(req);
    const name = str(body.name, 'name', 1, 80);
    const id = randomId();
    const t = now();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO orgs (id, name, created_by, created_at) VALUES (?, ?, ?, ?)').bind(id, name, user.id, t),
      env.DB.prepare("INSERT INTO memberships (org_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)").bind(id, user.id, t),
    ]);
    return json({ room: { id: orgRoomId(id), name, personal: false, role: 'owner' }, rooms: await roomsFor(env, user) });
  }

  if (!orgId) throw new HttpError(404, 'not-found');

  if (!sub && req.method === 'GET') {
    await requireRole(env, orgId, user, () => true);
    const org = await env.DB.prepare('SELECT id, name, ccli_license FROM orgs WHERE id = ?').bind(orgId).first();
    return json({ org });
  }

  if (!sub && req.method === 'PATCH') {
    await requireRole(env, orgId, user, canManageMembers);
    const body = await readJson(req);
    const name = body.name !== undefined ? str(body.name, 'name', 1, 80) : undefined;
    const ccli = body.ccliLicense !== undefined ? String(body.ccliLicense).replace(/\D/g, '').slice(0, 12) : undefined;
    if (name !== undefined) await env.DB.prepare('UPDATE orgs SET name = ? WHERE id = ?').bind(name, orgId).run();
    if (ccli !== undefined) await env.DB.prepare('UPDATE orgs SET ccli_license = ? WHERE id = ?').bind(ccli || null, orgId).run();
    return json({ ok: true, rooms: await roomsFor(env, user) });
  }

  if (!sub && req.method === 'DELETE') {
    await requireRole(env, orgId, user, (r) => r === 'owner');
    await roomStub(env, orgRoomId(orgId)).destroy();
    await env.DB.prepare('DELETE FROM orgs WHERE id = ?').bind(orgId).run();
    return json({ ok: true, rooms: await roomsFor(env, user) });
  }

  if (sub === 'members' && !subId && req.method === 'GET') {
    await requireRole(env, orgId, user, () => true);
    const rows = await env.DB.prepare(
      'SELECT u.id, u.name, u.email, m.role, m.created_at FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = ? ORDER BY u.name',
    )
      .bind(orgId)
      .all();
    return json({ members: rows.results });
  }

  if (sub === 'members' && subId && req.method === 'PATCH') {
    const myRole = await requireRole(env, orgId, user, canManageMembers);
    const body = await readJson(req);
    const role = parseRole(body.role);
    const target = await membership(env, orgId, subId);
    if (!target) throw new HttpError(404, 'not-found');
    // Admins cannot touch owners or make owners; only owners can.
    if (myRole !== 'owner' && (target === 'owner' || role === 'owner')) throw new HttpError(403, 'forbidden');
    if (target === 'owner' && role !== 'owner') {
      const owners = await env.DB.prepare("SELECT COUNT(*) AS n FROM memberships WHERE org_id = ? AND role = 'owner'").bind(orgId).first<{ n: number }>();
      if ((owners?.n ?? 0) < 2) throw new HttpError(409, 'last-owner', 'A team needs at least one owner');
    }
    await env.DB.prepare('UPDATE memberships SET role = ? WHERE org_id = ? AND user_id = ?').bind(role, orgId, subId).run();
    await roomStub(env, orgRoomId(orgId)).setRole(subId, role);
    return json({ ok: true });
  }

  if (sub === 'members' && subId && req.method === 'DELETE') {
    const self = subId === user.id;
    const myRole = await requireRole(env, orgId, user, (r) => self || canManageMembers(r));
    const target = await membership(env, orgId, subId);
    if (!target) throw new HttpError(404, 'not-found');
    if (!self && ROLE_RANK[target] > ROLE_RANK[myRole]) throw new HttpError(403, 'forbidden');
    if (target === 'owner') {
      const owners = await env.DB.prepare("SELECT COUNT(*) AS n FROM memberships WHERE org_id = ? AND role = 'owner'").bind(orgId).first<{ n: number }>();
      if ((owners?.n ?? 0) < 2) throw new HttpError(409, 'last-owner', 'A team needs at least one owner');
    }
    await env.DB.prepare('DELETE FROM memberships WHERE org_id = ? AND user_id = ?').bind(orgId, subId).run();
    await roomStub(env, orgRoomId(orgId)).kick(subId);
    return json({ ok: true, rooms: await roomsFor(env, user) });
  }

  if (sub === 'invites' && !subId && req.method === 'GET') {
    await requireRole(env, orgId, user, canManageMembers);
    const rows = await env.DB.prepare(
      'SELECT id, role, created_at, expires_at, max_uses, uses FROM invites WHERE org_id = ? AND revoked = 0 AND expires_at > ? ORDER BY created_at DESC',
    )
      .bind(orgId, now())
      .all();
    return json({ invites: rows.results });
  }

  if (sub === 'invites' && !subId && req.method === 'POST') {
    const myRole = await requireRole(env, orgId, user, canManageMembers);
    const body = await readJson(req);
    const role = parseRole(body.role ?? 'musician');
    if (role === 'owner' || ROLE_RANK[role] > ROLE_RANK[myRole]) throw new HttpError(403, 'forbidden');
    const days = Math.min(30, Math.max(1, Number(body.days) || 14));
    const maxUses = Math.min(LIMITS.membersPerOrg, Math.max(1, Number(body.maxUses) || 25));
    const token = randomToken();
    const id = randomId();
    await env.DB.prepare(
      'INSERT INTO invites (id, token_hash, org_id, role, created_by, created_at, expires_at, max_uses) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, await sha256(token), orgId, role, user.id, now(), now() + days * 24 * 3600 * 1000, maxUses)
      .run();
    return json({ id, token, role, expiresAt: now() + days * 24 * 3600 * 1000, maxUses });
  }

  if (sub === 'invites' && subId && req.method === 'DELETE') {
    await requireRole(env, orgId, user, canManageMembers);
    await env.DB.prepare('UPDATE invites SET revoked = 1 WHERE id = ? AND org_id = ?').bind(subId, orgId).run();
    return json({ ok: true });
  }

  throw new HttpError(404, 'not-found');
}

async function findInvite(env: Env, token: string) {
  return env.DB.prepare(
    `SELECT i.id, i.org_id, i.role, i.expires_at, i.max_uses, i.uses, i.revoked, o.name AS org_name
     FROM invites i JOIN orgs o ON o.id = i.org_id WHERE i.token_hash = ?`,
  )
    .bind(await sha256(token))
    .first<{ id: string; org_id: string; role: Role; expires_at: number; max_uses: number; uses: number; revoked: number; org_name: string }>();
}

export async function handleInvites(req: Request, env: Env, rest: string[]): Promise<Response> {
  const [token, action] = rest;
  if (!token || token.length > 100) throw new HttpError(404, 'not-found');
  const inv = await findInvite(env, token);
  const valid = !!inv && !inv.revoked && inv.expires_at > now() && inv.uses < inv.max_uses;

  if (!action && req.method === 'GET') {
    if (!inv) throw new HttpError(404, 'not-found');
    return json({ orgName: inv.org_name, role: inv.role, valid });
  }

  if (action === 'accept' && req.method === 'POST') {
    const user = await requireUser(req, env);
    if (!user.email_verified) throw new HttpError(403, 'verify-email', 'Please confirm your e-mail address first');
    if (!inv || !valid) throw new HttpError(410, 'invite-invalid', 'This invitation is no longer valid');
    const existing = await membership(env, inv.org_id, user.id);
    if (!existing) {
      const members = await env.DB.prepare('SELECT COUNT(*) AS n FROM memberships WHERE org_id = ?').bind(inv.org_id).first<{ n: number }>();
      if ((members?.n ?? 0) >= LIMITS.membersPerOrg) throw new HttpError(409, 'limit', 'The team is full');
      await env.DB.batch([
        env.DB.prepare('INSERT INTO memberships (org_id, user_id, role, created_at) VALUES (?, ?, ?, ?)').bind(inv.org_id, user.id, inv.role, now()),
        env.DB.prepare('UPDATE invites SET uses = uses + 1 WHERE id = ?').bind(inv.id),
      ]);
    }
    return json({ room: orgRoomId(inv.org_id), rooms: await roomsFor(env, user) });
  }

  throw new HttpError(404, 'not-found');
}
