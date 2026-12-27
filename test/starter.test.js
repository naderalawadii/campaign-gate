import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

test('starter templates carry an opt-out button, and the campaign topic fills a variable only as approved', async () => {
  const created = [], sent = [];
  const whatsapp = {
    quality: async () => 'GREEN', subscribe: async () => {},
    createTemplate: async (number, version, t) => { created.push(t); return 'PENDING'; },
    send: async (number, version, to, message) => { sent.push(message); return 'wamid.1'; }
  };
  const app = createApp({ db: await openDb({ url: '', dataDir: 'memory' }), token: 'test-token-123456', whatsapp, now: () => new Date('2026-12-27T09:00:00Z') });
  const server = createServer(app); await new Promise(r => server.listen(0, r));
  const call = async (path, method = 'GET', body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { authorization: 'Bearer test-token-123456' }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  const n = (await call('numbers', 'POST', { phone: '01000000001', provider: 'cloud', phone_number_id: '1', waba_id: '9', access_token: 'secret' })).data;
  assert.strictEqual((await call(`numbers/${n.id}/templates`, 'POST', { prefix: 'x' })).status, 400);
  const r = await call(`numbers/${n.id}/templates`, 'POST', { prefix: 'Acme', sender: 'منى {{2}}', company: 'أكمي', footer: 'شعار' });
  assert.strictEqual(r.data.results.length, 7);
  for (const t of created) {
    assert.match(t.name, /^acme_[a-z]+_v1$/);
    const [body] = t.components, buttons = t.components.at(-1).buttons;
    assert.strictEqual(buttons.at(-1).text, 'إيقاف الرسائل');
    assert.ok(buttons.every(b => b.text.length <= 25));
    assert.ok(!/^\{\{|\}\}$/.test(body.text) && !/SENDER|COMPANY/.test(body.text));
    assert.strictEqual(new Set(body.text.match(/\{\{\d+\}\}/g)).size, body.example.body_text[0].length);
  }

  await call('contacts/import', 'POST', { csv: 'phone,name,consent_source,consent_date\n01011111111,أحمد علي,فورم,2026-12-01' });
  const c = (await call('campaigns', 'POST', { name: 'x', goal: 'دعوة', number_ids: [n.id] })).data;
  await call(`campaigns/${c.id}/enroll`, 'POST', {});
  await call(`campaigns/${c.id}/status`, 'POST', { status: 'active' });
  const template = { name: 'acme_topic_v1', lang: 'ar', body: 'السلام عليكم {{1}}، ندعوك لـ {{2}}.', params: ['first_name', 'topic'], buttons: ['ابعت التفاصيل', 'إيقاف الرسائل'] };
  // The opt-out button satisfies the first-message rule.
  assert.strictEqual((await call(`campaigns/${c.id}/templates`, 'PUT', { template, topic: 'لقاء\nالخميس' })).status, 200);
  await call(`campaigns/${c.id}/draft`, 'POST', {});
  const [m] = (await call('queue')).data;
  assert.strictEqual(m.body, 'السلام عليكم أحمد، ندعوك لـ لقاء الخميس.');
  await call(`campaigns/${c.id}/templates`, 'PUT', { template, topic: 'عرض تاني' });
  assert.strictEqual((await call(`messages/${m.id}/approve`, 'POST', {})).status, 422);
  await call(`campaigns/${c.id}/templates`, 'PUT', { template, topic: 'لقاء الخميس' });
  assert.strictEqual((await call(`messages/${m.id}/approve`, 'POST', {})).data.sent, true);
  assert.deepStrictEqual(sent[0].template.components[0].parameters.map(p => p.text), ['أحمد', 'لقاء الخميس']);
  server.close();
});
