// One SQL schema for every host: DATABASE_URL (Neon / Supabase / VPS) or embedded PGlite (own device).
const SCHEMA = `
create table if not exists settings (key text primary key, value text not null);
create table if not exists numbers (
  id serial primary key, label text not null, phone text not null unique,
  daily_cap int not null default 20, paused boolean not null default false);
create table if not exists contacts (
  id serial primary key, phone text not null unique, name text default '', company text default '',
  title text default '', city text default '', segment text default '', notes text default '', email text default '',
  consent_source text default '', consent_date text default '', consent_text text default '',
  number_id int references numbers(id), opted_out boolean not null default false, opted_out_at timestamptz);
create table if not exists campaigns (
  id serial primary key, name text not null, goal text not null, audience text default '', strategy text default '',
  instructions text default '', number_id int not null references numbers(id),
  status text not null default 'draft', max_followups int not null default 2, pause_reason text default '',
  health_since timestamptz not null default now(), created_at timestamptz not null default now());
create table if not exists enrollments (
  id serial primary key, campaign_id int not null references campaigns(id), contact_id int not null references contacts(id),
  status text not null default 'pending', followups int not null default 0,
  last_out_at timestamptz, last_in_at timestamptz, unique (campaign_id, contact_id));
create table if not exists messages (
  id serial primary key, enrollment_id int not null references enrollments(id), direction text not null,
  body text not null, status text not null, first boolean not null default false,
  created_at timestamptz not null default now(), sent_at timestamptz);
create table if not exists events (
  id serial primary key, type text not null, data text not null default '{}', created_at timestamptz not null default now());
alter table campaigns add column if not exists type text not null default 'warm';
alter table campaigns add column if not exists conditions text not null default '{}';
alter table campaigns add column if not exists number_ids text not null default '[]';
alter table campaigns add column if not exists template text not null default '';
alter table campaigns add column if not exists followup_template text not null default '';
alter table campaigns add column if not exists topic text not null default '';
alter table enrollments add column if not exists number_id int;
alter table numbers add column if not exists provider text not null default 'manual';
alter table numbers add column if not exists phone_number_id text not null default '';
alter table numbers add column if not exists waba_id text not null default '';
alter table numbers add column if not exists access_token text not null default '';
alter table numbers add column if not exists quality text not null default '';
alter table messages add column if not exists kind text not null default 'text';
alter table numbers add column if not exists sync_status text not null default '';
create table if not exists wa_names (number_id int not null, phone text not null, name text not null, primary key (number_id, phone));
alter table messages add column if not exists wa_id text not null default '';
alter table messages add column if not exists error text not null default '';
alter table contacts add column if not exists industry text default '';
alter table contacts add column if not exists company_size text default '';
alter table contacts add column if not exists country text default '';
alter table contacts add column if not exists linkedin text default '';
alter table contacts add column if not exists website text default '';
alter table contacts add column if not exists source_type text default '';
alter table contacts add column if not exists source_channel text default '';
alter table contacts add column if not exists interest text default '';
alter table contacts add column if not exists deal_value text default '';
alter table contacts add column if not exists stage text default '';
create table if not exists users (id serial primary key, name text not null, email text not null unique, role text not null,
  pass_hash text not null, active boolean not null default true, created_at timestamptz not null default now());
alter table users add column if not exists profile text not null default '{}';
alter table messages add column if not exists approved_by int;
alter table contacts add column if not exists hubspot_id text default '';
alter table messages add column if not exists original text default '';
create table if not exists lessons (id serial primary key, source text not null, kind text not null, text text not null unique,
  status text not null default 'pending', created_at timestamptz not null default now());
create table if not exists api_keys (id serial primary key, name text not null, key_hash text not null unique, created_at timestamptz not null default now(), last_used timestamptz);
create table if not exists automations (id serial primary key, name text not null, event text not null, kind text not null, target text not null,
  headers text not null default '{}', body text not null default '{}', active boolean not null default true, last_status text default '');
create table if not exists login_failures (email text primary key, count int not null, at timestamptz not null);
alter table numbers add column if not exists managed_by int;
alter table numbers add column if not exists auto_reply boolean not null default false;
alter table messages add column if not exists automatic boolean not null default false;
alter table messages add column if not exists dispatch_generation text;
alter table messages add column if not exists dispatch_at timestamptz;
create table if not exists linked_slots (
  uid int primary key, generation text not null, state text not null, started timestamptz not null,
  phone text not null default '', qr text not null default '', expires timestamptz, seen_at timestamptz);
create unique index if not exists linked_incoming on messages(wa_id) where wa_id like 'linked:%';
create table if not exists sessions (token_hash text primary key, user_id int not null references users(id), expires_at timestamptz not null);
create table if not exists linked_worker_status (
  id int primary key check (id=1), seen_at timestamptz not null);
`;

import { randomBytes, createHash } from 'node:crypto';
import { vault } from './vault.js';

export const validSlug = slug => typeof slug==='string' && /^[a-z][a-z0-9-]{0,31}$/.test(slug);
const extensions = `
create table if not exists cg_vault(id int primary key, proof text not null);
alter table users add column if not exists permissions text not null default '[]';
alter table linked_slots add column if not exists slot smallint not null default 1;
alter table wa_names add column if not exists photo text not null default '';
alter table wa_names add column if not exists checked_at timestamptz;
drop table if exists linked_sessions;
create table if not exists linked_session_files(generation text not null, path text not null, digest text not null, data bytea not null,
  saved_at timestamptz not null, primary key(generation,path));
create unique index if not exists cg_ready on linked_slots(phone) where state='ready';
create index if not exists cg_messages_thread on messages(enrollment_id,id);
create index if not exists cg_messages_wa on messages(wa_id);
create index if not exists cg_messages_open on messages(status) where status in ('draft','approved','sending','unconfirmed');
create index if not exists cg_enrollments_contact on enrollments(contact_id);
create table if not exists cg_release(id int primary key check(id=1), version text not null);
`;
// Raise the number when init() changes in a way the SQL text above does not show.
const RELEASE = createHash('sha256').update('1\n'+SCHEMA+extensions).digest('hex');
export async function openDb({ url = process.env.DATABASE_URL, dataDir = process.env.DATA_DIR || './data',
  key = process.env.DATA_KEY, previousKey, freshOnly=false } = {}) {
  if (!url && dataDir==='memory' && !key) key=randomBytes(32).toString('hex');
  vault(key,'main');
  let transaction, close;
  if (url) {
    const { default: pg } = await import('pg');
    // Preserve verified TLS semantics across pg-connection-string major upgrades.
    // Versions before v3 treat these aliases as verify-full; newer ones may not.
    const secureUrl = new URL(url);
    if (['prefer','require','verify-ca'].includes(secureUrl.searchParams.get('sslmode'))) {
      secureUrl.searchParams.set('sslmode','verify-full');
    }
    const pool = new pg.Pool({ connectionString:secureUrl.toString(), max:5 });
    close = ()=>pool.end();
    // One trip to the database instead of two: every query pays this.
    transaction = async (fn,setup='') => {
      const client = await pool.connect();
      try {
        await client.query('begin;'+setup);
        const result = await fn(client);
        await client.query('commit');
        return result;
      } catch (err) {
        await client.query('rollback').catch(()=>{});
        throw err;
      } finally { client.release(); }
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const lite = new PGlite(dataDir==='memory' ? undefined : dataDir);
    transaction = (fn,setup)=>lite.transaction(async tx=>{ if (setup) await tx.query(setup); return fn(tx); });
    close = ()=>lite.close();
  }

  // Only validated identifiers are interpolated. The search path expires at
  // commit/rollback even when the next request reuses this pool connection.
  const scope = slug=>`set local search_path to "cg_${slug}", pg_catalog`;
  const scoped = (tx,slug)=>tx.query(scope(slug));
  const rows = tx=>async (sql,args)=>(await tx.query(sql,args)).rows;
  const ddl = (tx,sql)=>url ? tx.query(sql) : tx.exec(sql);
  async function init(tx,slug) {
    if (!validSlug(slug)) throw Error('Invalid workspace');
    const q=rows(tx);
    await q(`create schema if not exists "cg_${slug}"`);
    await scoped(tx,slug);
    // Upgrade dedicated legacy installations without leaving data exposed
    // in public. ALTER TABLE SET SCHEMA also moves owned sequences/indexes.
    if (slug==='main' && !(await q("select to_regclass('cg_main.settings') as t"))[0].t &&
        (await q("select (to_regclass('public.linked_slots') is not null or (to_regclass('public.enrollments') is not null and to_regclass('public.wa_names') is not null)) and to_regclass('public.settings') is not null as ok"))[0].ok) {
      for (const [,name] of SCHEMA.matchAll(/create table if not exists (\w+)/g)) {
        if ((await q('select to_regclass($1) as t',['public.'+name]))[0].t)
          await q(`alter table public."${name}" set schema cg_main`);
      }
    }
    await ddl(tx,SCHEMA+extensions);
    if ((await q("select count(*)::int as n from pg_constraint where conrelid='linked_slots'::regclass and contype='p' and array_length(conkey,1)=1"))[0].n)
      await ddl(tx,'alter table linked_slots drop constraint linked_slots_pkey, add primary key(uid,slot)');
    await vault(key,slug).migrate(q,previousKey && vault(previousKey,slug));
    await q('insert into cg_release values(1,$1) on conflict(id) do update set version=$1',[RELEASE]);
  }
  // A server that wakes up often must not repeat the whole upgrade. Every workspace has to carry this
  // release's mark, and the key is still verified for each one.
  const current = ()=>transaction(async tx=>{
    const q=rows(tx);
    const marked = async slug=>(await q('select to_regclass($1) as t',[`"cg_${slug}".cg_release`]))[0].t &&
      (await q(`select version from "cg_${slug}".cg_release where id=1`))[0]?.version===RELEASE;
    if (!await marked('main')) return false;
    for (const {slug} of await q(listSql)) {
      if (!validSlug(slug) || !await marked(slug)) return false;
      await scoped(tx,slug);
      await vault(key,slug).migrate(q);
    }
    return true;
  });
  const listSql='select slug from cg_main.cg_workspaces order by slug';
  try {
    if (previousKey || freshOnly || !await current()) await transaction(async tx=>{
      const q=rows(tx);
      if (url) await q('select pg_advisory_xact_lock(791255901)');
      if (freshOnly && (await q("select to_regclass('cg_main.settings') is not null or to_regclass('public.settings') is not null as occupied"))[0].occupied)
        throw Error('Existing database. Use upgrade instructions.');
      await init(tx,'main');
      await ddl(tx,`create table if not exists cg_workspaces(slug text primary key);
        insert into cg_workspaces values('main') on conflict do nothing;
        create table if not exists cg_worker_lease(id int primary key check(id=1), owner text not null, until timestamptz not null)`);
      for (const {slug} of await q(listSql)) if (slug!=='main') await init(tx,slug);
    });
  } catch(e) { await close(); throw e; }
  const view = slug=>{
    const v=vault(key,slug);
    const atomic = fn=>transaction(tx=>fn(async (sql,args)=>(await rows(tx)(sql,args)).map(v.decode)),scope(slug));
    const query=(sql,args)=>atomic(q=>q(sql,args));
    return {slug,query,atomic,protect:v.protect,
      one:async (sql,args)=>(await query(sql,args))[0],
      log:(type,data={})=>query('insert into events(type,data) values($1,$2)',[type,JSON.stringify(data)])};
  };
  const main=view('main');
  return Object.assign(main,{close,
    list:async ()=> (await main.query(listSql)).map(r=>r.slug),
    workspace:async slug=>validSlug(slug) && await main.one('select slug from cg_workspaces where slug=$1',[slug]) ? view(slug) : null,
    create:async slug=>{
      if (!validSlug(slug)) return false;
      return transaction(async tx=>{
        if ((await rows(tx)('select to_regnamespace($1) as existing',['"cg_'+slug+'"']))[0].existing) return false;
        const added=await rows(tx)('insert into cg_main.cg_workspaces values($1) on conflict do nothing returning slug',[slug]);
        if (!added.length) return false;
        await init(tx,slug);
        return true;
      });
    }});
}
