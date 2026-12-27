// The knowledge builder: tap to choose, add cards, or paste a text and let the model fill it in.
// [label, type, options]. type: text, area, one (single choice), many (multi choice).
const PLATFORMS = ['الموقع', 'لينكدإن', 'فيسبوك', 'إنستجرام', 'تيك توك', 'يوتيوب', 'X', 'سناب شات', 'خرائط جوجل'];
const KNOW = [
  ['الشركة', [['اسم الشركة', 'text'], ['نبذة في سطرين', 'area'], ['الصناعة', 'one', ['تعليم', 'برمجيات SaaS', 'عقارات', 'طبي', 'تجارة إلكترونية', 'تصنيع', 'خدمات مهنية', 'تسويق وإعلان', 'مالي', 'لوجستيات']],
    ['نموذج البيع', 'many', ['B2B', 'B2C', 'B2G']], ['سنة التأسيس', 'text'], ['حجم الفريق', 'one', ['1-10', '11-50', '51-200', '201-500', 'أكتر من 500']], ['المقر', 'text'], ['الدول اللي بنخدمها', 'many', ['مصر', 'السعودية', 'الإمارات', 'قطر', 'الكويت', 'الأردن', 'المغرب', 'عالميًا']]]],
  ['المنتجات والخدمات', [['الاسم', 'text'], ['النوع', 'one', ['خدمة', 'منتج', 'اشتراك', 'برنامج تدريب']], ['بيحل مشكلة إيه', 'area'], ['اللي بيشمله', 'area'], ['السعر', 'text'], ['طريقة التسعير', 'one', ['مرة واحدة', 'شهري', 'سنوي', 'لكل مستخدم', 'حسب المشروع', 'عرض سعر مخصص']], ['الخصومات المسموحة', 'text'], ['طرق الدفع', 'many', ['تحويل بنكي', 'بطاقة', 'محفظة', 'تقسيط', 'كاش']], ['مدة التنفيذ', 'text'], ['الضمان', 'text']], 'منتج أو خدمة'],
  ['العميل المستهدف', [['صناعات العميل', 'many', ['تعليم', 'برمجيات SaaS', 'عقارات', 'طبي', 'تجارة إلكترونية', 'تصنيع', 'مقاولات', 'خدمات مهنية', 'وكالات']], ['حجم شركة العميل', 'many', ['1-10', '11-50', '51-200', '201-500', 'أكتر من 500']], ['صاحب القرار', 'many', ['مؤسس', 'مدير عام', 'مدير مبيعات', 'مدير تسويق', 'مدير تشغيل', 'مدير مالي', 'HR']], ['المؤثرين في القرار', 'many', ['مدير الفريق', 'المشتريات', 'المالية', 'IT']],
    ['أوجاع العميل', 'many', ['مبيعات قليلة', 'ليدز مش مؤهلة', 'متابعة ضعيفة', 'تكلفة عالية', 'فريق محتاج تدريب', 'شغل يدوي كتير', 'مفيش أرقام واضحة']], ['محفزات الشراء', 'many', ['بيوظف سيلز', 'فتح فرع', 'تمويل جديد', 'إطلاق منتج', 'تغيير إدارة', 'موسم']], ['مين مش عميلنا', 'area']]],
  ['السوق والمنافسين', [['اسم المنافس', 'text'], ['رابطه', 'text'], ['قوته', 'area'], ['ضعفه', 'area'], ['سعره مقارنة بينا', 'one', ['أغلى', 'زينا', 'أرخص', 'مش عارفين']]], 'منافس'],
  ['الميزة التنافسية', [['ليه يختارنا', 'many', ['خبرة متخصصة', 'سرعة التنفيذ', 'سعر أقل', 'جودة أعلى', 'دعم مستمر', 'نتيجة مضمونة بشروط', 'تقنية خاصة', 'فريق محلي']], ['الميزة في جملة', 'text'], ['الدليل عليها', 'area'], ['الموسم والظروف في السوق', 'area']]],
  ['سابقة الأعمال', [['اسم العميل', 'text'], ['صناعته', 'text'], ['المشكلة', 'area'], ['اللي عملناه', 'area'], ['النتيجة بالأرقام', 'text'], ['المدة', 'text'], ['رابط دراسة الحالة', 'text'], ['مسموح نذكر اسمه', 'one', ['نعم', 'لا']]], 'عميل سابق'],
  ['السوشيال ميديا', PLATFORMS.map(p => [p, 'text'])],
  ['الأسلوب', [['النبرة', 'many', ['ودود', 'مهني', 'مباشر', 'استشاري', 'خفيف', 'رسمي']], ['اللهجة', 'one', ['عامية مصرية', 'خليجي', 'عربية فصحى', 'English']], ['طول الرسالة', 'one', ['قصير جدًا', 'قصير', 'متوسط']], ['كلمات نستخدمها', 'text'], ['كلمات ممنوعة', 'text'], ['الهدف المعتاد', 'one', ['حجز اجتماع', 'طلب عرض سعر', 'بيع مباشر', 'تسجيل في برنامج']], ['معلومات ممنوع يقولها', 'area']]],
  ['الأسئلة والاعتراضات', [['السؤال أو الاعتراض', 'text'], ['الرد المعتمد', 'area']], 'سؤال أو اعتراض', ['غالي', 'ابعتلي تفاصيل', 'مش وقته', 'عندنا مورد', 'محتاج أرجع لمديري', 'السعر كام']]
];

const filled = v => Array.isArray(v) ? v.length > 0 : Boolean(v);

// One input for one question, writing straight into the target object.
function question([label, type, options], target) {
  if (type === 'text' || type === 'area') {
    const el = type === 'area' ? area(target[label], { rows: 2 }) : input(target[label], PLATFORMS.includes(label) ? { dir: 'ltr', placeholder: caption('الرابط') } : {});
    el.addEventListener('input', () => (target[label] = el.value));
    return h('div', { class: type === 'area' ? 'wide' : '' }, field(caption(label), el));
  }
  const box = h('div', { class: 'choices' });
  const paint = () => {
    const chosen = type === 'many' ? [].concat(target[label] || []) : [target[label]].filter(Boolean);
    box.replaceChildren(...[...new Set([...options, ...chosen])].map(o => h('button', { type: 'button', class: 'chip' + (chosen.includes(o) ? ' on' : ''), onclick: () => {
      target[label] = type === 'many' ? (chosen.includes(o) ? chosen.filter(x => x !== o) : [...chosen, o]) : (chosen.includes(o) ? '' : o);
      paint();
    } }, options.includes(o)?caption(o):o)));
    const other = input('', { placeholder: caption('اختيار تاني، واضغط Enter'), style: 'width:200px;padding:3px 10px' });
    other.addEventListener('keydown', e => { if (e.key !== 'Enter' || !other.value.trim()) return; e.preventDefault(); target[label] = type === 'many' ? [...chosen, other.value.trim()] : other.value.trim(); paint(); });
    box.append(other);
  };
  paint();
  return h('div', { class: 'wide' }, h('label', { class: 'f' }, h('span', {}, caption(label))), box);
}

function completion(section, data) {
  const [name, qs, repeat] = section;
  if (repeat) { const items = data[name] || []; return items.length ? Math.round(items.reduce((n, it) => n + qs.filter(q => filled(it[q[0]])).length / qs.length, 0) / items.length * 100) : 0; }
  return Math.round(qs.filter(q => filled(data[name]?.[q[0]])).length / qs.length * 100);
}

pages.knowledge = async () => {
  const settings = await api('settings');
  if (!state.profile) { try { state.profile = JSON.parse(settings.profile || '{}'); } catch { state.profile = {}; } }
  const data = state.profile, tab = state.tab || 0, section = KNOW[tab], [name, qs, repeat, suggestions] = section;
  const total = Math.round(KNOW.reduce((n, x) => n + completion(x, data), 0) / KNOW.length);
  const save = async () => { await api('settings', 'PUT', { profile: JSON.stringify(data), company: data[caption('الشركة')]?.[caption('اسم الشركة')] || settings.company, offer: (data[caption('المنتجات والخدمات')] || []).map(x => x[caption('الاسم')]).filter(Boolean).join('، ') || settings.offer }); toast(caption('اتحفظ')); };

  let body;
  if (repeat) {
    const items = data[name] ||= [];
    const addItem = first => { items.push(first ? { [qs[0][0]]: first } : {}); render({ cached: true }); };
    body = [items.map((item, i) => h('div', { class: 'item' }, h('div', { class: 'row' }, h('b', {}, `${repeat} ${i + 1}`), btn(caption('حذف'), () => { items.splice(i, 1); return render({ cached: true }); }, 'sm')), h('div', { class: 'fields' }, qs.map(q => question(q, item))))),
      suggestions && h('div', { class: 'choices' }, suggestions.filter(x => !items.some(i => i[qs[0][0]] === x)).map(x => h('button', { class: 'chip', onclick: () => addItem(x) }, '+ ' + x))),
      btn(tr(`ضيف ${repeat}`,'Add '+caption(repeat)), () => addItem(), '', 'plus', 'add-item')];
  } else {
    data[name] ||= {};
    body = h('div', { class: 'fields' }, qs.map(q => question(q, data[name])));
  }

  const autofill = () => {
    const text = area('', { rows: 10, placeholder: 'الصق بروفايل الشركة، صفحة "من نحن"، عرض سعر، أو أي وصف' });
    const file = h('input', { type: 'file', accept: '.txt,.md,.csv' });
    file.addEventListener('change', async () => { text.value = await file.files[0].text(); });
    const close = drawer(caption('املا من نص'), h('p', { class: 'muted' }, 'الوكيل يملا الخانات الفاضية بس، وإنت تراجع قبل الحفظ.'), field(caption('النص'), text), field(caption('أو ملف نصي'), file), btn(caption('املا الخانات'), async () => {
      const template = Object.fromEntries(KNOW.map(([n, q, r]) => [n, r ? [Object.fromEntries(q.map(x => [x[0], '']))] : Object.fromEntries(q.map(x => [x[0], x[1] === 'many' ? [] : '']))]));
      const { fields } = await api('knowledge/extract', 'POST', { text: text.value, template });
      for (const [n, q, r] of KNOW) {
        const got = fields?.[n];
        if (r) { if (Array.isArray(got) && !data[n]?.length) data[n] = got.filter(x => Object.values(x).some(filled)); }
        else if (got) { data[n] ||= {}; for (const [k] of q) if (!filled(data[n][k]) && filled(got[k])) data[n][k] = got[k]; }
      }
      close(); toast(caption('راجع الخانات وبعدين احفظ')); await render({ cached: true });
    }, 'go', 'spark'));
  };

  const ask = input('', { placeholder: caption('اكتب رسالة كأنك العميل') }), out = h('div', { class: 'msgs', style: 'padding:0' });
  return [head(caption('المعرفة والوكيل'), `الوكيل عارف ${total}% من اللي محتاجه`, btn(caption('املا من نص'), autofill, '', 'spark', 'autofill'), btn(caption('حفظ'), async () => { await save(); await render({ cached: true }); }, 'go', 'check', 'save-knowledge')),
    h('div', { class: 'meter', style: 'margin-bottom:14px' }, h('i', { style: `width:${total}%` })),
    h('div', { class: 'tabs' }, KNOW.map((x, i) => h('button', { class: 'chip' + (i === tab ? ' on' : ''), onclick: () => go('knowledge', { tab: i }) }, caption(x[0]), h('span', { class: 'pct' }, completion(x, data) + '%')))),
    card(caption(name), body, h('div', { class: 'row', style: 'margin-top:14px;justify-content:space-between' }, tab > 0 ? btn(caption('السابق'), () => go('knowledge', { tab: tab - 1 })) : h('span'),
      tab < KNOW.length - 1 && btn(caption('حفظ والتالي'), async () => { await save(); await go('knowledge', { tab: tab + 1 }); window.scrollTo(0, 0); }, 'go'))),
    h('div', { style: 'margin-top:14px' }, card(caption('جرب الوكيل'), h('p', { class: 'muted' }, caption('تجربة بس: مفيش حاجة بتتحفظ أو تتبعت.')), out, field(caption('رسالة العميل'), ask),
      btn(caption('شوف رده'), async () => { const q = ask.value.trim(); if (!q) return toast(caption('اكتب رسالة')); const r = await api('llm/preview', 'POST', { message: q }); out.append(h('div', { class: 'bubble in' }, q), h('div', { class: 'bubble out' }, r.reply)); ask.value = ''; }, '', 'spark', 'preview')))];
};
