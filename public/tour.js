// Guided walkthrough: one step per stage. The user can do each action for real (in demo mode) or skip ahead.
const TOUR = [
  { page: 'knowledge', extra: { tab: 0 }, target: 'save-knowledge', title: caption('علم الوكيل'), text: caption('9 أقسام: الشركة والمنتجات والعميل والسوق والأعمال السابقة وغيرهم. اختار بضغطة، أو الصق نص وخليه يملا.'), try: caption('اختار من الخانات واضغط حفظ') },
  { page: 'settings', extra: { section: 'numbers' }, target: 'add-number', title: caption('اربط رقمك'), text: caption('واتساب عادي بإرسال يدوي، أو Cloud API بإرسال مباشر. وطريقة الـ QR الرسمية متشرحة جوه.'), try: caption('اضغط ربط رقم') },
  { page: 'settings', extra: { section: 'models' }, target: 'providers', title: caption('اختار الموديل'), text: caption('أمريكي أو أوروبي أو صيني أو على جهازك. احفظ المفتاح وهات قايمة الموديلات.'), try: caption('اضغط على أي مزود') },
  { page: 'integrations', target: 'catalog', title: caption('اربط أنظمتك'), text: caption('CRM وتقويم وإيميل وإعلانات من Composio، ببحث وتصنيفات.'), try: caption('دور على HubSpot') },
  { page: 'learning', target: 'learn', title: caption('الوكيل بيتعلم'), text: caption('من تعديلاتك ورفضك ونتائج المحادثات، ومن شاتات WhatsApp القديمة وأدواتك. مفيش درس بيتطبق من غير اعتمادك.'), try: 'اضغط اتعلم من شغلي واعتمد درس' },
  { page: 'integrations', target: 'sync', title: caption('شغل المزامنة'), text: caption('استيراد من HubSpot وGoogle Sheets، وتنبيه Slack، وإرسال للـ CRM، وحجز اجتماع من المحادثة.'), try: caption('اضغط استورد من HubSpot') },
  { page: 'contacts', target: 'add-lead', title: caption('دخل العملاء'), text: caption('ارفع CSV أو ضيف ليد ليد، بمصدره وفرصته ودليل موافقته.'), try: caption('اضغط ضيف ليد') },
  { page: 'campaigns', target: 'new-campaign', title: caption('ابني الحملة'), text: caption('أربع خطوات. لو Outbound تحدد شروطه: مين يدخل، وأيام وساعات الإرسال، وحد الحملة.'), try: caption('اضغط حملة جديدة') },
  { page: 'queue', target: 'approval', title: caption('وافق فتتبعت'), text: caption('على الرقم المربوط، ضغطة موافق بتبعت للعميل فورًا.'), try: caption('اضغط موافق وابعت') },
  { page: 'inbox', target: 'record', title: caption('كمل المحادثة'), text: caption('الرد بيتسجل والوكيل يجهز الإجابة. جرب "إيقاف" وشوف العميل بيتقفل.'), try: caption('اختار محادثة والصق رد') },
  { page: 'protection', target: 'health', title: caption('راقب الحماية'), text: caption('استهلاك كل رقم، وزر إيقاف الطوارئ، وأي حملة اتوقفت وسببها.'), try: caption('جرب إيقاف الطوارئ') },
  { page: 'team', target: 'add-member', title: caption('ضيف فريقك'), text: caption('مدير حملات، موظف مبيعات، أو مشاهد، وكل صلاحية متحددة على السيرفر.'), try: caption('اضغط ضيف عضو') },
  { page: 'profile', extra: { member: null }, target: 'edit-profile', title: caption('بروفايل كل عضو'), text: caption('صورة وغلاف ونبذة وخبرة ومهارات ونتايج كل واحد.'), try: caption('اضغط تعديل البروفايل') },
  { page: 'home', target: 'decisions', title: caption('خد القرار'), text: caption('اللوحة بتقولك محتاج تعمل إيه دلوقتي، وأنهي مصدر وحملة بيكسبوا.'), try: caption('خلصت الجولة') }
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
    h('div', { class: 'muted' }, tr(`مرحلة ${tourAt + 1} من ${TOUR.length}`,`Step ${tourAt+1} of ${TOUR.length}`)), h('h3', {}, s.title), h('p', {}, s.text), h('p', { class: 'try' }, tag(s.try, 'ok')),
    h('div', { class: 'meter', style: 'margin:10px 0' }, h('i', { style: `width:${((tourAt + 1) / TOUR.length) * 100}%` })),
    h('div', { class: 'row' }, btn(tourAt === TOUR.length - 1 ? caption('إنهاء') : caption('التالي'), () => move(1), 'go sm'), tourAt > 0 && btn(caption('السابق'), () => move(-1), 'sm'),
      btn(tourMin ? caption('تفاصيل') : caption('تصغير'), () => { tourMin = !tourMin; paintTour(); }, 'sm'), btn(caption('إغلاق'), () => { tourAt = -1; paintTour(); }, 'sm'))));
}
