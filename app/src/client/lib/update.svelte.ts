import { t } from './i18n.svelte.ts';
import { toast } from './toasts.svelte.ts';

/**
 * A new version of Cantional: the page compares the version it runs with the one the server runs and
 * offers to reload when the server's is newer. The server tells it when a sync socket connects (after a
 * deploy every socket reconnects to the new code, so open devices learn it within seconds); without a
 * socket the page asks /api/health when it comes back to the screen or online, and now and then.
 * Comparing versions (and not reacting to a new service worker) means the notice never comes again
 * after the reload, when the page already runs the new version.
 */

const RUNNING: string = __APP_VERSION__;
let offered = false;

/** -1, 0 or 1 as `a` is older, the same or newer than `b` ("0.21.0" style; anything else counts as equal). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/).map(Number);
  const pb = b.split(/[.-]/).map(Number);
  if (pa.some(Number.isNaN) || pb.some(Number.isNaN)) return 0;
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

/** The server runs version `v`: offer the reload once if it is newer than this page. */
export function serverVersion(v: string | undefined) {
  if (!v || offered || compareVersions(v, RUNNING) <= 0) return;
  offered = true;
  // Let the service worker fetch the new files right away, so they are there offline as well.
  navigator.serviceWorker
    ?.getRegistration()
    .then((r) => r?.update())
    .catch(() => {});
  toast(t('app.updated'), 'info', { ms: 0, action: { label: t('app.reload'), run: () => location.reload() } });
}

/** Ask the server which version it runs (for pages without a sync socket, and as a second way). */
export async function checkVersion() {
  if (offered || navigator.onLine === false) return;
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    if (r.ok) serverVersion(((await r.json()) as { version?: string }).version);
  } catch {
    // Offline or the server is just restarting: the next check will do.
  }
}
