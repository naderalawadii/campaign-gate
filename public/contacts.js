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

// A single accessible modal. Restore focus and body scrolling on every exit path.
let closeActiveDrawer = null;
function drawer(title, ...kids) {
  closeActiveDrawer?.();
  const previousFocus = document.activeElement;
  let box;
  const close = () => {
    if (!box?.isConnected) return;
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove('modal-open');
    box.remove();
    if (closeActiveDrawer === close) closeActiveDrawer = null;
    if (previousFocus?.isConnected) previousFocus.focus({preventScroll:true});
  };
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const focusable = [...box.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')]
      .filter(el => el.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length-1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  box = h('div', {class:'drawer', onclick:e=>e.target===box && close()},
    h('section', {role:'dialog','aria-modal':'true','aria-label':title,tabindex:'-1'},
      h('div', {class:'drawer-head'},
        h('h1',{},title),
        h('button',{type:'button',class:'drawer-close','aria-label':tr('إغلاق','Close'),onclick:close},
          icon('x'),h('span',{},tr('إغلاق','Close')))),
      h('div',{class:'drawer-body'},kids)));
  document.body.append(box);
  document.body.classList.add('modal-open');
  document.addEventListener('keydown',onKey);
  closeActiveDrawer = close;
  requestAnimationFrame(()=>box.querySelector('.drawer-close')?.focus({preventScroll:true}));
  return close;
}

function leadForm(lead = {}) {
  const inputs = {};
  const text = (k, label, attrs) => field(label, (inputs[k] = input(lead[k], attrs)));
  const choose = (k, label, options) => field(label, (inputs[k] = select([['', caption('اختار')], ...options.map(o => [o, caption(o)])], lead[k] || '')));
  const type = select([['', caption('اختار')], ...Object.keys(SOURCES).map(o => [o, caption(o)])], lead.source_type || '');
  const channel = select([['', caption('اختار')]]);
  const fillChannels = () => { channel.replaceChildren(...['', ...(SOURCES[type.value] || [])].map(o => h('option', { value: o }, caption(o) || caption('اختار')))); channel.value = lead.source_channel || ''; };
  type.addEventListener('change', fillChannels); fillChannels();
  inputs.source_type = type; inputs.source_channel = channel;
  const form = h('div', {},
    h('h2', {}, caption('البيانات الأساسية')), h('div', { class: 'fields' }, text('name', caption('الاسم')), text('phone', caption('رقم واتساب'), { dir: 'ltr' }), text('title', caption('المسمى الوظيفي')), text('email', caption('الإيميل'), { dir: 'ltr' }), text('linkedin', caption('لينكدإن'), { dir: 'ltr' })),
    h('h2', {}, caption('الشركة')), h('div', { class: 'fields' }, text('company', caption('اسم الشركة')), choose('industry', caption('الصناعة'), INDUSTRIES), choose('company_size', caption('حجم الشركة'), SIZES), text('country', caption('الدولة')), text('city', caption('المدينة')), text('website', caption('الموقع'), { dir: 'ltr' })),
    h('h2', {}, caption('المصدر والفرصة')), h('div', { class: 'fields' }, field(caption('نوع المصدر'), type), field(caption('القناة'), channel), text('interest', caption('مهتم بإيه')), text('deal_value', caption('قيمة الفرصة المتوقعة'), { type: 'number', min: 0 }), choose('stage', caption('المرحلة'), STAGES), text('segment', caption('الشريحة')),
      h('div', { class: 'wide' }, field(caption('ملاحظات'), (inputs.notes = area(lead.notes))))),
    h('h2', {}, caption('دليل الموافقة')), h('p', { class: 'muted' }, 'من غير مصدر وتاريخ الليد بيتسجل بس مش بيتبعتله. داتا الأدوات زي Apollo مش موافقة.'),
    h('div', { class: 'fields' }, text('consent_source', caption('وافق منين')), text('consent_date', caption('تاريخ الموافقة'), { type: 'date' }), h('div', { class: 'wide' }, text('consent_text', caption('نص الموافقة')))));
  return { form, read: () => Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value.trim()])) };
}

function openLead(lead) {
  const { form, read } = leadForm(lead);
  const close = drawer(lead ? caption('تفاصيل الليد') : caption('ليد جديد'), form, btn(caption('حفظ الليد'), async () => {
    const r = await api('contacts', 'POST', read()); close(); toast(r.eligible ? caption('اتحفظ ومؤهل للتواصل') : caption('اتحفظ، لكن من غير موافقة')); await render();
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
      h('td', {}, x.source_type ? [tag(x.source_type), ' ', h('span', { class: 'muted' }, x.source_channel)] : h('span', { class: 'muted' }, caption('غير محدد'))), h('td', {}, x.stage),
      h('td', {}, kind(x) === 'ok' ? tag(x.consent_source, 'ok') : kind(x) === 'out' ? tag(caption('طلب الإيقاف'), 'warn') : tag(caption('من غير موافقة'))),
      h('td', {}, !x.opted_out && btn(caption('إيقاف'), async () => { await api(`contacts/${x.id}/opt-out`, 'POST', {}); await render(); }, 'sm')))));
  };
  search.addEventListener('input', fill); fill();

  const preview = h('div'), file = h('input', { type: 'file', accept: '.csv' });
  const load = async blob => {
    const csv = await blob.text(), lines = csv.trim().split('\n');
    const has = lines[0].toLowerCase().includes('phone');
    preview.replaceChildren(h('p', {}, has ? `الملف فيه ${lines.length - 1} صف` : 'الملف مش بنفس القالب: عمود phone مش موجود'),
      has ? btn(caption('استيراد الكل'), async () => { const r = await api('contacts/import', 'POST', { csv }); toast(`اتسجل ${r.imported}: مؤهل ${r.eligible}، من غير موافقة ${r.noConsent}${r.invalid.length ? '، صفوف غلط ' + r.invalid.join(', ') : ''}`); await render(); }, 'go') : '');
  };
  file.addEventListener('change', () => file.files[0] && load(file.files[0]));
  const drop = h('label', { class: 'drop', 'data-tour': 'drop' }, icon('upload'), h('div', {}, 'اسحب ملف CSV هنا أو اضغط للاختيار'), file);
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); load(e.dataTransfer.files[0]); });

  const chips = (current, key, options) => h('div', { class: 'chips' }, options.map(([v, l]) => h('button', { class: 'chip' + (current === v ? ' on' : ''), onclick: () => go('contacts', { [key]: v }) }, l)));
  return [head(caption('العملاء'), 'ارفعهم مرة واحدة أو ضيفهم واحد واحد',
    btn(caption('نسخ أعمدة القالب'), async () => { await navigator.clipboard.writeText(await templateText()); toast(caption('اتنسخت')); }),
    !state.demo && h('a', { class: 'btn', href: '/leads_template.csv', download: '' }, caption('نزل قالب CSV')),
    state.demo && btn(caption('ارفع ملف تجريبي'), async () => { await api('contacts/import', 'POST', { csv: 'demo' }); toast('اتسجل 3 عملاء تجريبيين، واحد منهم من غير موافقة'); await render(); }, '', 'upload', 'demo-import'),
    btn(caption('من HubSpot أو Sheets'), () => go('integrations')),
    btn(caption('ضيف ليد'), () => openLead(), 'go', 'plus', 'add-lead')),
    card(null, drop, preview),
    h('div', { class: 'row', style: 'margin:14px 0' }, h('div', { style: 'flex:1;min-width:220px' }, search),
      chips(f, 'kind', [['all', `الكل ${list.length}`], ['ok', caption('مؤهل')], ['none', caption('من غير موافقة')], ['out', caption('موقوف')]])),
    h('div', { class: 'row', style: 'margin-bottom:14px' }, chips(src, 'source', [['', caption('كل المصادر')], ...Object.keys(SOURCES).map(k => [k, `${k} ${list.filter(x => x.source_type === k).length}`])])),
    h('div', { class: 'card wrap' }, h('table', {}, h('thead', {}, h('tr', {}, [caption('الاسم'), caption('الشركة'), caption('الرقم'), caption('المصدر'), caption('المرحلة'), caption('الموافقة'), ''].map(x => h('th', {}, x)))), body), !list.length && empty(caption('لسه مفيش عملاء')))];
};
