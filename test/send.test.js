import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { SendError, createWhatsApp } from '../src/whatsapp.js';

const token = 'test-token-123456';

test('approve sends through the Cloud API, contacts are spread over numbers, replies arrive by signed webhook', async () => {
  const sent = [];
  let failNext = null;
  const subscribed = [];
  let refuseSubscribe = false;
  const whatsapp = {
    quality: async () => 'GREEN',
    templates: async () => [],
    subscribe: async number => { if (refuseSubscribe) throw new Error('missing permission'); subscribed.push(number.phone); },
    send: async (number, version, to, message) => {
      if (failNext) { const e = failNext; failNext = null; throw e; }
      sent.push({ from: number.phone, to, message }); return `wamid.${sent.length}`;
    }
  };
  let clock = new Date('2026-12-27T09:00:00Z'); // Sunday 11:00 in Cairo
  const app = createApp({ db: await openDb({ url: '', dataDir: 'memory' }), token, whatsapp, llm: async () => 'تمام، يناسبك الأحد؟', now: () => clock });
  const server = createServer(app); await new Promise(r => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, method = 'GET', body) => {
    const res = await fetch(`${base}/api/${path}`, { method, headers: { authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };

  await call('settings', 'PUT', { wa_app_secret: 'app-secret', wa_verify_token: 'verify-me' });
  assert.strictEqual((await call('settings')).data.wa_app_secret, undefined);
  for (const [n, id] of [['01000000001', '111'], ['01000000002', '222']]) {
    const r = await call('numbers', 'POST', { phone: n, provider: 'cloud', phone_number_id: id, waba_id: '9', access_token: 'secret-token' });
    assert.strictEqual(r.data.access_token, undefined);
  }
  assert.ok((await call('numbers')).data.every(n => !('access_token' in n) && n.token_saved));
  // Linking by hand subscribes the app to the account's replies; a refusal is reported and can be retried.
  assert.deepStrictEqual(subscribed, ['201000000001', '201000000002']);
  refuseSubscribe = true;
  assert.strictEqual((await call('numbers/1/subscribe', 'POST', {})).status, 502);
  assert.match((await call('numbers', 'POST', { phone: '01000000001', provider: 'cloud', phone_number_id: '111', waba_id: '9' })).data.warning, /missing permission/);
  refuseSubscribe = false;
  assert.strictEqual((await call('numbers/1/subscribe', 'POST', {})).status, 200);
  await call('contacts/import', 'POST', { csv: 'phone,name,consent_source,consent_date\n' + [1, 2, 3, 4].map(i => `0101111111${i},عميل${i},فورم,2026-12-01`).join('\n') });
  const c = (await call('campaigns', 'POST', { name: 'x', goal: 'حجز', number_ids: [1, 2] })).data;
  await call(`campaigns/${c.id}/enroll`, 'POST', {});
  await call(`campaigns/${c.id}/status`, 'POST', { status: 'active' });

  // No approved template: nothing is drafted for first contact.
  assert.match((await call(`campaigns/${c.id}/draft`, 'POST', {})).data.results[0].skipped.join(), /قالب/);
  assert.strictEqual((await call(`campaigns/${c.id}/templates`, 'PUT', { template: { name: 't', lang: 'ar', body: 'أهلا {{1}}', params: ['first_name'] } })).status, 400);
  await call(`campaigns/${c.id}/templates`, 'PUT', { template: { name: 't', lang: 'ar', body: 'صباح الخير {{1}}. للإلغاء ابعت إيقاف', params: ['first_name'] } });
  await call(`campaigns/${c.id}/draft`, 'POST', {});
  const queue = (await call('queue')).data;
  assert.strictEqual(queue.length, 4);
  assert.deepStrictEqual(queue.map(m => m.number_label).sort(), ['201000000001', '201000000001', '201000000002', '201000000002']);

  // A refusal by Meta leaves a draft; an unknown outcome is held and not resendable.
  failNext = new SendError('template not found', { code: 132001, definite: true });
  assert.strictEqual((await call(`messages/${queue[0].id}/approve`, 'POST', {})).status, 502);
  assert.strictEqual((await call('queue')).data[0].status, 'draft');
  failNext = new SendError('timeout', { definite: false });
  await call(`messages/${queue[1].id}/approve`, 'POST', {});
  assert.strictEqual((await call(`messages/${queue[1].id}/approve`, 'POST', {})).status, 404);
  assert.strictEqual((await call('queue')).data.find(m => m.id === queue[1].id).status, 'unconfirmed');

  // One approval sends exactly once, as the approved template.
  const [a, b] = await Promise.all([call(`messages/${queue[0].id}/approve`, 'POST', { body: 'نص معدل' }), call(`messages/${queue[0].id}/approve`, 'POST', {})]);
  assert.strictEqual([a, b].filter(r => r.data.sent).length, 1);
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].message.template.name, 't');

  // Webhook: verify, reject a bad signature, accept a signed reply once.
  assert.strictEqual(await (await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42`)).text(), '42');
  const phoneId = sent[0].from === '201000000001' ? '111' : '222';
  const event = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: phoneId }, messages: [{ id: 'in.1', from: sent[0].to, type: 'text', text: { body: 'ممكن تفاصيل' } }] } }] }] });
  const hook = signature => fetch(`${base}/webhook`, { method: 'POST', headers: { 'x-hub-signature-256': signature }, body: event });
  assert.strictEqual((await hook('sha256=bad')).status, 401);
  const good = 'sha256=' + createHmac('sha256', 'app-secret').update(event).digest('hex');
  await hook(good); await hook(good);
  const answer = (await call('queue')).data.filter(m => m.kind === 'text');
  assert.strictEqual(answer.length, 1);
  assert.strictEqual((await call(`messages/${answer[0].id}/approve`, 'POST', {})).data.sent, true);
  assert.strictEqual(sent[1].message.type, 'text');
  assert.strictEqual(sent[1].from, sent[0].from);
  server.close();
});

test('subscribing posts to the account with the number token', async () => {
  const calls = [];
  const wa = createWhatsApp(async (url, init) => { calls.push([url, init.method, init.headers.authorization]); return { ok: true, json: async () => ({ success: true }) }; });
  await wa.subscribe({ waba_id: '9', access_token: 't' }, 'v27.0');
  assert.deepStrictEqual(calls, [['https://graph.facebook.com/v27.0/9/subscribed_apps', 'POST', 'Bearer t']]);
});
