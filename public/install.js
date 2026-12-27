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

// Phones get a bottom bar with the daily screens, and everything else one tap away.
function mobileBar(waiting) {
  const tab = (key, label, ic, badge) => h('button', { class: 'tabbtn' + (state.page === key ? ' on' : ''), onclick: () => go(key) }, icon(ic), h('span', {}, label), badge ? h('i', {}, String(badge)) : null);
  const more = () => {
    const close = drawer(caption('كل الأقسام'), h('div', { class: 'tiles' }, visibleNav().map(([key, label, ic]) => h('button', { class: 'tile' + (state.page === key ? ' on' : ''), onclick: () => { close(); go(key); } }, icon(ic), h('b', {}, label)))),
      h('div', { class: 'row', style: 'margin-top:14px' }, !standalone() && btn(caption('ثبت التطبيق'), () => { close(); return installApp(); }, 'go', 'upload'),
        btn(caption('عرض تفاعلي'), () => { close(); return startTour(); }, '', 'play'), btn(caption('فاتح وغامق'), () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'), '', 'moon')));
  };
  return h('nav', { class: 'tabbar' }, tab('home', caption('اللوحة'), 'home'), tab('inbox', caption('المحادثات'), 'chat'), tab('queue', caption('الموافقات'), 'check', waiting), tab('contacts', caption('العملاء'), 'users'),
    h('button', { class: 'tabbtn', onclick: more }, icon('gear'), h('span', {}, caption('المزيد'))));
}
