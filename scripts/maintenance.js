import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {backup,restore,exclusive,verifyRelease} from '../src/maintenance.js';
import {openDb} from '../src/db.js';

process.umask(0o077);
try {process.loadEnvFile();}catch(e){if(e.code!=='ENOENT')throw e;}
const [cmd,path,destination]=process.argv.slice(2);
const {DATA_DIR='data',DATABASE_URL,DATA_KEY,BACKUP_KEY,NEXT_DATA_KEY,RELEASE_PUBLIC_KEY}=process.env;
try {
  if(cmd==='verify' && path && RELEASE_PUBLIC_KEY){
    const result=verifyRelease(...await Promise.all([path,path+'.json',path+'.sig',RELEASE_PUBLIC_KEY].map(p=>readFile(p))));
    console.log(result);
    const dirty=execFileSync('git',['status','--porcelain'],{encoding:'utf8'});
    if (dirty) throw Error('Local changes found. Preserve them before upgrading.');
    console.log('Package verified. No changes applied.');
  } else if(cmd==='rotate' && path==='--offline' && NEXT_DATA_KEY && DATA_KEY && NEXT_DATA_KEY!==DATA_KEY){
    const rotate=async()=>{
      const db=await openDb({key:NEXT_DATA_KEY,previousKey:DATA_KEY});
      await db.close();
    };
    if (DATABASE_URL) await rotate(); else await exclusive(DATA_DIR,rotate);
    console.log('Set DATA_KEY to the new value on every service before restarting.');
  } else if (DATABASE_URL) throw Error('Use provider snapshots for PostgreSQL');
  else if (BACKUP_KEY===DATA_KEY) throw Error('Use a separate BACKUP_KEY');
  else if (cmd==='backup' && path) await backup(DATA_DIR,path,BACKUP_KEY);
  else if (cmd==='restore' && path && destination && DATA_KEY) await restore(path,destination,BACKUP_KEY,DATA_KEY);
  else throw Error('Expected backup FILE, restore FILE NEW_FOLDER, rotate --offline or verify PACKAGE');
} catch(e) {
  console.error(e.code==='EEXIST'?'A lock or destination already exists. Stop the app and choose a new destination.':
    cmd==='verify'?e.message:'Maintenance failed. Check keys, backup, storage and permissions. Keep the original data.');
  process.exitCode=1;
}
