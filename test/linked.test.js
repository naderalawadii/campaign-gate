import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { EventEmitter } from 'node:events';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { runtime } from '../worker/runtime.js';
import { checkSend } from '../src/guard.js';
import { createWhatsApp } from '../src/whatsapp.js';

test('linked device, scoped QR, opt-in campaign, optional replies and revocation',async t=>{
  const db=await openDb({url:'',dataDir:'memory'});
  let clock=new Date('2026-12-27T10:00:00Z');
  const now=()=>clock, key='ab'.repeat(32), token='test-token-123456', hooks={}, sent=[];
  const client=Object.assign(new EventEmitter(),{
    initialize:async()=>{}, destroy:async()=>{}, logout:async()=>{},
    sendMessage:async(to,body)=>{sent.push({to,body});return {id:{_serialized:String(sent.length)}};}
  });
  const service=runtime({db,hooks,key,now,createClient:()=>client,renderQR:async code=>'qr:'+code,cleanup:async()=>{}});
  const app=createApp({db,token,now,linkedKey:key,workerHooks:hooks,llm:async()=>'أهلا بحضرتك',
    whatsapp:{verify:async n=>n.access_token==='valid',subscribe:async()=>{}}});
  const server=createServer(app);
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>server.close());
  const call=async(path,body,auth=token,expected=200)=>{
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:body?'POST':'GET',
      headers:{authorization:'Bearer '+auth},body:body && JSON.stringify(body)});
    const data=await res.json();
    assert.equal(res.status,expected,path+' '+JSON.stringify(data));return data;
  };
  async function member(role) {
    const credentials={email:role+'@test.local',password:'test-password'};
    await call('team',{name:role,role,...credentials});
    return (await call('login',credentials)).token;
  }
  const agent=await member('agent'), viewer=await member('viewer');
  await call('linked',null,viewer,403);
  assert.equal((await call('linked')).state,'worker_offline');
  await call('linked',{action:'pair',accept:true},token,503);
  await service.tick();
  await call('linked',{action:'pair'},token,400);
  await call('linked',{action:'pair',accept:true});
  await service.tick();
  await client.listeners('qr')[0]('temp');
  assert.equal((await call('linked')).qr,'qr:temp');
  assert.equal((await call('linked',null,agent)).state,'off');
  assert.ok(!(await db.one('select qr from linked_slots')).qr.includes('qr:temp'));
  client.info={wid:{user:'201000000001'}};
  await client.listeners('ready')[0]();
  assert.equal((await call('linked')).state,'ready');
  assert.deepEqual(await call('numbers',null,agent),[]);
  const [line]=await call('numbers');
  assert.equal(line.auto_reply,false);
  await call('numbers/1/auto',{enabled:true},agent,403);
  await call('numbers/1/pause',{paused:true},agent,403);
  const cloud={phone:'01000000002',phone_number_id:'777',waba_id:'999',access_token:'bad'};
  await call('my-cloud',cloud,agent,422);
  const mine=await call('my-cloud',{...cloud,access_token:'valid'},agent);
  assert.equal(mine.access_token,undefined);
  await call('numbers',{...cloud,provider:'cloud'},token,409);
  const from='201011111111';
  await call('contacts',{phone:from,consent_source:'فورم',consent_date:'2026-12-25',consent_text:'أوافق على التواصل على واتساب'});
  const c=await call('campaigns',{number_id:line.id,name:'حملة',goal:'اجتماع'});
  await call('campaigns/'+c.id+'/enroll',{});
  await call('campaigns/'+c.id+'/status',{status:'active'});
  await call('campaigns/'+c.id+'/draft',{});
  const [m]=await call('queue');
  assert.ok(m);
  await call('messages/'+m.id+'/approve',{},agent,403);
  await call('messages/'+m.id+'/approve',{body:'https://example.com إيقاف'},token,422);
  const approve='messages/'+m.id+'/approve';
  assert.equal((await call(approve,{})).queued,true);
  await call(approve,{},token,409);
  await call('messages/'+m.id+'/sent',{},token,409);
  assert.equal(sent.length,0);
  await service.tick();await service.tick();
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,from+'@c.us');
  const inbound=async(id,body,phone=from)=>client.listeners('message')[0]({from:phone+'@c.us',body,type:'chat',timestamp:+now()/1000,id:{_serialized:id}});
  await inbound('1','ممكن تفاصيل؟');
  await service.tick();
  assert.equal(sent.length,1);
  assert.equal((await call('queue'))[0].status,'draft');
  await call('numbers/1/auto',{enabled:true});
  await inbound('2','ايه التفاصيل؟');await inbound('2','ايه التفاصيل؟');
  await service.tick();
  assert.equal(sent.length,2);
  await inbound('3','عايز موظف');
  await service.tick();assert.equal(sent.length,2);
  await inbound('4','المواعيد؟');
  await inbound('5','إيقاف');
  await service.tick();assert.equal(sent.length,2);
  assert.equal((await call('contacts'))[0].opted_out,true);
  await call('conversations/'+m.enrollment_id,null,agent,403);
  assert.deepEqual(await call('conversations',null,agent),[]);
  await inbound('6','سلام','201099999999');
  await call('numbers/1/pause',{paused:true});
  await service.tick();assert.equal(sent.length,2);
  await call('numbers/1/pause',{paused:false});
  await call('numbers/1/auto',{enabled:true});
  await inbound('7','أخباركم؟','201099999999');
  await client.listeners('message_create')[0]({fromMe:true,to:'201099999999@c.us',id:{_serialized:'phone'},type:'chat',body:'تم الرد',timestamp:+now()/1000});
  await service.tick();assert.equal(sent.length,2);
  await inbound('8','ممكن موعد؟','201099999999');
  clock=new Date(+clock+121000);
  await service.tick();assert.equal(sent.length,2);
  await inbound('9','سلام','201099999999');
  client.sendMessage=async()=>{throw Error('timeout');};
  await service.tick();
  assert.equal((await call('queue'))[0].status,'unconfirmed');
  assert.equal((await call('numbers'))[0].paused,true);
  await call('linked',{action:'disconnect'});
  await service.tick();
  assert.equal((await call('linked')).state,'off');
  assert.equal((await call('numbers'))[0].auto_reply,false);
});

test('linked campaign requires evidence, cap and no repeated introductions',()=>{
  const run=(contact={},enrollment={},sentToday=0)=>checkSend({number:{provider:'linked',daily_cap:5},
    campaign:{type:'warm',status:'active',max_followups:2},contact:{consent_date:'2026-12-12',consent_source:'form',...contact},
    enrollment,sentToday,now:new Date('2026-12-27T10:00Z'),timeZone:'Africa/Cairo'});
  assert.ok(run().length);
  const yes={consent_text:'agreed'};
  assert.deepEqual(run(yes),[]);
  assert.ok(run(yes,{},5).length);
  assert.ok(run(yes,{last_out_at:'2026-12-18'}).length);
  assert.ok(run({...yes,consent_date:'2026-01-01'}).length);
});

test('verified Cloud API number belongs to given business account',async()=>{
  const wa=createWhatsApp(async()=>({ok:true,json:async()=>({data:[{id:'111',display_phone_number:'+20 10 11111111'}]})}));
  const n={phone_number_id:'111',phone:'201011111111',waba_id:'22',access_token:'demo'};
  assert.equal(await wa.verify(n,'v27.0'),true);
  assert.equal(await wa.verify({...n,phone:'201000000002'},'v27.0'),false);
});

test('Cloud auto-reply requires a fresh signed event and explicit sender choice',async t=>{
  const { createHmac } = await import('node:crypto');
  const db=await openDb({url:'',dataDir:'memory'}), sent=[];
  const now=()=>new Date('2026-12-27T10:00:00Z');
  const app=createApp({db,now,token:'test-token-123456',llm:async()=>'متاح بكرة',
    whatsapp:{subscribe:async()=>{},quality:async()=>'GREEN',send:async(n,v,to)=>{sent.push(to);return 'a'+sent.length;}}});
  const server=createServer(app);
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const req=async(path,body,method='POST')=>{
    const res=await fetch(base+'/api/'+path,{method,body:JSON.stringify(body),headers:{authorization:'Bearer test-token-123456'}});
    assert.equal(res.status,200);
  };
  await req('numbers',{provider:'cloud',phone:'201001111111',phone_number_id:'133',waba_id:'222',access_token:'dummy'});
  await req('settings',{wa_app_secret:'test-secret'},'PUT');
  async function event(id,text,age=0) {
    const msg={id,type:'text',from:'201000000002',timestamp:String(+now()/1000-age),text:{body:text}};
    const body=JSON.stringify({entry:[{changes:[{value:{metadata:{phone_number_id:'133'},messages:[msg]}}]}]});
    const signature=createHmac('sha256','test-secret').update(body).digest('hex');
    const res=await fetch(base+'/webhook',{method:'POST',body,headers:{'x-hub-signature-256':'sha256='+signature}});
    assert.equal(res.status,200);
  }
  await event('one','السعر؟');
  assert.equal(sent.length,0);
  await req('numbers/1/auto',{enabled:true});
  await event('two','أهلا',600);
  assert.equal(sent.length,0);
  await event('three','ممكن ميعاد؟');
  await event('three','ممكن ميعاد؟');
  await event('four','STOP');
  assert.deepEqual(sent,['201000000002']);
});

test('pairing reopens the page before a scan, never after one, and gives up',async()=>{
  const db=await openDb({url:'',dataDir:'memory'}), key='ab'.repeat(32), clients=[];
  let fail=true;
  const service=runtime({db,hooks:{},key,renderQR:async c=>c,cleanup:async()=>{},createClient:()=>{
    const c=Object.assign(new EventEmitter(),{initialize:async()=>{if(fail) throw Error('no QR');},destroy:async()=>{}});
    clients.push(c);return c;
  }});
  const pair=id=>db.query("insert into linked_slots(uid,generation,state,started,slot) values(0,$1,'pending',$2,1) on conflict(uid,slot) do update set generation=$1,state='pending',started=$2",[id,new Date().toISOString()]);
  const state=async()=>(await db.one('select state from linked_slots')).state;
  await pair('one');
  await service.tick();await service.tick();
  assert.equal(await state(),'pending');
  fail=false;
  await service.tick();
  assert.equal(clients.length,2);
  await clients[1].listeners('qr')[0]('code');
  assert.equal(await state(),'qr');
  clients[1].emit('authenticated');clients[1].emit('disconnected','LOGOUT');
  await service.tick();
  assert.equal(await state(),'failed');
  fail=true;clients.length=0;
  await pair('two');
  for(let i=0;i<12;i++) await service.tick();
  assert.equal(clients.length,4);
  assert.equal(await state(),'failed');
});
