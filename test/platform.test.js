import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDb} from '../src/db.js';
import {createPlatform} from '../src/platform.js';
import {generate} from '../src/model-policy.js';
import {allowed} from '../src/auth.js';

const token='installation-test-owner',key='ac'.repeat(32);
test('client isolation, private settings, direct exports, session slots and role limits',async t=>{
  const db=await openDb({dataDir:'memory',url:'',key});
  const server=createServer(createPlatform({db,token,linkedKey:'01'.repeat(32)}));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{server.close();await db.close();});
  const call=async (slug,path,body,who=token,status=200,method=body?'POST':'GET')=>{
    const url=`http://127.0.0.1:${server.address().port}${slug?'/w/'+slug:''}/api/${path}`;
    const res=await fetch(url,{method,body:JSON.stringify(body),headers:{authorization:'Bearer '+who,'content-type':'application/json'}});
    const data=await res.json();
    assert.equal(res.status,status,path+' '+JSON.stringify(data));return data;
  };
  await call('','workspaces/client-b',{},token,201);
  await call('','workspaces/client-b',{},token,409);
  await call('','workspaces/Invalid',{},token,400);
  await call('missing','settings',undefined,token,404);
  const credentials={email:'rep@example.test',password:'secret-pass',role:'manager',name:'Sam'};
  const sessions=await Promise.all(['','client-b'].map(async (w,i)=>{
    await call(w,'team',credentials);
    const {token:session}=await call(w,'login',credentials,'');
    await call(w,'contacts',{phone:'01000000001',name:'lead'+i},session);
    const s=await call(w,'settings',{company:'brand'+i,llm_api_key:'hidden'+i,composio_api_key:'another-secret',wa_app_secret:'meta-secret'},token,200,'PUT');
    assert.ok(!JSON.stringify(s).includes('hidden'));
    return session;
  }));
  for (const [i,w] of ['','client-b'].entries()) {
    assert.equal((await call(w,'contacts',undefined,sessions[i]))[0].name,'lead'+i);
    assert.equal((await call(w,'settings',undefined,sessions[i])).company,'brand'+i);
    await call(w,'workspaces',undefined,sessions[i],403);
    await call(w,'workspaces/x',{},sessions[i],403);
    for (const route of ['export','contacts','settings','team'])
      await call(w,route,undefined,sessions[1-i],401);
    await call(w,'contacts',{phone:'01000000002'},sessions[1-i],401);
  }
  assert.match((await db.one("select value as raw from settings where key='llm_api_key'")).raw,/^vault1\./);
  // Simulate a healthy worker per workspace. Without the heartbeat pairing returns 503.
  for (const w of ['', 'client-b']) {
    const scoped = w ? await db.workspace(w) : db;
    await scoped.query('insert into linked_worker_status(id,seen_at) values(1,now())');
  }
  for (const slot of [1,2]) {
    await call('','linked/'+slot,{action:'pair',accept:true});
    await db.query("update linked_slots set phone=$1,state='ready',seen_at=now() where slot=$2",['20100000000'+slot,slot]);
    await db.query("insert into numbers(phone,label,provider,managed_by,auto_reply) values($1,'x','linked',0,true)",['20100000000'+slot]);
  }
  await call('','linked/1',{action:'disconnect'});
  assert.equal((await call('','linked/2')).state,'ready');
  assert.deepEqual((await db.query('select paused from numbers order by id')).map(n=>n.paused),[true,false]);
  assert.equal((await call('client-b','linked/2')).state,'off');
  assert.equal(allowed('custom','GET','/api/export','["leads"]'),false);
  assert.equal(allowed('custom','POST','/api/contacts','["leads"]'),true);
  assert.equal(allowed('custom','POST','/api/messages/1/approve','["leads"]'),false);
  assert.equal(allowed('admin','POST','/api/team'),true);
  assert.equal(allowed('sales','PUT','/api/settings'),false);
});

test('legacy upgrade, encrypted secrets, bad key refusal, atomic offline rekey across schemas',async t=>{
  const dataDir=await mkdtemp(join(tmpdir(),'cg-test-'));
  t.after(()=>rm(dataDir,{recursive:true,force:true}));
  const {PGlite}=await import('@electric-sql/pglite');
  const legacy=new PGlite(dataDir);
  await legacy.exec(`create table settings(key text primary key,value text not null);
    insert into settings values('llm_api_key','legacy-value');
    create table linked_slots(uid int primary key,generation text,state text,started timestamptz,phone text,qr text,expires timestamptz,seen_at timestamptz)`);
  await legacy.close();
  const open=opts=>openDb({dataDir,url:'',key,...opts});
  await assert.rejects(open({freshOnly:true}));
  const db=await open();
  assert.equal((await db.one('select * from settings')).value,'legacy-value');
  assert.match((await db.one('select value as raw from settings')).raw,/^vault1\./);
  await db.create('north');
  const north=await db.workspace('north');
  await north.query("insert into settings values('wa_app_secret',$1)",[north.protect('wa_app_secret','secret')]);
  await db.close();
  const next='cd'.repeat(32);
  await assert.rejects(open({key:next}));
  const rotated=await open({key:next,previousKey:key});
  await rotated.close();
  await assert.rejects(open());
  const restored=await open({key:next});
  assert.equal((await restored.one('select * from settings')).value,'legacy-value');
  assert.equal((await (await restored.workspace('north')).one('select * from settings')).value,'secret');
  await restored.close();
});

test('local AI and backup routing never inherit deployment credentials or replay delivery',async()=>{
  const calls=[];
  const llm=async config=>{calls.push(config);if(config.provider!=='gemini') throw Object.assign(Error(),{retryable:true});return 'ok';};
  const s={provider:'openai',llm_api_key:'first',fallback_provider:'gemini',fallback_model:'g',fallback_key:'second',fallback_enabled:'yes'};
  assert.equal(await generate(llm,s,{}),'ok');
  assert.deepEqual(calls.map(c=>[c.provider,c.apiKey,c.useEnv]),[['openai','first',false],['gemini','second',false]]);
  await assert.rejects(generate(llm,{...s,local_only:'yes'},{}));
  await assert.rejects(generate(llm,{...s,local_only:'yes',provider:'ollama',llm_base_url:'https://example.com'},{}));
  await assert.rejects(generate(llm,{...s,local_only:'yes',provider:'ollama'},{}));
  assert.equal(calls.length,3);
  assert.equal(calls[2].apiKey,'');
  await assert.rejects(generate(async()=>{throw Error('401');},s,{}),/401/);
});
