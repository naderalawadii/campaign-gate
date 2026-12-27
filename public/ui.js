// Shell, helpers and router. All dynamic text is inserted as text, never as HTML.
// Storage can be unavailable (sandboxed frames, private mode); the app then asks for the password again.
const stored = { get: () => { try { return sessionStorage.getItem('token') || ''; } catch { return ''; } },
  set: v => { try { v ? sessionStorage.setItem('token', v) : sessionStorage.removeItem('token'); } catch {} } };
const state = { page: 'home', demo: false, token: stored.get() };
const pages = {};

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    k.startsWith('on') ? el.addEventListener(k.slice(2), v) : el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter(x => x !== null && x !== undefined && x !== false));
  return el;
}

const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10', chat: 'M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z', check: 'M20 6L9 17l-5-5',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z', megaphone: 'M3 11v2a2 2 0 0 0 2 2h2l8 5V4L7 9H5a2 2 0 0 0-2 2zM19 9a4 4 0 0 1 0 6',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', book: 'M4 19.5A2.5 2.5 0 0 1 6.500 17H20V2H6.5A2.500 2.500 0 0 0 4 4.5zM4 19.5A2.5 2.5 0 0 0 6.500 22H20v-5',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2 1-2 4-2-1-2 1v3H9v-3l-2-1-2 1-2-4 2-1v-2L3 9l2-4 2 1 2-1V2h6v3l2 1 2-1 2 4-2 1z',
  spark: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z', upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', plug: 'M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5', user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  x: 'M18 6L6 18M6 6l12 12', alert: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', bolt: 'M13 2L3 14h9l-1 8 10-12h-9z', play: 'M7 4l13 8-13 8z', moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z', plus: 'M12 5v14M5 12h14'
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'i'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svg.namespaceURI, 'path'); p.setAttribute('d', ICONS[name]); svg.append(p);
  return svg;
}

function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.style.display = 'block';
  clearTimeout(t.timer); t.timer = setTimeout(() => (t.style.display = 'none'), 4500);
}

async function api(path, method = 'GET', body) {
  if (state.demo) {
    try { return await demoApi(path, method, body || {}); } catch (e) { toast(e.message); throw e; }
  }
  const res = await fetch('/api/' + path, { method, headers: { authorization: 'Bearer ' + state.token, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (res.status === 401) { state.token = ''; stored.set(''); login(); }
  if (!res.ok) { toast(data.error); throw new Error(data.error); }
  return data;
}

// A button that disables itself while its action runs.
function btn(label, fn, cls = '', ic, tour) {
  return h('button', { type: 'button', class: 'btn ' + cls, 'data-tour': tour, onclick: async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await fn(); } catch (err) { toast(err.message); } finally { b.disabled = false; }
  } }, ic && icon(ic), label);
}
const field = (label, el) => h('label', { class: 'f' }, h('span', {}, label), el);
// Secret fields must not be filled with the saved login password, so browsers are told these are new values.
const input = (value = '', attrs = {}) => { const el = h('input', attrs.type === 'password' ? { autocomplete: 'new-password', ...attrs } : attrs); el.value = value ?? ''; return el; };
const area = (value = '', attrs = {}) => { const el = h('textarea', attrs); el.value = value ?? ''; return el; };
const select = (options, value) => { const el = h('select', {}, options.map(([v, l]) => h('option', { value: v }, l))); if (value !== undefined) el.value = value; return el; };
const card = (title, ...kids) => h('section', { class: 'card' }, title && h('h2', {}, title), kids);
const tag = (text, cls = '') => h('span', { class: 'tag ' + cls }, text);
const empty = (text, ...kids) => h('div', { class: 'empty' }, h('div', {}, text), kids);
const head = (title, sub, ...actions) => h('div', { class: 'top' }, h('div', {}, h('h1', {}, title), h('p', {}, sub)), h('div', { class: 'actions' }, actions));
const STATUS = { draft: 'مسودة', active: 'مفعلة', paused: 'موقوفة', pending: 'منتظر', drafted: 'له مسودة', sent: 'اتبعت', replied: 'رد', won: 'تحقق الهدف', lost: 'مقفول', blocked: 'بلوك' };

const NAV = [['home', 'لوحة القرار', 'home'], ['inbox', 'المحادثات', 'chat'], ['queue', 'الموافقات', 'check'], ['campaigns', 'الحملات', 'megaphone'],
  ['contacts', 'العملاء', 'users'], ['knowledge', 'المعرفة والوكيل', 'book'], ['learning', 'التعلم', 'spark'], ['integrations', 'الربط', 'plug'], ['protection', 'الحماية', 'shield'],
  ['profile', 'البروفايل', 'user'], ['team', 'الفريق والصلاحيات', 'users'], ['settings', 'الإعدادات', 'gear']];

const asset = path => state.assets?.[path] || path;
const me = () => h('div', { class: 'me' }, h('img', { src: asset('/portrait.png'), alt: 'نادر العوضي' }), h('b', {}, 'نادر العوضي'),
  state.companyLogo && h('img', { class: 'company', src: state.companyLogo, alt: 'لوجو الشركة' }));

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('theme', theme); } catch {}
}

async function go(page, extra = {}) { Object.assign(state, extra, { page }); await render(); window.scrollTo(0, 0); }

let renderId = 0;
async function render() {
  const id = ++renderId;
  const [stats, user, settings] = [await api('stats'), await api('me'), await api('settings')];
  state.user = user;
  const mine = (await api('profiles')).find(x => x.id === (user.id || 0));
  user.photo = mine?.profile?.photo;
  state.companyLogo = settings.company_logo;
  const content = await pages[state.page]();
  if (id !== renderId) return; // a newer navigation won
  document.querySelector('.drawer')?.remove();
  const scroll = window.scrollY;
  document.getElementById('app').replaceChildren(
    h('div', { class: 'shell' },
      h('nav', { class: 'side' },
        h('div', { class: 'logo' }, h('img', { src: asset('/icon.svg'), alt: '' }), h('div', {}, 'بوابة الحملات', h('small', {}, 'الموافقة قبل الإرسال هي الأساس'))),
        NAV.map(([key, label, ic]) => h('button', { class: 'nav' + (state.page === key ? ' on' : ''), 'data-tour': 'nav-' + key, onclick: () => go(key) },
          icon(ic), label, key === 'queue' && stats.waiting ? h('span', { class: 'count' }, String(stats.waiting)) : null)),
        h('div', { class: 'spacer' }),
        !standalone() && !window.DEMO_ONLY && h('button', { class: 'nav', onclick: installApp }, icon('upload'), 'ثبت التطبيق'),
        h('button', { class: 'nav', onclick: () => startTour() }, icon('play'), 'عرض تفاعلي'),
        h('button', { class: 'nav', onclick: () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark') }, icon('moon'), 'فاتح وغامق'),
        h('button', { class: 'nav who', onclick: () => go('profile', { member: null }) }, user.photo ? h('img', { class: 'face', src: user.photo, alt: '' }) : h('span', { class: 'avatar' }, user.name.slice(0, 1)), h('span', {}, user.name, h('small', {}, user.roleName)))),
      h('main', { class: 'main' },
        state.demo && h('div', { class: 'banner' }, tag('وضع العرض', 'ok'), 'كل البيانات تجريبية، ومفيش أي رسالة بتتبعت.', state.canExit && btn('خروج من العرض', () => { location.href = '/'; }, 'sm')),
        content)),
    mobileBar(stats.waiting),
    me());
  window.scrollTo(0, scroll);
  if (typeof paintTour === 'function') paintTour();
}

function login() {
  const email = input('', { type: 'email', autocomplete: 'username', dir: 'ltr' }), pass = input('', { type: 'password', autocomplete: 'current-password' });
  const enter = async () => {
    if (email.value.trim()) {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: email.value, password: pass.value }) });
      const data = await res.json();
      if (!res.ok) return toast(data.error);
      state.token = data.token;
    } else state.token = pass.value;
    stored.set(state.token); await render();
  };
  pass.addEventListener('keydown', e => e.key === 'Enter' && enter().catch(() => {}));
  document.getElementById('app').replaceChildren(h('div', { class: 'login stack' },
    card(null, h('div', { class: 'logo' }, h('img', { src: asset('/icon.svg'), alt: '' }), 'بوابة الحملات'),
      field('الإيميل (لأعضاء الفريق، والمالك يسيبه فاضي)', email), field('كلمة السر أو ADMIN_TOKEN', pass),
      h('div', { class: 'row' }, btn('دخول', enter, 'go'), !standalone() && btn('ثبت التطبيق', installApp, '', 'upload'), btn('جرب العرض التفاعلي', () => enterDemo(true), '', 'play')))), me());
}

async function enterDemo(canExit) { state.demo = true; state.canExit = canExit; resetDemo(); await go('home'); startTour(); }

function start() {
  try { setTheme(localStorage.getItem('theme') || 'dark'); } catch {}
  if (window.DEMO_ONLY || location.search.includes('demo')) return enterDemo(!window.DEMO_ONLY);
  const section = location.hash.slice(1);
  if (NAV.some(n => n[0] === section)) state.page = section;
  if (state.token) render().catch(() => {}); else login();
}
