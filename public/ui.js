// Shell, helpers and router. All dynamic text is inserted as text, never as HTML.
// Storage can be unavailable (sandboxed frames, private mode); the app then asks for the password again.
const stored = { get: () => { try { return sessionStorage.getItem('token') || ''; } catch { return ''; } },
  set: v => { try { v ? sessionStorage.setItem('token', v) : sessionStorage.removeItem('token'); } catch {} } };
const state = { page: 'home', demo: false, token: stored.get() };
const pages = {};
let english=false, workspace='main';
try {english=localStorage.getItem('language')==='en';workspace=sessionStorage.getItem('workspace')||'main';}catch{}
const slugOK=s=>/^[a-z][a-z0-9-]{0,31}$/.test(s);
if(!slugOK(workspace)) workspace='main';
const workspacePrefix=()=>workspace==='main'?'':'/w/'+workspace;
const tr=(ar,en)=>english?en:ar;
const languageButton=()=>btn(tr('English','العربية'),()=>{
  localStorage.setItem('language',english?'ar':'en');
  location.reload();
},'sm');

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

// Every request crosses the internet, so a page asks for everything at once and opens from its last answers.
// Those answers live in memory only. Anything saved clears them, so an old answer never follows a change.
const answers = new Map(); // path -> { text, at }: the last answer
const flights = new Map(); // path -> request on its way
let building = null;       // the page being built: { cached, old, jobs, touched }
let version = 0, writing = 0;
const RECENT = 3000, USABLE = 300000;
function forget() { version++; answers.clear(); flights.clear(); }

function fetchAnswer(path) {
  if (flights.has(path)) return flights.get(path);
  const started = version;
  const job = request(path).then(text => {
    if (started === version) answers.set(path, { text, at: Date.now() });
    return text;
  }).finally(() => { if (flights.get(path) === job) flights.delete(path); });
  flights.set(path, job);
  return job;
}
function readAnswer(work, path) {
  if (!work.jobs.has(path)) {
    const last = work.cached && answers.get(path), age = last ? Date.now() - last.at : Infinity;
    if (age < USABLE && age >= RECENT) work.old.set(path, last.text);
    work.jobs.set(path, age < USABLE ? Promise.resolve(last.text) : fetchAnswer(path));
  }
  return work.jobs.get(path);
}
// Asks early for what the next click needs. A failure shows up only if the page really needs it.
function warm(paths) {
  if (state.demo || !state.token || navigator.connection?.saveData) return;
  for (const path of paths) if (!(Date.now() - answers.get(path)?.at < 60000)) fetchAnswer(path).catch(() => {});
}

// These only read or ask the model, so what is on screen stays valid.
const READS = /^(sync\/leads\/(sources|sheets|preview)|campaigns\/\d+\/(match|suggest)|llm\/|knowledge\/extract|storage-check)/;
async function api(path, method = 'GET', body) {
  if (state.demo) {
    try { return await demoApi(path, method, body || {}); } catch (e) { toast(e.message); throw e; }
  }
  try {
    if (method === 'GET') return JSON.parse(await (building ? readAnswer(building, path) : request(path)));
    if (READS.test(path)) return JSON.parse(await request(path, method, body));
    writing++;
    try { return JSON.parse(await request(path, method, body)); } finally { writing--; forget(); }
  } catch (e) { toast(e.message); throw e; }
}

async function request(path, method = 'GET', body) {
  const token = state.token;
  const res = await fetch(workspacePrefix()+'/api/' + path, { method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  // A host that times out or restarts answers with its own page instead of JSON.
  const text = await res.text().catch(() => '');
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!data) throw new Error( tr('السيرفر اتأخر أو وقف قبل ما يرد. حدّث الصفحة وشوف اللي اتحفظ قبل ما تجرب تاني.', 'The server took too long or stopped before replying. Refresh and check what was saved before trying again.'));
  // Several requests can be refused together. Only the first one signs out, and never a newer sign-in.
  if (token && token === state.token && (res.status === 401 || (res.status===404 && data.error==='Unknown workspace'))) { state.token = ''; stored.set(''); login(); }
  if (!res.ok) throw new Error(caption(data.error));
  return text;
}

// A button that disables itself while its action runs.
function btn(label, fn, cls = '', ic, tour) {
  return h('button', { type: 'button', class: 'btn ' + cls, 'data-tour': tour, onclick: async e => {
    const b = e.currentTarget; b.disabled = true; b.setAttribute('aria-busy', 'true');
    try { await fn(); } catch (err) { toast(err.message); } finally { b.disabled = false; b.removeAttribute('aria-busy'); }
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
const STATUS = { draft: caption('مسودة'), active: caption('مفعلة'), paused: caption('موقوفة'), pending: caption('منتظر'), drafted: caption('له مسودة'), sent: caption('اتبعت'), replied: caption('رد'), won: caption('تحقق الهدف'), lost: caption('مقفول'), blocked: caption('بلوك') };

const NAV = [['home', 'لوحة القرار', 'home'], ['inbox', 'المحادثات', 'chat'], ['queue', 'الموافقات', 'check'], ['campaigns', 'الحملات', 'megaphone'],
  ['contacts', caption('العملاء'), 'users'], ['knowledge', caption('المعرفة والوكيل'), 'book'], ['learning', caption('التعلم'), 'spark'], ['integrations', caption('الربط'), 'plug'], ['protection', caption('الحماية'), 'shield'],
  ['profile', caption('البروفايل'), 'user'], ['team', caption('الفريق والصلاحيات'), 'users'], ['settings', caption('الإعدادات'), 'gear']];

const asset = path => state.assets?.[path] || path;
function mobileHeader() {
  return h('header', { class:'mobile-app-header' },
    h('div', {class:'mobile-brand'},h('img',{src:asset('/icon.svg'),alt:''}),
      h('div',{},h('strong',{},'Campaign Gate'),h('small',{},'by Nader Al-Awadi'))),
    h('div',{class:'mobile-header-actions'},
      h('span',{class:'mobile-workspace',dir:'ltr'},workspace),
      h('button',{class:'mobile-menu-trigger',type:'button','aria-label':tr('افتح قائمة الأقسام','Open navigation'),
        onclick:openMobileMenu},icon('gear'))));
}

const me = () => h('div', { class: 'me' }, h('img', { src: asset('/portrait.png'), alt: tr('نادر العوضي','Nader Al-Awadi') }), h('b', {}, tr('نادر العوضي','Nader Al-Awadi')),
  state.companyLogo && h('img', { class: 'company', src: state.companyLogo, alt: caption('لوجو الشركة') }));

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('theme', theme); } catch {}
}

async function go(page, extra = {}) {
  if (page !== 'inbox' || (state.page !== 'inbox' && !Object.hasOwn(extra,'mobileThread'))) extra.mobileThread = false;
  Object.assign(state, extra, { page });
  // The click answers at once, before any data arrives.
  document.querySelectorAll('[data-page]').forEach(el => el.classList.toggle('on', el.dataset.page === page));
  await render({ cached: true }); window.scrollTo(0, 0);
}

// What each page reads, so it is all requested together instead of one after another.
const DATA = {
  home: ['stats', 'campaigns', 'numbers', 'conversations', 'contacts'], inbox: ['conversations'], queue: ['queue'], campaigns: ['campaigns', 'numbers'],
  contacts: ['contacts'], knowledge: ['settings'], learning: ['lessons'], integrations: ['settings', 'integrations', 'connect'], protection: ['numbers', 'campaigns', 'contacts'],
  profile: ['profiles', 'me'], team: ['me'], settings: ['settings', 'providers', 'numbers', 'linked'], setup: ['settings', 'numbers', 'workspaces']
};
const needs = page => [...DATA[page] || [], page === 'inbox' && state.conv && `conversations/${state.conv}`,
  page === 'campaigns' && state.wizard === 2 && state.campaign && `campaigns/${state.campaign}/audience`].filter(Boolean);
const MAIN = ['conversations', 'queue', 'campaigns', 'numbers'];
let warming;

let renderId = 0;
let shown = '';
const progress = on => document.documentElement.classList.toggle('loading', on);
// After a short wait: placeholders for a page that is opening, a thin bar for one already on screen.
function placeholder() {
  progress(true);
  const view = document.querySelector('.view'), blocks = () => h('div', { class: 'stack skeleton', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
  if (view && shown !== state.page) { shown = ''; view.replaceChildren(blocks()); window.scrollTo(0, 0); }
  else if (!view && !document.querySelector('.login')) document.getElementById('app').replaceChildren(h('div', { class: 'boot' }, blocks()));
}

// render() reads everything again. render({ cached: true }) opens from the last answers, then checks them in the background.
// quiet is for refreshes nobody asked for: no progress bar.
async function render({ cached = false, quiet = false } = {}) {
  const id = ++renderId, work = building = { cached, old: new Map(), jobs: new Map(), touched: false };
  const slow = !quiet && setTimeout(() => { if (id === renderId) placeholder(); }, 120);
  try {
    if (!state.demo) for (const path of ['shell', ...needs(state.page)]) readAnswer(work, path).catch(() => {});
    if (!await build(id, work)) return;
  } finally {
    clearTimeout(slow);
    if (building === work) building = null;
    if (id === renderId) progress(false);
  }
  if (work.old.size) freshen(id, work);
  if (!state.demo) { clearTimeout(warming); warming = setTimeout(() => { if (!document.hidden) warm(MAIN); }, 400); }
}

// Checks a page that opened from earlier answers, and repaints only if something changed.
async function freshen(id, work) {
  let changed = false;
  await Promise.all([...work.old].map(([path, was]) => fetchAnswer(path).then(text => { changed ||= text !== was; }, () => {})));
  if (!changed || id !== renderId || writing) return;
  // Never replace something the person is using.
  if (!work.touched && !document.querySelector('.drawer') && !document.activeElement?.matches('.view :is(input,textarea,select)')) return render({ cached: true }).catch(() => {});
  document.querySelector('.newer')?.remove();
  document.querySelector('.view')?.before(h('div', { class: 'banner newer', role: 'status' }, tr('فيه بيانات أحدث.', 'Newer data is available.'), btn(caption('تحديث'), () => render(), 'sm')));
}

async function build(id, work) {
  const shell = await api('shell'), user = shell.user;
  if(id!==renderId) return;
  state.user = user;
  user.roleName=caption(user.roleName);
  if (!state.demo && user.builtIn && !shell.setup_done && state.page==='home' && !state.seenSetup) {
    state.page='setup'; state.seenSetup=true;
  }
  if (!visibleNav().some(n=>n[0]===state.page)) state.page='home';
  state.companyLogo = shell.company_logo;
  const content = await pages[state.page]();
  if (id !== renderId) return; // a newer navigation won
  if (typeof closeActiveDrawer === 'function') closeActiveDrawer();
  const scroll = window.scrollY, same = shown === state.page, panes = () => [...document.querySelectorAll('.view .pane, .view .msgs')];
  const inner = same ? panes().map(el => el.scrollTop) : [];
  document.getElementById('app').replaceChildren(
    h('div', { class: 'shell' },
      h('nav', { class: 'side' },
        h('div', { class: 'logo' }, h('img', { src: asset('/icon.svg'), alt: '' }), h('div', {}, tr('بوابة الحملات','Campaign Gate'), h('small', {}, tr('الموافقة قبل الإرسال هي الأساس','Review before sending')))),
        visibleNav().map(([key, label, ic]) => h('button', { class: 'nav' + (state.page === key ? ' on' : ''), 'data-page': key, 'data-tour': 'nav-' + key, onpointerenter: () => warm(needs(key)), onclick: () => go(key) },
          icon(ic), label, key === 'queue' && shell.waiting ? h('span', { class: 'count' }, String(shell.waiting)) : null)),
        h('div', { class: 'spacer' }),
        !standalone() && !window.DEMO_ONLY && h('button', { class: 'nav', onclick: installApp }, icon('upload'), caption('ثبت التطبيق')),
        h('button', { class: 'nav', onclick: () => startTour() }, icon('play'), caption('عرض تفاعلي')),
        h('button', { class: 'nav', onclick: () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark') }, icon('moon'), caption('فاتح وغامق')),
        h('button', { class: 'nav who', onclick: () => go('profile', { member: null }) }, user.photo ? h('img', { class: 'face', src: user.photo, alt: '' }) : h('span', { class: 'avatar' }, user.name.slice(0, 1)), h('span', {}, user.name, h('small', {}, user.roleName)))),
      h('main', { class: 'main', onpointerdown: () => { work.touched = true; }, oninput: () => { work.touched = true; }, onkeydown: () => { work.touched = true; } },
        mobileHeader(),
        state.demo && h('div', { class: 'banner' }, tag(caption('وضع العرض'), 'ok'), caption('كل البيانات تجريبية، ومفيش أي رسالة بتتبعت.'), state.canExit && btn(caption('خروج من العرض'), () => { location.href = '/'; }, 'sm')),
        !state.demo && h('div',{class:'workspace-row'},h('b',{dir:'ltr'},workspace),shell.company && h('span',{},shell.company),
          user.builtIn && btn(tr('إدارة المساحات','Workspaces'),()=>go('setup',{step:1}),'sm'),languageButton()),
        h('div', { class: 'view' }, content))),
    mobileBar(shell.waiting),
    me());
  shown = state.page;
  window.scrollTo(0, scroll);
  panes().forEach((el, i) => { if (inner[i]) el.scrollTop = inner[i]; });
  if (typeof paintTour === 'function') paintTour();
  return true;
}

function login() {
  ++renderId; shown = ''; building = null; clearTimeout(warming); forget(); progress(false);
  if (typeof closeActiveDrawer === 'function') closeActiveDrawer();
  document.querySelectorAll('.tour').forEach(el=>el.remove());
  if (state.user) {
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state,{page:'home',demo:false,token:''});
    stored.set('');
  }
  let mode='owner';
  const email=input('',{type:'email',autocomplete:'username',dir:'ltr',placeholder:'name@company.com',required:true});
  const pass=input('',{type:'password',autocomplete:'current-password',required:true});
  const space=input(workspace,{dir:'ltr',maxlength:32,autocomplete:'off',placeholder:'main'});
  const roleHelp=h('p',{class:'muted login-help'},
    tr('استخدم كلمة مرور المالك اللي اخترتها وقت تثبيت نسختك الخاصة.','Use the owner password created when you installed your own copy.'));
  const ownerButton=h('button',{class:'chip on',type:'button',onclick:()=>switchMode('owner')},
    tr('مالك النسخة','Installation owner'));
  const teamButton=h('button',{class:'chip',type:'button',onclick:()=>switchMode('team')},
    tr('عضو الفريق','Team member'));
  const teamFields=h('div',{class:'login-team stack'},
    field(tr('اسم مساحة الشركة','Company workspace'),space),
    field(tr('بريدك الإلكتروني','Work email'),email));
  const passwordField=field(tr('كلمة مرور المالك','Owner password'),pass);
  function switchMode(value){
    mode=value;
    ownerButton.classList.toggle('on',mode==='owner');
    teamButton.classList.toggle('on',mode==='team');
    ownerButton.setAttribute('aria-pressed',String(mode==='owner'));
    teamButton.setAttribute('aria-pressed',String(mode==='team'));
    teamFields.hidden=mode==='owner';
    passwordField.querySelector('span').textContent=mode==='owner'
      ? tr('كلمة مرور المالك','Owner password') : tr('كلمة المرور','Password');
    roleHelp.textContent=mode==='owner'
      ? tr('استخدم كلمة المرور اللي اخترتها وقت تثبيت نسختك الخاصة.','Use the owner password created when you installed your own copy.')
      : tr('اطلب اسم المساحة والإيميل وكلمة المرور من مسؤول شركتك.','Ask your company admin for your workspace, email and password.');
  }
  const enter=async()=>{
    if(!pass.value.trim()) return toast(tr('اكتب كلمة المرور','Enter your password'));
    if(mode==='team'){
      if(!slugOK(space.value.trim())) return toast(tr('راجع اسم مساحة الشركة','Check the workspace name'));
      if(!email.value.trim() || !email.checkValidity()) return toast(tr('اكتب إيميل صحيح','Enter a valid email'));
      workspace=space.value.trim();
      sessionStorage.setItem('workspace',workspace);
      const response=await fetch(workspacePrefix()+'/api/login',{
        method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({email:email.value.trim(),password:pass.value})
      });
      const data=await response.json();
      if(!response.ok) return toast(caption(data.error));
      state.token=data.token;
    }else{
      workspace='main';
      sessionStorage.setItem('workspace','main');
      state.token=pass.value;
    }
    stored.set(state.token);
    await render();
  };
  switchMode('owner');
  pass.addEventListener('keydown',e=>{if(e.key==='Enter') enter().catch(err=>toast(err.message));});
  const links=h('div',{class:'login-links'},
    h('p',{class:'muted'},tr('لسه ما ثبتّش نسختك؟ كل شركة بتشغّل نسختها بحساباتها وبياناتها الخاصة.',
      'New here? Every company installs its own copy with its own accounts and data.')),
    h('a',{href:'https://github.com/naderalawadii/campaign-gate/blob/main/docs/WINDOWS.md',
      target:'_blank',rel:'noopener noreferrer'},
      tr('دليل تثبيت Windows المبسط','Easy Windows installation guide')));
  document.getElementById('app').replaceChildren(h('div',{class:'login stack'},
    card(null,
      h('div',{class:'logo'},h('img',{src:asset('/icon.svg'),alt:''}),
        h('div',{},'Campaign Gate',h('small',{},'by Nader Al-Awadi'))),
      h('div',{class:'row login-language'},languageButton()),
      h('h1',{class:'login-title'},tr('أهلًا بيك','Welcome back')),
      h('p',{class:'muted'},tr('اختار نوع حسابك علشان تدخل من غير إعدادات معقدة.',
        'Choose your account type to sign in without technical settings.')),
      h('div',{class:'login-modes',role:'group','aria-label':tr('نوع الحساب','Account type')},
        ownerButton,teamButton),
      roleHelp,teamFields,passwordField,
      btn(tr('دخول للوحة','Sign in'),enter,'go','check'),
      h('div',{class:'row login-optional'},
        !standalone()&&btn(tr('ثبت التطبيق','Install app'),installApp,'sm','upload'),
        btn(tr('جرب الديمو','Try demo'),()=>enterDemo(true),'sm','play')),
      links)), me());
}
async function enterDemo(canExit) { state.demo = true; state.canExit = canExit; resetDemo(); await go('home'); startTour(); }

function start() {
  // Real phone dimensions win over browsers requesting a desktop-sized viewport.
  const compactScreen = Math.min(window.screen?.width || 9999, window.screen?.height || 9999) <= 760;
  if (compactScreen && window.matchMedia('(pointer: coarse)').matches) document.documentElement.classList.add('device-phone');
  document.documentElement.lang=tr('ar','en');
  document.documentElement.dir=tr('rtl','ltr');
  document.title='Campaign Gate by Nader Al-Awadi';
  try { setTheme(localStorage.getItem('theme') || 'dark'); } catch {}
  if (window.DEMO_ONLY || location.search.includes('demo')) return enterDemo(!window.DEMO_ONLY);
  const section = location.hash.slice(1);
  if (NAV.some(n => n[0] === section)) state.page = section;
  if (state.token) render().catch(() => { if(!document.querySelector('main')) login(); }); else login();
}
