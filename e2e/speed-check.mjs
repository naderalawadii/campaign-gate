// Measures how fast the dashboard answers a click when the server is far away. Run after installing playwright.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.env.APP_ROOT || '.'), load = file => import(pathToFileURL(resolve(root, file)));
const { openDb } = await load('src/db.js');
const { createPlatform } = await load('src/platform.js');
const DELAY = 220, token = 'speed-test-123456', measureOnly = process.env.MEASURE_ONLY === 'yes';
const db = await openDb({ url: '', dataDir: 'memory' });
const handle = createPlatform({ db, token, llm: async () => 'أهلا، معاك فريق الشركة.' });
let calls = [], times = [], failing = '';
const server = createServer((req, res) => {
  if (!req.url.startsWith('/api/')) return handle(req, res);
  times.push(Date.now()); calls.push(req.method + ' ' + req.url.slice(5));
  if (failing && req.url === failing) return setTimeout(() => { res.writeHead(504); res.end('An error occurred'); }, DELAY);
  setTimeout(() => handle(req, res), DELAY);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (path, method, body) => (await fetch(`${base}/api/${path}`, { method, headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) })).json();
await call('settings', 'PUT', { setup_done: 'yes', company: 'Test' });
const number = await call('numbers', 'POST', { label: 'A', phone: '01011111111' });
await call('contacts/import', 'POST', { csv: 'phone,name\n01022222222,Mona\n01033333333,Ali' });
const campaign = await call('campaigns', 'POST', { name: 'First campaign', goal: 'Meeting', number_id: number.id });
await call(`campaigns/${campaign.id}/enroll`, 'POST', {});
await db.query("update campaigns set status='active'");
for (const e of await db.query('select id from enrollments order by id'))
  await db.query("insert into messages(enrollment_id,direction,body,status,first) values($1,'out','Draft text','draft',true)", [e.id]);

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(t => sessionStorage.setItem('token', t), token);
  const until = async (action, ready) => {
    calls = [];
    const start = Date.now();
    await action();
    await page.waitForFunction(ready, null, { polling: 10 });
    return Date.now() - start;
  };
  const nav = key => page.evaluate(k => { document.querySelector(`[data-tour="nav-${k}"]`).click(); }, key);
  const report = {};
  times = [];
  report.open = await until(() => page.goto(base), () => document.querySelector('.kpis'));
  const spread = times.at(-1) - times[0];
  const steps = [['campaigns', () => document.querySelector('[data-tour="new-campaign"]')], ['queue', () => document.querySelector('main textarea')],
    ['contacts', () => document.querySelector('main table')], ['protection', () => document.querySelector('[data-tour="health"]')], ['settings', () => document.querySelector('main .tabs')], ['home', () => document.querySelector('.kpis')]];
  for (const round of ['first', 'again']) for (const [key, ready] of steps) { report[`${round}:${key}`] = await until(() => nav(key), ready); await page.waitForTimeout(60); }
  console.table(report);
  if (measureOnly) process.exitCode = 0;
  else {
    for (const [name, ms] of Object.entries(report)) if (name.startsWith('again')) assert.ok(ms < DELAY, `${name} took ${ms} ms`);
    // Everything is asked for before the first answer comes back.
    assert.ok(spread < DELAY, `requests waited for each other: ${spread} ms`);

    // A change made elsewhere shows up on a page that opened from memory.
    await page.waitForTimeout(3200);
    await db.query("update campaigns set name='Renamed elsewhere'");
    await nav('campaigns');
    await page.waitForFunction(() => document.querySelector('main').innerText.includes('Renamed elsewhere'), null, { timeout: 3000 });

    // It never replaces what someone is typing. They get a notice instead.
    await nav('queue'); await page.waitForTimeout(700); await nav('home'); await page.waitForTimeout(3200);
    await db.query("update messages set body='Changed elsewhere' where id=(select max(id) from messages)");
    await nav('queue');
    await page.locator('main textarea').first().click();
    await page.locator('main textarea').first().pressSequentially('my words ');
    await page.locator('.newer').waitFor({ timeout: 3000 });
    assert.match(await page.locator('main textarea').first().inputValue(), /my words/);

    // After an action the page is rebuilt from the server, never from memory.
    calls = [];
    const before = await page.locator('main textarea').count();
    await page.locator('main .btn', { hasText: 'رفض' }).first().click();
    await page.waitForFunction(n => document.querySelectorAll('main textarea').length === n - 1, before);
    assert.ok(calls.includes('GET queue') && calls.includes('GET shell'), calls.join());

    // A failed background check keeps the page and stays quiet. Signing out empties the memory.
    await page.waitForTimeout(3700);
    failing = '/api/campaigns';
    await nav('campaigns');
    await page.waitForTimeout(700);
    assert.ok(await page.evaluate(() => document.querySelector('main').innerText.includes('Renamed elsewhere')));
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('toast')).display), 'none');
    failing = '';
    await page.evaluate(() => login());
    await page.locator('.login').waitFor();
    assert.equal(await page.evaluate(() => answers.size + flights.size), 0);
    assert.deepEqual(errors, []);
    console.log('Speed check passed.');
  }
} finally { await browser.close(); server.closeAllConnections(); server.close(); await db.close(); }
