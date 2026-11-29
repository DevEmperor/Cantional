// Tiny history router: path segments plus the hash (used for tokens in e-mail links).

export const route = $state({
  path: location.pathname,
  hash: location.hash.slice(1),
  search: new URLSearchParams(location.search),
});

function update() {
  route.path = location.pathname;
  route.hash = location.hash.slice(1);
  route.search = new URLSearchParams(location.search);
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (to === location.pathname + location.search + location.hash) return;
  if (opts.replace) history.replaceState(history.state, '', to);
  else history.pushState({ internal: true }, '', to);
  update();
  if (!opts.replace) window.scrollTo(0, 0);
}

/** Go back within the app, or to `fallback` when the page was opened directly. */
export function back(fallback = '/') {
  if (history.state?.internal) history.back();
  else navigate(fallback, { replace: true });
}

addEventListener('popstate', update);

// Internal links: <a href="/…"> navigates without reloading.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element | null)?.closest?.('a');
  if (!a || a.target || a.hasAttribute('download')) return;
  const href = a.getAttribute('href');
  if (!href || !href.startsWith('/') || href.startsWith('//') || href.startsWith('/api/')) return;
  e.preventDefault();
  navigate(href);
});

/** Match "/song/:room/:id" against the current path. */
export function match(pattern: string, path = route.path): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
  if (p.length !== s.length) return null;
  const out: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) out[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return out;
}
