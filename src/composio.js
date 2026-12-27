// Composio: one catalog for the apps the company already uses. Connecting links an account; it sends nothing by itself.
const BASE = 'https://backend.composio.dev/api/v3';
const EXECUTE = 'https://backend.composio.dev/api/v3.1/tools/execute/';

export function createComposio(fetchFn = fetch) {
  async function call(key, path, body) {
    const res = await fetchFn(BASE + path, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(30000),
      headers: { 'x-api-key': key, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error?.message || data.message || `Composio HTTP ${res.status}`);
    return data;
  }
  let cache = { key: '', at: 0, items: [] };
  return {
    // Runs one tool on the connected account. definite=false means the outcome is unknown.
    async execute(key, user, tool, args) {
      let res;
      try {
        res = await fetchFn(EXECUTE + tool, { method: 'POST', signal: AbortSignal.timeout(45000), headers: { 'x-api-key': key, 'content-type': 'application/json' },
          body: JSON.stringify({ user_id: user, version: 'latest', arguments: args }) });
      } catch (e) { throw Object.assign(new Error(`مفيش رد من Composio: ${e.message}`), { definite: false }); }
      const d = await res.json().catch(() => ({}));
      if (!res.ok || d.successful === false) throw Object.assign(new Error(String(d.error?.message || d.error || `Composio HTTP ${res.status}`).slice(0, 300)), { definite: res.status < 500 });
      return d.data || {};
    },
    async toolkits(key) {
      if (cache.key === key && Date.now() - cache.at < 3600000) return cache.items;
      const items = [];
      let cursor = '';
      for (let page = 0; page < 10; page++) {
        const d = await call(key, `/toolkits?limit=1000&sort_by=usage${cursor && '&cursor=' + encodeURIComponent(cursor)}`);
        items.push(...(d.items || []).map(t => ({ slug: t.slug, name: t.name, logo: t.meta?.logo || '', description: t.meta?.description || '',
          categories: (t.meta?.categories || []).map(c => c.name) })));
        cursor = d.next_cursor || '';
        if (!cursor) break;
      }
      cache = { key, at: Date.now(), items };
      return items;
    },
    async connected(key, user) {
      const d = await call(key, `/connected_accounts?limit=200&user_ids=${encodeURIComponent(user)}`);
      return (d.items || []).filter(a => a.status === 'ACTIVE').map(a => a.toolkit?.slug).filter(Boolean);
    },
    // Uses Composio's own OAuth app for the toolkit, then returns the hosted page where the person signs in.
    async connect(key, user, slug) {
      const config = await call(key, '/auth_configs', { toolkit: { slug }, auth_config: { type: 'use_composio_managed_auth' } });
      const link = await call(key, '/connected_accounts/link', { auth_config_id: config.auth_config?.id || config.id, user_id: user });
      return link.redirect_url;
    }
  };
}
