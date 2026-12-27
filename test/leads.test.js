import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { SOURCES, cleanDate, guess, shape, tidy } from '../src/leads.js';

const token = 'test-token-123456';

test('columns are recognised by the names people really use', () => {
  const { rows, columns } = tidy([{ 'First Name': 'Mona', 'Last Name': 'Ali', 'Office Phone': '02', 'رقم الموبايل': '01000000011', 'الشركة': 'النور' }]);
  const map = guess(columns, rows, '20');
  assert.deepStrictEqual([map.phone, map.name, map.company], ['رقم الموبايل', 'Full name', 'الشركة']);
  assert.strictEqual(shape(rows, { mapping: { ...map, phone: 'Office Phone' }, columns }, '20')[0].phone, '01000000011', 'falls back to the usable number');
  assert.deepStrictEqual(['2026-12-01T10:00:00Z', '20/12/2026', '12/20/2026', '05/06/2026', '31/02/2026', 'x'].map(cleanDate), ['2026-12-01', '2026-12-20', '2026-12-20', '', '', '']);
});

test('each CRM response becomes plain rows', async () => {
  const read = async (id, data, o = {}) => (await SOURCES[id].page(async () => data, o)).rows[0];
  assert.strictEqual((await read('hubspot', { results: [{ id: '7', properties: { mobilephone: '010' } }] })).id, '7');
  assert.strictEqual((await read('salesforce', { totalSize: 1, records: [{ attributes: {}, Name: 'A', Account: { attributes: {}, Name: 'Acme' } }] }, { object: 'contacts' })).Name, 'A');
  assert.strictEqual((await read('zoho', { data: [{ Account_Name: { name: 'Acme', id: '1' } }] })).Account_Name, 'Acme');
  assert.strictEqual((await read('pipedrive', { data: [{ name: 'A', phone: [{ value: '1' }, { value: '2', primary: true }] }] })).phone, '2');
  const lead = await read('odoo', { result: [{ name: 'Big deal', contact_name: 'Mona', country_id: [65, 'Egypt'], city: false }], offset: 0, limit: 200 });
  assert.deepStrictEqual([lead.contact_name, lead.country_id, lead.city, lead.name], ['Mona', 'Egypt', '', undefined]);
  assert.strictEqual((await read('attio', { data: [{ values: { phone_numbers: [{ original_phone_number: '+201' }] } }] })).phone, '+201');
  assert.strictEqual((await read('close', { data: [{ display_name: 'Acme', contacts: [{ name: 'A', phones: [{ phone: '+201' }] }] }] })).company, 'Acme');
  assert.strictEqual((await read('airtable', { records: [{ fields: { Phone: '1' } }] }, { link: 'https://airtable.com/app12345678901234/tbl12345678901234/viw1' })).Phone, '1');
});

test('leads arrive from a sheet with evidence, and every campaign step can be edited', async () => {
  let sheet = [['الاسم', 'الموبايل', 'الحالة'], ['منى', '01000000011', 'جديد'], ['كريم', '01000000012', 'قديم'], ['علي', 'غلط', 'جديد'], ['نور', '01000000014', 'جديد']];
  const calls = [];
  const composio = { toolkits: async () => [], connected: async () => ['googlesheets'], connect: async () => '', execute: async (key, user, tool, args) => {
    calls.push({ tool, args });
    if (tool === 'GOOGLESHEETS_VALUES_GET') return { values: sheet };
    if (tool === 'GOOGLESHEETS_GET_SHEET_NAMES') return { sheet_names: ['Leads'] };
    if (tool === 'GOOGLESHEETS_SEARCH_SPREADSHEETS') return { spreadsheets: [{ id: 's1', name: 'Mine' }] };
    return {};
  } };
  const db = await openDb({ url: '', dataDir: 'memory' });
  const server = createServer(createApp({ db, token, composio, llm: async () => 'صباح الخير', now: () => new Date('2026-12-27T09:00:00Z') }));
  await new Promise(r => server.listen(0, r));
  const call = async (path, method = 'GET', body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  const post = async (path, body = {}) => call(path, 'POST', body);
  await call('settings', 'PUT', { composio_api_key: 'ak' });
  await post('contacts', { phone: '01000000014', name: 'نور' });
  await post(`contacts/${(await call('contacts')).data[0].id}/opt-out`);

  assert.strictEqual((await post('sync/leads/sources')).data.sources.find(s => s.id === 'googlesheets').connected, true);
  assert.deepStrictEqual((await post('sync/leads/sheets')).data.files, [{ id: 's1', name: 'Mine' }]);
  const from = { source: 'googlesheets', link: 'https://docs.google.com/spreadsheets/d/1abcdefghijklmnopqrstuvwxyz/edit', tab: "O'Neil" };
  const seen = (await post('sync/leads/preview', from)).data;
  assert.strictEqual(calls.at(-1).args.range.startsWith("'O''Neil'!"), true);
  assert.deepStrictEqual([seen.total, seen.phones, seen.mapping.phone, seen.mapping.name], [4, 3, 'الموبايل', 'الاسم']);

  const job = { ...from, mapping: seen.mapping, segment: 'يناير', filter: { column: 'الحالة', value: 'جديد' } };
  const consent = { source: 'فورم', date: '2026-12-20', text: 'موافق', confirmed: true };
  assert.strictEqual((await post('sync/leads/import', { ...job, consent: { ...consent, confirmed: false } })).status, 400);
  assert.strictEqual((await post('sync/leads/import', { ...job, consent: { ...consent, date: '2027-01-20' } })).status, 400);
  const report = (await post('sync/leads/import', { ...job, consent })).data;
  assert.deepStrictEqual([report.imported, report.eligible, report.optedOut, report.invalid.length], [2, 1, 1, 1]);
  assert.strictEqual((await db.one("select consent_source from contacts where phone='201000000014'")).consent_source, '', 'an opt-out gets no new consent');

  // A later sync brings new people without assuming consent for them.
  sheet = [...sheet, ['هنا', '01000000015', 'جديد']];
  const [saved] = (await post('sync/leads/sources')).data.saved;
  const again = (await post('sync/leads/refresh', { id: saved.id })).data;
  assert.deepStrictEqual([again.imported, again.eligible, again.noConsent], [3, 1, 1]);

  const n1 = (await post('numbers', { phone: '01000000001', label: 'a' })).data, n2 = (await post('numbers', { phone: '01000000002', label: 'b' })).data;
  const c = (await post('campaigns', { name: 'x', goal: 'حجز', type: 'outbound', number_ids: [n1.id] })).data;
  const edited = (await call(`campaigns/${c.id}`, 'PUT', { name: 'y', type: 'warm', number_ids: [n2.id], audience: 'المدن: القاهرة' })).data;
  assert.deepStrictEqual([edited.name, edited.type, edited.number_id, edited.goal, edited.conditions], ['y', 'warm', n2.id, 'حجز', '{}']);
  assert.strictEqual((await call(`campaigns/${c.id}`, 'PUT', { name: ' ' })).status, 400);
  assert.strictEqual((await post(`campaigns/${c.id}/enroll`, { segment: 'يناير' })).data.added, 1);
  assert.strictEqual((await call(`campaigns/${c.id}`, 'PUT', { number_ids: [n1.id] })).status, 400, 'people keep their number');
  const audience = (await call(`campaigns/${c.id}/audience`)).data;
  assert.deepStrictEqual([audience.eligible, audience.noConsent, audience.optedOut, audience.segments, audience.people.length], [1, 1, 1, [{ name: 'يناير', count: 1 }], 1]);

  // A draft can still be undone. Once sent, the person stays and the type is fixed.
  await post(`campaigns/${c.id}/status`, { status: 'active' });
  await post(`campaigns/${c.id}/draft`);
  assert.deepStrictEqual((await post(`campaigns/${c.id}/remove`, { all: true })).data, { removed: 1, kept: 0 });
  await post(`campaigns/${c.id}/enroll`, {}); await post(`campaigns/${c.id}/draft`);
  const [draft] = (await call('queue')).data;
  await post(`messages/${draft.id}/approve`, { body: draft.body });
  await db.query("update messages set status='sent',sent_at=now()"); await db.query('update enrollments set last_out_at=now()');
  assert.strictEqual((await post(`campaigns/${c.id}/remove`, { all: true })).data.removed, 0);
  assert.strictEqual((await call(`campaigns/${c.id}`, 'PUT', { type: 'outbound' })).status, 400);

  // Deleting a campaign that reached someone hides it. The conversation and the daily count stay.
  const total = (await call('contacts')).data.length;
  const sentToday = async () => (await call('numbers')).data.find(n => n.id === n2.id).sent_today;
  const before = await sentToday();
  assert.deepStrictEqual((await call(`campaigns/${c.id}`, 'DELETE')).data, { ok: true, kept: 1 });
  assert.strictEqual((await call('campaigns')).data.length, 0);
  assert.deepStrictEqual([before, await sentToday()], [1, 1]);
  for (const [path, method] of [[`campaigns/${c.id}/status`, 'POST'], [`campaigns/${c.id}`, 'PUT'], [`campaigns/${c.id}`, 'DELETE']])
    assert.strictEqual((await call(path, method, { status: 'active' })).status, 404, 'a deleted campaign cannot come back');
  const [chat] = (await call('conversations')).data;
  const cold = await post(`conversations/${chat.id}/compose`, { text: 'متابعة' });
  assert.ok(cold.status !== 200 || (await post(`messages/${cold.data.messageId}/approve`, {})).status === 422, 'no follow-up from a deleted campaign');

  // One that reached nobody is erased with its drafts. The leads stay.
  await post('contacts', { phone: '01000000016', name: 'سارة', consent_source: 'فورم', consent_date: '2026-12-20' });
  const d = (await post('campaigns', { name: 'z', goal: 'حجز', number_ids: [n2.id] })).data;
  await post(`campaigns/${d.id}/enroll`, {}); await post(`campaigns/${d.id}/status`, { status: 'active' }); await post(`campaigns/${d.id}/draft`);
  assert.strictEqual((await call('queue')).data.length, 1);
  assert.deepStrictEqual((await call(`campaigns/${d.id}`, 'DELETE')).data, { ok: true, kept: 0 });
  assert.strictEqual((await call('queue')).data.length, 0);
  assert.strictEqual((await db.query('select 1 as x from campaigns where id=$1', [d.id])).length, 0);
  assert.strictEqual((await call('contacts')).data.length, total + 1);
  server.close();
});
