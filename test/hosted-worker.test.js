import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { linkedRoutes } from '../src/linked.js';
import { runtime } from '../worker/runtime.js';
import { sessionStore } from '../worker/sessions.js';
import { workerLease } from '../worker/lease.js';

const key='ab'.repeat(32), settle=()=>new Promise(r=>setTimeout(r,20));
const ready=(db,generation,phone='201000000001')=>db.query(
  "insert into linked_slots(uid,generation,state,started,phone) values(0,$1,'ready',now(),$2)",[generation,phone]);

test('stored sessions are encrypted, bound to one slot and removed with it',async t=>{
  const db=await openDb({url:'',dataDir:'memory'});
  const dir=await mkdtemp(join(tmpdir(),'cg-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const at=root=>g=>join(dir,root,g);
  const a=sessionStore({db,key,profile:at('a')}), b=sessionStore({db,key,profile:at('b')});
  await mkdir(join(dir,'a','g1','Default','IndexedDB','db'),{recursive:true});
  await mkdir(join(dir,'a','g1','Default','Cache'),{recursive:true});
  await writeFile(join(dir,'a','g1','Default','IndexedDB','db','1.log'),'device-secret');
  await writeFile(join(dir,'a','g1','Default','Cache','x'),'cache');
  assert.equal(await a.save('g1'),false,'an unlinked slot is not stored');
  await ready(db,'g1');
  await writeFile(join(dir,'a','g1','Default','IndexedDB','db','2.ldb'),'old table');
  assert.equal(await a.save('g1'),true);
  const {data}=await db.one("select data from linked_session_files where path like '%1.log'");
  assert.ok(!Buffer.from(data).includes('device-secret'));
  await db.query("update linked_session_files set saved_at='2020-01-01'");
  await rm(join(dir,'a','g1','Default','IndexedDB','db','2.ldb'));
  await writeFile(join(dir,'a','g1','Default','IndexedDB','db','3.ldb'),'new table');
  await a.save('g1');
  assert.deepEqual((await db.query("select path,saved_at>'2021-01-01' as sent from linked_session_files order by path")).map(r=>[r.path.at(-5),r.sent]),
    [['1',false],['3',true]],'only changed files are sent and removed files are deleted');
  assert.equal(await b.restore('g1'),true);
  assert.equal(await readFile(join(dir,'b','g1','Default','IndexedDB','db','1.log'),'utf8'),'device-secret');
  await assert.rejects(readFile(join(dir,'b','g1','Default','Cache','x')));
  await db.query("insert into linked_session_files values('g2','Default/IndexedDB/db/1.log','x',$1,now())",[data]);
  await assert.rejects(b.restore('g2'),'a copy cannot be moved to another slot');
  await b.sweep();
  // WhatsApp adds and removes files while the copy is taken.
  let n=10;
  const folder=join(dir,'a','g1','Default','IndexedDB','db');
  const busy=setInterval(()=>{ if (n<22) writeFile(join(folder,n+++'.ldb'),'x').catch(()=>{}); },15);
  try { assert.equal(await a.save('g1'),true); } finally { clearInterval(busy); }
  assert.deepEqual(await readdir(join(dir,'a')),['g1'],'the frozen copy is removed');
  const small=sessionStore({db,key,profile:at('a'),limit:5});
  await assert.rejects(small.save('g1'),{code:'TOO_LARGE_0MB'});
  assert.deepEqual((await db.query('select distinct generation from linked_session_files')).map(r=>r.generation),['g1']);
  // Disconnecting while no worker runs also deletes the copy.
  const post=linkedRoutes({db,key,now:()=>new Date(),fail:m=>{throw Error(m);}})[1][2];
  await post([],{action:'disconnect'},{});
  assert.equal(await b.restore('g1'),false);
});

test('one worker holds the lease and stops trusting it before it ends',async()=>{
  const db=await openDb({url:'',dataDir:'memory'});
  let clock=0;
  const a=workerLease(db,{now:()=>clock}), b=workerLease(db,{now:()=>clock});
  assert.equal(await a.renew(),true);
  assert.equal(await b.renew(),false);
  assert.equal(b.held(),false);
  clock=39999; assert.equal(a.held(),true);
  clock=40000; assert.equal(a.held(),false);
  await db.query("update cg_worker_lease set until=now()-interval '1 second'");
  assert.equal(await b.renew(),true);
  assert.equal(await a.renew(),false);
  await a.release();
  assert.equal(await a.renew(),false,'only the holder can release');
  await b.release();
  assert.equal(await a.renew(),true);
});

test('a linked session survives startup failures and is stored on stop',async()=>{
  const db=await openDb({url:'',dataDir:'memory'});
  await ready(db,'g1');
  const clients=[], cleaned=[], saved=[];
  const service=runtime({db,hooks:{flush:async()=>{}},key,renderQR:async c=>c,
    cleanup:async g=>{cleaned.push(g);},save:async g=>{saved.push([g,clients.at(-1).closed]);return true;},
    createClient:()=>{
      const c=Object.assign(new EventEmitter(),{closed:false,initialize:async()=>{if(clients.length===1) throw Error('network');},
        destroy:async()=>{c.closed=true;},logout:async()=>{}});
      clients.push(c);
      return c;
    }});
  await service.tick(); await settle();
  await service.tick(); await service.tick(); await settle();
  assert.equal(clients.length,2);
  assert.deepEqual(cleaned,[],'the stored session is kept');
  clients[1].info={wid:{user:'201000000001'}};
  await clients[1].listeners('ready')[0]();
  await service.stop();
  assert.deepEqual(saved,[['g1',true]],'stored after the browser closed');
  assert.equal((await db.one('select state from linked_slots')).state,'ready');
});

test('WhatsApp asking an already linked device for a QR ends that session',async()=>{
  const db=await openDb({url:'',dataDir:'memory'});
  await ready(db,'g1');
  const cleaned=[], client=Object.assign(new EventEmitter(),{initialize:async()=>{},destroy:async()=>{}});
  const service=runtime({db,hooks:{},key,renderQR:async c=>c,cleanup:async g=>{cleaned.push(g);},createClient:()=>client});
  await service.tick();
  await client.listeners('qr')[0]('code');
  await service.tick();
  assert.deepEqual(cleaned,['g1']);
  assert.equal((await db.one('select state from linked_slots')).state,'failed');
});
