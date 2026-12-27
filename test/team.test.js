import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { allowed } from '../src/auth.js';

test('roles are enforced by the server, secrets stay hidden, leads and logo are validated', async () => {
  const app = createApp({ db: await openDb({ url: '', dataDir: 'memory' }), token: 'test-token-123456',
    composio: { toolkits: async () => [{ slug: 'gmail', name: 'Gmail', categories: [] }], connected: async () => [], connect: async () => 'https://connect.example/x' } });
  const server = createServer(app); await new Promise(r => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, method = 'GET', body, auth = 'test-token-123456') => {
    const res = await fetch(`${base}/api/${path}`, { method, headers: { authorization: `Bearer ${auth}` }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  await call('settings', 'PUT', { composio_api_key: 'ak_secret', wa_verify_token: 'v' });
  assert.strictEqual((await call('settings')).data.composio_api_key, undefined);
  assert.strictEqual((await call('integrations')).data.toolkits.length, 1);

  const member = { name: 'س', email: 'a@b.co', password: 'password-1', role: 'viewer' };
  assert.strictEqual((await call('team', 'POST', { ...member, role: 'owner' })).status, 400);
  const { data: user } = await call('team', 'POST', member);
  assert.strictEqual((await call('login', 'POST', { email: 'a@b.co', password: 'nope' })).status, 401);
  const session = (await call('login', 'POST', { email: 'a@b.co', password: 'password-1' })).data.token;
  assert.strictEqual((await call('contacts', 'GET', null, session)).status, 200);
  assert.strictEqual((await call('contacts', 'POST', { phone: '01000000001' }, session)).status, 403);
  assert.strictEqual((await call('team', 'GET', null, session)).status, 403);
  assert.strictEqual((await call('settings', 'GET', null, session)).data.wa_verify_token, undefined);

  await call(`team/${user.id}`, 'PUT', { role: 'agent' });
  assert.strictEqual((await call('contacts', 'POST', { phone: '01000000001', name: 'ليد', source_type: 'Outbound' }, session)).data.eligible, false);
  assert.strictEqual((await call('campaigns', 'POST', { name: 'x', goal: 'y' }, session)).status, 403);
  await call(`team/${user.id}`, 'PUT', { role: 'manager' });
  assert.strictEqual((await call('settings', 'PUT', { tone: 'ودود' }, session)).status, 200);
  assert.strictEqual((await call('settings', 'PUT', { llm_api_key: 'x' }, session)).status, 403);
  assert.strictEqual(allowed('manager', 'POST', '/api/integrations/connect'), false);

  await call(`team/${user.id}`, 'PUT', { active: false });
  assert.strictEqual((await call('contacts', 'GET', null, session)).status, 401);
  assert.strictEqual((await call('settings', 'PUT', { company_logo: 'data:image/svg+xml;base64,AAAA' })).status, 400);
  assert.strictEqual((await call('stats')).data.sources[0].source, 'Outbound');
  server.close();
});
