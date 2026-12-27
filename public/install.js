// Installing the app: one click where the browser offers it, clear steps where it does not.
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let installPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });
window.addEventListener('appinstalled', () => { installPrompt = null; toast(caption('التطبيق اتثبت')); });
if ('serviceWorker' in navigator && !window.DEMO_ONLY) navigator.serviceWorker.register('/sw.js').catch(() => {});

async function installApp() {
  if (installPrompt) { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const steps = [[caption('iPhone و iPad'), [caption('افتح الرابط في Safari'), caption('دوس زرار المشاركة'), 'اختار "إضافة إلى الشاشة الرئيسية"'], ios],
    ['Android', [caption('افتح الرابط في Chrome'), 'دوس القائمة (3 نقط)', 'اختار "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية"'], /android/i.test(navigator.userAgent)],
    [caption('Windows و Mac و Linux'), ['في Chrome أو Edge: أيقونة التثبيت في شريط العنوان', 'وعلى Safari في Mac: ملف ثم "إضافة إلى Dock"'], !ios && !/android/i.test(navigator.userAgent)]]
    .sort((a, b) => b[2] - a[2]);
  drawer(caption('ثبت التطبيق'), h('p', { class: 'muted' }, 'التثبيت محتاج رابط HTTPS، أو localhost على نفس الجهاز.'),
    steps.map(([title, list, mine]) => h('div', { class: 'item' }, h('div', { class: 'row' }, h('b', {}, title), mine && tag(caption('جهازك'), 'ok')), h('ol', {}, list.map(x => h('li', {}, x))))));
}

// Mobile navigation is grouped by workflow, not duplicated in every settings panel.
function openMobileMenu() {
  const nav = visibleNav();
  const groups = [
    [tr('العملاء','Leads'),['contacts']],
    [tr('الذكاء والربط','AI & integrations'),['knowledge','learning','integrations']],
    [tr('الإدارة','Management'),['protection','team','settings','setup','profile']]
  ];
  const sections = groups.map(([title,keys])=>{
    const items=keys.map(k=>nav.find(n=>n[0]===k)).filter(Boolean);
    return items.length && h('section',{class:'mobile-menu-group'},
      h('h2',{},title),
      h('div',{class:'mobile-menu-links'},items.map(([key,label,ic])=>
        h('button',{class:'mobile-menu-link'+(state.page===key?' on':''),
          onclick:()=>{close();go(key);},'aria-current':state.page===key?'page':null},
          icon(ic),h('span',{},label),state.page===key&&tag(tr('الحالي','Current'),'ok')))));
  }).filter(Boolean);
  const footer = h('div',{class:'mobile-menu-footer'},
    h('div',{class:'mobile-founder'},h('img',{src:asset('/portrait.png'),alt:''}),
      h('span',{},'Campaign Gate',h('small',{},'by Nader Al-Awadi'))),
    h('div',{class:'row'},
      languageButton(),
      !standalone() && !window.DEMO_ONLY && btn(tr('ثبت التطبيق','Install app'),()=>{close();return installApp();},'sm','upload'),
      btn(tr('الوضع الليلي','Theme'),()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'),'sm','moon')));
  const close=drawer(tr('الأقسام','Navigation'),sections,footer);
}
function mobileBar(waiting) {
  const tab=(key,label,ic,badge)=>h('button',{class:'tabbtn'+(state.page===key?' on':''),
      'data-page':key,onpointerenter:()=>warm(needs(key)),onclick:()=>go(key),'aria-label':label,'aria-current':state.page===key?'page':null},
    icon(ic),h('span',{},label),badge?h('i',{},String(badge)):null);
  return h('nav',{class:'tabbar','aria-label':tr('التنقل الرئيسي','Main navigation')},
    tab('home',tr('الرئيسية','Home'),'home'),
    tab('inbox',tr('المحادثات','Inbox'),'chat'),
    tab('queue',tr('الموافقات','Approvals'),'check',waiting),
    tab('campaigns',tr('الحملات','Campaigns'),'megaphone'),
    h('button',{class:'tabbtn',onclick:openMobileMenu,'aria-label':tr('المزيد','More')},
      icon('gear'),h('span',{},tr('المزيد','More'))));
}
