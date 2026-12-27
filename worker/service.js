// Run one persistent process per deployment, with the same PostgreSQL database as the dashboard.
import { rm, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import QRCode from 'qrcode';
import web from 'whatsapp-web.js';
import { createApp } from '../src/app.js';
import { validKey } from '../src/linked.js';
import { newToken } from '../src/auth.js';
import { runtime } from './runtime.js';
import { containBrowserError, sessionRoot } from './startup.js';

export async function startWorker(root) {
  if (!process.listeners('unhandledRejection').includes(containBrowserError)) process.on('unhandledRejection',containBrowserError);
  const key = process.env.LINKED_KEY;
  if (!validKey(key)) throw new Error('Set LINKED_KEY (32 random bytes in hex)');
  process.umask(0o077);
  const dataPath = sessionRoot();
  await mkdir(dataPath,{ recursive:true,mode:0o700 });
  const services = new Map();
  const max=Math.max(1,Number(process.env.LINKED_CAPACITY)||4);
  function serviceFor(db) {
    const hooks = {};
    // No HTTP listener or dashboard password is needed on the worker.
    createApp({db,token:newToken(),workerHooks:hooks});
    return runtime({
      db,hooks,key,capacity:()=>[...services.values()].reduce((n,s)=>n+s.size(),0)<max,
      createClient: generation => new web.Client({
        authStrategy:new web.LocalAuth({ clientId:generation,dataPath }),
        webVersionCache:{type:'none'},
        puppeteer:{ headless:true,executablePath:process.env.CHROME_PATH || undefined }
      }),
      renderQR: code => QRCode.toDataURL(code,{ width:320,margin:4 }),
      cleanup: async generation => {
        if (!/^[0-9a-f-]{36}$/.test(generation)) throw new Error('Invalid profile identifier');
        await rm(resolve(dataPath,'session-'+generation),{ force:true,recursive:true,maxRetries:3 });
      }
    });
  }
  let stop=false;
  const loop=(async()=>{
    while (!stop) {
      try {
        for (const slug of await root.list()) {
          if (!services.has(slug)) services.set(slug,serviceFor(await root.workspace(slug)));
          try { await services.get(slug).tick(); }
          catch { console.error('Worker cycle failed. Check Chromium, storage and database.'); }
        }
      } catch { console.error('Worker could not load workspaces.'); }
      await wait(2500);
    }
    await Promise.allSettled([...services.values()].map(s=>s.stop()));
  })();
  return async()=>{stop=true;await loop;};
}
