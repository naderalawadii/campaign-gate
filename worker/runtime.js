import { seal } from '../src/linked.js';
import { readable } from './messages.js';

export function runtime({ db, hooks, key, createClient, renderQR, cleanup, save, lookup, now = () => new Date(), capacity = 4 }) {
  const running = new Map();
  const attempts = new Map();
  let ended = false;
  const stamp = () => now().toISOString();
  const expires = slot => now() - new Date(slot.started) > 180000;

  async function destroy(client) {
    await client.destroy().catch(() => {});
    if (client.pupBrowser?.connected) await client.pupBrowser.close().catch(() => {});
  }

  async function close(slot, state) {
    attempts.delete(slot.generation);
    const item = running.get(slot.generation);
    if (item) {
      running.delete(slot.generation);
      item.client.removeAllListeners();
      await item.saving;
      if (item.client.info) await item.client.logout().catch(() => {});
      await destroy(item.client);
    }
    await cleanup(slot.generation);
    await db.query("update linked_slots set state=$2,qr='',seen_at=null where generation=$1",[slot.generation,state]);
    await db.query("update numbers set paused=true,auto_reply=false where managed_by=$1 and provider='linked' and phone=$2",[slot.uid,slot.phone]);
    await db.query("update messages set status='draft',automatic=false,error='الجلسة اتقفلت، راجع الرسالة' where dispatch_generation=$1 and status='approved'",[slot.generation]);
  }

  // WhatsApp Web sometimes opens a page without a usable QR. Nothing is linked yet, so open a fresh one.
  async function restart(slot,item) {
    running.delete(slot.generation);
    item.client.removeAllListeners();
    await destroy(item.client);
    await cleanup(slot.generation);
    await db.query("update linked_slots set state='pending',qr='' where generation=$1 and state in ('pending','qr')",[slot.generation]);
  }

  // A linked session that failed to open is kept and opened again. Only WhatsApp asking for a new QR ends it.
  async function reopen(slot,item) {
    running.delete(slot.generation);
    item.client.removeAllListeners();
    await destroy(item.client);
  }

  // The code names the reason. It never includes a phone number or file content.
  const store = generation => save(generation).then(done => { if (!done) console.error('Linked session not stored. (EMPTY)'); return done; })
    .catch(e => { console.error(`Could not store a linked session. (${String(e?.code || e?.name).slice(0,40)})`); return false; });

  function start(slot) {
    attempts.set(slot.generation,(attempts.get(slot.generation) || 0)+1);
    const client = createClient(slot.generation);
    const item = { client, active:false, busy:false, skipped:new Set(), launched:+now() };
    running.set(slot.generation,item);
    const current = () => running.get(slot.generation) === item;
    const failed = () => { if (current()) item.failed = true; };
    client.on('auth_failure',failed);
    // After a scan the phone lists this device, so close() must log it out instead of retrying.
    client.on('authenticated',() => { item.scanned = true; });
    const startupFailed = () => { if (!slot.phone && !item.scanned && !client.info) item.retry = true; failed(); };
    client.on('disconnected',startupFailed);
    client.on('qr', async code => {
      if (!current() || item.active || slot.phone || expires(slot)) return failed();
      try {
        const qr = seal(key,slot,await renderQR(code));
        await db.query(`update linked_slots set state='qr',qr=$2,expires=$3 where generation=$1 and state in ('pending','qr')`,
          [slot.generation,qr,new Date(+now()+20000).toISOString()]);
      } catch { failed(); }
    });
    client.on('ready',async () => {
      if (!current() || item.active) return;
      try {
        const phone = client.info?.wid?.user;
        if (!/^[1-9]\d{9,14}$/.test(phone) || (slot.phone ? slot.phone!==phone : expires(slot))) return failed();
        const line = await db.one(`insert into numbers(label,phone,provider,daily_cap,managed_by)
          select $1,$1,'linked',5,$2::int where exists(select 1 from linked_slots where generation=$3 and state in ('pending','qr','ready'))
          on conflict(phone) do update set phone=$1 where numbers.provider='linked' and numbers.managed_by=$2 returning id`,
          [phone,slot.uid,slot.generation]);
        if (!line) return failed();
        const row = await db.one(`update linked_slots set state='ready',qr='',phone=$2,seen_at=$3
          where generation=$1 and state in ('pending','qr','ready') returning *`,[slot.generation,phone,stamp()]);
        if (!row || !current()) return failed();
        Object.assign(slot,row);
        item.active = true;
        attempts.delete(slot.generation);
        item.since = +now();
        // WhatsApp Web needs about a minute to finish writing a new session.
        item.saveAt = +now()+60000;
      } catch { failed(); }
    });
    client.on('message_create',async msg => {
      if (!current() || !item.active || item.failed || !msg.fromMe || !msg.id?._serialized || !/^\d+@(c\.us|lid)$/.test(msg.to)) return;
      try {
        const seen = readable(msg);
        if (!seen) return;
        const jid = msg.to.endsWith('@lid') ? (await client.getContactLidAndPhone([msg.to]))[0]?.pn : msg.to;
        if (!/^\d+@c\.us$/.test(jid)) return;
        await hooks.phoneSent(slot,{to:jid.split('@')[0],id:msg.id._serialized,timestamp:msg.timestamp,body:seen.body});
      } catch { failed(); }
    });
    client.on('message',async msg => {
      if (!current() || !item.active || item.failed || msg.fromMe || msg.isStatus || msg.broadcast ||
          !msg.id?._serialized || !/^\d+@(c\.us|lid)$/.test(msg.from)) return;
      const seen = readable(msg);
      if (!seen) {
        // The type only, once per session, to notice a new kind of message.
        if (!item.skipped.has(msg.type)) console.log('Skipped WhatsApp system event: '+String(msg.type).replace(/\W/g,'').slice(0,40));
        item.skipped.add(msg.type);
        return;
      }
      try {
        const jid = msg.from.endsWith('@lid') ? (await client.getContactLidAndPhone([msg.from]))[0]?.pn : msg.from;
        if (!/^\d+@c\.us$/.test(jid)) throw new Error('No phone');
        const from = jid.split('@')[0];
        await hooks.inbound(slot,{ from,id:msg.id._serialized,...seen,timestamp:msg.timestamp });
        // A missing name or photo must never affect the message itself.
        if (lookup) await (async () => {
          if (await hooks.needsPerson(slot,from)) await hooks.person(slot,{ phone:from,...await lookup(client,msg.from) });
        })().catch(() => console.error('Could not read a contact name or photo.'));
      } catch {
        // Avoid logging private messages. Stop automatic replies until reviewed.
        await db.query("update numbers set auto_reply=false where managed_by=$1 and provider='linked' and phone=$2",[slot.uid,slot.phone]).catch(failed);
        await db.log('linked_inbound_attention',{ uid:slot.uid }).catch(failed);
      }
    });
    // Stopping during startup can leave a browser that opened afterwards.
    client.initialize().catch(() => {
      if (slot.phone && !item.active && !item.failed) item.reopen = true;
      startupFailed();
    }).finally(() => { if (!current()) return destroy(client); });
  }

  async function tick() {
    // Short-lived heartbeat for the dashboard. It carries no session or customer data.
    await db.query('insert into linked_worker_status(id,seen_at) values(1,$1) on conflict(id) do update set seen_at=excluded.seen_at',[stamp()]);
    await db.query(`update messages set status='unconfirmed',error='راجع واتساب قبل أي محاولة جديدة'
      where status='sending' and dispatch_generation is not null and dispatch_at<$1`, [new Date(+now()-120000).toISOString()]);
    const rows = await db.query(`select l.*, (l.uid=0 or (u.active and u.role in ('manager','agent','admin','sales'))) as allowed
      from linked_slots l left join users u on u.id=l.uid where l.state in ('pending','qr','ready','closing') order by l.started`);
    for (const slot of rows) {
      if (ended) return;
      const item = running.get(slot.generation);
      if (!slot.allowed || slot.state==='closing') { await close(slot,'off'); continue; }
      if (item?.failed && item.retry && !item.scanned && !expires(slot) && attempts.get(slot.generation)<4) { await restart(slot,item); continue; }
      const stuck = item && !item.active && +now()-item.launched>180000;
      if (slot.phone && (item?.reopen || (stuck && !item.failed)) && attempts.get(slot.generation)<4) { await reopen(slot,item); continue; }
      if (item?.failed || stuck) { await close(slot,'failed'); continue; }
      if (slot.state!=='ready' && expires(slot)) { await close(slot,'expired'); continue; }
      if (!item) {
        if (typeof capacity === "function" ? capacity() : running.size < capacity) start(slot);
        continue;
      }
      if (item.active && item.client.pupBrowser?.connected===false) { await close(slot,'failed'); continue; }
      if (!item.active || item.busy || slot.state!=='ready') continue;
      if (+now()-item.since>10000) {
        await db.query("update linked_slots set seen_at=$2 where generation=$1 and state='ready'",[slot.generation,stamp()]);
        item.since=+now();
      }
      // Runs beside the heartbeat, because the first copy of a large account takes a while.
      if (save && !item.saving && +now()>item.saveAt) {
        item.saving = store(slot.generation).then(done => {
          if (done && !item.stored) console.log('Linked session stored.');
          item.stored = done;
          item.saveAt = +now()+(done ? 1800000 : 300000);
          item.saving = null;
        });
      }
      // People who wrote before their name was read. One at a time, beside the heartbeat.
      if (lookup && hooks.nextPerson && !item.naming) {
        item.naming = (async () => {
          const phone = await hooks.nextPerson(slot);
          if (!phone) return void (item.nameAt = +now()+600000);
          await hooks.person(slot,{ phone,...await lookup(item.client,phone+'@c.us').catch(() => ({})) });
        })().catch(() => { item.nameAt = +now()+600000; }).finally(() => { item.naming = +now()<item.nameAt ? true : null; });
      } else if (item.naming===true && +now()>=item.nameAt) item.naming = null;
      item.busy=true;
      try {
        await hooks.flush(slot,async (phone,body) => {
          if (item.failed || item.client.info?.wid?.user!==slot.phone) throw new Error('Disconnected');
          const result = await Promise.race([
            item.client.sendMessage(phone+'@c.us',body,{ linkPreview:false,sendSeen:false,waitUntilMsgSent:true }),
            new Promise((_,reject) => setTimeout(()=>reject(new Error('Timeout')),30000).unref())
          ]);
          return result?.id?._serialized;
        });
      } finally { item.busy=false; }
    }
  }
  return { tick, size:()=>running.size, stop:async ({ keep=true }={}) => {
    ended = true;
    const items = [...running];
    running.clear();
    await Promise.allSettled(items.map(async ([generation,item]) => {
      await destroy(item.client);
      await item.saving;
      if (save && keep && item.active && !item.failed) await store(generation);
    }));
  } };
}
