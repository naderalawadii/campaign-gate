// Protection layer. Plain code, not prompts: the language model cannot override any of it.
// The limits below are this project's conservative defaults, NOT numbers published by WhatsApp.
export const LIMITS = { maxDailyCap: 50, maxFollowups: 2, followupGapHours: 72, maxChars: 700, quietStart: 21, quietEnd: 10 };

const norm = s => String(s || '').toLowerCase()
  .replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

// Phrases that mean "stop". Matching errs toward opting out: a wrong stop costs one lead, a missed one costs a report.
const OPT_OUT = ['stop', 'unsubscribe', 'remove me', 'ايقاف', 'الغاء الاشتراك', 'الغي الاشتراك', 'بطل تبعت', 'كفايه رسايل',
  'متبعتش', 'ماتبعتش', 'متبعتليش', 'ماتبعتليش', 'لا ترسل', 'لا تراسلني', 'مش عايز رسايل', 'مش عاوز رسايل', 'ما تبعتليش', 'وقف الرسايل', 'مش مهتم', 'الغاء', 'الغوا الاشتراك', 'لا اريد رسائل', 'do not contact', 'opt out', 'امسح رقمي', 'احذف رقمي'];
export const isOptOut = text => {
  const t = norm(text);
  if (t === 'وقف') return true;
  return OPT_OUT.some(p => ` ${t} `.includes(` ${norm(p)} `));
};
export const wantsHuman = text => ['موظف', 'اكلم حد', 'حد يكلمني', 'كلمني تليفون', 'human', 'agent'].some(p => norm(text).includes(norm(p)));

const BANNED = ['قمار', 'مراهنات', 'خمور', 'كحول', 'سلاح', 'اسلحه', 'تبغ', 'سجاير', 'فيب', 'مخدرات', 'تسويق شبكي',
  'casino', 'betting', 'alcohol', 'weapon', 'tobacco', 'vape', 'crypto', 'forex', 'mlm'];
const SENSITIVE = ['رقم البطاقه', 'رقم الفيزا', 'رقم الحساب', 'الرقم القومي', 'رقم جواز', 'card number', 'cvv', 'iban', 'national id'];

export function checkContent(body) {
  const reasons = [];
  const t = ` ${norm(body)} `;
  if (!t.trim()) reasons.push('الرسالة فاضية');
  if (String(body).length > LIMITS.maxChars) reasons.push(`الرسالة أطول من ${LIMITS.maxChars} حرف`);
  if (BANNED.some(w => t.includes(` ${norm(w)} `) || t.includes(` ال${norm(w)} `))) reasons.push('فيها نشاط ممنوع أو مقيد في سياسة WhatsApp');
  if (SENSITIVE.some(w => t.includes(norm(w)))) reasons.push('بتطلب بيانات حساسة');
  if (/\{\{|\}\}|\[(الاسم|اسم|name|company)\]/i.test(body)) reasons.push('فيها متغير لم يتم ملؤه');
  return reasons;
}

export const hasConsent = c => {
  const d = Date.parse(c.consent_date);
  return Boolean(String(c.consent_source || '').trim()) && /^\d{4}-\d{2}-\d{2}$/.test(c.consent_date || '') && !Number.isNaN(d) && new Date(d).toISOString().slice(0,10) === c.consent_date && d <= Date.now();
};

export const linkedConsent = (contact,now) => hasConsent(contact) && Boolean(String(contact.consent_text || '').trim()) &&
  now >= Date.parse(contact.consent_date) && now - Date.parse(contact.consent_date) <= 90 * 864e5;

export function localHour(now = new Date(), timeZone = 'Africa/Cairo') {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now));
}

// Outbound conditions are the campaign owner's extra restrictions. They can only be stricter than LIMITS.
export const OUTBOUND_DEFAULTS = { cities: '', titles: '', sources: '', consent_max_days: 180, days: [0, 1, 2, 3, 4], from_hour: 10, to_hour: 18,
  daily_limit: 10, max_first_chars: 450, no_links_first: true };

export function cleanConditions(input = {}) {
  const c = { ...OUTBOUND_DEFAULTS, ...input };
  const num = (v, min, max, fallback) => Math.max(min, Math.min(Number.isFinite(Number(v)) && v !== '' ? Math.trunc(Number(v)) : fallback, max));
  const days = [...new Set((Array.isArray(c.days) ? c.days : []).map(Number))].filter(d => d >= 0 && d <= 6);
  const from = num(c.from_hour, LIMITS.quietEnd, LIMITS.quietStart - 1, OUTBOUND_DEFAULTS.from_hour);
  return {
    cities: String(c.cities || ''), titles: String(c.titles || ''), sources: String(c.sources || ''),
    consent_max_days: num(c.consent_max_days, 1, 365, 180), days: days.length ? days : OUTBOUND_DEFAULTS.days,
    from_hour: from, to_hour: num(c.to_hour, from + 1, LIMITS.quietStart, Math.max(18, from + 1)),
    daily_limit: num(c.daily_limit, 1, LIMITS.maxDailyCap, 10), max_first_chars: num(c.max_first_chars, 100, LIMITS.maxChars, 450),
    no_links_first: c.no_links_first !== false
  };
}

const listed = (value, list) => {
  const items = String(list || '').split(/[,،]/).map(norm).filter(Boolean);
  return !items.length || items.some(i => norm(value).includes(i));
};

export function matchTargeting(contact, c, now = new Date()) {
  const reasons = [];
  if (!listed(contact.city, c.cities)) reasons.push('المدينة خارج شروط الحملة');
  if (!listed(contact.title, c.titles)) reasons.push('المسمى الوظيفي خارج شروط الحملة');
  if (!listed(contact.consent_source, c.sources)) reasons.push('مصدر الموافقة خارج شروط الحملة');
  if ((now - Date.parse(contact.consent_date)) / 864e5 > c.consent_max_days) reasons.push(`الموافقة أقدم من ${c.consent_max_days} يوم`);
  return reasons;
}

export function checkFirstMessage(body, c) {
  const reasons = [];
  if (String(body).length > c.max_first_chars) reasons.push(`أول رسالة Outbound أطول من ${c.max_first_chars} حرف`);
  if (c.no_links_first && /https?:\/\/|www\.|wa\.me\//i.test(body)) reasons.push('ممنوع روابط في أول رسالة Outbound');
  return reasons;
}

const weekday = (now, timeZone) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(now));

function checkOutbound({ contact, campaignSentToday, now, timeZone, conditions }) {
  const reasons = matchTargeting(contact, conditions, now);
  const hour = localHour(now, timeZone);
  if (!conditions.days.includes(weekday(now, timeZone))) reasons.push('النهارده مش من أيام إرسال الحملة');
  if (hour < conditions.from_hour || hour >= conditions.to_hour) reasons.push(`ساعات الحملة من ${conditions.from_hour} إلى ${conditions.to_hour}`);
  if (campaignSentToday >= conditions.daily_limit) reasons.push(`وصلت حد الحملة اليومي (${conditions.daily_limit})`);
  return reasons;
}

// isReply: the customer wrote last, so this is an answer and not a new outreach.
export function checkSend({ contact, campaign, enrollment, number, sentToday, campaignSentToday = 0, isReply, now = new Date(), timeZone }) {
  const reasons = [];
  if (contact.opted_out) reasons.push('العميل طلب الإيقاف');
  // Someone who wrote first may be answered for 24 hours: their own recorded message is the basis. It never counts as campaign consent.
  // The same holds for a conversation left behind by a deleted campaign.
  const answering = (campaign.type === 'inbound' || campaign.status === 'deleted') && isReply && Boolean(enrollment.last_in_at) && now - new Date(enrollment.last_in_at) < 24 * 36e5;
  if (number.provider === 'linked') {
    const age = now - new Date(enrollment.last_in_at);
    if (isReply && !(enrollment.last_in_at && age >= 0 && age < 24 * 36e5)) reasons.push('انتهت مهلة الرد على الواتساب العادي');
    if (!isReply) {
      if (campaign.type === 'inbound' || enrollment.last_out_at) reasons.push('استنى رد العميل قبل أي متابعة');
      if (!linkedConsent(contact,now))
        reasons.push('مطلوب نص موافقة صريحة خلال آخر 90 يوم');
      if (sentToday >= 5) reasons.push('حد الواتساب العادي 5 محادثات جديدة في اليوم');
    }
  }
  if (!answering && !hasConsent(contact)) reasons.push('مفيش موافقة موثقة (المصدر والتاريخ)');
  if (campaign.status !== 'active' && !(campaign.status === 'deleted' && answering)) reasons.push('الحملة مش مفعلة');
  if (number.paused) reasons.push('الرقم موقوف');
  if (contact.number_id && contact.number_id !== number.id) reasons.push('العميل مرتبط برقم تاني، ومفيش تدوير أرقام');
  if (['won', 'lost', 'blocked'].includes(enrollment.status)) reasons.push('المحادثة مقفولة');
  if (!isReply) {
    const cap = Math.min(number.daily_cap, LIMITS.maxDailyCap);
    if (sentToday >= cap) reasons.push(`وصلت الحد اليومي للرقم (${cap})`);
    const h = localHour(now, timeZone);
    if (h >= LIMITS.quietStart || h < LIMITS.quietEnd) reasons.push('خارج ساعات الإرسال (10 صباحًا إلى 9 مساءً)');
    if (enrollment.last_out_at) {
      if (enrollment.followups >= Math.min(campaign.max_followups, LIMITS.maxFollowups)) reasons.push('خلصت المتابعات المسموحة');
      const hours = (now - new Date(enrollment.last_out_at)) / 36e5;
      if (hours < LIMITS.followupGapHours) reasons.push('لسه بدري على المتابعة (3 أيام على الأقل)');
    }
    if (campaign.type === 'outbound') reasons.push(...checkOutbound({ contact, campaignSentToday, now, timeZone,
      conditions: cleanConditions(JSON.parse(campaign.conditions || '{}')) }));
  }
  return reasons;
}

// Campaign health since the last manual resume. Returns a pause reason or null.
export function healthProblem({ contacted, replied, optedOut, blocked }) {
  if (blocked >= 2) return 'اتسجل بلوك أو بلاغ من عميلين';
  if (optedOut >= 2 && optedOut / Math.max(contacted, 1) >= 0.05) return 'نسبة طلبات الإيقاف 5% أو أكتر';
  if (contacted >= 30 && replied / contacted < 0.1) return 'نسبة الرد أقل من 10%، راجع الشريحة والرسالة';
  return null;
}
