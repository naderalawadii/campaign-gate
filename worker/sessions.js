// Encrypted copies of linked sessions for hosts whose disk is erased on every restart.
// Real accounts hold large histories, so each browser file is stored alone and only changed files are sent.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { copyFile, link, lstat, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';

const pack = promisify(gzip), unpack = promisify(gunzip);
// The only browser folders WhatsApp Web needs to recognise the linked device again.
const FOLDERS = ['Default/IndexedDB','Default/Local Storage'];
const label = (generation,path) => Buffer.from('session/'+generation+'/'+path);
const names = files => files.map(f=>f.path).join('\n');
const changed = () => Object.assign(Error('Session files changed while they were read'),{ code:'CHANGED' });

async function list(root,folder) {
  const entries = await readdir(join(root,folder)).catch(e => { if (e.code==='ENOENT') return []; throw e; });
  const files = [];
  for (const name of entries.sort()) {
    const path = folder+'/'+name;
    const info = await lstat(join(root,path)).catch(e => { if (e.code==='ENOENT') return null; throw e; });
    if (info?.isDirectory()) files.push(...await list(root,path));
    else if (info?.isFile() && name!=='LOCK') files.push({ path,size:info.size });
  }
  return files;
}

export function sessionStore({ db,key,profile,limit=400*1024*1024 }) {
  const secret = Buffer.from(key,'hex');
  const all = async root => (await Promise.all(FOLDERS.map(f=>list(root,f)))).flat();

  // WhatsApp keeps writing while it is open, so freeze the files on the local disk before the slow upload.
  // Database tables (.ldb) are never edited after they are written, so a hard link is enough for them.
  async function freeze(root,target) {
    for (let attempt=1;;attempt++) {
      await rm(target,{ force:true,recursive:true,maxRetries:3 });
      const files = await all(root);
      try {
        for (const { path } of files) {
          const from = join(root,path), to = join(target,path);
          await mkdir(dirname(to),{ recursive:true,mode:0o700 });
          if (!path.endsWith('.ldb') || !await link(from,to).then(()=>true,e => { if (e.code==='ENOENT') throw e; return false; })) await copyFile(from,to);
        }
        if (names(await all(root))===names(files)) return;
        throw changed();
      } catch (e) {
        if (!['CHANGED','ENOENT'].includes(e.code)) throw e;
        if (attempt===10) throw changed();
        await wait(attempt*200);
      }
    }
  }

  async function copy(generation,root) {
    const files = await all(root);
    if (!files.length) return false;
    const size = files.reduce((n,f)=>n+f.size,0);
    if (size>limit) throw Object.assign(Error('Session is too large'),{ code:'TOO_LARGE_'+Math.round(size/1048576)+'MB' });
    return db.atomic(async q => {
      // A session disconnected meanwhile must not come back.
      if (!(await q("select 1 as ok from linked_slots where generation=$1 and state='ready' for update",[generation])).length) return false;
      const old = new Map((await q('select path,digest from linked_session_files where generation=$1',[generation])).map(r=>[r.path,r.digest]));
      for (const { path } of files) {
        const plain = await readFile(join(root,path));
        const digest = createHash('sha256').update(plain).digest('hex');
        if (old.get(path)!==digest) {
          const iv = randomBytes(12);
          const cipher = createCipheriv('aes-256-gcm',secret,iv);
          cipher.setAAD(label(generation,path));
          const body = Buffer.concat([cipher.update(await pack(plain)),cipher.final()]);
          await q(`insert into linked_session_files(generation,path,digest,data,saved_at) values($1,$2,$3,$4,now())
            on conflict(generation,path) do update set digest=excluded.digest,data=excluded.data,saved_at=excluded.saved_at`,
            [generation,path,digest,Buffer.concat([iv,cipher.getAuthTag(),body])]);
        }
        old.delete(path);
      }
      for (const path of old.keys()) await q('delete from linked_session_files where generation=$1 and path=$2',[generation,path]);
      return true;
    });
  }

  return {
    async save(generation) {
      const target = profile(generation)+'-copy';
      try {
        await freeze(profile(generation),target);
        return await copy(generation,target);
      } finally { await rm(target,{ force:true,recursive:true,maxRetries:3 }); }
    },
    async restore(generation) {
      const root = resolve(profile(generation));
      const paths = await db.query('select path from linked_session_files where generation=$1 order by path',[generation]);
      for (const { path } of paths) {
        const target = resolve(root,path);
        if (!target.startsWith(root+sep)) throw Error('Invalid session file');
        const row = await db.one('select data from linked_session_files where generation=$1 and path=$2',[generation,path]);
        const bytes = Buffer.from(row.data);
        const decipher = createDecipheriv('aes-256-gcm',secret,bytes.subarray(0,12));
        decipher.setAAD(label(generation,path));
        decipher.setAuthTag(bytes.subarray(12,28));
        const packed = Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]);
        await mkdir(dirname(target),{ recursive:true,mode:0o700 });
        await writeFile(target,await unpack(packed),{ mode:0o600 });
      }
      return paths.length>0;
    },
    remove:generation=>db.query('delete from linked_session_files where generation=$1',[generation]),
    // Sessions disconnected while no worker was running.
    sweep:()=>db.query("delete from linked_session_files where generation not in (select generation from linked_slots where state='ready')")
  };
}
