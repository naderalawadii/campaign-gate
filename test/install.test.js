import test from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { Script } from 'node:vm';
import { readdirSync, readFileSync } from 'node:fs';

test('the app can be installed on any host: manifest, icons and worker are served', async () => {
  const app = createApp({ db: await openDb({ url: '', dataDir: 'memory' }), token: 'test-token-123456' });
  const server = createServer(app); await new Promise(r => server.listen(0, r));
  const get = path => fetch(`http://127.0.0.1:${server.address().port}${path}`);
  const manifest = await (await get('/manifest.webmanifest')).json();
  assert.strictEqual(manifest.display, 'standalone');
  for (const path of [...manifest.icons.map(i => i.src), '/sw.js', '/install.js', '/apple-touch-icon.png']) assert.strictEqual((await get(path)).status, 200, path);
  // The worker must never keep private data.
  assert.match(await readFile(new URL('../public/sw.js', import.meta.url), 'utf8'), /api\|webhook/);
  server.close();
});

test('every dashboard script parses', () => {
  const dir = new URL('../public/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) new Script(readFileSync(new URL(f, dir), 'utf8'), { filename: f });
});
