// One click on a linked number sends. A manual number opens WhatsApp and waits for confirmation.
function approval(m, done) {
  const api_ = m.provider === 'linked' || m.provider === 'cloud' || m.provider === 'composio', template = m.kind === 'template';
  const text = area(m.body, { rows: 5, readonly: template }), after = h('div', { class: 'row' });
  const confirmSent = async () => { await api(`messages/${m.id}/sent`, 'POST', {}); toast(caption('اتسجلت')); await done(); };
  const reject = btn(caption('رفض'), async () => { await api(`messages/${m.id}/reject`, 'POST', {}); await done(); });
  if (m.provider==='linked' && ['sending','approved'].includes(m.status)) {
    const pending = h('div',{class:'row'},tag(m.status==='sending'?caption('جاري الإرسال'):caption('معتمدة وفي انتظار الإرسال')),m.status==='approved' && reject,btn(caption('تحديث'),done,'sm'));
    // Don't replace other unsaved edits in the approval queue.
    if (state.page==='inbox') setTimeout(()=>{ if (pending.isConnected && !document.querySelector('textarea:focus, .drawer')) done(); },5000);
    return pending;
  }
  if (m.status === 'unconfirmed') return h('div', { class: 'stack' }, text, tag('مش متأكدين إنها وصلت: راجع WhatsApp', 'warn'),
    h('div', { class: 'row' }, btn(caption('اتأكدت إنها وصلت'), confirmSent, 'go'), reject));
  return h('div', { class: 'stack', 'data-tour': 'approval' }, text,
    template && h('div', { class: 'muted' }, 'قالب معتمد من Meta، بيتبعت بنصه من غير تعديل.'),
    m.error && tag(caption('آخر محاولة: ') + m.error, 'warn'),
    h('div', { class: 'row' },
      btn(api_ ? caption('موافق وابعت') : caption('موافق'), async () => {
        let r;
        try { r = await api(`messages/${m.id}/approve`, 'POST', { body: text.value }); } catch (e) { if (api_) await done(); throw e; }
        if (r.queued) { toast('اتعمدت وفي انتظار تأكيد الإرسال'); return done(); }
        if (r.sent) { toast(`اتبعتت من ${r.sendFrom}`); return done(); }
        // In the demo no link is opened: the numbers are made up and may belong to real people.
        const open = state.demo ? btn('افتح WhatsApp (محاكاة)', () => toast('في التشغيل الحقيقي بيتفتح WhatsApp والرسالة مكتوبة'), '', 'send')
          : h('a', { class: 'btn', href: r.link, target: '_blank', rel: 'noopener' }, icon('send'), `افتح WhatsApp من ${r.sendFrom}`);
        after.replaceChildren(open, btn(caption('بعتها فعلًا'), confirmSent, 'go', 'check', 'sent'));
      }, 'go', api_ ? 'send' : 'check', 'approve'),
      reject),
    after);
}

// Pick one of the approved templates for first contact and for follow-up, and say what fills each variable.
const PARAMS = [['first_name', caption('الاسم الأول')], ['name', caption('الاسم كامل')], ['company', caption('الشركة')], ['title', caption('المسمى')], ['city', caption('المدينة')], ['topic', caption('موضوع الحملة')]];
async function templatePicker(c, numberId) {
  const list = await api(`templates/${numberId}`);
  const topic = h('input', { value: c.topic || '', maxlength: 120, placeholder: 'مثال: لقاء المبيعات الشهري يوم الخميس' });
  const slot = (label, saved) => {
    const chosen = saved ? JSON.parse(saved) : null;
    const pick = select([['', caption('من غير')], ...list.map((t, i) => [String(i), `${t.name} (${t.lang})`])], chosen ? String(list.findIndex(t => t.name === chosen.name && t.lang === chosen.lang)) : '');
    const box = h('div');
    let params = [];
    const paint = () => {
      const t = list[pick.value];
      const n = t ? new Set(t.body.match(/\{\{\d+\}\}/g) || []).size : 0;
      params = Array.from({ length: n }, (_, i) => select(PARAMS, chosen?.params[i] || (i ? 'company' : 'first_name')));
      box.replaceChildren(...(t ? [h('p', { class: 'muted' }, t.body), ...(t.buttons?.length ? [h('p', { class: 'muted' }, caption('أزرار الرد: ') + t.buttons.join(' | '))] : []), ...params.map((p, i) => field(`المتغير ${i + 1}`, p))] : []));
    };
    pick.addEventListener('change', paint); paint();
    return { node: h('div', {}, field(label, pick), box), value: () => list[pick.value] ? { ...list[pick.value], params: params.map(p => p.value) } : null };
  };
  const first = slot(caption('قالب أول رسالة'), c.template), follow = slot(caption('قالب المتابعة'), c.followup_template);
  return { node: h('div', { 'data-tour': 'templates' }, h('h2', {}, caption('القوالب المعتمدة')), h('p', { class: 'muted' }, 'WhatsApp بيسمح ببدء المحادثة بقالب معتمد بس. قالب أول رسالة لازم يكون فيه طريقة الإيقاف.'),
    list.length ? [field('موضوع الحملة (بيملا متغير الموضوع)', topic), first.node, follow.node] : tag('مفيش قوالب معتمدة: اعمل قالب في WhatsApp Manager', 'warn')),
    save: () => api(`campaigns/${c.id}/templates`, 'PUT', { template: first.value(), followup_template: follow.value(), topic: topic.value }) };
}

pages.queue = async () => {
  const q = await api('queue');
  return [head(caption('الموافقات'), 'راجع كل رسالة وعدلها قبل ما تبعتها'),
    q.length ? h('div', { class: 'stack' }, q.map(m => card(null,
      h('div', { class: 'row' }, h('b', {}, m.name || m.phone), h('span', { class: 'muted' }, m.company), tag(m.campaign), tag(caption('من ') + m.number_label), m.body.length > 500 && tag(caption('رسالة طويلة'), 'warn')),
      approval(m, render))))
      : card(null, empty(caption('مفيش رسائل مستنية'), btn(caption('روح للحملات'), () => go('campaigns'), 'go')))];
};

// Creates the event in the connected Google Calendar, with a Meet link.
function bookMeeting(conversation, contact) {
  const when = input('', { type: 'datetime-local' }), length = select([['30', caption('30 دقيقة')], ['45', caption('45 دقيقة')], ['60', caption('ساعة')], ['90', caption('ساعة ونص')]]);
  const title = input(`اجتماع مع ${contact.name || contact.phone}`);
  const invite = select([['', caption('من غير دعوة')], ['1', `ابعت دعوة على ${contact.email}`]]);
  const close = drawer(caption('احجز اجتماع'), field(caption('العنوان'), title), field(caption('الميعاد'), when), field(caption('المدة'), length), contact.email ? field(caption('دعوة العميل'), invite) : h('p', { class: 'muted' }, 'العميل من غير إيميل، فالحدث هيتعمل عندك بس.'),
    btn(caption('احجز'), async () => { await api(`conversations/${conversation}/meeting`, 'POST', { start: when.value, minutes: length.value, title: title.value, invite: invite.value === '1' }); close(); toast(state.demo ? caption('محاكاة: الاجتماع اتسجل') : caption('الاجتماع اتحجز في التقويم')); await render(); }, 'go', 'check', 'book'));
}

// The iPhone export is a zip holding one .txt; this reads it in the browser, so media never leaves the device.
async function chatText(file) {
  if (!/\.zip$/i.test(file.name)) return file.text();
  const buf = await file.arrayBuffer(), view = new DataView(buf);
  let end = buf.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error(caption('الملف المضغوط مش مقروء'));
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), nameLen = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true), name = new TextDecoder().decode(new Uint8Array(buf, at + 46, nameLen));
    if (/\.txt$/i.test(name)) {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = new Blob([new Uint8Array(buf, start, size)]);
      return method === 0 ? data.text() : new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  throw new Error('مفيش ملف دردشة جوه الملف المضغوط');
}

async function importChat() {
  const numbers = await api('numbers');
  if (!numbers.length) return toast('أضف رقم واتساب الأول من الإعدادات');
  const line = select(numbers.map(n => [String(n.id), n.label]), String(numbers[0].id));
  const file = input('', { type: 'file', accept: '.txt,.zip' }), phone = input('', { dir: 'ltr', placeholder: '01xxxxxxxxx' }), name = input('', { placeholder: caption('اختياري') });
  const next = h('div');
  let close;
  file.addEventListener('change', async () => {
    try {
      const text = (await chatText(file.files[0])).slice(-300000); // the newest part, within the upload limit
      const { senders, count } = await api('conversations/import', 'POST', { text });
      const me = select(senders.map(x => [x, x]), senders[0]);
      next.replaceChildren(h('p', { class: 'muted' }, `${count} رسالة في الملف`), field('اسمك إنت في الدردشة', me), btn(caption('استورد'), async () => {
        const r = await api('conversations/import', 'POST', { text, me: me.value, number_id: line.value, phone: phone.value, name: name.value });
        close(); toast(r.optedOut ? 'اتستورد، والعميل كان طالب الإيقاف فاتقفل' : `اتستورد ${r.added} رسالة`); await go('inbox', { conv: r.enrollmentId, line: 0, filter: 'all' });
      }, 'go', 'check'));
    } catch (e) { next.replaceChildren(h('p', { class: 'muted' }, e.message)); }
  });
  close = drawer(caption('استيراد محادثة قديمة'), h('div', {},
    h('p', { class: 'muted' }, 'من واتساب افتح المحادثة، واختار "تصدير الدردشة" من غير ميديا، وارفع الملف هنا. مفيش حاجة بتتبعت، والاستيراد مش بيتحسب موافقة.'),
    field(caption('على أنهي رقم واتساب'), line), field(caption('رقم العميل'), phone), field(caption('اسم العميل'), name), field(caption('ملف الدردشة'), file), next));
}

// WhatsApp photo when the person shows it, otherwise the first letter.
const callerFace = c => c.photo ? h('img', { class: 'face', src: c.photo, alt: '' }) : h('span', { class: 'avatar', 'aria-hidden': 'true' }, [...(c.name || '').replace(/^@/, '').trim() || '#'][0]);

pages.inbox = async () => {
  const all = await api('conversations');
  const filters = { all: [caption('الكل'), () => true], replied: [caption('محتاجة رد'), c => c.status === 'replied' || c.status === 'drafted'], won: [caption('تحقق الهدف'), c => c.status === 'won'] };
  const lines = [...new Map(all.map(c => [c.number_id, c.number_label]))];
  const line = lines.some(([id]) => id === state.line) ? state.line : 0;
  const list = all.filter(filters[state.filter || 'all'][1]).filter(c => !line || c.number_id === line);
  const current = list.find(c => c.id === state.conv) || list[0];
  const title = head(caption('المحادثات'), 'كل عميل ومحادثته في مكان واحد', btn(caption('استورد محادثة قديمة'), importChat, 'sm'),
    h('div', { class: 'chips' }, Object.entries(filters).map(([k, [label]]) => h('button', { class: 'chip' + ((state.filter || 'all') === k ? ' on' : ''), onclick: () => go('inbox', { filter: k, mobileThread: false }) }, label)),
      lines.length > 1 && [[0, caption('كل الأرقام')], ...lines].map(([id, label]) => h('button', { class: 'chip' + (line === id ? ' on' : ''), onclick: () => go('inbox', { line: id, conv: 0, mobileThread: false }) }, label))));
  if (!current) return [title, card(null, empty('مفيش محادثات هنا. أول ما تبعت رسالة هتظهر.', btn(caption('طابور الموافقات'), () => go('queue'), 'go')))];
  const d = await api(`conversations/${current.id}`);
  const inbound = d.campaign.type === 'inbound' || ['linked','cloud'].includes(d.number.provider);
  const imported = d.campaign.type==='inbound' && !d.enrollment.last_in_at;
  const reply = area('', { placeholder: inbound ? caption('اكتب ردك هنا') : caption('الصق رد العميل هنا'), 'data-tour': 'reply' });
  const suggest = async () => { const r = await api(`conversations/${current.id}/draft`, 'POST', {}); toast(r.messageId ? caption('جاهزة للموافقة') : (r.skipped || [caption('محتاج رد منك')]).join('، ')); await render(); };
  const compose = async () => { await api(`conversations/${current.id}/compose`, 'POST', { text: reply.value }); toast(caption('جاهزة للموافقة')); await render(); };
  const outcome = (label, value) => btn(label, async () => { await api(`conversations/${current.id}/outcome`, 'POST', { outcome: value }); await render(); }, 'sm');
  const record = async () => {
    const r = await api(`conversations/${current.id}/reply`, 'POST', { text: reply.value });
    toast(r.optedOut ? caption('العميل طلب الإيقاف واتقفل') : r.handoff ? caption('محتاج رد منك إنت') : r.messageId ? caption('الوكيل جهز الإجابة للموافقة') : (r.skipped || []).join('، '));
    await render();
  };
  return [title, h('div', { class: 'inbox' + (state.mobileThread ? ' mobile-thread-open' : '') },
    h('div', { class: 'pane' }, list.map(c => h('button', { class: 'conv' + (c.id === current.id ? ' on' : ''), onclick: () => go('inbox', { conv: c.id, mobileThread: true }) },
      h('span', { class: 'person' }, callerFace(c), h('b', { dir: 'auto' }, c.name || c.phone)), h('span', {}, c.last_message || ''), h('span', { class: 'muted', title: c.number_phone }, `واتساب: ${c.number_label}`), tag(c.opted_out ? caption('طلب الإيقاف') : STATUS[c.status], c.status === 'won' ? 'ok' : c.opted_out ? 'warn' : '')))),
    h('div', { class: 'pane thread' },
      h('div',{class:'mobile-thread-top'},
        btn(tr('المحادثات','Back to inbox'),()=>go('inbox',{mobileThread:false}),'sm'),
        callerFace(d.contact),h('strong',{dir:'auto'},d.contact.name || d.contact.phone)),
      h('div', { class: 'msgs' }, d.messages.map(m => h('div', { class: 'bubble ' + m.direction }, m.body))),
      h('div', { class: 'composer' }, d.contact.opted_out ? tag('العميل طلب الإيقاف: المحادثة مقفولة', 'warn') : d.draft ? approval(d.draft, render) : imported && !d.contact.consent_source ? tag('للقراءة فقط: مفيش موافقة موثقة', 'warn') : [reply,
        h('div', { class: 'row' }, inbound ? btn(caption('جهز ردي للموافقة'), compose, 'go', 'check') : btn(caption('سجل الرد وجهز الإجابة'), record, 'go', 'spark', 'record'),
          btn(inbound ? caption('خلي الوكيل يقترح') : caption('أعد التجهيز'), suggest))])),
    h('aside', { class: 'pane details' }, h('div', { class: 'person' }, callerFace(d.contact), h('b', { dir: 'auto' }, d.contact.name || d.contact.phone)), h('div', { class: 'muted' }, d.contact.company),
      d.number.provider==='linked' ? h('p',{class:'muted'},'الردود بتوصل تلقائيًا. لازم تستنى رسالة من العميل قبل أي متابعة.') : d.campaign.type==='inbound' && h('p', { class: 'muted' }, imported ? 'محادثة مستوردة للقراءة والسياق: عشان تراسله سجل موافقته الأول من صفحة العملاء.' : 'هو اللي بدأ المحادثة: الرد متاح 24 ساعة من آخر رسالة منه، ومش هيدخل أي حملة من غير موافقة موثقة.'),
      h('dl', {}, [[caption('الرقم'), d.contact.phone], [caption('المسمى'), d.contact.title], [caption('الحملة'), d.campaign.name], [caption('من رقم'), d.number.label], [caption('مصدر الموافقة'), d.contact.consent_source], [caption('تاريخ الموافقة'), d.contact.consent_date], [caption('ملاحظات'), d.contact.notes]]
        .filter(x => x[1]).map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('div', { style: 'margin-top:14px' }, btn(caption('احجز اجتماع'), () => bookMeeting(current.id, d.contact), 'go sm', null, 'meeting')),
      h('div', { class: 'row', style: 'margin-top:14px' }, outcome(caption('تحقق الهدف'), 'won'), outcome(caption('مش مهتم'), 'lost'), outcome(caption('بلوك أو بلاغ'), 'blocked'))))];
};

const DAYS = [caption('الأحد'), caption('الاتنين'), caption('التلات'), caption('الأربع'), caption('الخميس'), caption('الجمعة'), caption('السبت')];
const OUTBOUND = { cities: '', titles: '', sources: '', consent_max_days: 180, days: [0, 1, 2, 3, 4], from_hour: 10, to_hour: 18, daily_limit: 10, max_first_chars: 450, no_links_first: true };
const rulesOf = c => ({ ...OUTBOUND, ...JSON.parse(c.conditions || '{}') });

// Form for the outbound conditions. read() returns what the server expects.
function conditionsForm(c) {
  const v = rulesOf(c), days = new Set(v.days);
  const text = (k, hint) => input(v[k], { placeholder: hint });
  const num = (k, min, max) => input(v[k], { type: 'number', min, max });
  const el = { cities: text('cities', caption('مثال: القاهرة، الجيزة')), titles: text('titles', caption('مثال: مدير، مؤسس')), sources: text('sources', caption('مثال: فورم، إعلان')),
    consent_max_days: num('consent_max_days', 1, 365), from_hour: num('from_hour', 10, 20), to_hour: num('to_hour', 11, 21), daily_limit: num('daily_limit', 1, 50),
    max_first_chars: num('max_first_chars', 100, 700), no_links_first: select([['yes', caption('ممنوع')], ['no', caption('مسموح')]], v.no_links_first ? 'yes' : 'no') };
  const followups = select([['0', caption('من غير متابعة')], ['1', caption('متابعة واحدة')], ['2', caption('متابعتين')]], String(c.max_followups));
  const dayChips = h('div', { class: 'chips' }, DAYS.map((d, i) => h('button', { type: 'button', class: 'chip' + (days.has(i) ? ' on' : ''), onclick: e => { days.has(i) ? days.delete(i) : days.add(i); e.currentTarget.classList.toggle('on'); } }, d)));
  const read = () => ({ ...Object.fromEntries(Object.entries(el).map(([k, x]) => [k, x.value])), no_links_first: el.no_links_first.value === 'yes', days: [...days] });
  const node = h('div', { 'data-tour': 'conditions' },
    h('h2', {}, caption('مين يدخل الحملة')),
    h('div', { class: 'grid' }, field(caption('المدن'), el.cities), field(caption('المسميات الوظيفية'), el.titles), field(caption('مصادر الموافقة'), el.sources), field(caption('أقصى عمر للموافقة بالأيام'), el.consent_max_days)),
    h('h2', {}, caption('امتى وإزاي نبعت')),
    field(caption('أيام الإرسال'), dayChips),
    h('div', { class: 'grid' }, field(caption('من الساعة'), el.from_hour), field(caption('إلى الساعة'), el.to_hour), field(caption('محادثات جديدة في اليوم'), el.daily_limit), field(caption('المتابعات'), followups),
      field(caption('طول أول رسالة بالحرف'), el.max_first_chars), field(caption('روابط في أول رسالة'), el.no_links_first)));
  return { node, read, followups };
}

pages.campaigns = async () => {
  const [list, numbers] = [await api('campaigns'), await api('numbers')];
  if (state.wizard) return wizard(list, numbers);
  return [head(caption('الحملات'), 'كل حملة لها هدف واستراتيجية وعملاء', btn(caption('حملة جديدة'), () => go('campaigns', { wizard: 1, campaign: null }), 'go', 'plus', 'new-campaign')),
    list.length ? h('div', { class: 'stack' }, list.map(c => card(null,
      h('div', { class: 'row' }, h('b', {}, c.name), tag(STATUS[c.status], c.status === 'active' ? 'ok' : ''), tag(c.type === 'outbound' ? 'Outbound' : caption('متابعة مهتمين')), h('span', { class: 'muted' }, c.goal)),
      c.pause_reason && h('div', {}, tag(caption('الحماية وقفتها: ') + c.pause_reason, 'warn')),
      h('div', { class: 'grid', style: 'margin:12px 0' }, [[caption('منضمين'), c.enrolled], [caption('اتواصلنا'), c.contacted], [caption('ردوا'), c.replied], [caption('حققوا الهدف'), c.won]].map(([k, v]) => h('div', { class: 'kpi' }, h('span', {}, k), h('b', {}, String(v))))),
      h('div', { class: 'row' },
        btn(caption('الإعداد والاستراتيجية'), () => go('campaigns', { wizard: 3, campaign: c.id })),
        btn(caption('جهز 5 مسودات'), () => draftBatch(c.id), 'go', 'spark'),
        c.status === 'active' && btn(caption('إيقاف'), async () => { await api(`campaigns/${c.id}/status`, 'POST', { status: 'paused' }); await render(); })))))
      : card(null, empty('لسه مفيش حملات. ابدأ بأول واحدة.', btn(caption('حملة جديدة'), () => go('campaigns', { wizard: 1 }), 'go')))];
};

async function draftBatch(id) {
  const { results } = await api(`campaigns/${id}/draft`, 'POST', { limit: 5 });
  const ready = results.filter(r => r.messageId).length;
  toast(ready ? `${ready} مسودات جاهزة للموافقة` : [...new Set(results.flatMap(r => r.skipped || []))].join('، ') || caption('مفيش عملاء مستحقين دلوقتي'));
  if (ready) await go('queue');
}

async function wizard(list, numbers) {
  const step = state.wizard, c = list.find(x => x.id === state.campaign);
  const frame = (...kids) => [head(c ? c.name : caption('حملة جديدة'), caption('أربع خطوات'), btn(caption('رجوع للحملات'), () => go('campaigns', { wizard: 0 }))),
    h('div', { class: 'steps' }, [caption('الأساسيات'), caption('العملاء'), caption('الاستراتيجية'), caption('المراجعة والإطلاق')].map((s, i) => h('div', { class: i + 1 <= step ? 'on' : '' }, `${i + 1}. ${s}`))), kids];
  if (step === 1) {
    if (!numbers.length) return frame(card(null, empty(caption('أضف رقم إرسال الأول'), btn(caption('الإعدادات'), () => go('settings', { wizard: 0 }), 'go'))));
    const name = input(), goal = select(['حجز اجتماع', 'تأهيل عميل', 'متابعة عرض سعر', 'دعوة لفعالية', 'إعادة تنشيط عميل'].map(g => [g, g])), aud = input();
    const picked = new Set([numbers[0].id]);
    const num = h('div', { class: 'chips' }, numbers.map(n => h('button', { type: 'button', class: 'chip' + (picked.has(n.id) ? ' on' : ''),
      onclick: e => { picked.has(n.id) ? picked.delete(n.id) : picked.add(n.id); e.currentTarget.classList.toggle('on'); } }, `${n.label} (${n.daily_cap} في اليوم${n.provider !== 'manual' ? caption('، مباشر') : ''})`)));
    const type = select([['outbound', 'Outbound: إحنا بنبدأ المحادثة، بشروط'], ['warm', 'متابعة عملاء حاليين أو مهتمين']]);
    return frame(card(caption('الأساسيات'), field(caption('اسم الحملة'), name), field(caption('نوع الحملة'), type),
      h('p', { class: 'muted' }, 'النوعين محتاجين موافقة موثقة من العميل. الـ Outbound عليه شروط إضافية تحددها في الخطوة الجاية.'), field(caption('الهدف'), goal), field(caption('العميل المستهدف'), aud), field('أرقام الإرسال (العملاء بيتوزعوا عليها، وكل عميل بيفضل على رقمه)', num),
      btn(caption('التالي'), async () => { const made = await api('campaigns', 'POST', { name: name.value, type: type.value, goal: goal.value, audience: aud.value, number_ids: [...picked] }); await go('campaigns', { wizard: 2, campaign: made.id }); }, 'go', null, 'wizard-next')));
  }
  if (step === 2) {
    const contacts = await api('contacts');
    const ok = contacts.filter(x => !x.opted_out && x.consent_source && x.consent_date);
    const seg = select([['', `كل المؤهلين (${ok.length})`], ...[...new Set(ok.map(x => x.segment).filter(Boolean))].map(s => [s, `${s} (${ok.filter(x => x.segment === s).length})`])]);
    const form = c.type === 'outbound' ? conditionsForm(c) : null;
    const count = h('p', { class: 'muted' }, '');
    const save = async () => { if (form) await api(`campaigns/${c.id}`, 'PUT', { conditions: form.read(), max_followups: form.followups.value }); };
    return frame(card(form ? caption('شروط الـ Outbound والعملاء') : caption('العملاء'), h('p', { class: 'muted' }, `المؤهلين ${ok.length} من ${contacts.length}. اللي من غير موافقة موثقة مش بيدخل أي حملة.`),
      form && form.node, field(caption('الشريحة'), seg), count,
      h('div', { class: 'row' },
        form && btn(caption('احسب المطابقين'), async () => { const r = await api(`campaigns/${c.id}/match`, 'POST', { segment: seg.value, conditions: form.read() }); count.textContent = `مطابق للشروط: ${r.eligible}، ومستبعد: ${r.excluded}`; }, '', 'users', 'match'),
        btn(caption('ضم العملاء والتالي'), async () => { await save(); const r = await api(`campaigns/${c.id}/enroll`, 'POST', { segment: seg.value }); toast(`اتضم ${r.added}${r.excluded ? '، واستبعدت الشروط ' + r.excluded : ''}${r.otherNumber ? caption('، ومرتبطين برقم تاني ') + r.otherNumber : ''}`); await go('campaigns', { wizard: 3 }); }, 'go', null, 'wizard-next'),
        btn(caption('ارفع عملاء'), () => go('contacts', { wizard: 0 })))));
  }
  if (step === 3) {
    const strategy = area(c.strategy, { rows: 12 }), ins = area(c.instructions), ask = input('', { placeholder: 'مثال: خليها أقصر وركز على تكلفة الفرصة' });
    const linked = numbers.find(n => ['cloud', 'composio'].includes(n.provider) && JSON.parse(c.number_ids || '[]').concat(c.number_id).includes(n.id));
    const templates = linked ? await templatePicker(c, linked.id) : null;
    const suggest = async () => { strategy.value = (await api(`campaigns/${c.id}/suggest`, 'POST', { request: ask.value })).suggestion; toast(caption('راجع الاقتراح وعدله')); };
    return frame(h('div', { class: 'two', style: 'margin:0' },
      card(caption('استراتيجية الحملة'), field(caption('الاستراتيجية'), strategy), field(caption('تعليمات خاصة بالحملة'), ins), templates && templates.node,
        btn(caption('حفظ والتالي'), async () => { await api(`campaigns/${c.id}`, 'PUT', { strategy: strategy.value, instructions: ins.value }); if (templates) await templates.save(); await go('campaigns', { wizard: 4 }); }, 'go', null, 'wizard-next')),
      card(caption('اطلب من الوكيل'), h('p', { class: 'muted' }, 'يقترح أو يعدل الاستراتيجية حسب كلامك، وإنت اللي بتعتمدها.'), field(caption('طلبك'), ask), btn(caption('اقترح'), suggest, '', 'spark', 'suggest'))));
  }
  const ids = JSON.parse(c.number_ids || '[]'), used = numbers.filter(x => (ids.length ? ids : [c.number_id]).includes(x.id));
  const r = rulesOf(c), outbound = c.type === 'outbound';
  const review = outbound ? [[caption('النوع'), 'Outbound'], [caption('الاستهداف'), [r.cities, r.titles, r.sources].filter(Boolean).join(' | ') || caption('كل المؤهلين')], [caption('عمر الموافقة'), `${r.consent_max_days} يوم كحد أقصى`],
    [caption('أيام الإرسال'), r.days.map(d => DAYS[d]).join('، ')], [caption('حد الحملة'), `${r.daily_limit} محادثة جديدة في اليوم`], [caption('أول رسالة'), `${r.max_first_chars} حرف كحد أقصى${r.no_links_first ? caption('، من غير روابط') : ''}`]] : [[caption('النوع'), caption('متابعة مهتمين')]];
  return frame(card(caption('المراجعة والإطلاق'),
    [[caption('الهدف'), c.goal], ...review, [caption('العملاء المنضمين'), c.enrolled], [caption('أرقام الإرسال'), used.map(n => `${n.label} (${n.daily_cap} في اليوم، ${n.provider !== 'manual' ? caption('إرسال مباشر') : caption('يدوي')})`).join('، ')], [caption('المتابعات'), `${c.max_followups} كحد أقصى، وبينهم 3 أيام`], [caption('ساعات التواصل'), outbound ? `من ${r.from_hour} إلى ${r.to_hour}` : caption('من 10 صباحًا إلى 9 مساءً')], [caption('الموافقة'), used.every(n => n.provider !== 'manual') ? 'كل رسالة بتوافق عليها، وبتتبعت فورًا' : 'كل رسالة بتوافق عليها؛ الأرقام اليدوية بتبعت منها بنفسك']]
      .map(([k, v]) => h('div', { class: 'list-row' }, h('span', { class: 'muted', style: 'min-width:130px' }, k), String(v))),
    h('div', { class: 'row', style: 'margin-top:14px' },
      btn(caption('فعل وجهز أول 5 مسودات'), async () => { await api(`campaigns/${c.id}/status`, 'POST', { status: 'active' }); state.wizard = 0; await draftBatch(c.id); if (state.page === 'campaigns') await render(); }, 'go', 'play', 'launch'),
      btn(caption('رجوع'), () => go('campaigns', { wizard: 3 })))));
}

pages.protection = async () => {
  const [numbers, campaigns, contacts] = [await api('numbers'), await api('campaigns'), await api('contacts')];
  const ok = contacts.filter(x => x.consent_source && x.consent_date && !x.opted_out).length;
  const paused = campaigns.filter(c => c.pause_reason);
  return [head(caption('الحماية'), 'القواعد دي مكتوبة في الكود، والوكيل ما يقدرش يتخطاها'),
    h('div', { class: 'grid', 'data-tour': 'health' }, numbers.map(n => card(n.label,
      h('div', { class: 'row' }, tag(n.paused ? caption('موقوف') : caption('شغال'), n.paused ? 'warn' : 'ok'), h('span', { class: 'muted', dir: 'ltr' }, n.phone), n.quality && tag(caption('جودة ') + n.quality, n.quality === 'GREEN' ? 'ok' : 'warn')),
      h('p', {}, `محادثات النهارده ${n.sent_today} من ${n.daily_cap}`), h('div', { class: 'meter' }, h('i', { style: `width:${Math.min(100, (n.sent_today / n.daily_cap) * 100)}%` })),
      h('div', { style: 'margin-top:12px' }, btn(n.paused ? caption('تشغيل الرقم') : caption('إيقاف طوارئ'), async () => { await api(`numbers/${n.id}/pause`, 'POST', { paused: !n.paused }); await render(); }, 'sm')))),
      card(caption('سجل الموافقات'), h('p', {}, `${ok} من ${contacts.length} مؤهلين للتواصل`), h('div', { class: 'meter' }, h('i', { style: `width:${contacts.length ? (ok / contacts.length) * 100 : 0}%` })))),
    h('div', { class: 'two' },
      card(caption('القواعد المفعلة'), [[caption('موافقة موثقة'), caption('مصدر وتاريخ لكل عميل')], [caption('طلب الإيقاف'), caption('يقفل العميل نهائيًا')], [caption('الحد اليومي'), '5 بدايات للواتساب العادي المربوط، وحتى 50 لباقي الأرقام'], [caption('المتابعات'), 'اتنين بالكتير، وبينهم 3 أيام'], [caption('ساعات التواصل'), caption('من 10 صباحًا إلى 9 مساءً')], [caption('المحتوى'), 'نشاط ممنوع أو طلب بيانات حساسة يترفض'], [caption('الأرقام'), 'العميل ما يتنقلش من رقم لرقم'], [caption('القوالب'), 'خارج نافذة 24 ساعة قالب معتمد بس'], [caption('جودة الرقم'), 'لو بقت حمرا أو Meta حظرت مؤقتًا، الرقم يقف'], [caption('الإيقاف التلقائي'), 'عند البلوك أو كثرة طلبات الإيقاف أو قلة الرد']]
        .map(([k, v]) => h('div', { class: 'list-row' }, tag(caption('مفعل'), 'ok'), h('b', {}, k), h('span', { class: 'muted' }, v)))),
      card(caption('تنبيهات'), paused.length ? paused.map(c => h('div', { class: 'list-row' }, tag(c.name, 'warn'), c.pause_reason)) : empty(caption('مفيش حملات موقوفة')),
        h('p', { class: 'muted' }, 'الأداة بتقلل خطر الحظر، ومفيش حد يقدر يضمن منعه نهائيًا. الحدود دي اختيارات محافظة مش أرقام معلنة من WhatsApp.')))];
};

