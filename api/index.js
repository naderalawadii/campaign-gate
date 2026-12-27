// Vercel entry point: isolated preview/production credentials required.
// The readiness probe verifies database schema, encryption key, and connectivity.
import { openDb } from '../src/db.js';
import { createPlatform } from '../src/platform.js';

let app;
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'preview' && process.env.ALLOW_ISOLATED_PREVIEW !== 'yes') {
    res.statusCode = 503;
    return res.end('Use a dedicated preview database and explicitly enable ALLOW_ISOLATED_PREVIEW.');
  }
  const missing = ['DATABASE_URL', 'ADMIN_TOKEN', 'DATA_KEY'].filter(k => !process.env[k]);
  if ((process.env.ADMIN_TOKEN || '').length < 12 && !missing.includes('ADMIN_TOKEN')) missing.push('ADMIN_TOKEN (12+ characters)');
  if (missing.length) {
    res.statusCode = 500;
    return res.end(`Set these environment variables in Vercel, then redeploy: ${missing.join(', ')}`);
  }
  app ??= openDb().then(db => ({db, handle: createPlatform({db,token:process.env.ADMIN_TOKEN})})).catch(err => {
    app = null;
    throw err;
  });
  try {
    const ready = await app;
    if (req.method === 'GET' && new URL(req.url, 'http://localhost').pathname === '/api/health') {
      // Never reveal customer data, provider settings, secrets or SQL errors.
      await ready.db.query('select 1 as ok');
      // Confirm this release's required migration exists; a stale Vercel deployment
      // must not be mistaken for a successfully deployed current release.
      const marker = await ready.db.one("select to_regclass('linked_worker_status')::text as name");
      if (!marker?.name) throw Error('Current schema not ready');
      res.statusCode = 200;
      res.setHeader('content-type', 'application/json');
      res.setHeader('cache-control', 'no-store');
      return res.end('{"ok":true,"schema":2}');
    }
    return ready.handle(req, res);
  } catch {
    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader('cache-control', 'no-store');
      return res.end('Service unavailable. Check database connectivity and encryption key.');
    }
    res.end();
  }
}
