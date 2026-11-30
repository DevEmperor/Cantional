import { handleAdmin } from './admin.ts';
import { handleAuth, clientIp, rateLimit } from './auth.ts';
import type { Env } from './env.ts';
import { handleInvites, handleOrgs } from './orgs.ts';
import { handleRooms } from './rooms.ts';
import { HttpError, errorResponse, json } from './util.ts';

export { Room } from './room.ts';

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const [area, ...rest] = parts;

  // Requests that change something must come from our own pages (CSRF protection).
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (req.headers.get('X-Cantional') !== '1') throw new HttpError(403, 'csrf');
    const origin = req.headers.get('Origin');
    if (origin && origin !== url.origin) throw new HttpError(403, 'bad-origin');
  }
  if (area !== 'rooms') await rateLimit(env.API_LIMIT, `api:${clientIp(req)}`);

  switch (area) {
    case 'health':
      return json({ ok: true, version: __APP_VERSION__ });
    case 'auth':
      return handleAuth(req, env, rest.join('/'));
    case 'orgs':
      return handleOrgs(req, env, rest);
    case 'invites':
      return handleInvites(req, env, rest);
    case 'rooms':
      return handleRooms(req, env, rest);
    case 'admin':
      return handleAdmin(req, env, rest);
    default:
      throw new HttpError(404, 'not-found');
  }
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await api(req, env, url);
      } catch (e) {
        return errorResponse(e);
      }
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
