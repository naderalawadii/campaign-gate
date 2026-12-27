import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { fill } from '../src/automations.js';

test('placeholders cannot change the shape of a request', () => {
  assert.deepStrictEqual(fill({ a: 'x {{name}} {{secret}}', n: [1] }, { name: '"},"admin":true', secret: 's' }), { a: 'x "},"admin":true ', n: [1] });
});

test('any system can push leads with a key and be called on events', async () => {
  const calls = [];
  const app = createApp({ db: await openDb({ url: process.env.TEST_DATABASE_URL || '', dataDir: 'memory' }), token: 'test-token-123456',
    composio: { execute: async (k, u, tool, args) => { calls.push({ tool, args }); return {}; } } });
  const server = createServer(app); await new Promise(r => server.listen(0, r));
  const call = async (path, method = 'GET', body, auth = 'test-token-123456') => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { authorization: `Bearer ${auth}` }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  await call('settings', 'PUT', { composio_api_key: 'ak' });
  assert.strictEqual((await call('connect/automations', 'POST', { event: 'new_lead', kind: 'http', target: 'http://insecure' })).status, 400);
  await call('connect/automations', 'POST', { event: 'new_lead', kind: 'composio', target: 'SLACK_SEND_MESSAGE', body: '{"channel":"#s","markdown_text":"{{name}}"}', headers: '{"x-secret":"v"}' });
  const rule = (await call('connect')).data.automations[0];
  assert.strictEqual(rule.headers, undefined);
  const { key } = (await call('connect/keys', 'POST', { name: 'form' })).data;
  assert.strictEqual((await call('contacts', 'GET', null, key)).status, 401);
  assert.strictEqual((await call('v1/leads', 'POST', { phone: '01000000001' }, 'wrong')).status, 401);
  const phone = `010${Date.now().toString().slice(-8)}`;
  assert.deepStrictEqual((await call('v1/leads', 'POST', [{ phone, name: 'ليد' }, { phone: 'x' }], key)).data, { accepted: 1, invalid: 1 });
  assert.deepStrictEqual(calls[0], { tool: 'SLACK_SEND_MESSAGE', args: { channel: '#s', markdown_text: 'ليد' } });
  server.close();
});
