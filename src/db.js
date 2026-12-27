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
`;

export async function openDb({ url = process.env.DATABASE_URL, dataDir = process.env.DATA_DIR || './data' } = {}) {
  let query, exec;
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url });
    query = async (sql, params) => (await pool.query(sql, params)).rows;
    exec = sql => pool.query(sql);
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const lite = new PGlite(dataDir === 'memory' ? undefined : dataDir);
    query = async (sql, params) => (await lite.query(sql, params)).rows;
    exec = sql => lite.exec(sql);
  }
  await exec(SCHEMA);
  return {
    query,
    one: async (sql, params) => (await query(sql, params))[0],
    log: (type, data = {}) => query('insert into events(type,data) values($1,$2)', [type, JSON.stringify(data)])
  };
}
