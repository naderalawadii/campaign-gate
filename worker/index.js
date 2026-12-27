// Run one persistent process per deployment, with the same PostgreSQL database as the dashboard.
import { rm, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import QRCode from 'qrcode';
import web from 'whatsapp-web.js';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { validKey } from '../src/linked.js';
import { newToken } from '../src/auth.js';
import { runtime } from './runtime.js';

const key = process.env.LINKED_KEY;
if (!process.env.DATABASE_URL || !validKey(key)) throw new Error('Set DATABASE_URL and LINKED_KEY (32 random bytes in hex)');
process.umask(0o077);
const dataPath = resolve(process.env.LINKED_DIR || './data/whatsapp');
await mkdir(dataPath,{ recursive:true,mode:0o700 });
const db = await openDb();
const hooks = {};
// No HTTP listener or dashboard password is needed on the worker.
createApp({db,token:newToken(),workerHooks:hooks});
const service = runtime({
  db,hooks,key,capacity:Math.max(1,Number(process.env.LINKED_CAPACITY)||4),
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
let stop = false;
for (const name of ['SIGINT','SIGTERM']) process.on(name,()=>{stop=true;});
while (!stop) {
  try { await service.tick(); }
  catch { console.error('Worker cycle failed. Check the database, Chromium and storage permissions.'); }
  await wait(2500);
}
await service.stop();
process.exit(0);
