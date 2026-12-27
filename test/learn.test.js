import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { redact, parseChatExport } from '../src/learn.js';

test('chat exports are parsed and personal numbers never reach the model', () => {
  assert.strictEqual(redact('كلمني على +20 100 123 4567 او a@b.com'), 'كلمني على [رقم] او [إيميل]');
  const chat = parseChatExport('[12/26/26, 10:15:02 PM] أنا: صباح الخير\nسطر تاني\n26/12/2026, 22:16 - عميل: السعر كام؟', 'أنا');
  assert.deepStrictEqual(chat.map(m => m.from), ['us', 'customer']);
  assert.match(chat[0].text, /سطر تاني/);
});

test('a lesson is used only after a person approves it', async () => {
  const prompts = [];
  const app = createApp({ db: await openDb({ url: '', dataDir: 'memory' }), token: 'test-token-123456', llm: async input => {
    prompts.push(input);
    return input.prompt.startsWith('<material>') ? '[{"kind":"style","text":"ابدأ بسؤال واحد. رقم 01001234567"},{"kind":"other","text":"x"}]' : 'تمام';
  } });
  const server = createServer(app); await new Promise(r => server.listen(0, r));
  const call = async (path, method = 'GET', body) => (await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { authorization: 'Bearer test-token-123456' }, body: body && JSON.stringify(body) })).json();
  assert.strictEqual((await call('lessons/import', 'POST', { source: 'whatsapp', text: '26/12/2026, 22:16 - عميل: رقمي 01001234567' })).added, 1);
  assert.ok(!prompts[0].prompt.includes('01001234567'));
  const [lesson] = (await call('lessons')).lessons;
  assert.ok(!lesson.text.includes('01001234567'));
  await call('llm/preview', 'POST', { message: 'سلام' });
  assert.ok(!prompts.at(-1).system.includes('ابدأ بسؤال'));
  await call(`lessons/${lesson.id}`, 'PUT', { status: 'approved' });
  await call('llm/preview', 'POST', { message: 'سلام' });
  assert.ok(prompts.at(-1).system.includes('ابدأ بسؤال'));
  server.close();
});
