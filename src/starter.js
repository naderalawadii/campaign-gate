// Ready-made templates for people who already know the business. {{1}} is the first name, {{2}} the company or the campaign topic.
// Every one carries an opt-out button. Meta reviews each before it can be sent.
const STOP = 'إيقاف الرسائل';
const list = [
  ['reconnect', 'السلام عليكم {{1}}، أنا SENDER من COMPANY.\nكان بينا تواصل قبل كده وحبيت أكمّل معاك من مكان ما وقفنا.\nالموضوع لسه مهم عندك الفترة دي؟', ['أحمد'], ['أيوه، نكمّل', 'كلمني بعدين']],
  ['application', 'السلام عليكم {{1}}، أنا SENDER من COMPANY.\nوصلني اهتمامك وطلبك عندنا، وحابب أوضحلك الخطوة الجاية.\nيناسبك أبعتلك التفاصيل هنا؟', ['أحمد'], ['ابعت التفاصيل', 'كلمني بعدين']],
  ['client', 'السلام عليكم {{1}}، أنا SENDER من COMPANY.\nبحكم شغلنا مع {{2}}، عندنا جديد شايف إنه ممكن يفيدكم.\nتحب أبعتلك ملخص سريع؟', ['أحمد', 'شركة النور'], ['ابعت الملخص', 'مش دلوقتي']],
  ['event', 'السلام عليكم {{1}}، أنا SENDER من COMPANY.\nبنظّم لقاء جديد وحبيت أدعوك له.\nأبعتلك الميعاد والتفاصيل؟', ['أحمد'], ['ابعت الميعاد', 'المرة الجاية']],
  ['offer', 'السلام عليكم {{1}}، أنا SENDER من COMPANY.\nجهزنا حاجة جديدة ممكن تناسب شغلك في {{2}}، وحبيت أعرضها عليك لأننا على تواصل.\nتحب تعرف التفاصيل؟', ['أحمد', 'شركة النور'], ['عاوز التفاصيل', 'مش دلوقتي']],
  ['followup', 'السلام عليكم {{1}}، متابعة سريعة لرسالتي اللي فاتت.\nلو التوقيت مش مناسب قولي، وأرجعلك في وقت أنسب.', ['أحمد'], ['نكمّل دلوقتي', 'كلمني بعدين']],
  ['topic', 'السلام عليكم {{1}}، أنا SENDER من COMPANY.\nبحكم تواصلنا قبل كده حبيت أعرّفك على {{2}}.\nيناسبك أبعتلك التفاصيل؟', ['أحمد', 'لقاء المبيعات الشهري'], ['ابعت التفاصيل', 'مش دلوقتي']]
];

export function starterTemplates({ prefix, sender, company, footer }) {
  return list.map(([key, body, samples, buttons]) => ({
    name: `${prefix}_${key}_v1`, language: 'ar', category: 'MARKETING',
    components: [
      { type: 'BODY', text: body.replace('SENDER', () => sender).replace('COMPANY', () => company), example: { body_text: [samples] } },
      ...(footer ? [{ type: 'FOOTER', text: footer }] : []),
      { type: 'BUTTONS', buttons: [...buttons, STOP].map(text => ({ type: 'QUICK_REPLY', text })) }
    ]
  }));
}
