// A full profile for every member: photo, cover, headline, experience, education, skills and activity.
const face = (p, size = 40) => p.profile?.photo
  ? h('img', { src: p.profile.photo, alt: p.name, class: 'face', style: `width:${size}px;height:${size}px` })
  : h('span', { class: 'avatar', style: `width:${size}px;height:${size}px;font-size:${Math.round(size / 2.6)}px` }, p.name.slice(0, 1));

// Crops and shrinks a picture in the browser before it is saved.
function picture(width, height, done) {
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
  file.addEventListener('change', () => {
    const img = new Image(), reader = new FileReader();
    img.onload = () => {
      const c = h('canvas', { width, height }), k = Math.max(width / img.width, height / img.height);
      c.getContext('2d').drawImage(img, (width - img.width * k) / 2, (height - img.height * k) / 2, img.width * k, img.height * k);
      done(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => toast(caption('الملف مش صورة'));
    reader.onload = () => (img.src = reader.result); reader.readAsDataURL(file.files[0]);
  });
  return file;
}

const SECTIONS = [['experience', caption('الخبرة'), [['title', caption('المسمى')], ['company', caption('الشركة')], ['from', caption('من')], ['to', caption('إلى')], ['about', caption('اللي عملته')]]],
  ['education', caption('التعليم'), [['school', caption('الجهة')], ['degree', caption('التخصص')], ['from', caption('من')], ['to', caption('إلى')]]],
  ['certifications', caption('الشهادات'), [['name', caption('الشهادة')], ['issuer', caption('من')], ['year', caption('سنة')]]]];

function editProfile(member) {
  const data = JSON.parse(JSON.stringify(member.profile || {}));
  const name = input(member.name);
  const simple = [['headline', caption('العنوان المهني')], ['location', caption('المكان')], ['phone', caption('الموبايل')], ['linkedin', caption('لينكدإن')], ['website', caption('الموقع')]].map(([k, label]) => [k, label, input(data[k])]);
  const about = area(data.about, { rows: 5 }), skills = input((data.skills || []).join('، ')), langs = input((data.languages || []).join('، '));
  const lists = h('div');
  const paint = () => lists.replaceChildren(...SECTIONS.map(([key, title, fields]) => {
    const items = data[key] ||= [];
    return h('div', {}, h('h2', {}, title), items.map((item, i) => h('div', { class: 'item' }, h('div', { class: 'fields' }, fields.map(([k, label]) => {
      const el = input(item[k]); el.addEventListener('input', () => (item[k] = el.value)); return field(label, el);
    })), btn(caption('حذف'), () => { items.splice(i, 1); paint(); }, 'sm'))), btn(`ضيف ${title}`, () => { items.push({}); paint(); }, 'sm', 'plus'));
  }));
  paint();
  const preview = h('div', { class: 'row' });
  const show = () => preview.replaceChildren(face({ name: member.name, profile: data }, 72), data.cover ? h('img', { src: data.cover, alt: '', style: 'height:72px;border-radius:8px' }) : h('span', { class: 'muted' }, caption('من غير غلاف')));
  show();
  const split = v => v.split(/[,،]/).map(x => x.trim()).filter(Boolean);
  const close = drawer(caption('تعديل البروفايل'), preview, h('div', { class: 'fields' }, field(caption('الصورة'), picture(256, 256, v => { data.photo = v; show(); })), field(caption('صورة الغلاف'), picture(960, 240, v => { data.cover = v; show(); }))),
    field(caption('الاسم'), name), h('div', { class: 'fields' }, simple.map(([, label, el]) => field(label, el))), field(caption('نبذة'), about), field('المهارات (بينهم فاصلة)', skills), field(caption('اللغات'), langs), lists,
    btn(caption('حفظ البروفايل'), async () => {
      for (const [k, , el] of simple) data[k] = el.value;
      Object.assign(data, { about: about.value, skills: split(skills.value), languages: split(langs.value) });
      await api('me', 'PUT', { name: name.value, email: member.email });
      await api('me/profile', 'PUT', data); close(); toast(caption('اتحفظ')); await render();
    }, 'go', 'check', 'save-profile'));
}

function profileView(p, mine) {
  const d = p.profile || {};
  const link = v => /^https?:\/\//.test(v) ? h('a', { href: v, target: '_blank', rel: 'noopener', dir: 'ltr' }, v) : h('span', { dir: 'ltr' }, v);
  const block = (title, items, line) => items?.length ? card(title, items.map(x => h('div', { class: 'list-row', style: 'align-items:flex-start' }, h('div', {}, line(x))))) : null;
  const span = x => [x.from, x.to].filter(Boolean).join(caption(' إلى '));
  return h('div', { class: 'stack' },
    h('section', { class: 'card profile' },
      d.cover ? h('img', { class: 'cover', src: d.cover, alt: '' }) : h('div', { class: 'cover rings' }),
      h('div', { class: 'who-row' }, face(p, 104), h('div', { style: 'flex:1;min-width:200px' }, h('h1', {}, p.name), h('div', {}, d.headline || ''), h('div', { class: 'muted' }, [d.location, p.roleName].filter(Boolean).join(' · '))),
        mine && btn(caption('تعديل البروفايل'), () => editProfile(p), 'go', null, 'edit-profile')),
      h('div', { class: 'row muted' }, p.email && h('span', { dir: 'ltr' }, p.email), d.phone && h('span', { dir: 'ltr' }, d.phone), d.linkedin && link(d.linkedin), d.website && link(d.website))),
    h('div', { class: 'grid' }, [[caption('رسائل وافق عليها'), p.stats.sent], [caption('عملاء ردوا'), p.stats.replied], [caption('حققوا الهدف'), p.stats.won]].map(([k, v]) => h('div', { class: 'card kpi' }, h('span', {}, k), h('b', {}, String(v))))),
    d.about ? card(caption('نبذة'), h('p', { style: 'white-space:pre-wrap' }, d.about)) : mine && card(caption('نبذة'), empty(caption('اكتب نبذة عنك وخبرتك'), btn(caption('ابدأ'), () => editProfile(p), 'sm'))),
    block(caption('الخبرة'), d.experience, x => [h('b', {}, x.title), h('div', {}, x.company), h('div', { class: 'muted' }, span(x)), x.about && h('div', {}, x.about)]),
    block(caption('التعليم'), d.education, x => [h('b', {}, x.school), h('div', {}, x.degree), h('div', { class: 'muted' }, span(x))]),
    block(caption('الشهادات'), d.certifications, x => [h('b', {}, x.name), h('div', { class: 'muted' }, [x.issuer, x.year].filter(Boolean).join(' · '))]),
    d.skills?.length ? card(caption('المهارات'), h('div', { class: 'chips' }, d.skills.map(x => tag(x, 'ok')))) : null,
    d.languages?.length ? card(caption('اللغات'), h('div', { class: 'chips' }, d.languages.map(x => tag(x)))) : null);
}

pages.profile = async () => {
  const [people, user] = [await api('profiles'), await api('me')];
  const myId = user.id || 0, p = people.find(x => x.id === (state.member ?? myId)) || people[0];
  return [head(p.id === myId ? caption('بروفايلي') : caption('بروفايل عضو'), caption('بيظهر لكل أعضاء الفريق')),
    h('div', { class: 'two people' }, profileView(p, p.id === myId),
      h('div', {}, card(caption('الفريق'), people.map(m => h('button', { class: 'conv member' + (m.id === p.id ? ' on' : ''), onclick: () => go('profile', { member: m.id }) }, face(m), h('div', {}, h('b', {}, m.name), h('span', {}, m.profile.headline || m.roleName))))))) ];
};
