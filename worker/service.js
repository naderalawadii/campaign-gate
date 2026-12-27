// Run one persistent process per deployment, with the same PostgreSQL database as the dashboard.
import { rm, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import QRCode from 'qrcode';
import puppeteer from 'puppeteer';
import web from 'whatsapp-web.js';
import { createApp } from '../src/app.js';
import { validKey } from '../src/linked.js';
import { newToken } from '../src/auth.js';
import { runtime } from './runtime.js';
import { sessionStore } from './sessions.js';
import { lookup } from './people.js';
import { workerLease } from './lease.js';
import { checkBrowser, containBrowserError, sessionRoot } from './startup.js';

export async function startWorker(root) {
  if (!process.listeners('unhandledRejection').includes(containBrowserError)) process.on('unhandledRejection',containBrowserError);
  const key = process.env.LINKED_KEY;
  if (!validKey(key)) throw new Error('Set LINKED_KEY (32 random bytes in hex)');
  process.umask(0o077);
  const dataPath = sessionRoot();
  await mkdir(dataPath,{ recursive:true,mode:0o700 });
  const profile = generation => resolve(dataPath,'session-'+generation);
  const stored = process.env.SESSION_STORE==='database';
  const browser = { headless:true,executablePath:process.env.CHROME_PATH || undefined,
    // Containers often have a very small /dev/shm. The browser sandbox stays on.
    args:stored ? ['--disable-dev-shm-usage'] : [] };
  if (stored && await checkBrowser(()=>puppeteer.launch(browser))) console.log('Chrome is ready.');
  const services = new Map();
  const max=Math.max(1,Number(process.env.LINKED_CAPACITY)||4);
  function serviceFor(db) {
    const hooks = {};
    const sessions = stored && sessionStore({ db,key,profile });
    if (sessions) sessions.sweep().catch(()=>console.error('Could not clear old sessions.'));
    class Auth extends web.LocalAuth {
      async beforeBrowserInitialized() {
        if (sessions) await sessions.restore(this.clientId);
        await super.beforeBrowserInitialized();
      }
    }
    // No HTTP listener or dashboard password is needed on the worker.
    createApp({db,token:newToken(),workerHooks:hooks});
    return runtime({
      db,hooks,key,capacity:()=>[...services.values()].reduce((n,s)=>n+s.size(),0)<max,
      createClient: generation => new web.Client({
        authStrategy:new Auth({ clientId:generation,dataPath }),
        webVersionCache:{type:'none'},
        puppeteer:{ ...browser }
      }),
      lookup,
      renderQR: code => QRCode.toDataURL(code,{ width:320,margin:4 }),
      save:sessions ? generation => sessions.save(generation) : undefined,
      cleanup: async generation => {
        if (!/^[0-9a-f-]{36}$/.test(generation)) throw new Error('Invalid profile identifier');
        await rm(profile(generation),{ force:true,recursive:true,maxRetries:3 });
        if (sessions) await sessions.remove(generation);
      }
    });
  }
  // The embedded database already allows one process only.
  const lease = process.env.DATABASE_URL ? workerLease(root) : null;
  const closeAll = async options => {
    const open = [...services.values()];
    services.clear();
    await Promise.allSettled(open.map(s=>s.stop(options)));
  };
  let stop=false,waiting=false,renewing=false;
  async function renew() {
    if (renewing) return;
    renewing=true;
    try { await lease.renew(); }
    catch { console.error('Worker lease renewal failed. Check the database.'); }
    finally { renewing=false; }
  }
  // Another worker may take over once the lease ends, so close the browsers without replacing its stored copy.
  async function guard() {
    if (!stop && !lease.held() && services.size) await closeAll({ keep:false });
  }
  if (lease) await renew();
  const timers = lease ? [setInterval(renew,10000),setInterval(guard,1000)] : [];
  const loop=(async()=>{
    while (!stop) {
      if (lease && !lease.held()) {
        if (!waiting) console.log('Waiting for another QR worker to stop.');
        waiting=true;
        await wait(2500);
        continue;
      }
      if (waiting || !services.size) console.log('QR worker is active.');
      waiting=false;
      try {
        for (const slug of await root.list()) {
          if (stop || (lease && !lease.held())) break;
          if (!services.has(slug)) services.set(slug,serviceFor(await root.workspace(slug)));
          try { await services.get(slug)?.tick(); }
          catch { console.error('Worker cycle failed. Check Chromium, storage and database.'); }
        }
      } catch { console.error('Worker could not load workspaces.'); }
      await wait(2500);
    }
    await closeAll({ keep:!lease || lease.held() });
    timers.forEach(clearInterval);
    await lease?.release().catch(()=>{});
  })();
  return async()=>{stop=true;await loop;};
}
