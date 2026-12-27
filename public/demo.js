// In-browser stand-in for the server, used by the interactive demo. Nothing leaves the page.
// The people and companies are made up. The rules here are a simplified copy of the server's.
let db;
// A sample of the catalog. The live app loads the whole list, with logos, from Composio.
const DEMO_TOOLS = [['CRM', 'HubSpot,Salesforce,Pipedrive,Zoho,Close,Attio,Freshsales,Zoho Bigin'], ['Communication', 'WhatsApp,Gmail,Outlook,Slack,Microsoft Teams,Telegram,Discord,Zoom'],
  ['Marketing', 'Facebook,Instagram,LinkedIn,Metaads,Google Ads,Mailchimp,Brevo,ActiveCampaign,Klaviyo,YouTube'], ['Scheduling', 'Google Calendar,Calendly,Cal'], ['Productivity', 'Google Sheets,Google Drive,Google Docs,Notion,Airtable,Excel,Dropbox,OneDrive'],
  ['Sales Intelligence', 'Apollo,Hunter,Lemlist,Instantly,HeyReach'], ['Project Management', 'ClickUp,Asana,Trello,Monday,Jira,Linear'], ['Commerce and Payments', 'Shopify,WooCommerce,Stripe,PayPal,QuickBooks,Xero'],
  ['Support', 'Zendesk,Intercom,Freshdesk,Help Scout'], ['Forms and Automation', 'Typeform,Tally,Jotform,Google Forms,Make,n8n,Zapier'], ['Developer Tools', 'GitHub,Supabase,Neon,Vercel,PostHog'], ['Meetings', 'Fireflies,Gong,Fathom']];
const DEMO_PROVIDERS = [['anthropic', 'Claude'], ['openai', 'ChatGPT', 'https://api.openai.com/v1'], ['gemini', 'Gemini'], ['openrouter', 'OpenRouter'], ['groq', 'Groq'], ['mistral', 'Mistral'], ['xai', 'Grok'], ['cohere', 'Cohere'], ['perplexity', 'Perplexity'], ['together', 'Together AI'], ['fireworks', 'Fireworks'], ['cerebras', 'Cerebras'], ['nvidia', 'NVIDIA NIM'],
  ['deepseek', 'DeepSeek', '', 'cn'], ['qwen', 'Qwen', '', 'cn'], ['kimi', 'Kimi', '', 'cn'], ['zhipu', 'GLM', '', 'cn'], ['minimax', 'MiniMax', '', 'cn'], ['doubao', 'Doubao', '', 'cn'], ['wenxin', 'ERNIE', '', 'cn'], ['hunyuan', 'Hunyuan', '', 'cn'], ['stepfun', 'StepFun', '', 'cn'], ['siliconcloud', 'SiliconFlow', '', 'cn'], ['yi', 'Yi', '', 'cn'],
  ['ollama', 'Ollama'], ['custom', 'مزود متوافق مع OpenAI']].map(([id, label, base, region]) => ({ id, label, base, region }));
const DEMO_TEMPLATES = [
  { name: 'first_contact', lang: 'ar_EG', body: 'صباح الخير يا {{1}}، سجلت اهتمامك عندنا. إيه أكبر تحدي عند فريقك دلوقتي؟\nلو مش حابب رسايل ابعت "إيقاف".' },
  { name: 'follow_up', lang: 'ar_EG', body: 'يا {{1}}، تحب أبعتلك ملخص قصير عن البرنامج؟' }];
const clone = x => JSON.parse(JSON.stringify(x));
const ago = days => new Date(Date.now() - days * 864e5).toISOString();

function resetDemo() {
  const contact = (id, name, company, title, segment, consent_source = 'فورم الموقع') => ({ id, name, company, title, segment, phone: `20100000000${id}`, notes: '',
    consent_source, consent_date: consent_source ? '2026-12-01' : '', opted_out: false, city: 'القاهرة' });
  db = {
    settings: { company: 'شركة تجريبية لحلول التدريب', offer: 'برنامج تدريب لفرق المبيعات', audience: 'مديري المبيعات', market: 'مصر', language: 'العربية (مصري)', tone: 'مهني وودود', knowledge: '', instructions: '',
      booking_link: '', opt_out_line: 'لو مش حابب تستقبل رسايل مني ابعت "إيقاف".', provider: 'anthropic', model: '', llm_base_url: '', llm_key_saved: false, webhook_url: '', country_code: '20', timezone: 'Africa/Cairo' },
    numbers: [{ id: 1, label: 'رقم المبيعات', phone: '201000000000', daily_cap: 20, paused: false, provider: 'cloud', quality: 'GREEN' },
      { id: 2, label: 'رقم خدمة العملاء', phone: '201000000009', daily_cap: 15, paused: false, provider: 'cloud', quality: 'GREEN' }],
    contacts: [contact(1, 'أحمد سامي', 'شركة النور', 'مدير المبيعات', 'عملاء'), contact(2, 'منى علي', 'شركة الأفق', 'مديرة التطوير', 'فورم'), contact(3, 'كريم حسن', 'شركة المدار', 'مؤسس', 'فورم'), contact(4, 'سارة فؤاد', 'شركة البيان', 'مديرة تسويق', 'فورم', '')],
    campaigns: [{ id: 1, name: 'متابعة عملاء الفورم', goal: 'حجز اجتماع', number_id: 1, status: 'active', type: 'warm', number_ids: '[1,2]', template: JSON.stringify({ ...DEMO_TEMPLATES[0], params: ['first_name'] }), followup_template: JSON.stringify({ ...DEMO_TEMPLATES[1], params: ['first_name'] }), conditions: '{}', strategy: 'سؤال واحد عن التحدي، وبعدين عرض اجتماع قصير.', instructions: '', audience: '', max_followups: 2, pause_reason: '' }],
    enrollments: [{ id: 1, campaign_id: 1, contact_id: 1, status: 'won' }, { id: 2, campaign_id: 1, contact_id: 2, status: 'replied' }, { id: 3, campaign_id: 1, contact_id: 3, status: 'drafted' }],
    messages: [], events: [], next: 100
  };
  db.contacts[2].city = 'الإسكندرية';
  [['Inbound', 'فورم الموقع', 'كسبنا', 45000], ['إعلانات', 'Meta Ads', 'مؤهل', 30000], ['Organic', 'محتوى لينكدإن', 'جديد', 20000], ['Outbound', 'داتا Apollo أو Lusha وما شابه', 'جديد', 15000]]
    .forEach(([source_type, source_channel, stage, deal_value], i) => Object.assign(db.contacts[i], { source_type, source_channel, stage, deal_value }));
  db.team = [{ id: 1, name: 'سلمى عادل', email: 'salma@example.com', role: 'manager', active: true }, { id: 2, name: 'يوسف طارق', email: 'youssef@example.com', role: 'agent', active: true }];
  db.profile = { name: 'المالك', email: 'owner@example.com' };
  db.connected = ['gmail', 'googlecalendar', 'hubspot'];
  db.lessons = [{ id: 901, source: 'محادثاتك وتعديلاتك', kind: 'objection', text: 'لما العميل يسأل عن المدة، اسأله الأول عن حجم الفريق.', status: 'approved' }];
  Object.assign(db.settings, { meta_app_id: '', meta_config_id: '', hubspot_push: 'on', slack_channel: '' });
  db.myProfile = { headline: 'مؤسس ومسؤول المبيعات', location: 'القاهرة', about: 'بروفايل تجريبي. اكتب هنا خبرتك وشغلك.', skills: ['B2B Sales', 'CRM', 'Outbound'], languages: ['العربية', 'English'], experience: [{ title: 'مدير المبيعات', company: 'شركة تجريبية', from: '2021', to: 'الآن' }], education: [], certifications: [] };
  db.team[0].profile = { headline: 'مديرة حملات', location: 'الإسكندرية', skills: ['Copywriting', 'WhatsApp Campaigns'] };
  db.team[1].profile = { headline: 'SDR', location: 'الجيزة', skills: ['Cold Call'] };
  db.settings.profile = JSON.stringify({ 'الشركة': { 'اسم الشركة': 'شركة تجريبية لحلول التدريب', 'نموذج البيع': ['B2B'], 'الصناعة': 'تعليم', 'الدول اللي بنخدمها': ['مصر', 'السعودية'] },
    'المنتجات والخدمات': [{ 'الاسم': 'برنامج تدريب المبيعات', 'النوع': 'برنامج تدريب', 'طريقة التسعير': 'حسب المشروع' }],
    'العميل المستهدف': { 'صاحب القرار': ['مؤسس', 'مدير مبيعات'], 'أوجاع العميل': ['متابعة ضعيفة', 'ليدز مش مؤهلة'] } });
  Object.assign(db.settings, { composio_user: 'company', composio_key_saved: true, company_logo: '' });
  delete state.profile; state.seenHome = false;
  const msg = (enrollment_id, direction, body, status, days) => db.messages.push({ id: db.next++, enrollment_id, direction, body, status, sent_at: ago(days), created_at: ago(days) });
  msg(1, 'out', 'صباح الخير يا أستاذ أحمد، سجلت اهتمامك في فورم الموقع. إيه أكبر تحدي عند الفريق دلوقتي؟', 'sent', 3);
  msg(1, 'in', 'المتابعة بعد العرض. ينفع نتكلم الأسبوع ده؟', 'received', 2);
  msg(1, 'out', 'أكيد. يناسبك الأحد ولا التلات؟', 'sent', 2);
  msg(2, 'out', 'صباح الخير يا أستاذة منى، وصلني طلبك من فورم الموقع. تحبي أعرف إيه عن فريقك؟', 'sent', 1);
  msg(2, 'in', 'البرنامج مدته قد إيه؟', 'received', 0);
  msg(3, 'out', DEMO_TEMPLATES[0].body.replace('{{1}}', 'كريم'), 'draft', 0);
  db.messages.at(-1).kind = 'template';
  db.enrollments.forEach((e, i) => (e.number_id = (i % 2) + 1));
  db.events.push({ type: 'reply', created_at: ago(0) }, { type: 'goal_reached', created_at: ago(2) }, { type: 'import', created_at: ago(4) });
}

async function demoApi(path, method, body) {
  const [root, rawId, action] = path.split('/'), id = Number(rawId), post = method === 'POST', now = new Date().toISOString();
  const by = (list, x) => db[list].find(r => r.id === x);
  const msgs = e => db.messages.filter(m => m.enrollment_id === e && (m.status === 'sent' || m.status === 'received'));
  const pending = e => db.messages.find(m => m.enrollment_id === e && (m.status === 'draft' || m.status === 'approved'));
  const log = type => db.events.unshift({ type, created_at: now });
  const optOut = c => { c.opted_out = true; db.messages.forEach(m => { if (by('enrollments', m.enrollment_id).contact_id === c.id && ['draft', 'approved'].includes(m.status)) m.status = 'rejected'; }); log('opt_out'); };
  const draft = enrollment => {
    const c = by('contacts', enrollment.contact_id), camp = by('campaigns', enrollment.campaign_id), history = msgs(enrollment.id);
    if (c.opted_out) return { skipped: ['العميل طلب الإيقاف'] };
    if (camp.status !== 'active') return { skipped: ['الحملة مش مفعلة'] };
    if (pending(enrollment.id)) return { skipped: ['فيه مسودة مستنية'] };
    const answering = history.at(-1)?.direction === 'in';
    const text = answering ? 'سؤال مهم. عشان أديك إجابة دقيقة: الفريق كام شخص، وإيه أكتر مرحلة بتقف عندها الفرص؟'
      : `صباح الخير يا ${c.name.split(' ')[0]}، سجلت اهتمامك في ${c.consent_source}. إيه أكبر تحدي عند فريق ${c.company} دلوقتي؟${history.length ? '' : '\n\n' + db.settings.opt_out_line}`;
    // Same rule as the server: outside a customer service window only an approved template can go out.
    const template = !answering && JSON.parse((history.length ? camp.followup_template : camp.template) || 'null');
    if (!answering && by('numbers', enrollment.number_id).provider === 'cloud' && !template) return { skipped: ['اختار قالب معتمد للحملة'] };
    const m = { id: db.next++, enrollment_id: enrollment.id, direction: 'out', body: template ? template.body.replace('{{1}}', c.name.split(' ')[0]) : text, kind: template ? 'template' : 'text', status: 'draft', created_at: now };
    db.messages.push(m); enrollment.status = 'drafted';
    return { messageId: m.id };
  };
  const conversation = e => { const c = by('contacts', e.contact_id), n = by('numbers', e.number_id || by('campaigns', e.campaign_id).number_id); return { number_id: n.id, number_label: n.label, number_phone: n.phone, id: e.id, status: e.status, name: c.name, company: c.company, phone: c.phone, opted_out: c.opted_out, campaign: by('campaigns', e.campaign_id).name, last_message: msgs(e.id).at(-1)?.body }; };

  if (root === 'settings') { if (method === 'PUT') { const { llm_api_key, composio_api_key, wa_app_secret, ...rest } = body; Object.assign(db.settings, rest); if (llm_api_key) db.settings.llm_key_saved = true; if (wa_app_secret) db.settings.wa_secret_saved = true; } return clone(db.settings); }
  if (root === 'me' && rawId === 'profile') { db.myProfile = body; return {}; }
  if (root === 'me') { if (method === 'PUT') Object.assign(db.profile, body); return { name: db.profile.name, email: db.profile.email, role: 'owner', roleName: 'مالك', builtIn: true }; }
  if (root === 'connect') {
    const events = { reply: 'رد من عميل', goal_reached: 'تحقق الهدف', handoff_needed: 'عميل محتاج تدخل', new_lead: 'ليد جديد', opt_out: 'طلب إيقاف' };
    db.keys ||= []; db.rules ||= [{ id: 1, name: 'ابعت للـ CRM الداخلي', event: 'goal_reached', kind: 'http', target: 'https://crm.example.com/hook', last_status: '' }];
    if (rawId) {
      const list = rawId === 'keys' ? db.keys : db.rules, item = path.split('/')[2];
      if (path.endsWith('delete')) { list.splice(list.findIndex(x => x.id === Number(item)), 1); return {}; }
      if (rawId === 'keys') { db.keys.push({ id: db.next++, name: body.name || 'نظام خارجي' }); return { key: 'cg_demo_key_not_real' }; }
      if (!body.target) throw new Error('اكتب الرابط أو اسم الأمر');
      db.rules.push({ id: db.next++, ...body, last_status: '' }); return {};
    }
    return clone({ keys: db.keys, automations: db.rules, events, fields: ['name', 'phone', 'company', 'email', 'event'] });
  }
  if (root === 'lessons') {
    if (rawId === 'analyze' || rawId === 'import') {
      const sample = rawId === 'analyze' ? [['style', 'العملاء بيردوا أسرع على رسالة فيها سؤال واحد قصير.'], ['mistake', 'بلاش تعرض اجتماع قبل ما تعرف التحدي.']] : [['fact', 'درس تجريبي: السؤال عن السعر بيتكرر، جهز له رد معتمد.']];
      let added = 0;
      sample.forEach(([kind, text]) => { if (!db.lessons.some(l => l.text === text)) { db.lessons.unshift({ id: db.next++, source: rawId === 'analyze' ? 'محادثاتك وتعديلاتك' : 'استيراد تجريبي', kind, text, status: 'pending' }); added++; } });
      return { added };
    }
    if (rawId) { const l = by('lessons', id); if (body.status) l.status = body.status; if (body.text) l.text = body.text; return {}; }
    return clone({ lessons: db.lessons.filter(l => l.status !== 'rejected'), weeks: [{ week: '12-21', sent: 14, edited: 4 }, { week: '12-14', sent: 11, edited: 6 }, { week: '12-07', sent: 9, edited: 7 }] });
  }
  if (root === 'profiles') return clone([{ id: 0, name: db.profile.name, email: db.profile.email, roleName: 'مالك', profile: db.myProfile, stats: { sent: db.messages.filter(m => m.status === 'sent').length, replied: 2, won: 1 } },
    ...db.team.filter(m => m.active).map((m, i) => ({ ...m, roleName: ROLE_NAMES[m.role], profile: m.profile || {}, stats: { sent: 12 - i * 5, replied: 4 - i * 2, won: 1 - i } }))]);
  if (root === 'signup') return {};
  if (root === 'sync' && rawId === 'leads') {
    const rows = [['سلمى فؤاد', '201000000801', 'شركة المدار', 'مدير مبيعات', 'القاهرة', 'New'], ['مروان سامي', '201000000802', 'شركة الرواد', 'مدير تسويق', 'الجيزة', 'New'], ['ليلى حسن', '201000000803', 'شركة النخبة', 'صاحب شركة', 'القاهرة', 'Qualified']];
    const columns = ['Full name', 'Mobile', 'Company', 'Job title', 'City', 'Status'], table = rows.map(r => Object.fromEntries(columns.map((c, i) => [c, r[i]])));
    db.leadSources ||= [];
    if (action === 'sources') return clone({ configured: true, error: '', saved: db.leadSources, sources: [['hubspot', 'HubSpot'], ['googlesheets', 'Google Sheets'], ['salesforce', 'Salesforce'], ['zoho', 'Zoho CRM'], ['pipedrive', 'Pipedrive'], ['odoo', 'Odoo'], ['attio', 'Attio'], ['close', 'Close'], ['airtable', 'Airtable']]
      .map(([key, label]) => ({ id: key, label, connected: ['hubspot', 'googlesheets'].includes(key), objects: [], link: '' })) });
    if (action === 'sheets') return body.link ? { tabs: ['Leads', 'Archive'] } : { files: [{ id: 'demo-sheet', name: 'ليدز يناير (تجريبي)' }] };
    if (action === 'preview') return { total: 3, more: false, phones: 3, columns, sample: table, values: { Status: ['New', 'Qualified'] }, mapping: { phone: 'Mobile', name: 'Full name', company: 'Company', title: 'Job title', city: 'City' } };
    if (action === 'forget') { db.leadSources = db.leadSources.filter(x => x.id !== body.id); return {}; }
    if (body.consent && !(body.consent.confirmed && body.consent.source && body.consent.date && body.consent.text)) throw new Error('اكتب وافقوا منين وإمتى ونص الموافقة، وأكد');
    const wanted = action === 'refresh' ? table : table.filter(r => !body.filter?.column || r[body.filter.column] === body.filter.value);
    wanted.forEach(r => { if (!db.contacts.some(c => c.phone === r.Mobile)) db.contacts.push({ id: db.next++, name: r['Full name'], phone: r.Mobile, company: r.Company, title: r['Job title'], city: r.City, segment: body.segment || '', source_type: '', source_channel: 'HubSpot', stage: 'جديد', notes: '', opted_out: false, consent_source: body.consent?.source || '', consent_date: body.consent?.date || '', consent_text: body.consent?.text || '' }); });
    if (action === 'import' && body.source !== 'csv') db.leadSources = [{ id: body.source, source: body.source, title: body.title, segment: body.segment, filter: body.filter }];
    const ok = db.contacts.filter(c => wanted.some(r => r.Mobile === c.phone) && c.consent_source).length;
    return { imported: wanted.length, eligible: ok, noConsent: wanted.length - ok, optedOut: 0, invalid: [], more: false };
  }
  if (root === 'sync') {
    if (rawId === 'hubspot' && action === 'push') return { pushed: 2, failed: 0 };
    const i = db.next++;
    db.contacts.push({ id: i, name: rawId === 'sheets' ? 'ليد من الشيت' : 'ليد من HubSpot', company: 'شركة تجريبية', phone: `201000001${i}`, source_type: '', source_channel: rawId === 'sheets' ? 'Google Sheets' : 'HubSpot', consent_source: '', consent_date: '', opted_out: false, stage: 'جديد' });
    return { imported: 1, eligible: 0, noConsent: 1, invalid: [] };
  }
  if (root === 'team') {
    if (rawId) { Object.assign(by('team', id), body); return {}; }
    if (post) { if (!body.name || !body.email || String(body.password).length < 8) throw new Error('الاسم والإيميل وكلمة سر 8 حروف مطلوبين'); db.team.push({ id: db.next++, name: body.name, email: body.email, role: body.role, active: true }); return {}; }
    return clone(db.team);
  }
  if (root === 'integrations') {
    if (rawId === 'connect') return { url: '' };
    return { configured: true, connected: [...db.connected], toolkits: DEMO_TOOLS.flatMap(([category, names]) => names.split(',').map(n => ({ slug: n.toLowerCase().replace(/[^a-z0-9]/g, ''), name: n, logo: '', description: '', categories: [category] }))) };
  }
  if (root === 'knowledge') return { fields: { 'الشركة': { 'نبذة في سطرين': 'نص تجريبي: في التشغيل الحقيقي الموديل بيطلع البيانات من النص اللي تلصقه.', 'المقر': 'القاهرة' }, 'الأسلوب': { 'النبرة': ['ودود', 'مهني'], 'اللهجة': 'عامية مصرية' } } };
  if (root === 'templates') return clone(DEMO_TEMPLATES);
  if (root === 'providers') return clone(DEMO_PROVIDERS);
  if (root === 'llm' && rawId === 'models') return { models: [] };
  if (root === 'llm') return { reply: rawId === 'preview' ? 'سؤال في محله. قبل ما أقترح حاجة: الفريق كام شخص، وبتقيسوا المتابعة إزاي؟' : 'تمام (رد تجريبي)' };
  if (root === 'numbers' && action === 'label') { if (!body.label?.trim()) throw new Error('اكتب اسم الرقم'); by('numbers', id).label = body.label.trim(); return {}; }
  if (root === 'numbers') {
    if (post && action === 'pause') { by('numbers', id).paused = body.paused; return {}; }
    if (post && action === 'subscribe') return { ok: true };
    if (method === 'DELETE') {
      const n = by('numbers', id);
      if (db.enrollments.some(e => e.number_id === n.id) || db.campaigns.some(c => c.number_id === n.id)) throw new Error('الرقم عليه محادثات أو حملات، فمش هيتحذف. وقّفه بدل الحذف.');
      db.numbers.splice(db.numbers.indexOf(n), 1); return { ok: true };
    }
    if (post) { if (!body.phone) throw new Error('رقم غلط'); db.numbers.push({ id: db.next++, label: body.label || body.phone, phone: body.phone, daily_cap: Math.min(Number(body.daily_cap) || 20, 50), paused: false, provider: body.provider }); return {}; }
    return clone(db.numbers.map(n => ({ ...n, sent_today: db.messages.filter(m => m.status === 'sent' && m.sent_at.slice(0, 10) === now.slice(0, 10) && by('enrollments', m.enrollment_id).number_id === n.id).length })));
  }
  if (root === 'contacts') {
    if (action === 'opt-out') { optOut(by('contacts', id)); return {}; }
    if (post && !rawId) {
      const phone = String(body.phone || '').replace(/\D/g, '');
      if (phone.length < 10) throw new Error('رقم غلط');
      const old = db.contacts.find(c => c.phone === phone);
      old ? Object.assign(old, body, { phone }) : db.contacts.push({ id: db.next++, opted_out: false, ...body, phone });
      return { ok: true, eligible: Boolean(body.consent_source && body.consent_date) };
    }
    if (post) {
      const extra = [['هاني مراد', 'شركة الساحل', 'فورم'], ['دينا شوقي', 'شركة الوادي', 'فورم'], ['طارق نبيل', 'شركة القمة', '']].filter(([n]) => !db.contacts.some(c => c.name === n));
      extra.forEach(([name, company, src]) => { const i = db.next++; db.contacts.push({ id: i, source_type: 'إعلانات', source_channel: 'Meta Ads', stage: 'جديد', name, company, title: 'مدير', segment: 'جديد', phone: `201000000${i}`, consent_source: src && 'إعلان', consent_date: src && '2026-12-20', opted_out: false, notes: '' }); });
      log('import');
      return { imported: extra.length, eligible: extra.filter(x => x[2]).length, noConsent: extra.filter(x => !x[2]).length, invalid: [] };
    }
    return clone(db.contacts);
  }
  if (root === 'campaigns') {
    if (action === 'audience') {
      const fit = db.contacts.filter(x => !x.opted_out && x.consent_source), groups = {};
      fit.forEach(x => { if (x.segment) groups[x.segment] = (groups[x.segment] || 0) + 1; });
      return clone({ total: db.contacts.length, eligible: fit.length, optedOut: db.contacts.filter(x => x.opted_out).length, noConsent: db.contacts.filter(x => !x.opted_out && !x.consent_source).length, weakConsent: 0, segments: Object.entries(groups).map(([name, count]) => ({ name, count })),
        people: db.enrollments.filter(e => e.campaign_id === id).reverse().map(e => { const k = by('contacts', e.contact_id); return { id: e.id, name: k.name, phone: k.phone, company: k.company, status: e.status, started: msgs(e.id).length > 0 }; }) });
    }
    if (method === 'GET') return clone(db.campaigns.filter(c => c.status !== 'deleted').map(c => { const e = db.enrollments.filter(x => x.campaign_id === c.id), has = (x, d) => msgs(x.id).some(m => m.direction === d);
      return { ...c, enrolled: e.length, contacted: e.filter(x => has(x, 'out')).length, replied: e.filter(x => has(x, 'in')).length, won: e.filter(x => x.status === 'won').length }; }).reverse());
    if (!rawId) { if (!body.name?.trim()) throw new Error('اسم الحملة مطلوب'); const c = { id: db.next++, ...body, number_id: body.number_ids[0], number_ids: JSON.stringify(body.number_ids), template: '', followup_template: '', status: 'draft', strategy: '', instructions: '', conditions: '{}', max_followups: body.type === 'outbound' ? 1 : 2, pause_reason: '' }; db.campaigns.push(c); return clone(c); }
    const c = by('campaigns', id);
    if (method === 'DELETE') {
      const mine = db.enrollments.filter(e => e.campaign_id === id), kept = mine.filter(e => db.messages.some(m => m.enrollment_id === e.id && !['draft', 'approved', 'rejected'].includes(m.status))).map(e => e.id);
      db.messages = db.messages.filter(m => !mine.some(e => e.id === m.enrollment_id) || (kept.includes(m.enrollment_id) && !['draft', 'approved'].includes(m.status)));
      db.enrollments = db.enrollments.filter(e => e.campaign_id !== id || kept.includes(e.id));
      if (kept.length) c.status = 'deleted'; else db.campaigns = db.campaigns.filter(x => x !== c);
      return { ok: true, kept: kept.length };
    }
    if (method === 'PUT' && body.number_ids) { if (!body.name?.trim()) throw new Error('اسم الحملة مطلوب'); body = { ...body, number_id: body.number_ids[0], number_ids: JSON.stringify(body.number_ids) }; }
    if (method === 'PUT') Object.assign(c, body, body.conditions ? { conditions: JSON.stringify(body.conditions) } : {}, body.max_followups !== undefined ? { max_followups: Number(body.max_followups) } : {});
    const audience = () => {
      const people = db.contacts.filter(x => !x.opted_out && x.consent_source && (!body.segment || x.segment === body.segment));
      const v = c.type === 'outbound' ? { ...OUTBOUND, ...JSON.parse(c.conditions || '{}'), ...body.conditions } : null;
      const listed = (value, list) => !String(list || '').trim() || String(list).split(/[,،]/).some(i => i.trim() && String(value).includes(i.trim()));
      const fit = v ? people.filter(x => listed(x.city, v.cities) && listed(x.title, v.titles) && listed(x.consent_source, v.sources) && (Date.now() - Date.parse(x.consent_date)) / 864e5 <= v.consent_max_days) : people;
      return { fit, excluded: people.length - fit.length };
    };
    if (action === 'templates') { c.template = body.template ? JSON.stringify(body.template) : ''; c.followup_template = body.followup_template ? JSON.stringify(body.followup_template) : ''; return {}; }
    if (action === 'remove') { const free = db.enrollments.filter(e => e.campaign_id === id && (body.all || body.ids.includes(e.id)) && !msgs(e.id).length).map(e => e.id); db.messages = db.messages.filter(m => !free.includes(m.enrollment_id)); db.enrollments = db.enrollments.filter(e => !free.includes(e.id)); return { removed: free.length, kept: 0 }; }
    if (action === 'match') { const a = audience(); return { eligible: a.fit.length, excluded: a.excluded }; }
    if (action === 'status') c.status = body.status;
    if (action === 'suggest') return { suggestion: `الشريحة: ${c.audience || db.settings.audience}\nالهدف: ${c.goal}\n\n1. رسالة أولى: سؤال واحد عن التحدي.\n2. متابعة بعد 3 أيام: معلومة مفيدة قصيرة.\n3. متابعة أخيرة: سؤال بإجابة نعم أو لا.\n\nالتأهيل: حجم الفريق، صاحب القرار، التوقيت.\nالإيقاف: أي طلب إيقاف أو عدم رد بعد المتابعتين.${body.request ? '\n\nتعديل حسب طلبك: ' + body.request : ''}\n\n(اقتراح تجريبي ثابت، والاقتراح الحقيقي بيطلع من الموديل اللي تربطه)` };
    if (action === 'enroll') {
      const open = new Set(db.enrollments.filter(e => !['won', 'lost', 'blocked'].includes(e.status)).map(e => e.contact_id));
      const { fit, excluded } = audience();
      const add = fit.filter(x => !open.has(x.id));
      const pool = JSON.parse(c.number_ids);
      add.forEach((x, i) => db.enrollments.push({ id: db.next++, campaign_id: id, contact_id: x.id, status: 'pending', number_id: pool[i % pool.length] }));
      return { added: add.length, excluded };
    }
    if (action === 'draft') return { results: db.enrollments.filter(e => e.campaign_id === id && e.status === 'pending' && !(body.tried || []).includes(e.id)).slice(0, body.limit || 5).map(e => ({ enrollmentId: e.id, ...draft(e) })) };
    return clone(c);
  }
  if (root === 'queue') return db.messages.filter(m => m.status === 'draft' || m.status === 'approved').map(m => { const e = by('enrollments', m.enrollment_id), c = by('contacts', e.contact_id), k = by('campaigns', e.campaign_id);
    return { id: m.id, body: m.body, kind: m.kind, status: m.status, provider: by('numbers', e.number_id).provider, enrollment_id: e.id, name: c.name, company: c.company, phone: c.phone, campaign: k.name, number_label: by('numbers', e.number_id).label }; });
  if (root === 'messages') {
    const m = by('messages', id);
    if (action === 'approve') { if (!body.body?.trim()) throw new Error('الرسالة فاضية'); if (m.kind !== 'template' && !msgs(m.enrollment_id).length && !body.body.includes(db.settings.opt_out_line)) throw new Error('أول رسالة لازم يكون فيها سطر الإيقاف');
      const camp = by('campaigns', by('enrollments', m.enrollment_id).campaign_id);
      if (camp.type === 'outbound' && !msgs(m.enrollment_id).length) {
        const v = { ...OUTBOUND, ...JSON.parse(camp.conditions || '{}') };
        if (body.body.length > v.max_first_chars) throw new Error(`أول رسالة Outbound أطول من ${v.max_first_chars} حرف`);
        if (v.no_links_first && /https?:\/\/|www\./i.test(body.body)) throw new Error('ممنوع روابط في أول رسالة Outbound');
      }
      const n = by('numbers', by('enrollments', m.enrollment_id).number_id);
      if (n.paused) throw new Error('الرقم موقوف');
      if (n.provider === 'cloud') { Object.assign(m, { status: 'sent', sent_at: now, body: body.body }); by('enrollments', m.enrollment_id).status = 'sent'; return { sent: true, sendFrom: n.label + ' (محاكاة)' }; }
      Object.assign(m, { status: 'approved', body: body.body }); return { link: '', sendFrom: n.label }; }
    const e = by('enrollments', m.enrollment_id);
    if (action === 'sent') { Object.assign(m, { status: 'sent', sent_at: now }); e.status = 'sent'; } else { m.status = 'rejected'; e.status = msgs(e.id).length ? 'sent' : 'pending'; }
    return { ok: true };
  }
  if (root === 'conversations') {
    if (rawId === 'import') throw new Error('الاستيراد شغال في التشغيل الحقيقي بس');
    if (!rawId) return db.enrollments.filter(e => msgs(e.id).length).map(conversation);
    const e = by('enrollments', id), c = by('contacts', e.contact_id);
    if (action === 'meeting') { if (!body.start) throw new Error('اختار اليوم والساعة'); c.stage = 'اجتماع'; log('meeting_booked'); return { ok: true }; }
    if (action === 'outcome') { e.status = body.outcome; if (body.outcome === 'blocked') optOut(c); log(body.outcome === 'won' ? 'goal_reached' : body.outcome); return {}; }
    if (action === 'draft') return draft(e);
    if (action === 'reply') {
      if (!body.text?.trim()) throw new Error('الصق رد العميل');
      db.messages.push({ id: db.next++, enrollment_id: e.id, direction: 'in', body: body.text, status: 'received', sent_at: now, created_at: now });
      e.status = 'replied';
      if (/ايقاف|إيقاف|stop|متبعتش|متبعتليش/i.test(body.text)) { optOut(c); e.status = 'lost'; return { optedOut: true }; }
      log('reply'); return draft(e);
    }
    const k = by('campaigns', e.campaign_id);
    const n = by('numbers', e.number_id), d = pending(e.id);
    return clone({ enrollment: e, contact: c, campaign: k, number: n, messages: msgs(e.id), draft: d ? { ...d, provider: n.provider } : null });
  }
  if (root === 'stats') {
    const days = {};
    db.messages.filter(m => m.status === 'sent' || m.status === 'received').forEach(m => { const d = days[m.sent_at.slice(0, 10)] ||= { day: m.sent_at.slice(0, 10), sent: 0, replies: 0 }; m.direction === 'out' ? d.sent++ : d.replies++; });
    return { contacts: db.contacts.length, sent: db.messages.filter(m => m.status === 'sent').length, replies: db.messages.filter(m => m.status === 'received').length,
      won: db.enrollments.filter(e => e.status === 'won').length, waiting: db.messages.filter(m => m.status === 'draft' || m.status === 'approved').length,
      sources: Object.values(db.contacts.reduce((all, c) => { const k = c.source_type || 'غير محدد', r = all[k] ||= { source: k, contacts: 0, replied: 0, won: 0 }, e = db.enrollments.filter(x => x.contact_id === c.id);
        r.contacts++; if (e.some(x => msgs(x.id).some(m => m.direction === 'in'))) r.replied++; if (e.some(x => x.status === 'won')) r.won++; return all; }, {})),
      events: clone(db.events), daily: Object.values(days).sort((a, b) => b.day.localeCompare(a.day)) };
  }
  if (root === 'export') return { csv: 'name,status\n' + db.enrollments.map(e => `${by('contacts', e.contact_id).name},${e.status}`).join('\n') };
  throw new Error('مش متاح في العرض');
}
