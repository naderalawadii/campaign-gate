import {createCipheriv,createDecipheriv,createHash,randomBytes,verify} from 'node:crypto';
import {readFile,writeFile,mkdir,access,rm,rename} from 'node:fs/promises';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {openDb} from './db.js';

const magic=Buffer.from('CGbackup1');
function backupKey(hex) {
  if(!/^[0-9a-f]{64}$/i.test(hex||'')) throw Error('A separate BACKUP_KEY is required');
  return Buffer.from(hex,'hex');
}
export async function exclusive(dir,fn){
  const lock=resolve(dir)+'.cg-lock';
  await mkdir(lock,{mode:0o700});
  try {return await fn();}
  finally {await rm(lock,{recursive:true});}
}
export async function backup(dir,out,key){
  const secret=backupKey(key);
  if(resolve(out).startsWith(resolve(dir)+'/')) throw Error('Backup must be outside the database');
  return exclusive(dir,async()=>{
    await access(dir+'/PG_VERSION');
    // Read the legacy database directly, before running any migration.
    const lite=new PGlite(dir);
    let bytes;
    try {await lite.waitReady;bytes=Buffer.from(await (await lite.dumpDataDir('gzip')).arrayBuffer());}
    finally {await lite.close();}
    const iv=randomBytes(12);
    const cipher=createCipheriv('aes-256-gcm',secret,iv);
    cipher.setAAD(magic);
    const data=Buffer.concat([cipher.update(bytes),cipher.final()]);
    await writeFile(out,Buffer.concat([magic,iv,cipher.getAuthTag(),data]),{mode:0o600,flag:'wx'});
  });
}
export async function restore(file,dir,key,dataKey){
  const bytes=await readFile(file);
  if(!bytes.subarray(0,magic.length).equals(magic)) throw Error('Unknown backup format');
  const body=bytes.subarray(magic.length);
  const d=createDecipheriv('aes-256-gcm',backupKey(key),body.subarray(0,12));
  d.setAAD(magic);
  d.setAuthTag(body.subarray(12,28));
  const data=new Blob([d.update(body.subarray(28)),d.final()]);
  return exclusive(dir,async()=>{
    const stage=dir+'.staging';
    await mkdir(stage,{mode:0o700});
    try {
      const lite=new PGlite(stage,{loadDataDir:data});
      try {await lite.waitReady;} finally {await lite.close();}
      const db=await openDb({url:'',dataDir:stage,key:dataKey});
      try {
        for (const name of await db.list()){
          const space=await db.workspace(name);
          await space.atomic(async q=>{
            await q('delete from sessions');
            await q('delete from linked_slots');
            await q('delete from linked_session_files');
            await q('update numbers set paused=true,auto_reply=false');
            await q("update campaigns set status='paused' where status='active'");
            await q("update messages set status='unconfirmed',automatic=false where status in ('sending','approved')");
            await q('update automations set active=false');
          });
        }
      } finally {await db.close();}
      // Reserve a brand new destination, never overwrite a prior installation.
      await mkdir(dir,{mode:0o700});
      await rename(stage,dir+'/data');
    } catch(e) {await rm(stage,{recursive:true,force:true});throw e;}
  });
}
export function verifyRelease(file,manifest,signature,publicKey) {
  if(!verify(null,manifest,publicKey,signature)) throw Error('Invalid release signature');
  const {version,sha256,minNode,notes}=JSON.parse(manifest.toString('utf8'));
  if (!/^\d+\.\d+\.\d+$/.test(version)||!Number.isInteger(minNode)||minNode>Number(process.versions.node.split('.')[0]))
    throw Error('Unsupported release');
  if(createHash('sha256').update(file).digest('hex')!==sha256) throw Error('Release checksum mismatch');
  return {version,minNode,notes};
}
