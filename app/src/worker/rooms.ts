import type { Role } from '@cantional/sync';
import { orgRoomId, personalRoomId, requireUser, type User } from './auth.ts';
import type { Env } from './env.ts';
import { HttpError, json } from './util.ts';

export function roomStub(env: Env, roomId: string) {
  const ns = env.DO_JURISDICTION ? env.ROOMS.jurisdiction(env.DO_JURISDICTION as DurableObjectJurisdiction) : env.ROOMS;
  return ns.get(ns.idFromName(`room:${roomId}`));
}

/** The caller's role in a room, or an error when they have no access. */
export async function roleIn(env: Env, user: User, roomId: string): Promise<{ role: Role; personal: boolean }> {
  if (roomId === personalRoomId(user.id)) return { role: 'owner', personal: true };
  const m = /^o_([A-Za-z0-9]{16})$/.exec(roomId);
  if (!m) throw new HttpError(404, 'not-found');
  const row = await env.DB.prepare('SELECT role FROM memberships WHERE org_id = ? AND user_id = ?').bind(m[1], user.id).first<{ role: Role }>();
  if (!row) throw new HttpError(403, 'forbidden');
  return { role: row.role, personal: false };
}

export async function handleRooms(req: Request, env: Env, rest: string[]): Promise<Response> {
  const [roomId, action] = rest;
  const user = await requireUser(req, env);
  if (!user.email_verified) throw new HttpError(403, 'verify-email', 'Please confirm your e-mail address first');
  const { role, personal } = await roleIn(env, user, roomId);

  if (action === 'socket' && req.method === 'GET') {
    if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') throw new HttpError(426, 'upgrade-required');
    // Cross-site WebSocket hijacking: only accept our own origin.
    const origin = req.headers.get('Origin');
    if (origin && origin !== new URL(req.url).origin) throw new HttpError(403, 'bad-origin');
    const headers = new Headers(req.headers);
    headers.set('X-Room-Id', roomId);
    headers.set('X-User-Id', user.id);
    headers.set('X-User-Name', encodeURIComponent(user.name));
    headers.set('X-Role', role);
    headers.set('X-Personal', personal ? '1' : '0');
    return roomStub(env, roomId).fetch(new Request(req.url, { method: 'GET', headers }));
  }

  if (action === 'export' && req.method === 'GET') {
    const entities = await roomStub(env, roomId).exportAll();
    return json(
      { format: 'cantional-export', version: 1, room: roomId, exportedAt: new Date().toISOString(), entities },
      { headers: { 'Content-Disposition': `attachment; filename="cantional-${personal ? 'personal' : roomId}.json"` } },
    );
  }

  throw new HttpError(404, 'not-found');
}

export { orgRoomId };
