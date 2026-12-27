import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { parseChat } from '../src/chat.js';

const token = 'test-token-123456';

test('reads Android, iPhone and Arabic-digit exports', () => {
  const android = parseChat('12/25/26, 9:05 PM - Messages are end-to-end encrypted.\n12/25/26, 9:05 PM - Sara: hello\nsecond line\n12/26/26, 10:00 AM - Me: hi');
  assert.deepStrictEqual(android.map(m => [m.sender, m.body]), [['Sara', 'hello\nsecond line'], ['Me', 'hi']]);
  assert.strictEqual(new Date(android[0].local).toISOString(), '2026-12-25T21:05:00.000Z');
  const ios = parseChat('\u200e[25/12/2026, 21:05:09] سارة: أهلا');
  assert.strictEqual(new Date(ios[0].local).toISOString(), '2026-12-25T21:05:09.000Z');
  const arabic = parseChat('٢٥‏/١٢‏/٢٠٢٦، ٩:٠٥ م - سارة: السعر ٥٠٠');
  assert.deepStrictEqual([new Date(arabic[0].local).toISOString(), arabic[0].body], ['2026-12-25T21:05:00.000Z', 'السعر ٥٠٠']);
});

test('an imported chat is history only: nothing is sent, no consent, no reply window, no duplicates', async t => {
  const sent = [];
  const app = createApp({ db: await openDb({ url: '', dataDir: 'memory' }), token, now: () => new Date('2026-12-27T08:00:00Z'),
    whatsapp: { send: async () => { sent.push(1); return 'x'; } }, llm: async () => 'x' });
  const server = createServer(app); await new Promise(r => server.listen(0, r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const call = async (path, method = 'GET', body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  await call('numbers', 'POST', { phone: '01000000001' });
  const text = '26/12/2026, 11:00 - سارة: عايزة السعر\n26/12/2026, 11:05 - نادر: تمام هبعته';
  assert.deepStrictEqual((await call('conversations/import', 'POST', { text })).data, { senders: ['سارة', 'نادر'], count: 2 });
  const body = { text, me: 'نادر', number_id: 1, phone: '01022222222' };
  const first = (await call('conversations/import', 'POST', body)).data;
  assert.deepStrictEqual([first.added, first.optedOut], [2, false]);
  assert.strictEqual((await call('conversations/import', 'POST', body)).data.added, 0);

  const [conv] = (await call('conversations')).data;
  assert.deepStrictEqual([conv.name, conv.last_message, conv.last_in_at], ['سارة', 'تمام هبعته', null]);
  const contact = (await call('contacts')).data[0];
  assert.deepStrictEqual([contact.consent_source, contact.consent_date], ['', '']);
  assert.strictEqual((await call(`conversations/${conv.id}/compose`, 'POST', { text: 'متابعة' })).status, 422);
  assert.strictEqual((await call('queue')).data.length, 0);
  assert.strictEqual(sent.length, 0);

  const group = text + '\n26/12/2026, 11:06 - منى: وأنا';
  assert.strictEqual((await call('conversations/import', 'POST', { ...body, text: group })).status, 400);
  const stop = text + '\n26/12/2026, 11:10 - سارة: إيقاف';
  assert.strictEqual((await call('conversations/import', 'POST', { ...body, text: stop })).data.optedOut, true);
  assert.strictEqual((await call('conversations')).data[0].opted_out, true);
});
