// Guided walkthrough: one step per stage. The user can do each action for real (in demo mode) or skip ahead.
const TOUR = [
  { page: 'knowledge', extra: { tab: 0 }, target: 'save-knowledge', title: 'علم الوكيل', text: '9 أقسام: الشركة والمنتجات والعميل والسوق والأعمال السابقة وغيرهم. اختار بضغطة، أو الصق نص وخليه يملا.', try: 'اختار من الخانات واضغط حفظ' },
  { page: 'settings', extra: { section: 'numbers' }, target: 'add-number', title: 'اربط رقمك', text: 'واتساب عادي بإرسال يدوي، أو Cloud API بإرسال مباشر. وطريقة الـ QR الرسمية متشرحة جوه.', try: 'اضغط ربط رقم' },
  { page: 'settings', extra: { section: 'models' }, target: 'providers', title: 'اختار الموديل', text: 'أمريكي أو أوروبي أو صيني أو على جهازك. احفظ المفتاح وهات قايمة الموديلات.', try: 'اضغط على أي مزود' },
  { page: 'integrations', target: 'catalog', title: 'اربط أنظمتك', text: 'CRM وتقويم وإيميل وإعلانات من Composio، ببحث وتصنيفات.', try: 'دور على HubSpot' },
  { page: 'learning', target: 'learn', title: 'الوكيل بيتعلم', text: 'من تعديلاتك ورفضك ونتائج المحادثات، ومن شاتات WhatsApp القديمة وأدواتك. مفيش درس بيتطبق من غير اعتمادك.', try: 'اضغط اتعلم من شغلي واعتمد درس' },
  { page: 'integrations', target: 'sync', title: 'شغل المزامنة', text: 'استيراد من HubSpot وGoogle Sheets، وتنبيه Slack، وإرسال للـ CRM، وحجز اجتماع من المحادثة.', try: 'اضغط استورد من HubSpot' },
  { page: 'contacts', target: 'add-lead', title: 'دخل العملاء', text: 'ارفع CSV أو ضيف ليد ليد، بمصدره وفرصته ودليل موافقته.', try: 'اضغط ضيف ليد' },
  { page: 'campaigns', target: 'new-campaign', title: 'ابني الحملة', text: 'أربع خطوات. لو Outbound تحدد شروطه: مين يدخل، وأيام وساعات الإرسال، وحد الحملة.', try: 'اضغط حملة جديدة' },
  { page: 'queue', target: 'approval', title: 'وافق فتتبعت', text: 'على الرقم المربوط، ضغطة موافق بتبعت للعميل فورًا.', try: 'اضغط موافق وابعت' },
  { page: 'inbox', target: 'record', title: 'كمل المحادثة', text: 'الرد بيتسجل والوكيل يجهز الإجابة. جرب "إيقاف" وشوف العميل بيتقفل.', try: 'اختار محادثة والصق رد' },
  { page: 'protection', target: 'health', title: 'راقب الحماية', text: 'استهلاك كل رقم، وزر إيقاف الطوارئ، وأي حملة اتوقفت وسببها.', try: 'جرب إيقاف الطوارئ' },
  { page: 'team', target: 'add-member', title: 'ضيف فريقك', text: 'مدير حملات، موظف مبيعات، أو مشاهد، وكل صلاحية متحددة على السيرفر.', try: 'اضغط ضيف عضو' },
  { page: 'profile', extra: { member: null }, target: 'edit-profile', title: 'بروفايل كل عضو', text: 'صورة وغلاف ونبذة وخبرة ومهارات ونتايج كل واحد.', try: 'اضغط تعديل البروفايل' },
  { page: 'home', target: 'decisions', title: 'خد القرار', text: 'اللوحة بتقولك محتاج تعمل إيه دلوقتي، وأنهي مصدر وحملة بيكسبوا.', try: 'خلصت الجولة' }
];
let tourAt = -1, tourMin = false;

async function startTour() { tourAt = 0; tourMin = window.innerWidth < 760; await showStep(); }
async function showStep() { const s = TOUR[tourAt]; await go(s.page, { wizard: 0, filter: 'all', ...s.extra }); document.querySelector(`[data-tour="${s.target}"]`)?.scrollIntoView({ block: 'center' }); }

// Called after every render, so the highlight and the card survive page changes.
function paintTour() {
  document.querySelector('.tour')?.remove();
  document.querySelectorAll('.spot').forEach(e => e.classList.remove('spot'));
  if (tourAt < 0) return;
  const s = TOUR[tourAt];
  if (state.page === s.page) document.querySelector(`[data-tour="${s.target}"]`)?.classList.add('spot');
  const move = async d => { tourAt += d; if (tourAt >= TOUR.length) { tourAt = -1; paintTour(); toast('خلصت الجولة. كمل التجربة براحتك'); return; } await showStep(); };
  document.body.append(h('aside', { class: 'tour' + (tourMin ? ' min' : '') },
    h('div', { class: 'muted' }, `مرحلة ${tourAt + 1} من ${TOUR.length}`), h('h3', {}, s.title), h('p', {}, s.text), h('p', { class: 'try' }, tag(s.try, 'ok')),
    h('div', { class: 'meter', style: 'margin:10px 0' }, h('i', { style: `width:${((tourAt + 1) / TOUR.length) * 100}%` })),
    h('div', { class: 'row' }, btn(tourAt === TOUR.length - 1 ? 'إنهاء' : 'التالي', () => move(1), 'go sm'), tourAt > 0 && btn('السابق', () => move(-1), 'sm'),
      btn(tourMin ? 'تفاصيل' : 'تصغير', () => { tourMin = !tourMin; paintTour(); }, 'sm'), btn('إغلاق', () => { tourAt = -1; paintTour(); }, 'sm'))));
}
