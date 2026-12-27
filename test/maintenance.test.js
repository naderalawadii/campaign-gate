import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {backup,restore,verifyRelease} from '../src/maintenance.js';
import {openDb} from '../src/db.js';

test('verified release requires a trusted signature and intact archive',()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const pkg=Buffer.from('test archive');
  const manifest=Buffer.from(JSON.stringify({version:'1.2.3',minNode:24,sha256:createHash('sha256').update(pkg).digest('hex')}));
  const signature=sign(null,manifest,privateKey);
  assert.equal(verifyRelease(pkg,manifest,signature,publicKey).version,'1.2.3');
  assert.throws(()=>verifyRelease(Buffer.from('wrong'),manifest,signature,publicKey));
  assert.throws(()=>verifyRelease(pkg,manifest,Buffer.alloc(64),publicKey));
});

test('offline restore preserves clients, suspends deliveries and refuses overwrite or wrong keys',async t=>{
  const root=await mkdtemp(join(tmpdir(),'gate-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const dataDir=root+'/data',file=root+'/a.cgbackup',dest=root+'/restore',key='12'.repeat(32),recovery='45'.repeat(32);
  const db=await openDb({dataDir,key,url:''});
  await db.create('shop');
  await (await db.workspace('shop')).query("insert into numbers(label,phone,auto_reply) values('Sample business','201000000001',true)");
  await db.close();
  await backup(dataDir,file,recovery);
  assert.equal((await readFile(file)).includes('Sample business'),false);
  await assert.rejects(restore(file,dest,key,key));
  await assert.rejects(restore(file,dest,recovery,recovery));
  await restore(file,dest,recovery,key);
  const copy=await openDb({dataDir:dest+'/data',url:'',key});
  const n=await (await copy.workspace('shop')).one('select * from numbers');
  assert.equal(n.label,'Sample business');assert.equal(n.paused,true);assert.equal(n.auto_reply,false);
  await copy.close();
  await assert.rejects(restore(file,dest,recovery,key));
});
