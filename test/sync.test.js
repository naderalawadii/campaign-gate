import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

const token = 'test-token-123456';

test('Composio sync and sending, Meta signup and profiles', async () => {
  const calls = [];
  const composio = { toolkits: async () => [], connected: async () => [], connect: async () => '', execute: async (key, user, tool, args) => {
    calls.push({ tool, args });
    if (tool === 'HUBSPOT_LIST_CONTACTS') return { results: [{ id: '7', properties: { firstname: 'منى', phone: '01000000007' } }] };
    if (tool === 'GOOGLESHEETS_VALUES_GET') return { values: [['phone', 'name', 'consent_source', 'consent_date'], ['01000000008', 'كريم', 'فورم', '2026-12-01']] };
    if (tool === 'HUBSPOT_SEARCH_CONTACTS_BY_CRITERIA') return { results: [] };
    if (tool === 'HUBSPOT_CREATE_CONTACT') return { id: '99' };
    if (tool === 'WHATSAPP_GET_MESSAGE_TEMPLATES') return { data: [{ name: 't', language: 'ar', status: 'APPROVED', components: [{ type: 'BODY', text: 'صباح الخير. للإلغاء ابعت إيقاف' }] }] };
    if (tool === 'WHATSAPP_SEND_TEMPLATE_MESSAGE') return { messages: [{ id: 'wamid.c1' }] };
    return {};
  } };
  const whatsapp = { quality: async () => '', signup: async () => ({ access_token: 'biz-token', phone_number_id: '555', phone: '201000000555', name: 'شركة' }) };
  const app = createApp({ db: await openDb({ url: '', dataDir: 'memory' }), token, composio, whatsapp, llm: async () => 'تمام', now: () => new Date('2026-12-27T09:00:00Z') });
  const server = createServer(app); await new Promise(r => server.listen(0, r));
  const call = async (path, method = 'GET', body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  assert.strictEqual((await call('sync/hubspot/import', 'POST', {})).status, 502); // no key yet
  await call('settings', 'PUT', { composio_api_key: 'ak', meta_app_id: '1', wa_app_secret: 's', slack_channel: '#sales' });
  assert.strictEqual((await call('sync/hubspot/import', 'POST', {})).data.noConsent, 1);
  assert.strictEqual((await call('sync/sheets', 'POST', { spreadsheet: 'https://docs.google.com/spreadsheets/d/1abcdefghijklmnopqrstuvwxyz/edit' })).data.eligible, 1);

  const signed = await call('signup/finish', 'POST', { code: 'c', waba_id: '42' });
  assert.strictEqual(signed.data.provider, 'cloud');
  assert.strictEqual(signed.data.access_token, undefined);

  const number = (await call('numbers', 'POST', { phone: '01000000001', provider: 'composio', phone_number_id: '111' })).data;
  const campaign = (await call('campaigns', 'POST', { name: 'x', goal: 'حجز', number_ids: [number.id] })).data;
  const template = (await call(`templates/${number.id}`)).data[0];
  await call(`campaigns/${campaign.id}/templates`, 'PUT', { template: { ...template, params: [] } });
  await call(`campaigns/${campaign.id}/enroll`, 'POST', {});
  await call(`campaigns/${campaign.id}/status`, 'POST', { status: 'active' });
  await call(`campaigns/${campaign.id}/draft`, 'POST', {});
  const [draft] = (await call('queue')).data;
  assert.strictEqual((await call(`messages/${draft.id}/approve`, 'POST', {})).data.sent, true);
  assert.strictEqual(calls.at(-1).tool, 'WHATSAPP_SEND_TEMPLATE_MESSAGE');

  await call(`conversations/${draft.enrollment_id}/outcome`, 'POST', { outcome: 'won' });
  assert.ok(calls.some(c => c.tool === 'SLACK_SEND_MESSAGE'));
  assert.strictEqual((await call(`conversations/${draft.enrollment_id}/meeting`, 'POST', { start: '2027-01-03T12:00', minutes: 90 })).status, 200);
  assert.deepStrictEqual([calls.at(-1).args.event_duration_hour, calls.at(-1).args.event_duration_minutes], [1, 30]);
  assert.strictEqual((await call('sync/hubspot/push', 'POST', {})).status, 200);

  assert.strictEqual((await call('me/profile', 'PUT', { photo: 'data:image/svg+xml;base64,AA' })).status, 400);
  await call('me/profile', 'PUT', { headline: 'مؤسس', experience: [{ title: 'مدير' }] });
  const [owner] = (await call('profiles')).data;
  assert.strictEqual(owner.profile.headline, 'مؤسس');
  assert.strictEqual(owner.stats.won, 1);
  server.close();
});
