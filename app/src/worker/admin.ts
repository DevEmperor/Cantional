import { ROLES, type EntityKind, type Role } from '@cantional/sync';
import { isAdmin, issueToken, orgRoomId, personalRoomId, requireUser, type User } from './auth.ts';
import type { Env } from './env.ts';
import { roomStub } from './rooms.ts';
import { HttpError, json, readJson, str } from './util.ts';

/**
 * Operator area: users, teams and the contents of every library.
 * Only for accounts listed in ADMIN_EMAILS (with a confirmed address).
 */
export async function handleAdmin(req: Request, env: Env, rest: string[]): Promise<Response> {
  const admin = await requireUser(req, env);
  if (!isAdmin(env, admin)) throw new HttpError(403, 'forbidden');
  const author = { id: admin.id, name: `${admin.name} (Admin)` };
  const url = new URL(req.url);
  const [area, id, sub, a, b] = rest;
  const m = req.method;

  // ---------- Overview ----------
  if (area === 'stats' && m === 'GET') {
    const now = Date.now();
    const one = async (sql: string, ...args: unknown[]) => (await env.DB.prepare(sql).bind(...args).first<{ n: number }>())?.n ?? 0;
    const month = new Date().toISOString().slice(0, 7);
    return json({
      users: await one('SELECT COUNT(*) AS n FROM users'),
      verified: await one('SELECT COUNT(*) AS n FROM users WHERE email_verified = 1'),
      newUsers7d: await one('SELECT COUNT(*) AS n FROM users WHERE created_at > ?', now - 7 * 864e5),
      orgs: await one('SELECT COUNT(*) AS n FROM orgs'),
      memberships: await one('SELECT COUNT(*) AS n FROM memberships'),
      sessions: await one('SELECT COUNT(*) AS n FROM sessions WHERE expires_at > ?', now),
      activeUsers30d: await one('SELECT COUNT(DISTINCT user_id) AS n FROM sessions WHERE created_at > ? OR expires_at > ?', now - 30 * 864e5, now + 60 * 864e5),
      invites: await one('SELECT COUNT(*) AS n FROM invites WHERE revoked = 0 AND expires_at > ?', now),
      emailsThisMonth: await one('SELECT count AS n FROM email_quota WHERE month = ?', month),
    });
  }

  // ---------- Users ----------
  if (area === 'users' && !id && m === 'GET') {
    const q = `%${(url.searchParams.get('q') ?? '').trim()}%`;
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
    const rows = await env.DB.prepare(
      `SELECT u.id, u.name, u.email, u.email_verified, u.locale, u.created_at,
        (SELECT COUNT(*) FROM memberships m WHERE m.user_id = u.id) AS teams,
        (SELECT MAX(created_at) FROM sessions s WHERE s.user_id = u.id) AS last_login
       FROM users u WHERE u.email LIKE ? OR u.name LIKE ? ORDER BY u.created_at DESC LIMIT 100 OFFSET ?`,
    )
      .bind(q, q, offset)
      .all();
    return json({ users: rows.results });
  }

  if (area === 'users' && id && !sub && m === 'GET') {
    const user = await env.DB.prepare('SELECT id, name, email, email_verified, locale, created_at FROM users WHERE id = ?').bind(id).first();
    if (!user) throw new HttpError(404, 'not-found');
    const teams = await env.DB.prepare('SELECT o.id, o.name, m.role FROM memberships m JOIN orgs o ON o.id = m.org_id WHERE m.user_id = ? ORDER BY o.name')
      .bind(id)
      .all();
    const sessions = await env.DB.prepare('SELECT created_at, expires_at, user_agent FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC')
      .bind(id, Date.now())
      .all();
    const library = await roomStub(env, personalRoomId(id)).adminOverview();
    return json({ user, teams: teams.results, sessions: sessions.results, library, room: personalRoomId(id) });
  }

  if (area === 'users' && id && !sub && m === 'PATCH') {
    const body = await readJson(req);
    const sets: string[] = [];
    const args: unknown[] = [];
    if (body.name !== undefined) {
      sets.push('name = ?');
      args.push(str(body.name, 'name', 1, 80));
    }
    if (body.email !== undefined) {
      const email = str(body.email, 'email', 3, 254).toLowerCase();
      const taken = await env.DB.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').bind(email, id).first();
      if (taken) throw new HttpError(409, 'email-taken');
      sets.push('email = ?');
      args.push(email);
    }
    if (body.emailVerified !== undefined) {
      sets.push('email_verified = ?');
      args.push(body.emailVerified ? 1 : 0);
    }
    if (body.locale === 'de' || body.locale === 'en') {
      sets.push('locale = ?');
      args.push(body.locale);
    }
    if (sets.length) await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...args, id).run();
    return json({ ok: true });
  }

  if (area === 'users' && id && sub === 'sessions' && m === 'DELETE') {
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
    return json({ ok: true });
  }

  if (area === 'users' && id && sub === 'reset-link' && m === 'POST') {
    // A password link the operator can pass on by hand (no e-mail is sent).
    const token = await issueToken(env, id, 'reset', 24 * 3600 * 1000);
    return json({ link: `${env.APP_URL || url.origin}/reset#${token}` });
  }

  if (area === 'users' && id && !sub && m === 'DELETE') {
    if (id === admin.id) throw new HttpError(409, 'own-account', 'Delete your own account in the settings');
    const owned = await env.DB.prepare("SELECT org_id FROM memberships WHERE user_id = ? AND role = 'owner'").bind(id).all<{ org_id: string }>();
    for (const { org_id } of owned.results) {
      const others = await env.DB.prepare('SELECT user_id, role FROM memberships WHERE org_id = ? AND user_id != ? ORDER BY created_at')
        .bind(org_id, id)
        .all<{ user_id: string; role: Role }>();
      if (!others.results.length) {
        await roomStub(env, orgRoomId(org_id)).destroy();
        await env.DB.prepare('DELETE FROM orgs WHERE id = ?').bind(org_id).run();
      } else if (!others.results.some((o) => o.role === 'owner')) {
        // Hand the team to the longest-standing admin, otherwise the longest-standing member.
        const heir = others.results.find((o) => o.role === 'admin') ?? others.results[0];
        await env.DB.prepare("UPDATE memberships SET role = 'owner' WHERE org_id = ? AND user_id = ?").bind(org_id, heir.user_id).run();
      }
    }
    const teams = await env.DB.prepare('SELECT org_id FROM memberships WHERE user_id = ?').bind(id).all<{ org_id: string }>();
    for (const t of teams.results) await roomStub(env, orgRoomId(t.org_id)).kick(id);
    await roomStub(env, personalRoomId(id)).destroy();
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
    return json({ ok: true });
  }

  // ---------- Teams ----------
  if (area === 'orgs' && !id && m === 'GET') {
    const q = `%${(url.searchParams.get('q') ?? '').trim()}%`;
    const rows = await env.DB.prepare(
      `SELECT o.id, o.name, o.ccli_license, o.created_at,
        (SELECT COUNT(*) FROM memberships m WHERE m.org_id = o.id) AS members,
        (SELECT GROUP_CONCAT(u.name, ', ') FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = o.id AND m.role = 'owner') AS owners
       FROM orgs o WHERE o.name LIKE ? ORDER BY o.created_at DESC LIMIT 200`,
    )
      .bind(q)
      .all();
    return json({ orgs: rows.results });
  }

  if (area === 'orgs' && id && !sub && m === 'GET') {
    const org = await env.DB.prepare('SELECT id, name, ccli_license, created_at, created_by FROM orgs WHERE id = ?').bind(id).first();
    if (!org) throw new HttpError(404, 'not-found');
    const members = await env.DB.prepare('SELECT u.id, u.name, u.email, m.role, m.created_at FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = ? ORDER BY u.name')
      .bind(id)
      .all();
    const library = await roomStub(env, orgRoomId(id)).adminOverview();
    return json({ org, members: members.results, library, room: orgRoomId(id) });
  }

  if (area === 'orgs' && id && !sub && m === 'PATCH') {
    const body = await readJson(req);
    if (body.name !== undefined) await env.DB.prepare('UPDATE orgs SET name = ? WHERE id = ?').bind(str(body.name, 'name', 1, 80), id).run();
    if (body.ccliLicense !== undefined)
      await env.DB.prepare('UPDATE orgs SET ccli_license = ? WHERE id = ?').bind(String(body.ccliLicense).replace(/\D/g, '').slice(0, 12) || null, id).run();
    return json({ ok: true });
  }

  if (area === 'orgs' && id && !sub && m === 'DELETE') {
    await roomStub(env, orgRoomId(id)).destroy();
    await env.DB.prepare('DELETE FROM orgs WHERE id = ?').bind(id).run();
    return json({ ok: true });
  }

  if (area === 'orgs' && id && sub === 'members' && a && m === 'PATCH') {
    const body = await readJson(req);
    if (typeof body.role !== 'string' || !(ROLES as readonly string[]).includes(body.role)) throw new HttpError(400, 'invalid-role');
    await env.DB.prepare('UPDATE memberships SET role = ? WHERE org_id = ? AND user_id = ?').bind(body.role, id, a).run();
    await roomStub(env, orgRoomId(id)).setRole(a, body.role as Role);
    return json({ ok: true });
  }

  if (area === 'orgs' && id && sub === 'members' && a && m === 'DELETE') {
    await env.DB.prepare('DELETE FROM memberships WHERE org_id = ? AND user_id = ?').bind(id, a).run();
    await roomStub(env, orgRoomId(id)).kick(a);
    return json({ ok: true });
  }

  // ---------- Library contents ----------
  if (area === 'rooms' && id) {
    if (!/^(?:u|o)_[A-Za-z0-9]{16}$/.test(id)) throw new HttpError(404, 'not-found');
    const stub = roomStub(env, id);
    const kind = a as EntityKind | undefined;
    const eid = b;
    if (sub === 'entities' && !kind && m === 'GET') return json({ entities: await stub.adminList() });
    if (sub === 'entities' && kind && eid) {
      if (m === 'GET') return json({ entity: await stub.adminGet(kind, eid) });
      if (m === 'PUT') {
        const body = await readJson(req, 128 * 1024);
        return json({ entity: await stub.adminPut(kind, eid, body.data, author) });
      }
      if (m === 'DELETE') return json({ entity: await stub.adminSetDeleted(kind, eid, true, author) });
      if (m === 'POST' && url.searchParams.get('restore') === '1') return json({ entity: await stub.adminSetDeleted(kind, eid, false, author) });
    }
  }

  // ---------- Read-only SQL on the account database ----------
  if (area === 'sql' && m === 'POST') {
    const body = await readJson(req);
    const sql = str(body.sql, 'sql', 1, 4000).replace(/;\s*$/, '');
    if (!/^\s*(select|with|pragma\s+table_info)\b/i.test(sql) || sql.includes(';')) {
      throw new HttpError(400, 'read-only', 'Only single SELECT statements are allowed here');
    }
    const res = await env.DB.prepare(sql).all();
    // Never show password hashes or token hashes, even to the operator.
    const rows = (res.results as Record<string, unknown>[]).slice(0, 500).map((r) => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(r)) out[k] = /pw_hash|token_hash/.test(k) ? '•••' : v;
      return out;
    });
    return json({ rows, count: res.results.length });
  }

  throw new HttpError(404, 'not-found');
}

export type { User };
