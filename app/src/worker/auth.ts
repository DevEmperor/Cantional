import type { Role, RoomInfo } from '@cantional/sync';
import { accountMail, sendMail } from './email.ts';
import type { Env, RateLimit } from './env.ts';
import { roomStub } from './rooms.ts';
import { HttpError, hashPassword, json, now, parseCookies, randomId, randomToken, readJson, sha256, str, verifyPassword } from './util.ts';

export const SESSION_COOKIE = 'cantional_session';
const SESSION_MS = 90 * 24 * 3600 * 1000;
const RENEW_BELOW_MS = 60 * 24 * 3600 * 1000;

export interface User {
  id: string;
  email: string;
  name: string;
  email_verified: number;
  locale: string;
  created_at: number;
  pending_email?: string | null;
}

type TokenKind = 'verify' | 'reset' | 'email';

export function personalRoomId(userId: string): string {
  return `u_${userId}`;
}

export function orgRoomId(orgId: string): string {
  return `o_${orgId}`;
}

export async function rateLimit(limiter: RateLimit | undefined, key: string): Promise<void> {
  if (!limiter) return;
  const { success } = await limiter.limit({ key });
  if (!success) throw new HttpError(429, 'rate-limited', 'Too many attempts, please wait a minute');
}

export function clientIp(req: Request): string {
  return req.headers.get('CF-Connecting-IP') ?? 'local';
}

function cookie(req: Request, value: string, maxAgeSec: number): string {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

async function createSession(env: Env, req: Request, userId: string): Promise<string> {
  const token = randomToken();
  const t = now();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256(token), userId, t, t + SESSION_MS, (req.headers.get('User-Agent') ?? '').slice(0, 200))
    .run();
  return token;
}

export async function getUser(req: Request, env: Env): Promise<User | null> {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare(
    'SELECT u.id, u.email, u.name, u.email_verified, u.locale, u.created_at, u.pending_email, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?',
  )
    .bind(hash)
    .first<User & { expires_at: number }>();
  if (!row || row.expires_at < now()) return null;
  if (row.expires_at - now() < RENEW_BELOW_MS) {
    await env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').bind(now() + SESSION_MS, hash).run();
  }
  const { expires_at: _, ...user } = row;
  return user;
}

export async function requireUser(req: Request, env: Env): Promise<User> {
  const u = await getUser(req, env);
  if (!u) throw new HttpError(401, 'unauthorized');
  return u;
}

function appUrl(env: Env, req: Request): string {
  return env.APP_URL || new URL(req.url).origin;
}

export async function issueToken(env: Env, userId: string, kind: TokenKind, ttlMs: number): Promise<string> {
  const token = randomToken();
  await env.DB.prepare('DELETE FROM tokens WHERE user_id = ? AND kind = ?').bind(userId, kind).run();
  await env.DB.prepare('INSERT INTO tokens (token_hash, user_id, kind, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), userId, kind, now() + ttlMs)
    .run();
  return token;
}

async function consumeToken(env: Env, token: unknown, kinds: TokenKind[]): Promise<{ userId: string; kind: TokenKind }> {
  // A cut-off or mangled link is an invalid link for the person who opened it, not a malformed request.
  if (typeof token !== 'string' || token.length < 10 || token.length > 200) throw new HttpError(400, 'invalid-token', 'The link is invalid or has expired');
  const hash = await sha256(token);
  const row = await env.DB.prepare('DELETE FROM tokens WHERE token_hash = ? RETURNING user_id, kind, expires_at')
    .bind(hash)
    .first<{ user_id: string; kind: TokenKind; expires_at: number }>();
  if (!row || row.expires_at < now() || !kinds.includes(row.kind)) throw new HttpError(400, 'invalid-token', 'The link is invalid or has expired');
  return { userId: row.user_id, kind: row.kind };
}

async function sendVerification(env: Env, req: Request, user: Pick<User, 'id' | 'email' | 'name' | 'locale'>) {
  const token = await issueToken(env, user.id, 'verify', 48 * 3600 * 1000);
  const mail = accountMail('verify', user.locale, user.name, `${appUrl(env, req)}/verify#${token}`, env.APP_NAME ?? 'Cantional', env.SUPPORT_EMAIL);
  await sendMail(env, user.email, mail);
}

async function sendEmailChange(env: Env, req: Request, user: Pick<User, 'id' | 'name' | 'locale'>, newEmail: string) {
  const token = await issueToken(env, user.id, 'email', 48 * 3600 * 1000);
  const mail = accountMail('email', user.locale, user.name, `${appUrl(env, req)}/verify#${token}`, env.APP_NAME ?? 'Cantional', env.SUPPORT_EMAIL);
  await sendMail(env, newEmail, mail);
}

/** Operators are listed in ADMIN_EMAILS and need a confirmed address. */
export function isAdmin(env: Env, u: Pick<User, 'email' | 'email_verified'>): boolean {
  if (!u.email_verified || !env.ADMIN_EMAILS) return false;
  return env.ADMIN_EMAILS.split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(u.email.toLowerCase());
}

function publicUser(env: Env, u: User) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    emailVerified: !!u.email_verified,
    pendingEmail: u.pending_email ?? null,
    locale: u.locale,
    admin: isAdmin(env, u),
  };
}

export async function roomsFor(env: Env, user: User): Promise<RoomInfo[]> {
  const rows = await env.DB.prepare(
    'SELECT o.id, o.name, m.role FROM memberships m JOIN orgs o ON o.id = m.org_id WHERE m.user_id = ? ORDER BY o.name',
  )
    .bind(user.id)
    .all<{ id: string; name: string; role: Role }>();
  return [
    { id: personalRoomId(user.id), name: user.name, personal: true, role: 'owner' },
    ...rows.results.map((r) => ({ id: orgRoomId(r.id), name: r.name, personal: false, role: r.role })),
  ];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkPassword(p: unknown): string {
  if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw new HttpError(400, 'weak-password', 'Password needs at least 8 characters');
  return p;
}

export async function handleAuth(req: Request, env: Env, path: string): Promise<Response> {
  const method = req.method;

  if (path === 'register' && method === 'POST') {
    const body = await readJson(req);
    const email = str(body.email, 'email', 3, 254).toLowerCase();
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'invalid-email');
    await rateLimit(env.AUTH_LIMIT, `register:${clientIp(req)}`);
    const name = str(body.name, 'name', 1, 80);
    const password = checkPassword(body.password);
    const locale = body.locale === 'en' ? 'en' : 'de';
    const exists = await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first();
    if (exists) throw new HttpError(409, 'email-taken', 'An account with this e-mail already exists');
    const user: User = { id: randomId(), email, name, email_verified: 0, locale, created_at: now() };
    await env.DB.prepare('INSERT INTO users (id, email, name, pw_hash, email_verified, locale, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)')
      .bind(user.id, email, name, await hashPassword(password), locale, user.created_at)
      .run();
    const token = await createSession(env, req, user.id);
    await sendVerification(env, req, user);
    return json(
      { user: publicUser(env,user), rooms: await roomsFor(env, user) },
      { headers: { 'Set-Cookie': cookie(req, token, SESSION_MS / 1000) } },
    );
  }

  if (path === 'login' && method === 'POST') {
    const body = await readJson(req);
    const email = str(body.email, 'email', 3, 254).toLowerCase();
    await rateLimit(env.AUTH_LIMIT, `login:${clientIp(req)}`);
    await rateLimit(env.AUTH_LIMIT, `login:${email}`);
    const row = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<User & { pw_hash: string }>();
    const ok = row ? await verifyPassword(String(body.password ?? ''), row.pw_hash) : false;
    if (!row || !ok) throw new HttpError(401, 'invalid-credentials', 'E-mail or password is wrong');
    const token = await createSession(env, req, row.id);
    const { pw_hash: _, ...user } = row;
    return json(
      { user: publicUser(env,user), rooms: await roomsFor(env, user) },
      { headers: { 'Set-Cookie': cookie(req, token, SESSION_MS / 1000) } },
    );
  }

  if (path === 'logout' && method === 'POST') {
    const token = parseCookies(req)[SESSION_COOKIE];
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    return json({ ok: true }, { headers: { 'Set-Cookie': cookie(req, '', 0) } });
  }

  if (path === 'me' && method === 'GET') {
    const user = await getUser(req, env);
    if (!user) return json({ user: null, rooms: [] });
    return json({ user: publicUser(env,user), rooms: await roomsFor(env, user) });
  }

  if (path === 'verify' && method === 'POST') {
    const body = await readJson(req);
    const { userId, kind } = await consumeToken(env, body.token, ['verify', 'email']);
    if (kind === 'email') {
      // Confirmation of a new address: swap it in, unless someone registered it meanwhile.
      const row = await env.DB.prepare('SELECT pending_email FROM users WHERE id = ?').bind(userId).first<{ pending_email: string | null }>();
      if (!row?.pending_email) throw new HttpError(400, 'invalid-token', 'The link is invalid or has expired');
      const taken = await env.DB.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').bind(row.pending_email, userId).first();
      if (taken) throw new HttpError(409, 'email-taken');
      await env.DB.prepare('UPDATE users SET email = pending_email, pending_email = NULL, email_verified = 1 WHERE id = ?').bind(userId).run();
      return json({ ok: true, changed: true });
    }
    await env.DB.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').bind(userId).run();
    return json({ ok: true });
  }

  if (path === 'resend-verification' && method === 'POST') {
    const user = await requireUser(req, env);
    await rateLimit(env.AUTH_LIMIT, `mail:${user.id}`);
    if (!user.email_verified) await sendVerification(env, req, user);
    else if (user.pending_email) await sendEmailChange(env, req, user, user.pending_email);
    return json({ ok: true });
  }

  if (path === 'email' && method === 'POST') {
    // Change the address: needs the password; the old address stays until the new one is confirmed.
    const user = await requireUser(req, env);
    const body = await readJson(req);
    await rateLimit(env.AUTH_LIMIT, `mail:${user.id}`);
    const row = await env.DB.prepare('SELECT pw_hash FROM users WHERE id = ?').bind(user.id).first<{ pw_hash: string }>();
    if (!row || !(await verifyPassword(String(body.password ?? ''), row.pw_hash))) throw new HttpError(401, 'invalid-credentials');
    const email = str(body.email, 'email', 3, 254).toLowerCase();
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'invalid-email');
    if (email === user.email) throw new HttpError(400, 'same-email', 'This is already your address');
    const taken = await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first();
    if (taken) throw new HttpError(409, 'email-taken');
    if (!user.email_verified) {
      // Not confirmed yet (typo at sign-up): replace directly and confirm the new one.
      await env.DB.prepare('UPDATE users SET email = ?, pending_email = NULL WHERE id = ?').bind(email, user.id).run();
      await sendVerification(env, req, { ...user, email });
    } else {
      await env.DB.prepare('UPDATE users SET pending_email = ? WHERE id = ?').bind(email, user.id).run();
      await sendEmailChange(env, req, user, email);
    }
    return json({ ok: true });
  }

  if (path === 'request-reset' && method === 'POST') {
    const body = await readJson(req);
    const email = str(body.email, 'email', 3, 254).toLowerCase();
    await rateLimit(env.AUTH_LIMIT, `reset:${clientIp(req)}`);
    await rateLimit(env.AUTH_LIMIT, `reset:${email}`);
    const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<User>();
    if (user) {
      const token = await issueToken(env, user.id, 'reset', 3600 * 1000);
      const mail = accountMail('reset', user.locale, user.name, `${appUrl(env, req)}/reset#${token}`, env.APP_NAME ?? 'Cantional', env.SUPPORT_EMAIL);
      await sendMail(env, user.email, mail);
    }
    // Same answer either way, so the form does not reveal which addresses exist.
    return json({ ok: true });
  }

  if (path === 'reset' && method === 'POST') {
    const body = await readJson(req);
    const password = checkPassword(body.password);
    const { userId } = await consumeToken(env, body.token, ['reset']);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET pw_hash = ?, email_verified = 1 WHERE id = ?').bind(await hashPassword(password), userId),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
    ]);
    return json({ ok: true });
  }

  if (path === 'profile' && method === 'PATCH') {
    const user = await requireUser(req, env);
    const body = await readJson(req);
    const name = body.name !== undefined ? str(body.name, 'name', 1, 80) : user.name;
    const locale = body.locale === 'en' ? 'en' : body.locale === 'de' ? 'de' : user.locale;
    await env.DB.prepare('UPDATE users SET name = ?, locale = ? WHERE id = ?').bind(name, locale, user.id).run();
    return json({ user: publicUser(env,{ ...user, name, locale }) });
  }

  if (path === 'password' && method === 'POST') {
    const user = await requireUser(req, env);
    const body = await readJson(req);
    await rateLimit(env.AUTH_LIMIT, `password:${user.id}`);
    const row = await env.DB.prepare('SELECT pw_hash FROM users WHERE id = ?').bind(user.id).first<{ pw_hash: string }>();
    if (!row || !(await verifyPassword(String(body.current ?? ''), row.pw_hash))) throw new HttpError(401, 'invalid-credentials');
    const password = checkPassword(body.password);
    const current = parseCookies(req)[SESSION_COOKIE];
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET pw_hash = ? WHERE id = ?').bind(await hashPassword(password), user.id),
      // Sign out all other devices.
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, await sha256(current ?? '')),
    ]);
    return json({ ok: true });
  }

  if (path === 'account' && method === 'DELETE') {
    const user = await requireUser(req, env);
    const body = await readJson(req);
    const row = await env.DB.prepare('SELECT pw_hash FROM users WHERE id = ?').bind(user.id).first<{ pw_hash: string }>();
    if (!row || !(await verifyPassword(String(body.password ?? ''), row.pw_hash))) throw new HttpError(401, 'invalid-credentials');
    // Organisations the user owns together with others must be handed over first.
    const owned = await env.DB.prepare(
      `SELECT m.org_id, (SELECT COUNT(*) FROM memberships x WHERE x.org_id = m.org_id) AS members
       FROM memberships m WHERE m.user_id = ? AND m.role = 'owner'`,
    )
      .bind(user.id)
      .all<{ org_id: string; members: number }>();
    for (const o of owned.results) {
      const owners = await env.DB.prepare("SELECT COUNT(*) AS n FROM memberships WHERE org_id = ? AND role = 'owner'").bind(o.org_id).first<{ n: number }>();
      if (o.members > 1 && (owners?.n ?? 0) < 2) throw new HttpError(409, 'transfer-ownership', 'Hand over your teams before deleting the account');
    }
    for (const o of owned.results) {
      if (o.members <= 1) {
        await roomStub(env, orgRoomId(o.org_id)).destroy();
        await env.DB.prepare('DELETE FROM orgs WHERE id = ?').bind(o.org_id).run();
      }
    }
    await roomStub(env, personalRoomId(user.id)).destroy();
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
    return json({ ok: true }, { headers: { 'Set-Cookie': cookie(req, '', 0) } });
  }

  throw new HttpError(404, 'not-found');
}
