import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

const key = 'ab'.repeat(32), token = 'speed-owner-123456';

test('one request frames every page, for each role, without secrets', async t => {
  const db = await openDb({ url: '', dataDir: 'memory', key });
  const server = createServer(createApp({ db, token }));
  await new Promise(r => server.listen(0, r));
  t.after(async () => { server.close(); await db.close(); });
  const call = async (path, method = 'GET', body, auth = token) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { authorization: `Bearer ${auth}` }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  const photo = 'data:image/png;base64,AAAA';
  await call('settings', 'PUT', { company: 'Brand', llm_api_key: 'hidden-key', wa_verify_token: 'hidden-token' });
  await call('me/profile', 'PUT', { photo });
  const owner = (await call('shell')).data;
  assert.deepEqual([owner.company, owner.waiting, owner.user.photo, owner.user.builtIn], ['Brand', 0, photo, true]);
  assert.ok(!JSON.stringify(owner).includes('hidden-'));
  assert.equal((await call('settings')).data.owner_profile, undefined, 'photos travel once, with the profile');
  for (const role of ['viewer', 'custom', 'agent']) {
    await call('team', 'POST', { name: role, email: role + '@example.test', password: 'long-password', role });
    const session = (await call('login', 'POST', { email: role + '@example.test', password: 'long-password' }, '')).data.token;
    const { status, data } = await call('shell', 'GET', undefined, session);
    assert.deepEqual([status, data.user.name, data.user.role, data.user.photo, data.user.builtIn], [200, role, role, '', false]);
  }
  assert.equal((await call('shell', 'GET', undefined, 'wrong')).status, 401);
});

test('an up to date database opens without repeating the upgrade, and an older one is still upgraded', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'cg-speed-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  let db = await openDb({ url: '', dataDir, key });
  await db.create('north');
  // The upgrade would put this table back, so its absence proves the upgrade was skipped.
  await db.query('drop table login_failures');
  await db.close();
  db = await openDb({ url: '', dataDir, key });
  assert.equal((await db.one("select to_regclass('cg_main.login_failures') as t")).t, null);
  // A workspace made by an older version has no mark.
  await (await db.workspace('north')).query('drop table cg_release');
  await db.close();
  db = await openDb({ url: '', dataDir, key });
  assert.ok((await db.one("select to_regclass('cg_main.login_failures') as t")).t);
  assert.ok((await db.one("select to_regclass('cg_north.cg_release') as t")).t);
  await db.close();
  await assert.rejects(openDb({ url: '', dataDir, key: 'cd'.repeat(32) }));
});
