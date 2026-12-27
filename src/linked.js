// One browser profile per authenticated sender. The dashboard never sees session files.
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';

export const sender = user => user.id || 0;
export const canUse = (n, user) => n.managed_by == null || n.managed_by === sender(user);
export const online = (row, now) => row?.state === 'ready' && now - new Date(row.seen_at) < 30000;
export const validKey = key => /^[a-f0-9]{64}$/i.test(key || '');

// Bind each short-lived QR to its user and pairing attempt.
export function seal(key, slot, text) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
  cipher.setAAD(Buffer.from(slot.uid + '/' + slot.generation));
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function reveal(key, slot) {
  const b = Buffer.from(slot.qr, 'base64');
  const d = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), b.subarray(0, 12));
  d.setAAD(Buffer.from(slot.uid + '/' + slot.generation));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

export function linkedRoutes({ db, now, fail, key }) {
  // Prevent QR pairing requests getting stranded when there is no persistent browser worker.
  const workerAlive = async () => {
    const row = await db.one('select seen_at from linked_worker_status where id=1');
    return !!row && now() - new Date(row.seen_at) < 30000;
  };
  return [
    ['GET', /^\/api\/linked(?:\/([1-4]))?$/, async ([slot='1'], b, user) => {
      if (!validKey(key)) return { state: 'disabled', reason: 'missing_key' };
      const row = await db.one('select * from linked_slots where uid=$1 and slot=$2', [sender(user),slot]);
      if (!await workerAlive()) return { state: 'worker_offline', reason: 'worker_unreachable', phone: row?.phone || '' };
      if (!row) return { state: 'off' };
      let { state } = row;
      if (state === 'ready' && !online(row, now())) state = 'offline';
      if (['pending','qr'].includes(state) && now() - new Date(row.started) > 180000) state = 'expired';
      const qr = state === 'qr' && row.qr && now() < new Date(row.expires) ? reveal(key, row) : '';
      return { state, qr, phone: row.phone, last_seen: row.seen_at };
    }],
    ['POST', /^\/api\/linked(?:\/([1-4]))?$/, async ([slot='1'], b, user) => {
      const uid = sender(user);
      if (b.action === 'disconnect') {
        const nextState = await workerAlive() ? 'closing' : 'off';
        const current = await db.one("update linked_slots set state=$3,qr='',seen_at=null where uid=$1 and slot=$2 and state<>'off' returning phone,generation", [uid,slot,nextState]);
        await db.query("update numbers set auto_reply=false,paused=true where provider='linked' and managed_by=$1 and phone=$2", [uid,current?.phone || '']);
        // With no worker to do it, remove the stored copy here.
        if (nextState === 'off' && current) await db.query('delete from linked_session_files where generation=$1', [current.generation]);
        return { ok: true };
      }
      if (!validKey(key)) fail('خدمة الربط مش مفعلة على السيرفر', 503);
      if (b.action !== 'pair' || b.accept !== true) fail('راجع تنبيه الخصوصية ومخاطر الربط الأول');
      if (!await workerAlive()) fail('خدمة QR غير متصلة. شغّل Worker مستمر على الجهاز أو VPS واربطه بقاعدة البيانات.', 503);
      const row = await db.one(`insert into linked_slots(uid,generation,state,started,slot) values($1,$2,'pending',$3,$4)
        on conflict(uid,slot) do update set state='pending', generation=$2, started=$3, qr='',phone='',seen_at=null
        where linked_slots.state in ('off','failed','expired') returning uid`, [uid, randomUUID(), now().toISOString(),slot]);
      if (!row) fail('افصل الجلسة الحالية الأول', 409);
      return { ok: true };
    }],
    ['POST', /^\/api\/numbers\/(\d+)\/auto$/, async ([id], b, user) => {
      if (typeof b.enabled !== 'boolean') fail('حدد وضع الرد');
      const row = await db.one(`update numbers set auto_reply=$2 where id=$1 and coalesce(managed_by,0)=$3
        and provider in ('cloud','linked') and (not paused or not $2) returning id`, [id,b.enabled,sender(user)]);
      if (!row) fail('الرقم موقوف أو مش بتاعك', 403);
      await db.log('auto_reply_changed', { numberId: row.id, actor: sender(user), enabled: b.enabled });
      return { ok: true };
    }]
  ];
}
