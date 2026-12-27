import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createServer } from 'node:http';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { runtime } from '../worker/runtime.js';
import { readable } from '../worker/messages.js';
import { personName, photoBytes } from '../worker/people.js';

test('saved name first, then WhatsApp name, then username',()=>{
  assert.deepEqual(personName({isMyContact:true,name:'أحمد شغل',pushname:'Ahmed'}),{name:'أحمد شغل',saved:true});
  assert.deepEqual(personName({name:'+20 10',pushname:' Ahmed ',username:'ah'}),{name:'Ahmed',saved:false});
  assert.deepEqual(personName({username:'ah'}),{name:'@ah',saved:false});
  assert.deepEqual(personName({}),{name:'',saved:false});
});

test('photos are read from WhatsApp hosts only',async()=>{
  const get=async()=>new Response('img',{headers:{'content-type':'image/jpeg'}});
  assert.equal(String(await photoBytes('https://pps.whatsapp.net/v/x.jpg',get)),'img');
  for (const url of ['http://pps.whatsapp.net/x','https://whatsapp.net.example.com/x','https://127.0.0.1/x','',undefined])
    assert.equal(await photoBytes(url,()=>assert.fail('must not be requested')),null);
  assert.equal(await photoBytes('https://pps.whatsapp.net/x',async()=>new Response('x',{headers:{'content-type':'text/html'}})),null);
});

test('callers appear with name and photo, without replacing what the owner saved',async t=>{
  const db=await openDb({url:'',dataDir:'memory'}), token='test-token-123456', hooks={}, key='ab'.repeat(32);
  let clock=new Date('2026-12-27T10:00:00Z'), people={}, lookups=0;
  const now=()=>clock, photo='data:image/jpeg;base64,AAAA';
  const client=Object.assign(new EventEmitter(),{initialize:async()=>{},destroy:async()=>{},info:{wid:{user:'201000000001'}}});
  const service=runtime({db,hooks,key,now,createClient:()=>client,renderQR:async c=>c,cleanup:async()=>{},
    lookup:async(_,jid)=>{lookups++;const p=people[jid];if(!p) throw Error('hidden');return p;}});
  const server=createServer(createApp({db,token,now,linkedKey:key,workerHooks:hooks,llm:async()=>'أهلا'}));
  await new Promise(r=>server.listen(0,'127.0.0.1',r)); t.after(()=>server.close());
  const get=async path=>(await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`,{headers:{authorization:'Bearer '+token}})).json();
  await db.query("insert into linked_slots(uid,generation,state,started) values(0,'g','pending',$1)",[clock.toISOString()]);
  await service.tick();
  await client.listeners('ready')[0]();
  let id=0;
  const say=async phone=>client.listeners('message')[0]({from:phone+'@c.us',id:{_serialized:'m'+id++},body:'سلام',type:'chat',timestamp:+clock/1000});
  people={'201000000011@c.us':{name:'Ahmed',saved:false,photo},'201000000012@c.us':{name:'منى المحاسبة',saved:true,photo:'javascript:1'}};
  await db.query("insert into contacts(phone,name) values('201000000013','عميل قديم')");
  people['201000000013@c.us']={name:'Other',saved:true,photo:''};
  for (const n of [11,12,13,14]) await say('2010000000'+n);
  const list=Object.fromEntries((await get('conversations')).map(c=>[c.phone.slice(-2),c]));
  assert.deepEqual([list[11].name,list[11].photo],['Ahmed',photo]);
  assert.deepEqual([list[12].name,list[12].photo],['منى المحاسبة','']);
  assert.equal(list[13].name,'عميل قديم');
  assert.equal(list[14].name,'','a failed lookup still keeps the message');
  assert.equal((await get('conversations/'+list[11].id)).contact.photo,photo);
  const names=Object.fromEntries((await db.query('select phone,name from contacts')).map(c=>[c.phone.slice(-2),c.name]));
  assert.deepEqual([names[11],names[12]],['','منى المحاسبة'],'only saved names reach the customer record');
  assert.equal((await db.one("select auto_reply from numbers where provider='linked'")).auto_reply,false);
  await say('201000000011'); assert.equal(lookups,4,'one lookup a day');
  clock=new Date(+clock+90000000); await say('201000000011'); assert.equal(lookups,5);
  // An encryption notice opens no conversation and no reply window.
  await client.listeners('message')[0]({from:'201000000015@c.us',id:{_serialized:'sys'},body:'',type:'e2e_notification',timestamp:+clock/1000});
  assert.equal(await db.one("select 1 as x from contacts where phone='201000000015'"),undefined);
  // People who wrote before names were read are filled in by the worker, once.
  await db.query("delete from wa_names where phone='201000000011'");
  people['201000000014@c.us']={name:'Sara',saved:false,photo:''};
  await db.query("delete from wa_names where phone='201000000014'");
  for (let i=0;i<4;i++) { await service.tick(); await new Promise(r=>setTimeout(r,60)); }
  const filled=Object.fromEntries((await get('conversations')).map(c=>[c.phone.slice(-2),c.name]));
  assert.deepEqual([filled[11],filled[14]],['Ahmed','Sara']);
  assert.equal(lookups,7);
});

test('system events are not customer messages, and media gets a clear label',()=>{
  for (const type of ['e2e_notification','notification_template','call_log','protocol','reaction','revoked','ciphertext','gp2',undefined])
    assert.equal(readable({type,body:''}),null,String(type));
  assert.equal(readable({type:'chat',body:' '}),null);
  assert.deepEqual(readable({type:'chat',body:'سلام'}),{body:'سلام',media:false});
  assert.deepEqual(readable({type:'image',body:'السعر؟'}),{body:'[صورة] السعر؟',media:true});
  assert.deepEqual(readable({type:'ptt',body:''}),{body:'[رسالة صوتية]',media:true});
  assert.deepEqual(readable({type:'location',body:'/9j/raw'}),{body:'[موقع]',media:true});
});
