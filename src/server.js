import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { openDb } from './db.js';
import { createPlatform } from './platform.js';

process.umask(0o077);
try { process.loadEnvFile(); } catch (e) { if (e.code!=='ENOENT') throw e; }
const token = process.env.ADMIN_TOKEN;
if (!token || token.length<12) throw Error('Run npm run setup or set ADMIN_TOKEN and DATA_KEY');
const port=Number(process.env.PORT)||3000;
const host=process.env.HOST || '127.0.0.1';
const lock=!process.env.DATABASE_URL && process.env.DATA_DIR!=='memory' && resolve(process.env.DATA_DIR||'data')+'.cg-lock';
if(lock) await mkdir(lock,{mode:0o700});
const release=async()=>{if(lock) await rm(lock,{recursive:true,force:true});};
const db=await openDb().catch(async()=>{await release();throw Error('Unable to open database. Check DATA_KEY and connection.');});
const server=createServer(createPlatform({db,token}));
let stopWorker,stopping=false;
async function shutdown(){
  if (stopping) return;
  stopping=true;
  await new Promise(resolve=>server.close(resolve));
  await stopWorker?.();
  await db.close();
  await release();
}
// Closing the console window on Windows arrives as SIGHUP. Release the data lock there too.
for (const name of ['SIGINT','SIGTERM','SIGHUP']) process.once(name,shutdown);
server.once('error',async()=>{await shutdown();console.error('Server failed to listen. Check HOST and PORT.');process.exitCode=1;});
server.listen(port,host,async()=>{
  if (process.env.EMBED_WORKER==='yes') {
    try { stopWorker=await (await import('../worker/service.js')).startWorker(db); }
    catch { console.error('QR service unavailable. Check worker dependencies and storage.'); }
  }
  console.log(`Campaign Gate by Nader Al-Awadi • http://${host}:${port}`);
});
