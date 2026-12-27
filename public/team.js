const ROLE_NAMES = { manager: 'مدير حملات', agent: 'موظف مبيعات', viewer: 'مشاهد' };
const ACCESS = [['مشاهدة اللوحة والمحادثات', 1, 1, 1, 1], ['الموافقة والإرسال والرد', 1, 1, 1, 0], ['إضافة ليد وإيقاف عميل', 1, 1, 1, 0],
  ['الحملات ورفع CSV والمعرفة', 1, 1, 0, 0], ['تنزيل النتائج وإيقاف رقم', 1, 1, 0, 0], ['الأرقام والمفاتيح والربط والفريق', 1, 0, 0, 0]];

pages.team = async () => {
  const user = await api('me');
  const name = input(user.name), email = input(user.email, { dir: 'ltr' }), current = input('', { type: 'password' }), next = input('', { type: 'password', autocomplete: 'new-password' });
  const owner = user.role === 'owner';
  const team = owner ? await api('team') : [];
  const invite = () => {
    const n = input(), e = input('', { type: 'email', dir: 'ltr' }), p = input('', { type: 'password', autocomplete: 'new-password' }), r = select(Object.entries(ROLE_NAMES), 'agent');
    const close = drawer('عضو جديد', field('الاسم', n), field('الإيميل', e), field('كلمة سر مبدئية (8 حروف على الأقل)', p), field('الصلاحية', r),
      h('p', { class: 'muted' }, 'سلمه كلمة السر بنفسك، وهو يغيرها من صفحة حسابه.'),
      btn('إضافة', async () => { await api('team', 'POST', { name: n.value, email: e.value, password: p.value, role: r.value }); close(); toast('اتضاف'); await render(); }, 'go', 'plus', 'save-member'));
  };
  return [head('حسابي والفريق', 'كل واحد بحسابه وصلاحيته', btn('خروج', async () => { if (state.demo) return toast('ده وضع العرض'); await api('logout', 'POST', {}); state.token = ''; stored.set(''); login(); }),
    owner && btn('ضيف عضو', invite, 'go', 'plus', 'add-member')),
    h('div', { class: 'two', style: 'margin:0' },
      h('div', { class: 'stack' },
        owner && card('الفريق', team.map(m => {
          const role = select(Object.entries(ROLE_NAMES), m.role); role.style.width = '150px';
          role.addEventListener('change', async () => { await api(`team/${m.id}`, 'PUT', { role: role.value }); toast('اتغيرت الصلاحية'); });
          return h('div', { class: 'list-row' }, h('span', { class: 'avatar' }, m.name.slice(0, 1)), h('div', { style: 'flex:1;min-width:0' }, h('b', {}, m.name), h('div', { class: 'muted', dir: 'ltr' }, m.email)), role,
            btn(m.active ? 'إيقاف' : 'تفعيل', async () => { await api(`team/${m.id}`, 'PUT', { active: !m.active }); await render(); }, 'sm'), !m.active && tag('موقوف', 'warn'));
        }), !team.length && empty('لسه مفيش أعضاء')),
        card('الصلاحيات', h('div', { class: 'wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['', 'مالك', 'مدير حملات', 'موظف مبيعات', 'مشاهد'].map(x => h('th', {}, x)))),
          h('tbody', {}, ACCESS.map(([label, ...v]) => h('tr', {}, h('td', {}, label), v.map(ok => h('td', {}, ok ? icon('check') : h('span', { class: 'muted' }, 'لا')))))))))),
      h('div', { class: 'stack' },
        card('بروفايلي', h('div', { class: 'row', style: 'margin-bottom:10px' }, h('span', { class: 'avatar' }, user.name.slice(0, 1)), tag(user.roleName, 'ok')), field('الاسم', name), user.builtIn && field('الإيميل', email),
          btn('حفظ', async () => { await api('me', 'PUT', { name: name.value, email: email.value }); toast('اتحفظ'); await render(); }, 'go')),
        !user.builtIn && card('تغيير كلمة السر', field('الحالية', current), field('الجديدة', next), btn('تغيير', async () => { await api('me/password', 'POST', { current: current.value, next: next.value }); toast('اتغيرت'); current.value = next.value = ''; }))))];
};
