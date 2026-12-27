// What the agent learned, what waits for approval, and whether its drafts are getting better.
const KIND = { style: 'أسلوب', fact: 'معلومة', objection: 'اعتراض', mistake: 'غلطة ما تتكررش' };

pages.learning = async () => {
  const { lessons, weeks } = await api('lessons');
  const pending = lessons.filter(l => l.status === 'pending'), approved = lessons.filter(l => l.status === 'approved');
  const done = r => { toast(r.added ? `${r.added} دروس مستنية اعتمادك` : 'مفيش دروس جديدة'); return render(); };
  const set = async (l, status, text) => { await api(`lessons/${l.id}`, 'PUT', { status, text }); await render(); };
  const item = l => {
    const text = area(l.text, { rows: 2 });
    return h('div', { class: 'item' }, h('div', { class: 'row', style: 'margin-bottom:8px' }, tag(KIND[l.kind], l.kind === 'mistake' ? 'warn' : 'ok'), h('span', { class: 'muted' }, l.source)),
      l.status === 'pending' ? text : h('p', {}, l.text),
      h('div', { class: 'row', style: 'margin-top:8px' }, l.status === 'pending' && btn('اعتمد', () => set(l, 'approved', text.value), 'go sm', 'check', 'approve-lesson'), btn(l.status === 'pending' ? 'ارفض' : 'امسح', () => set(l, 'rejected'), 'sm')));
  };
  const chat = h('input', { type: 'file', accept: '.txt' }), ours = input('', { placeholder: 'اسمك زي ما بيظهر في الشات' }), sheet = input('', { dir: 'ltr', placeholder: 'رابط الشيت' });
  const learnFrom = body => async () => done(await api('lessons/import', 'POST', body()));
  return [head('التعلم', 'الوكيل بيتطور من شغلك، وإنت اللي بتعتمد كل درس', btn('اتعلم من شغلي', async () => done(await api('lessons/analyze', 'POST', {})), 'go', 'spark', 'learn')),
    h('div', { class: 'grid' }, [['دروس معتمدة بيطبقها', approved.length], ['مستنية اعتمادك', pending.length], ['مسودات آخر أسبوع من غير تعديل', weeks[0]?.sent ? Math.round((1 - weeks[0].edited / weeks[0].sent) * 100) + '%' : 'لسه']].map(([k, v]) => h('div', { class: 'card kpi' }, h('span', {}, k), h('b', {}, String(v))))),
    h('div', { class: 'two' },
      h('div', { class: 'stack' },
        card('مستنية اعتمادك', pending.length ? pending.map(item) : empty('مفيش دروس مستنية')),
        card('اللي اتعلمه', approved.length ? approved.map(item) : empty('لسه ما اعتمدتش دروس'))),
      h('div', { class: 'stack' },
        card('بيتطور ولا لأ', weeks.length ? weeks.slice().reverse().map(w => { const ok = Math.round((1 - w.edited / w.sent) * 100); return h('div', { style: 'margin-bottom:8px' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', {}, 'أسبوع ' + w.week), h('b', {}, ok + '%')), h('div', { class: 'meter' }, h('i', { style: `width:${ok}%` }))); }) : empty('هيظهر بعد أول رسائل'), h('p', { class: 'muted' }, 'النسبة: رسائل وافقت عليها من غير ما تعدلها.')),
        card('شاتات WhatsApp القديمة', h('p', { class: 'muted' }, 'من الشات على تليفونك: المزيد ثم تصدير الدردشة من غير وسائط. الأرقام والإيميلات بتتشال قبل التحليل، والشات نفسه ما بيتخزنش.'),
          state.demo ? btn('استورد شات تجريبي', learnFrom(() => ({ source: 'whatsapp', text: 'demo' })), 'go sm') : [field('ملف الشات', chat), field('اسمك في الشات', ours), btn('اتعلم من الشات', async () => { if (!chat.files[0]) return toast('اختار الملف'); done(await api('lessons/import', 'POST', { source: 'whatsapp', text: await chat.files[0].text(), ourName: ours.value })); }, 'go sm')]),
        card('من أدواتك المربوطة', h('div', { class: 'row', style: 'margin-bottom:10px' }, btn('من Gmail (المرسل)', learnFrom(() => ({ source: 'gmail' })), 'sm'), btn('من HubSpot', learnFrom(() => ({ source: 'hubspot' })), 'sm')),
          field('من Google Sheets', sheet), btn('اتعلم من الشيت', learnFrom(() => ({ source: 'sheets', spreadsheet: sheet.value })), 'sm'))))];
};
