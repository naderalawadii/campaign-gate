// Encrypted copies of linked sessions for hosts whose disk is erased on every restart.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';

// The only browser folders WhatsApp Web needs to recognise the linked device again.
const FOLDERS = ['Default/IndexedDB','Default/Local Storage'];
const LIMIT = 64*1024*1024;
const label = generation => Buffer.from('session/'+generation);

async function collect(root,folder,files) {
  const entries = await readdir(join(root,folder)).catch(e => { if (e.code==='ENOENT') return []; throw e; });
  for (const name of entries.sort()) {
    const path = folder+'/'+name;
    // Chrome may remove a temporary file while the folder is being read.
    const info = await lstat(join(root,path)).catch(e => { if (e.code==='ENOENT') return null; throw e; });
    if (info?.isDirectory()) await collect(root,path,files);
    else if (info?.isFile() && name!=='LOCK') {
      const data = await readFile(join(root,path)).catch(e => { if (e.code==='ENOENT') return null; throw e; });
      if (data) files.push([path,data]);
    }
  }
}

export function sessionStore({ db,key,profile }) {
  const secret = Buffer.from(key,'hex');
  const saved = new Map();
  return {
    async save(generation) {
      const files = [];
      for (const folder of FOLDERS) await collect(profile(generation),folder,files);
      if (!files.length) return false;
      const plain = serialize(files);
      if (plain.length>LIMIT) throw Error('Session is too large to store');
      const digest = createHash('sha256').update(plain).digest('hex');
      if (saved.get(generation)===digest) return false;
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm',secret,iv);
      cipher.setAAD(label(generation));
      const body = Buffer.concat([cipher.update(await promisify(gzip)(plain)),cipher.final()]);
      // A session disconnected meanwhile must not come back.
      const row = await db.one(`insert into linked_sessions(generation,data,saved_at)
        select $1,$2,now() where exists(select 1 from linked_slots where generation=$1 and state='ready')
        on conflict(generation) do update set data=excluded.data,saved_at=excluded.saved_at returning generation`,
        [generation,Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64')]);
      if (row) saved.set(generation,digest);
      return !!row;
    },
    async restore(generation) {
      const row = await db.one('select data from linked_sessions where generation=$1',[generation]);
      if (!row) return false;
      const bytes = Buffer.from(row.data,'base64');
      const decipher = createDecipheriv('aes-256-gcm',secret,bytes.subarray(0,12));
      decipher.setAAD(label(generation));
      decipher.setAuthTag(bytes.subarray(12,28));
      const packed = Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]);
      const root = resolve(profile(generation));
      for (const [path,data] of deserialize(await promisify(gunzip)(packed,{ maxOutputLength:LIMIT*2 }))) {
        const target = resolve(root,path);
        if (!target.startsWith(root+sep)) throw Error('Invalid session file');
        await mkdir(dirname(target),{ recursive:true,mode:0o700 });
        await writeFile(target,data,{ mode:0o600 });
      }
      return true;
    },
    async remove(generation) {
      saved.delete(generation);
      await db.query('delete from linked_sessions where generation=$1',[generation]);
    },
    // Sessions disconnected while no worker was running.
    sweep:()=>db.query("delete from linked_sessions where generation not in (select generation from linked_slots where state='ready')")
  };
}
