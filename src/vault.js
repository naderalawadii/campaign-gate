import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const fields = new Set(['llm_api_key','wa_verify_token','wa_app_secret','composio_api_key','webhook_url',
  'fallback_key','access_token','headers','target','body','check']);
const prefix = 'vault1.';
export function vault(hex, workspace) {
  if (!/^[0-9a-f]{64}$/i.test(hex || '')) throw Error('Set DATA_KEY to 32 random bytes encoded as hex');
  const key = Buffer.from(hex, 'hex');
  function protect(field, value) {
    if (!value || !fields.has(field)) return value;
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', key, iv);
    c.setAAD(Buffer.from(workspace + '/' + field));
    const bytes = Buffer.concat([c.update(value, 'utf8'), c.final()]);
    return prefix + Buffer.concat([iv,c.getAuthTag(),bytes]).toString('base64');
  }
  function read(field, value) {
    if (!value || !fields.has(field)) return value;
    if (!value.startsWith(prefix)) throw Error('Unprotected credential');
    const bytes = Buffer.from(value.slice(prefix.length),'base64');
    const c = createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
    c.setAAD(Buffer.from(workspace + '/' + field));
    c.setAuthTag(bytes.subarray(12,28));
    return Buffer.concat([c.update(bytes.subarray(28)),c.final()]).toString('utf8');
  }
  function decode(row) {
    if (row.key && Object.hasOwn(row,'value')) row.value = read(row.key,row.value);
    if (row.access_token) row.access_token = read('access_token',row.access_token);
    if (row.headers && Object.hasOwn(row,'target')) {
      for (const f of ['headers','target','body']) row[f] = read(f,row[f]);
    }
    return row;
  }
  // Run inside the schema migration transaction. A marker distinguishes legacy
  // plaintext (including values starting with the prefix) from an encrypted DB.
  async function migrate(q, old) {
    const [marker] = await q('select proof from cg_vault where id=1');
    if (marker) { try { if (read('check',marker.proof) === 'ok') return; } catch (err) { if (!old) throw err; } }
    if (marker && (!old || old.read('check',marker.proof) !== 'ok')) throw Error('Wrong DATA_KEY');
    const wrap = (f,v) => protect(f,marker ? old.read(f,v) : v);
    for (const {key:k,value} of await q('select * from settings')) {
      if (fields.has(k)) await q('update settings set value=$2 where key=$1',[k,wrap(k,value)]);
    }
    for (const n of await q("select id,access_token from numbers where access_token<>''"))
      await q('update numbers set access_token=$2 where id=$1',[n.id,wrap('access_token',n.access_token)]);
    for (const a of await q('select * from automations'))
      await q('update automations set headers=$2,target=$3,body=$4 where id=$1',
        [a.id,...['headers','target','body'].map(f=>wrap(f,a[f]))]);
    await q('insert into cg_vault values(1,$1) on conflict(id) do update set proof=$1',[protect('check','ok')]);
  }
  return { protect, read, decode, migrate };
}
