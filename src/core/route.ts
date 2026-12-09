/** URL-hash routing. Pure functions so they can be unit tested. */
export interface Route {
  view: string; // 'hub' | 'a' | 'b' | 'tour'
  id: string | null; // level id within a wing, e.g. '6', '4d', 'silence'
  params: Record<string, string>;
}

export function parseHash(hash: string): Route {
  let s = (hash || '').replace(/^#/, '');
  if (s.startsWith('/')) s = s.slice(1);
  const qi = s.indexOf('?');
  const path = qi < 0 ? s : s.slice(0, qi);
  const query = qi < 0 ? '' : s.slice(qi + 1);
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const params: Record<string, string> = {};
  for (const kv of query.split('&')) {
    if (!kv) continue;
    const i = kv.indexOf('=');
    const k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i));
    params[k] = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1));
  }
  return { view: parts[0] || 'hub', id: parts.length > 1 ? parts[1] : null, params };
}

export function toHash(r: Route): string {
  let s = '#/' + encodeURIComponent(r.view);
  if (r.id != null && r.id !== '') s += '/' + encodeURIComponent(r.id);
  const keys = Object.keys(r.params).sort();
  if (keys.length) s += '?' + keys.map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(r.params[k])).join('&');
  return s;
}

/** Level key used by the registry: 'hub', 'a6', 'a4d', 'b2', 'bsilence', 'tour'. */
export function routeKey(r: Route): string {
  if (r.view === 'a' || r.view === 'b') return r.view + (r.id ?? '1');
  return r.view;
}

export function keyToRoute(key: string, params: Record<string, string> = {}): Route {
  if (key[0] === 'a' || key[0] === 'b') {
    if (key.length > 1) return { view: key[0], id: key.slice(1), params };
  }
  return { view: key, id: null, params };
}
