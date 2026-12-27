// Vercel entry point. Needs DATABASE_URL (Neon or Supabase) and ADMIN_TOKEN.
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

let app;
export default async function handler(req, res) {
  const missing = ['DATABASE_URL', 'ADMIN_TOKEN'].filter(k => !process.env[k]);
  if ((process.env.ADMIN_TOKEN || '').length < 12 && !missing.includes('ADMIN_TOKEN')) missing.push('ADMIN_TOKEN (12+ characters)');
  if (missing.length) { res.statusCode = 500; return res.end(`Set these environment variables in Vercel, then redeploy: ${missing.join(', ')}`); }
  app ??= createApp({ db: await openDb(), token: process.env.ADMIN_TOKEN });
  return app(req, res);
}
