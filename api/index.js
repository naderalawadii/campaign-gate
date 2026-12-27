// Vercel entry point. Needs DATABASE_URL (Neon or Supabase) and ADMIN_TOKEN.
import { openDb } from '../src/db.js';
import { createPlatform } from '../src/platform.js';

let app;
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV==='preview' && process.env.ALLOW_ISOLATED_PREVIEW!=='yes') {
    res.statusCode=503; return res.end('Use a dedicated preview database and explicitly enable ALLOW_ISOLATED_PREVIEW.');
  }
  const missing = ['DATABASE_URL', 'ADMIN_TOKEN', 'DATA_KEY'].filter(k => !process.env[k]);
  if ((process.env.ADMIN_TOKEN || '').length < 12 && !missing.includes('ADMIN_TOKEN')) missing.push('ADMIN_TOKEN (12+ characters)');
  if (missing.length) { res.statusCode = 500; return res.end(`Set these environment variables in Vercel, then redeploy: ${missing.join(', ')}`); }
  app ??= openDb().then(db=>createPlatform({db,token:process.env.ADMIN_TOKEN})).catch(e=>{app=null;throw e;});
  return (await app)(req, res);
}
