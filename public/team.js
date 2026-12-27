const ROLE_NAMES = { admin:caption('مسؤول الفريق'), sales:caption('مدير المبيعات'), custom:caption('مخصص'), manager: caption('مدير حملات'), agent: caption('موظف مبيعات'), viewer: caption('مشاهد') };
const ACCESS = [[caption('مشاهدة اللوحة والمحادثات'), 1, 1, 1, 1], [caption('الموافقة والإرسال والرد'), 1, 1, 1, 0], [caption('إضافة ليد وإيقاف عميل'), 1, 1, 1, 0],
  [caption('الحملات ورفع CSV والمعرفة'), 1, 1, 0, 0], [caption('تنزيل النتائج وإيقاف رقم'), 1, 1, 0, 0], [caption('الأرقام والمفاتيح والربط والفريق'), 1, 0, 0, 0]];

pages.team = async () => {
  const user = await api('me');
  const name = input(user.name), email = input(user.email, { dir: 'ltr' }), current = input('', { type: 'password' }), next = input('', { type: 'password', autocomplete: 'new-password' });
  const owner = ['owner','admin'].includes(user.role);
  const team = owner ? await api('team') : [];
  const permissions = (m) => {
    const current=JSON.parse(m.permissions||'[]');
    const boxes=['leads','campaigns','replies','export'].map((key,i)=>{
      const el=input('',{type:'checkbox',checked:current.includes(key)});
      return {key,el,label:[caption('إضافة واستيراد العملاء'),caption('إدارة الحملات'),'المحادثات والموافقة والإرسال',caption('تصدير')][i]};
    });
    const close=drawer(caption('مخصص'), ...boxes.map(b=>field(b.label,b.el)),btn(caption('حفظ'),async()=>{
      await api('team/'+m.id,'PUT',{role:'custom',permissions:boxes.filter(b=>b.el.checked).map(b=>b.key)});
      close(); await render();
    }));
  };
  const invite = () => {
    const n = input(), e = input('', { type: 'email', dir: 'ltr' }), p = input('', { type: 'password', autocomplete: 'new-password' }), r = select(Object.entries(ROLE_NAMES), 'agent');
    const close = drawer(caption('عضو جديد'), field(caption('الاسم'), n), field(caption('الإيميل'), e), field(caption('كلمة سر مبدئية (8 حروف على الأقل)'), p), field(caption('الصلاحية'), r),
      h('p', { class: 'muted' }, 'سلمه كلمة السر بنفسك، وهو يغيرها من صفحة حسابه.'),
      btn(caption('إضافة'), async () => { await api('team', 'POST', { name: n.value, email: e.value, password: p.value, role: r.value }); close(); toast(caption('اتضاف')); await render(); }, 'go', 'plus', 'save-member'));
  };
  return [head(caption('حسابي والفريق'), caption('كل واحد بحسابه وصلاحيته'), btn(caption('خروج'), async () => { if (state.demo) return toast(caption('ده وضع العرض')); await api('logout', 'POST', {}); state.token = ''; stored.set(''); login(); }),
    owner && btn(caption('ضيف عضو'), invite, 'go', 'plus', 'add-member')),
    h('div', { class: 'two', style: 'margin:0' },
      h('div', { class: 'stack' },
        owner && card(caption('الفريق'), team.map(m => {
          const role = select(Object.entries(ROLE_NAMES), m.role); role.style.width = '150px';
          role.addEventListener('change', async () => { await api(`team/${m.id}`, 'PUT', { role: role.value }); toast(caption('اتغيرت الصلاحية')); await render(); });
          return h('div', { class: 'list-row' }, h('span', { class: 'avatar' }, m.name.slice(0, 1)), h('div', { style: 'flex:1;min-width:0' }, h('b', {}, m.name), h('div', { class: 'muted', dir: 'ltr' }, m.email)), role, m.role==='custom' && btn(caption('مخصص'),()=>permissions(m),'sm'),
            btn(m.active ? caption('إيقاف') : caption('تفعيل'), async () => { await api(`team/${m.id}`, 'PUT', { active: !m.active }); await render(); }, 'sm'), !m.active && tag(caption('موقوف'), 'warn'));
        }), !team.length && empty(caption('لسه مفيش أعضاء'))),
        card(caption('الصلاحيات'),
          h('p',{class:'muted'},tr('مسؤول الفريق له صلاحيات مدير الحملات وإدارة الأعضاء. مدير المبيعات يقدر يدير الحملات من غير تعديل المعرفة والإعدادات. المخصص يبدأ كمشاهد وتضيف له صلاحيات من زر مخصص.',
            'Team admins manage members and campaigns. Sales managers manage campaigns without editing knowledge or settings. Custom members start with viewer access. Choose Custom beside their name to add permissions.')), h('div', { class: 'wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['', caption('مالك'), caption('مدير حملات'), caption('موظف مبيعات'), caption('مشاهد')].map(x => h('th', {}, x)))),
          h('tbody', {}, ACCESS.map(([label, ...v]) => h('tr', {}, h('td', {}, label), v.map(ok => h('td', {}, ok ? icon('check') : h('span', { class: 'muted' }, caption('لا'))))))))))),
      h('div', { class: 'stack' },
        card(caption('بروفايلي'), h('div', { class: 'row', style: 'margin-bottom:10px' }, h('span', { class: 'avatar' }, user.name.slice(0, 1)), tag(user.roleName, 'ok')), field(caption('الاسم'), name), user.builtIn && field(caption('الإيميل'), email),
          btn(caption('حفظ'), async () => { await api('me', 'PUT', { name: name.value, email: email.value }); toast(caption('اتحفظ')); await render(); }, 'go')),
        !user.builtIn && card(caption('تغيير كلمة السر'), field(caption('الحالية'), current), field(caption('الجديدة'), next), btn(caption('تغيير'), async () => { await api('me/password', 'POST', { current: current.value, next: next.value }); toast(caption('اتغيرت')); current.value = next.value = ''; }))))];
};
