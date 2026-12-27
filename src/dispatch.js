import * as guard from './guard.js';
import { online } from './linked.js';

export function createDispatch({ db, context, settings, gate, fail, now, markSent, pauseNumber, deliver }) {
  async function check(ctx, message, body, s, automatic) {
    const reasons = [...await gate(ctx,s,message.id), ...guard.checkContent(body)];
    if (ctx.number.provider === 'linked' && !ctx.isReply) {
      if (!message.first || !guard.isOptOut(body)) reasons.push('أول رسالة لازم تتضمن طريقة إيقاف واضحة');
      reasons.push(...guard.checkFirstMessage(body,guard.OUTBOUND_DEFAULTS));
      const previous = await db.one(`select 1 from messages m join enrollments e on e.id=m.enrollment_id
        where e.contact_id=$1 and m.direction='out' and m.kind<>'import' and m.status in ('sent','unconfirmed','sending')
        and not exists (select 1 from messages i where i.enrollment_id=e.id and i.direction='in' and i.kind<>'import' and i.id>m.id)`,[ctx.contact.id]);
      if (previous) reasons.push('فيه رسالة سابقة من غير رد');
    }
    if (automatic) {
      const age = now() - new Date(ctx.enrollment.last_in_at);
      if (!ctx.number.auto_reply || !ctx.isReply || !ctx.live.at(-1)?.wa_id || age < 0 || age > 300000 ||
          message.kind !== 'text' || /https?:|www\.|wa\.me\/|\[HANDOFF\]/i.test(body) ||
          guard.wantsHuman(ctx.live.at(-1)?.body)) reasons.push('الرد محتاج مراجعة');
      const recent = await db.one(`select count(*)::int n from messages where enrollment_id=$1 and automatic
        and status in ('sent','sending','unconfirmed') and coalesce(sent_at,dispatch_at)>$2`,
        [message.enrollment_id,new Date(+now()-3600000).toISOString()]);
      if (recent.n >= 3) reasons.push('راجع المحادثة بنفسك بعد 3 ردود تلقائية في الساعة');
    }
    return reasons;
  }

  async function queue(m,ctx,body,automatic=false) {
    const slot = await db.one('select * from linked_slots where uid=$1 and phone=$2 and state=\'ready\'',[ctx.number.managed_by,ctx.number.phone]);
    if (!online(slot,now())) fail('الرقم مش متصل، راجع الربط',409);
    const reasons = await check(ctx,m,body,await settings(),automatic);
    if (reasons.length) fail(reasons.join('، '),422);
    const row = await db.one(`update messages set status='approved',body=$2,automatic=$3,dispatch_generation=$4,dispatch_at=$5,
      approved_by=$6,original=case when original='' then body else original end,error=''
      where id=$1 and status='draft' returning id`,
      [m.id,body,automatic,slot.generation,now().toISOString(),automatic ? null : ctx.number.managed_by]);
    if (!row) fail('الرسالة اتغيرت أو في انتظار الإرسال',409);
    return { queued:true, sendFrom:ctx.number.label };
  }

  async function automatedReply(messageId, incomingId) {
    const m = await db.one("select * from messages where id=$1 and status='draft'",[messageId]);
    if (!m) return;
    const ctx = await context(m.enrollment_id);
    if (!ctx.number.auto_reply || ctx.live.at(-1)?.wa_id !== incomingId || ctx.live.at(-1)?.id >= m.id) return;
    const s = await settings();
    if ((await check(ctx,m,m.body,s,true)).length) return;
    if (ctx.number.provider === 'linked') return queue(m,ctx,m.body,true);
    if (ctx.number.provider === 'cloud') return deliver(m,ctx,m.body,s,true);
  }

  // A single worker dispatches serially. A crash after claiming a row never retries it.
  async function flush(slot,send) {
    const n = await db.one("select * from numbers where provider='linked' and phone=$1 and managed_by=$2",[slot.phone,slot.uid]);
    if (!n) return;
    const m = await db.one(`select m.* from messages m join enrollments e on e.id=m.enrollment_id join campaigns c on c.id=e.campaign_id
      where coalesce(e.number_id,c.number_id)=$1 and m.status='approved' and m.dispatch_generation is not null order by m.id limit 1`,[n.id]);
    if (!m) return;
    const ctx = await context(m.enrollment_id);
    const reasons = await check(ctx,m,m.body,await settings(),m.automatic);
    if (m.dispatch_generation !== slot.generation || now()-new Date(m.dispatch_at)>120000 ||
        (!m.automatic && m.approved_by!==slot.uid) || ctx.live.at(-1)?.id > m.id)
      reasons.push('انتهت الموافقة، راجع الرسالة تاني');
    if (reasons.length) {
      await db.query("update messages set status='draft',automatic=false,error=$2 where id=$1 and status='approved'",[m.id,reasons.join('، ')]);
      return;
    }
    const claimed = await db.one(`update messages set status='sending',dispatch_at=$2 where id=$1 and status='approved'
      and exists (select 1 from linked_slots l join numbers n on n.phone=l.phone and n.managed_by=l.uid
        join contacts k on k.id=$4 join campaigns c on c.id=$5
        where l.generation=$3 and l.state='ready' and n.id=$6 and not n.paused and not k.opted_out and c.status in ('active','deleted')
          and (not messages.automatic or n.auto_reply)) returning id`,
      [m.id,now().toISOString(),slot.generation,ctx.contact.id,ctx.campaign.id,n.id]);
    if (!claimed) return;
    try {
      const waId = await send(ctx.contact.phone,m.body);
      if (!waId) throw new Error('No acknowledgement');
      await markSent(m,'linked-out:'+n.id+':'+waId);
    } catch {
      await db.query("update messages set status='unconfirmed',error='راجع واتساب قبل أي محاولة جديدة' where id=$1 and status='sending'",[m.id]);
      await pauseNumber(n.id,'تعذّر التأكد من الإرسال');
    }
  }
  return { queue, automatedReply, flush };
}
