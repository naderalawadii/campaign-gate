const SOURCES = {
  'Organic': ['محتوى لينكدإن', 'محتوى فيسبوك', 'إنستجرام', 'تيك توك', 'يوتيوب', 'بحث جوجل (SEO)', 'الموقع', 'جروبات ومجتمعات'],
  'إعلانات': ['Meta Ads', 'Google Ads', 'LinkedIn Ads', 'TikTok Ads', 'Snapchat Ads', 'إعلان Click to WhatsApp'],
  'Inbound': ['فورم الموقع', 'رسالة واتساب', 'مكالمة واردة', 'إيميل وارد', 'رسالة سوشيال', 'ويبينار', 'إيفنت', 'Lead Magnet', 'ترشيح'],
  'Outbound': ['Cold Call', 'Cold Email', 'LinkedIn Outreach', 'Social Selling', 'زيارة ميدانية', 'معرض أو مؤتمر', 'داتا Apollo أو Lusha وما شابه', 'شراكة'],
  'عميل': ['عميل حالي', 'عميل سابق']
};
const STAGES = ['جديد', 'مؤهل', 'اجتماع', 'عرض سعر', 'تفاوض', 'كسبنا', 'خسرنا'];
const INDUSTRIES = ['تعليم', 'برمجيات SaaS', 'عقارات', 'طبي', 'تجارة إلكترونية', 'تصنيع', 'مقاولات', 'خدمات مهنية', 'تسويق وإعلان', 'سياحة', 'مالي', 'لوجستيات', 'تجزئة', 'مطاعم'];
const SIZES = ['1-10', '11-50', '51-200', '201-500', 'أكتر من 500'];

function drawer(title, ...kids) {
  const close = () => box.remove();
  const box = h('div', { class: 'drawer', onclick: e => e.target === box && close() }, h('section', {}, h('div', { class: 'top' }, h('h1', {}, title), h('div', { class: 'actions' }, btn('إغلاق', close, 'sm', 'x'))), kids));
  document.querySelector('.drawer')?.remove();
  document.body.append(box);
  return close;
}

function leadForm(lead = {}) {
  const inputs = {};
  const text = (k, label, attrs) => field(label, (inputs[k] = input(lead[k], attrs)));
  const choose = (k, label, options) => field(label, (inputs[k] = select([['', 'اختار'], ...options.map(o => [o, o])], lead[k] || '')));
  const type = select([['', 'اختار'], ...Object.keys(SOURCES).map(o => [o, o])], lead.source_type || '');
  const channel = select([['', 'اختار']]);
  const fillChannels = () => { channel.replaceChildren(...['', ...(SOURCES[type.value] || [])].map(o => h('option', { value: o }, o || 'اختار'))); channel.value = lead.source_channel || ''; };
  type.addEventListener('change', fillChannels); fillChannels();
  inputs.source_type = type; inputs.source_channel = channel;
  const form = h('div', {},
    h('h2', {}, 'البيانات الأساسية'), h('div', { class: 'fields' }, text('name', 'الاسم'), text('phone', 'رقم واتساب', { dir: 'ltr' }), text('title', 'المسمى الوظيفي'), text('email', 'الإيميل', { dir: 'ltr' }), text('linkedin', 'لينكدإن', { dir: 'ltr' })),
    h('h2', {}, 'الشركة'), h('div', { class: 'fields' }, text('company', 'اسم الشركة'), choose('industry', 'الصناعة', INDUSTRIES), choose('company_size', 'حجم الشركة', SIZES), text('country', 'الدولة'), text('city', 'المدينة'), text('website', 'الموقع', { dir: 'ltr' })),
    h('h2', {}, 'المصدر والفرصة'), h('div', { class: 'fields' }, field('نوع المصدر', type), field('القناة', channel), text('interest', 'مهتم بإيه'), text('deal_value', 'قيمة الفرصة المتوقعة', { type: 'number', min: 0 }), choose('stage', 'المرحلة', STAGES), text('segment', 'الشريحة'),
      h('div', { class: 'wide' }, field('ملاحظات', (inputs.notes = area(lead.notes))))),
    h('h2', {}, 'دليل الموافقة'), h('p', { class: 'muted' }, 'من غير مصدر وتاريخ الليد بيتسجل بس مش بيتبعتله. داتا الأدوات زي Apollo مش موافقة.'),
    h('div', { class: 'fields' }, text('consent_source', 'وافق منين'), text('consent_date', 'تاريخ الموافقة', { type: 'date' }), h('div', { class: 'wide' }, text('consent_text', 'نص الموافقة'))));
  return { form, read: () => Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value.trim()])) };
}

function openLead(lead) {
  const { form, read } = leadForm(lead);
  const close = drawer(lead ? 'تفاصيل الليد' : 'ليد جديد', form, btn('حفظ الليد', async () => {
    const r = await api('contacts', 'POST', read()); close(); toast(r.eligible ? 'اتحفظ ومؤهل للتواصل' : 'اتحفظ، لكن من غير موافقة'); await render();
  }, 'go', 'check', 'save-lead'));
}

async function templateText() {
  if (state.demo) return 'phone,name,company,title,industry,company_size,country,city,email,linkedin,website,segment,source_type,source_channel,interest,deal_value,stage,notes,consent_source,consent_date,consent_text';
  return (await fetch('/leads_template.csv')).text();
}

pages.contacts = async () => {
  const list = await api('contacts');
  const kind = x => x.opted_out ? 'out' : x.consent_source && x.consent_date ? 'ok' : 'none';
  const f = state.kind || 'all', src = state.source || '', search = input(state.q || '', { placeholder: 'دور بالاسم أو الشركة أو الرقم' });
  const body = h('tbody');
  const fill = () => {
    state.q = search.value;
    const rows = list.filter(x => (f === 'all' || kind(x) === f) && (!src || x.source_type === src) && `${x.name} ${x.company} ${x.phone}`.includes(search.value));
    body.replaceChildren(...rows.map(x => h('tr', {}, h('td', {}, btn(x.name || x.phone, () => openLead(x), 'sm')), h('td', {}, x.company), h('td', { dir: 'ltr' }, x.phone),
      h('td', {}, x.source_type ? [tag(x.source_type), ' ', h('span', { class: 'muted' }, x.source_channel)] : h('span', { class: 'muted' }, 'غير محدد')), h('td', {}, x.stage),
      h('td', {}, kind(x) === 'ok' ? tag(x.consent_source, 'ok') : kind(x) === 'out' ? tag('طلب الإيقاف', 'warn') : tag('من غير موافقة')),
      h('td', {}, !x.opted_out && btn('إيقاف', async () => { await api(`contacts/${x.id}/opt-out`, 'POST', {}); await render(); }, 'sm')))));
  };
  search.addEventListener('input', fill); fill();

  const preview = h('div'), file = h('input', { type: 'file', accept: '.csv' });
  const load = async blob => {
    const csv = await blob.text(), lines = csv.trim().split('\n');
    const has = lines[0].toLowerCase().includes('phone');
    preview.replaceChildren(h('p', {}, has ? `الملف فيه ${lines.length - 1} صف` : 'الملف مش بنفس القالب: عمود phone مش موجود'),
      has ? btn('استيراد الكل', async () => { const r = await api('contacts/import', 'POST', { csv }); toast(`اتسجل ${r.imported}: مؤهل ${r.eligible}، من غير موافقة ${r.noConsent}${r.invalid.length ? '، صفوف غلط ' + r.invalid.join(', ') : ''}`); await render(); }, 'go') : '');
  };
  file.addEventListener('change', () => file.files[0] && load(file.files[0]));
  const drop = h('label', { class: 'drop', 'data-tour': 'drop' }, icon('upload'), h('div', {}, 'اسحب ملف CSV هنا أو اضغط للاختيار'), file);
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); load(e.dataTransfer.files[0]); });

  const chips = (current, key, options) => h('div', { class: 'chips' }, options.map(([v, l]) => h('button', { class: 'chip' + (current === v ? ' on' : ''), onclick: () => go('contacts', { [key]: v }) }, l)));
  return [head('العملاء', 'ارفعهم مرة واحدة أو ضيفهم واحد واحد',
    btn('نسخ أعمدة القالب', async () => { await navigator.clipboard.writeText(await templateText()); toast('اتنسخت'); }),
    !state.demo && h('a', { class: 'btn', href: '/leads_template.csv', download: '' }, 'نزل قالب CSV'),
    state.demo && btn('ارفع ملف تجريبي', async () => { await api('contacts/import', 'POST', { csv: 'demo' }); toast('اتسجل 3 عملاء تجريبيين، واحد منهم من غير موافقة'); await render(); }, '', 'upload', 'demo-import'),
    btn('من HubSpot أو Sheets', () => go('integrations')),
    btn('ضيف ليد', () => openLead(), 'go', 'plus', 'add-lead')),
    card(null, drop, preview),
    h('div', { class: 'row', style: 'margin:14px 0' }, h('div', { style: 'flex:1;min-width:220px' }, search),
      chips(f, 'kind', [['all', `الكل ${list.length}`], ['ok', 'مؤهل'], ['none', 'من غير موافقة'], ['out', 'موقوف']])),
    h('div', { class: 'row', style: 'margin-bottom:14px' }, chips(src, 'source', [['', 'كل المصادر'], ...Object.keys(SOURCES).map(k => [k, `${k} ${list.filter(x => x.source_type === k).length}`])])),
    h('div', { class: 'card wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['الاسم', 'الشركة', 'الرقم', 'المصدر', 'المرحلة', 'الموافقة', ''].map(x => h('th', {}, x)))), body), !list.length && empty('لسه مفيش عملاء'))];
};
