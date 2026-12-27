import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

const token = 'test-token-123456';

test('a new number gets a conversation, may be answered for 24 hours after approval, and never counts as consent', async t => {
  const sent = [];
  let clock = new Date('2026-12-27T01:50:00Z'); // 03:50 in Cairo: an answer is not held by sending hours
  let modelDown = false;
  const whatsapp = { quality: async () => 'GREEN', subscribe: async () => {}, templates: async () => [],
    send: async (number, version, to, message) => { sent.push({ to, message }); return `wamid.${sent.length}`; } };
  const app = createApp({ db: await openDb({ url: '', dataDir: 'memory' }), token, whatsapp, now: () => clock,
    llm: async () => { if (modelDown) throw new Error('model down'); return 'صباح النور، أقدر أساعدك في إيه؟'; } });
  const server = createServer(app); await new Promise(r => server.listen(0, r));
  t.after(() => { server.closeAllConnections(); server.close(); }); // so a failed assertion does not hang the run
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, method = 'GET', body) => {
    const res = await fetch(`${base}/api/${path}`, { method, headers: { authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  await call('settings', 'PUT', { wa_app_secret: 'app-secret' });
  await call('numbers', 'POST', { phone: '01000000001', provider: 'cloud', phone_number_id: '111', waba_id: '9', access_token: 'secret-token' });
  let n = 0;
  const hook = async (from, message) => {
    const event = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: '111' }, contacts: [{ wa_id: from, profile: { name: 'سارة' } }],
      messages: [{ id: `in.${++n}`, from, ...message }] } }] }] });
    const signature = 'sha256=' + createHmac('sha256', 'app-secret').update(event).digest('hex');
    return (await fetch(`${base}/webhook`, { method: 'POST', headers: { 'x-hub-signature-256': signature }, body: event })).status;
  };
  const say = (from, text) => hook(from, { type: 'text', text: { body: text } });

  assert.strictEqual(await say('201022222222', 'صباح الخير'), 200);
  let [conv] = (await call('conversations')).data;
  assert.deepStrictEqual([conv.name, conv.phone, conv.status, conv.last_message], ['سارة', '201022222222', 'drafted', 'صباح الخير']);
  assert.deepStrictEqual((await call('campaigns')).data, []);
  assert.strictEqual((await call('numbers/1/label', 'POST', { label: 'رقم المبيعات' })).status, 200);
  assert.strictEqual((await call('conversations')).data[0].number_label, 'رقم المبيعات');
  const contact = (await call('contacts')).data[0];
  assert.deepStrictEqual([contact.consent_source, contact.consent_date, contact.source_type], ['', '', 'Inbound']);

  // Nothing leaves before a person approves.
  assert.strictEqual(sent.length, 0);
  const draft = (await call('queue')).data[0];
  assert.strictEqual((await call(`messages/${draft.id}/approve`, 'POST', {})).data.sent, true);
  assert.strictEqual(sent[0].to, '201022222222');

  // Once answered, a second unprompted message is outreach and needs real consent.
  assert.strictEqual((await call(`conversations/${conv.id}/compose`, 'POST', { text: 'متابعة' })).status, 422);

  // A second message stays in the same conversation; the owner can write the answer.
  clock = new Date('2026-12-27T01:55:00Z');
  await say('201022222222', 'عايزة تفاصيل');
  assert.strictEqual((await call('conversations')).data.length, 1);
  await call(`messages/${(await call('queue')).data[0].id}/reject`, 'POST', {});
  assert.strictEqual((await call('conversations')).data[0].status, 'replied');
  assert.strictEqual((await call(`conversations/${conv.id}/compose`, 'POST', { text: 'أكيد، تحبي مكالمة؟' })).status, 200);
  const mine = (await call('queue')).data[0];
  assert.strictEqual(sent.length, 1);

  // After 24 hours the approval is refused.
  clock = new Date('2026-12-28T02:00:00Z');
  assert.strictEqual((await call(`messages/${mine.id}/approve`, 'POST', {})).status, 422);
  assert.strictEqual(sent.length, 1);

  // Being in the inbox neither enrols them in a campaign nor blocks a consented enrolment.
  const campaign = (await call('campaigns', 'POST', { name: 'x', goal: 'حجز', number_id: 1 })).data;
  assert.strictEqual((await call(`campaigns/${campaign.id}/enroll`, 'POST', {})).data.added, 0);
  await call('contacts', 'POST', { phone: '201022222222', consent_source: 'طلبت على واتساب', consent_date: '2026-12-27' });
  assert.strictEqual((await call(`campaigns/${campaign.id}/enroll`, 'POST', {})).data.added, 1);

  // Voice notes, a model error and an opt-out still leave a conversation behind.
  assert.strictEqual(await hook('201033333333', { type: 'audio', audio: { id: '1' } }), 200);
  modelDown = true;
  assert.strictEqual(await say('201044444444', 'السعر كام؟'), 200);
  modelDown = false;
  await say('201055555555', 'إيقاف');
  const all = (await call('conversations')).data;
  const by = phone => all.find(c => c.phone === phone);
  assert.match(by('201033333333').last_message, /رسالة صوتية/);
  assert.strictEqual(by('201044444444').status, 'replied');
  assert.strictEqual(by('201055555555').opted_out, true);
  assert.strictEqual((await call(`conversations/${by('201055555555').id}/compose`, 'POST', { text: 'تمام' })).status, 422);
});
