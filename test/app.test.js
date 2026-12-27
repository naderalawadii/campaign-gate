import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import * as guard from '../src/guard.js';
import { normalizePhone, parseCsv, toCsv } from '../src/csv.js';

test('opt-out detection', () => {
  for (const t of ['إيقاف', 'وقف', 'STOP', 'لو سمحت متبعتليش تاني', 'مش عايز رسايل']) assert.ok(guard.isOptOut(t), t);
  for (const t of ['أنا في وقفة العيد', 'ابعتلي التفاصيل', 'nonstop']) assert.ok(!guard.isOptOut(t), t);
});

test('phones, csv, export safety', () => {
  assert.equal(normalizePhone('01012345678'), '201012345678');
  assert.equal(normalizePhone('+966 50 123 4567'), '966501234567');
  assert.equal(normalizePhone('123'), null);
  assert.equal(parseCsv('\uFEFFphone,notes\n010,"a, ""b"""')[0].notes, 'a, "b"');
  assert.ok(toCsv([{ a: '=1+1' }], ['a']).includes(`"'=1+1"`));
});

test('content rules', () => {
  assert.ok(guard.checkContent('ابعت رقم البطاقة').length);
  assert.ok(guard.checkContent('عرض القمار').length);
  assert.ok(guard.checkContent('أهلا {{name}}').length);
  assert.equal(guard.checkContent('صباح الخير يا أستاذ أحمد').length, 0);
});

test('full flow: import, draft, approve, send, reply, opt-out', async () => {
  let clock = new Date('2026-12-27T10:00:00Z'); // 12:00 Cairo
  const db = await openDb({ url: '', dataDir: 'memory' });
  const token = 'test-token-123456';
  const server = createServer(createApp({ db, token, llm: async () => 'صباح الخير، معاك نادر من إنيجما.', now: () => clock }));
  await new Promise(r => server.listen(0, r));
  const call = async (path, method = 'GET', body, auth = token) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { authorization: `Bearer ${auth}` }, body: body && JSON.stringify(body) });
    return { status: res.status, ...{ data: await res.json() } };
  };
  try {
    assert.equal((await call('stats', 'GET', undefined, 'wrong')).status, 401);
    await call('settings', 'PUT', { provider: 'groq', llm_api_key: 'secret-key', model: 'x' });
    const saved = (await call('settings')).data;
    assert.ok(saved.llm_key_saved && !JSON.stringify(saved).includes('secret-key'));
    assert.equal((await call('settings', 'PUT', { provider: 'custom' })).data.llm_key_saved, false);
    const num = (await call('numbers', 'POST', { label: 'A', phone: '01011111111', daily_cap: 1 })).data;
    const csv = 'phone,name,consent_source,consent_date\n01022222222,أ,فورم,2026-12-01\n01033333333,ب,فورم,2026-12-01\n01044444444,ج,,\n12,د,,';
    const report = (await call('contacts/import', 'POST', { csv })).data;
    assert.deepEqual([report.imported, report.eligible, report.optedOut, report.invalid], [3, 3, 0, [5]]);
    const camp = (await call('campaigns', 'POST', { name: 'c', goal: 'اجتماع', number_id: num.id })).data;
    assert.equal((await call(`campaigns/${camp.id}/enroll`, 'POST', {})).data.added, 3);
    // inactive campaign drafts nothing
    assert.equal((await call(`campaigns/${camp.id}/draft`, 'POST', {})).data.results.filter(r => r.messageId).length, 0);
    await call(`campaigns/${camp.id}/status`, 'POST', { status: 'active' });
    await call(`campaigns/${camp.id}/draft`, 'POST', {});
    const [m1, m2] = (await call('queue')).data;
    assert.equal(m1.body, 'صباح الخير، معاك نادر من إنيجما.', 'nothing is added to what was written');
    assert.equal((await call(`messages/${m1.id}/sent`, 'POST', {})).status, 409); // approval first
    assert.equal((await call(`messages/${m1.id}/approve`, 'POST', { body: ' ' })).status, 422);
    const ok = await call(`messages/${m1.id}/approve`, 'POST', {});
    assert.ok(ok.data.link.startsWith('https://wa.me/201022222222?text='));
    await call(`messages/${m1.id}/sent`, 'POST', {});
    assert.equal((await call(`messages/${m2.id}/approve`, 'POST', {})).status, 422); // daily cap of 1
    const conv = m1.enrollment_id;
    const answered = (await call(`conversations/${conv}/reply`, 'POST', { text: 'ممكن تفاصيل؟' })).data;
    assert.ok(answered.messageId); // replies are not blocked by the new-conversation cap
    const out = (await call(`conversations/${conv}/reply`, 'POST', { text: 'خلاص متبعتليش' })).data;
    assert.equal(out.optedOut, true);
    assert.equal((await call(`messages/${answered.messageId}/approve`, 'POST', {})).status, 404);
    // re-import does not undo the opt-out
    await call('contacts/import', 'POST', { csv });
    assert.equal((await call('contacts')).data.find(c => c.phone === '201022222222').opted_out, true);
    // quiet hours
    clock = new Date('2026-12-28T22:00:00Z');
    assert.equal((await call(`messages/${m2.id}/approve`, 'POST', {})).status, 422);
    // two blocks pause the campaign
    await call(`conversations/${conv}/outcome`, 'POST', { outcome: 'blocked' });
    clock = new Date('2026-12-29T10:00:00Z');
    await call(`messages/${m2.id}/approve`, 'POST', {});
    await call(`messages/${m2.id}/sent`, 'POST', {});
    await call(`conversations/${m2.enrollment_id}/outcome`, 'POST', { outcome: 'blocked' });
    assert.equal((await call('campaigns')).data[0].status, 'paused');
  } finally { server.close(); }
});

test('drafts can be requested one at a time, moving past people who are skipped', async () => {
  const db = await openDb({ url: '', dataDir: 'memory' }), token = 'test-token-123456';
  let calls = 0;
  const server = createServer(createApp({ db, token, llm: async () => { calls++; return 'صباح الخير، معاك نادر من إنيجما.'; }, now: () => new Date('2026-12-27T10:00:00Z') }));
  await new Promise(r => server.listen(0, r));
  const post = async (path, body = {}) => (await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) })).json();
  try {
    const num = await post('numbers', { label: 'A', phone: '01011111111' });
    await post('contacts/import', { csv: 'phone,name,consent_source,consent_date\n01022222222,أ,فورم,2026-12-01\n01033333333,ب,فورم,2026-12-01\n01044444444,ج,فورم,2026-12-01' });
    const c = await post('campaigns', { name: 'c', goal: 'اجتماع', number_id: num.id });
    await post(`campaigns/${c.id}/enroll`); await post(`campaigns/${c.id}/status`, { status: 'active' });
    await db.query("update contacts set opted_out=true where phone='201022222222'");
    const results = [];
    for (;;) {
      const batch = (await post(`campaigns/${c.id}/draft`, { limit: 1, tried: results.map(r => r.enrollmentId) })).results;
      if (!batch.length) break;
      assert.equal(batch.length, 1); results.push(batch[0]);
      assert.ok(results.length <= 3, 'the same person came back twice');
    }
    assert.equal(results.length, 3); assert.equal(results.filter(r => r.messageId).length, 2); assert.equal(calls, 2);
    assert.deepEqual((await post(`campaigns/${c.id}/draft`, { limit: 1, tried: ['x', null] })).results.length, 1);
  } finally { server.close(); await db.close?.(); }
});
