import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

const token = 'test-token-123456';

test('a Business app number syncs old chats only on request, and phone replies show without the agent answering twice', async t => {
  const synced = [], sent = [];
  const whatsapp = { quality: async () => 'GREEN', syncApp: async (number, version, type) => { synced.push(type); },
    send: async () => { sent.push(1); return 'x'; },
    signup: async () => ({ access_token: 'biz', phone_number_id: '555', phone: '201000000555', name: 'شركة', on_biz_app: true }) };
  const app = createApp({ db: await openDb({ url: '', dataDir: 'memory' }), token, whatsapp, llm: async () => 'تمام', now: () => new Date('2026-12-27T09:00:00Z') });
  const server = createServer(app); await new Promise(r => server.listen(0, r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, method = 'GET', body) => {
    const res = await fetch(`${base}/api/${path}`, { method, headers: { authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  const hook = async (field, value) => {
    const event = JSON.stringify({ entry: [{ changes: [{ field, value: { metadata: { phone_number_id: '555' }, ...value } }] }] });
    const signature = 'sha256=' + createHmac('sha256', 'secret').update(event).digest('hex');
    return (await fetch(`${base}/webhook`, { method: 'POST', headers: { 'x-hub-signature-256': signature }, body: event })).status;
  };
  await call('settings', 'PUT', { meta_app_id: '1', wa_app_secret: 'secret' });
  await call('signup/finish', 'POST', { code: 'c', waba_id: '42' });
  assert.deepStrictEqual(synced, []); // new messages only, unless asked
  await call('signup/finish', 'POST', { code: 'c', waba_id: '42', sync_history: true });
  assert.deepStrictEqual(synced, ['smb_app_state_sync', 'history']);

  await hook('smb_app_state_sync', { state_sync: [{ type: 'contact', action: 'add', contact: { full_name: 'سارة', phone_number: '201022222222' } }] });
  const history = { history: [{ metadata: { phase: 0, progress: 100 }, threads: [{ id: '201022222222', messages: [
    { from: '201022222222', id: 'w1', timestamp: '1798300000', type: 'text', text: { body: 'السعر كام؟' } },
    { from: '201000000555', id: 'w2', timestamp: '1798300100', type: 'text', text: { body: 'هبعتلك' } }] }] }] };
  assert.strictEqual(await hook('history', history), 200);
  await hook('history', history); // Meta redelivers
  await hook('history', { messages: [{ from: '201022222222', id: 'w3', type: 'image', image: {} }] }); // old media is not a new message
  let [conv] = (await call('conversations')).data;
  assert.deepStrictEqual([conv.name, conv.last_message, conv.last_in_at], ['سارة', 'هبعتلك', null]);
  assert.strictEqual((await call(`conversations/${conv.id}`)).data.messages.length, 2);
  assert.strictEqual((await call('contacts')).data[0].consent_source, '');
  assert.strictEqual((await call('queue')).data.length, 0);
  assert.strictEqual((await call('numbers')).data[0].sync_status, 'history:100');

  // A new message is drafted; answering it from the phone drops the draft.
  await hook('messages', { messages: [{ from: '201022222222', id: 'n1', type: 'text', text: { body: 'لسه مستنية' } }] });
  assert.strictEqual((await call('queue')).data.length, 1);
  await hook('smb_message_echoes', { message_echoes: [{ from: '201000000555', to: '201022222222', id: 'e1', timestamp: '1798362000', type: 'text', text: { body: 'معلش، أهو' } }] });
  assert.strictEqual((await call('queue')).data.length, 0);
  [conv] = (await call('conversations')).data;
  assert.deepStrictEqual([conv.status, conv.last_message], ['sent', 'معلش، أهو']);
  assert.strictEqual(sent.length, 0);

  whatsapp.signup = async () => ({ access_token: 'biz', phone_number_id: '777', phone: '201000000777', name: 'x', on_biz_app: false });
  assert.match((await call('signup/finish', 'POST', { code: 'c', waba_id: '42' })).data.warning, /Register/);

  // A number is removable only while it has no history.
  const [used, fresh] = (await call('numbers')).data;
  assert.strictEqual((await call(`numbers/${used.id}`, 'DELETE')).status, 409);
  assert.strictEqual((await call(`numbers/${fresh.id}`, 'DELETE')).status, 200);
  assert.deepStrictEqual((await call('numbers')).data.map(n => n.id), [used.id]);
});
