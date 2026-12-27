const EVENT = { import: caption('استيراد عملاء'), reply: caption('رد من عميل'), opt_out: caption('طلب إيقاف'), handoff_needed: caption('محتاج تدخلك'), goal_reached: caption('تحقق الهدف'),
  lost: caption('محادثة اتقفلت'), blocked: caption('بلوك أو بلاغ'), campaign_auto_paused: caption('الحماية وقفت حملة'), webhook_error: caption('مشكلة في Webhook'),
  send_failed: caption('رسالة ما اتبعتتش'), number_auto_paused: caption('الحماية وقفت رقم'), inbound_needs_you: caption('رسالة محتاجاك'), draft_failed: caption('الوكيل ما قدرش يجهز رد'), meeting_booked: caption('اجتماع اتحجز'), sync_error: caption('مشكلة في المزامنة') };

const NS = 'http://www.w3.org/2000/svg';
function s(tagName, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tagName);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

// A number that counts up the first time the dashboard is opened.
function counter(value, animate, suffix = '') {
  const fmt = n => n.toLocaleString('en-US') + suffix;
  const el = h('b', {}, fmt(value));
  if (!animate || !value || matchMedia('(prefers-reduced-motion: reduce)').matches) return el;
  let start;
  const step = t => { start ??= t; const k = Math.min(1, (t - start) / 700); el.textContent = fmt(Math.round(value * k)); if (k < 1) requestAnimationFrame(step); };
  el.textContent = fmt(0); requestAnimationFrame(step);
  return el;
}

function line(values, color, w, hgt, max, extra = {}) {
  const x = i => values.length > 1 ? w - (i / (values.length - 1)) * w : w / 2; // right to left
  const points = values.map((v, i) => `${x(i)},${hgt - (v / max) * (hgt - 6) - 3}`);
  return s('path', { d: 'M' + points.join(' L'), fill: 'none', stroke: color, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, class: 'draw', ...extra });
}
const spark = (values, color) => s('svg', { viewBox: '0 0 200 34', preserveAspectRatio: 'none', class: 'spark' }, line(values.length ? values : [0], color, 200, 34, Math.max(1, ...values)));

function trend(days) {
  const max = Math.max(1, ...days.flatMap(d => [d.sent, d.replies]));
  const svg = s('svg', { viewBox: '0 0 600 190', preserveAspectRatio: 'none', role: 'img', 'aria-label': caption('الإرسال والردود بالأيام') });
  for (let i = 0; i < 4; i++) svg.append(s('line', { x1: 0, x2: 600, y1: 10 + i * 56, y2: 10 + i * 56, stroke: 'var(--line)' }));
  svg.append(line(days.map(d => d.sent), '#3ddc97', 600, 180, max), line(days.map(d => d.replies), '#f5b700', 600, 180, max));
  return svg;
}

const SHADES = ['#3ddc97', '#f5b700', '#f7f7f2', '#5b6660', 'rgba(61,220,151,.45)', 'rgba(245,183,0,.45)'];
function donut(rows) {
  const total = rows.reduce((n, r) => n + r.contacts, 0) || 1;
  let offset = 25;
  const svg = s('svg', { viewBox: '0 0 42 42' }, s('circle', { cx: 21, cy: 21, r: 15.9, fill: 'none', stroke: 'var(--panel2)', 'stroke-width': 6 }));
  rows.forEach((r, i) => {
    const part = (r.contacts / total) * 100;
    svg.append(s('circle', { cx: 21, cy: 21, r: 15.9, fill: 'none', stroke: SHADES[i % SHADES.length], 'stroke-width': 6, 'stroke-dasharray': `${part} ${100 - part}`, 'stroke-dashoffset': offset }));
    offset -= part;
  });
  return svg;
}
function ring(value, max) {
  const part = Math.min(100, pct(value, max));
  const svg = s('svg', { viewBox: '0 0 42 42', class: 'ring' }, s('circle', { cx: 21, cy: 21, r: 15.9, fill: 'none', stroke: 'var(--panel2)', 'stroke-width': 4 }),
    s('circle', { cx: 21, cy: 21, r: 15.9, fill: 'none', stroke: part >= 90 ? '#f5b700' : '#3ddc97', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-dasharray': `${part} ${100 - part}`, 'stroke-dashoffset': 25 }));
  const text = s('text', { x: 21, y: 24, 'text-anchor': 'middle', fill: 'var(--ink)', 'font-size': 9, 'font-weight': 700 });
  text.textContent = `${value}/${max}`; svg.append(text);
  return svg;
}

// What needs a decision now, most urgent first. Plain rules over the numbers on screen.
function decisions({ stats, campaigns, numbers, conversations, contacts }) {
  const out = [];
  const add = (title, why, label, page, extra, warn) => out.push({ title, why, label, page, extra, warn });
  const waiting = conversations.filter(c => c.status === 'replied' && !c.opted_out);
  numbers.filter(n => n.paused || n.quality === 'RED').forEach(n => add(`الرقم «${n.label}» واقف`, 'راجع السبب قبل ما تشغله', caption('افتح الحماية'), 'protection', {}, true));
  campaigns.filter(c => c.pause_reason).forEach(c => add(`الحماية وقفت «${c.name}»`, c.pause_reason, caption('راجع الحملة'), 'campaigns', {}, true));
  if (waiting.length) add(`${waiting.length} عميل رد ومستني`, 'كل ساعة تأخير بتبرد الفرصة، وبعد 24 ساعة محتاج قالب', caption('رد دلوقتي'), 'inbox', { filter: 'replied' }, true);
  if (stats.waiting) add(`${stats.waiting} رسالة مستنية موافقتك`, caption('راجعها وابعتها'), caption('افتح الموافقات'), 'queue');
  campaigns.filter(c => c.contacted >= 10 && c.replied / c.contacted < 0.15).forEach(c => add(`الرد ضعيف في «${c.name}»`, `${pct(c.replied, c.contacted)}% بس ردوا. غير الشريحة أو أول رسالة`, caption('عدل الحملة'), 'campaigns', { wizard: 3, campaign: c.id }, true));
  const good = campaigns.filter(c => c.contacted >= 2 && c.won).sort((a, b) => b.won / b.contacted - a.won / a.contacted)[0];
  if (good) add(`«${good.name}» أحسن حملة`, `${pct(good.won, good.contacted)}% حققوا الهدف. ضم ليها شريحة شبهها`, caption('ضم عملاء'), 'campaigns', { wizard: 2, campaign: good.id });
  const noConsent = contacts.filter(c => !c.opted_out && !(c.consent_source && c.consent_date)).length;
  if (noConsent) add(`${noConsent} ليد من غير موافقة`, 'مش هيدخلوا أي حملة لحد ما توثق موافقتهم', caption('شوفهم'), 'contacts', { kind: 'none' });
  return out.slice(0, 6);
}

pages.home = async () => {
  const [stats, campaigns, numbers, conversations, contacts] = [await api('stats'), await api('campaigns'), await api('numbers'), await api('conversations'), await api('contacts')];
  const fresh = !state.seenHome; state.seenHome = true;
  // Fourteen calendar days, quiet ones included.
  const byDay = Object.fromEntries(stats.daily.map(d => [d.day, d]));
  const days = Array.from({ length: 14 }, (_, i) => { const day = new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10); return byDay[day] || { day, sent: 0, replies: 0 }; });
  const contacted = campaigns.reduce((n, c) => n + c.contacted, 0), replied = campaigns.reduce((n, c) => n + c.replied, 0), won = campaigns.reduce((n, c) => n + c.won, 0);
  const pipeline = contacts.filter(c => !c.opted_out).reduce((n, c) => n + (Number(c.deal_value) || 0), 0);
  const actions = decisions({ stats, campaigns, numbers, conversations, contacts });
  const kpi = (title, ic, value, sub, values, color, suffix) => h('div', { class: 'card kpi' }, h('span', {}, icon(ic), title), counter(value, fresh, suffix), h('small', {}, sub), values && spark(values, color));
  const bar = (label, n, of) => h('div', {}, h('span', {}, label, h('b', {}, `${n} (${pct(n, of)}%)`)), h('div', { class: 'meter' }, h('i', { style: `width:${pct(n, of)}%` })));

  // Refresh quietly while the dashboard is open and nobody is typing.
  clearTimeout(state.refresh);
  state.refresh = setTimeout(() => { if (state.page === 'home' && !document.hidden && !document.querySelector('.drawer')) render(); }, 30000);

  return h('div', { class: fresh ? 'fresh' : '' },
    head(caption('لوحة القرار'), h('span', {}, h('span', { class: 'live' }), ` مباشر، بيتحدث كل 30 ثانية`),
      btn(caption('تنزيل النتائج'), async () => { if (state.demo) return toast('التنزيل متاح في التشغيل الحقيقي'); const { csv } = await api('export'); h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: 'results.csv' }).click(); }),
      btn(caption('حملة جديدة'), () => go('campaigns', { wizard: 1 }), 'go', 'plus')),
    h('div', { class: 'kpis', 'data-tour': 'kpis' },
      kpi(caption('رسائل اتبعتت'), 'send', stats.sent, caption('آخر 14 يوم'), days.map(d => d.sent), '#3ddc97'),
      kpi(caption('نسبة الرد'), 'chat', pct(replied, contacted), `${replied} من ${contacted} عميل`, days.map(d => d.replies), '#f5b700', '%'),
      kpi(caption('تحقق الهدف'), 'check', won, `${pct(won, contacted)}% من اللي اتواصلنا معاهم`),
      kpi(caption('قيمة الفرص'), 'bolt', pipeline, 'مجموع القيمة المسجلة على الليدز')),
    h('h2', { style: 'margin-top:20px;font-size:17px' }, caption('قرارات مطلوبة منك دلوقتي')),
    h('div', { class: 'decide', 'data-tour': 'decisions' }, actions.length ? actions.map(a => h('div', { class: 'action' + (a.warn ? ' warn' : '') },
      h('b', {}, a.title), h('span', { class: 'muted' }, a.why), btn(a.label, () => go(a.page, a.extra), 'sm' + (a.warn ? ' go' : '')))) : h('div', { class: 'action' }, h('b', {}, caption('كله تمام')), h('span', { class: 'muted' }, caption('مفيش حاجة مستنياك')))),
    h('div', { class: 'two' },
      h('div', { class: 'stack' },
        card(caption('حركة الإرسال والردود'), h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'dot', style: 'background:#3ddc97' }), caption('اتبعت')), h('span', {}, h('i', { class: 'dot', style: 'background:#f5b700' }), caption('ردود'))),
          h('div', { class: 'chartbox' }, trend(days)), h('div', { class: 'row muted', style: 'justify-content:space-between' }, h('span', {}, days[0].day.slice(5)), h('span', {}, days.at(-1).day.slice(5)))),
        card(caption('أداء الحملات'), h('div', { class: 'wrap' }, h('table', {}, h('thead', {}, h('tr', {}, [caption('الحملة'), caption('الحالة'), caption('اتواصلنا'), caption('نسبة الرد'), caption('الهدف')].map(x => h('th', {}, x)))),
          h('tbody', {}, campaigns.map(c => h('tr', {}, h('td', {}, c.name), h('td', {}, tag(STATUS[c.status], c.status === 'active' ? 'ok' : '')), h('td', {}, String(c.contacted)),
            h('td', {}, h('div', { class: 'row' }, h('div', { class: 'meter', style: 'width:80px' }, h('i', { style: `width:${pct(c.replied, c.contacted)}%` })), `${pct(c.replied, c.contacted)}%`)), h('td', {}, String(c.won)))))))),
        card('الليدز جاية منين وأنهي مصدر بيكسب', h('div', { class: 'donut' }, donut(stats.sources),
          h('div', { class: 'wrap', style: 'flex:1' }, h('table', {}, h('thead', {}, h('tr', {}, [caption('المصدر'), caption('ليدز'), caption('ردوا'), caption('كسبنا')].map(x => h('th', {}, x)))),
            h('tbody', {}, stats.sources.map((r, i) => h('tr', {}, h('td', {}, h('i', { class: 'dot', style: `background:${SHADES[i % SHADES.length]}` }), r.source), h('td', {}, String(r.contacts)), h('td', {}, String(r.replied)), h('td', {}, String(r.won)))))))))),
      h('div', { class: 'stack' },
        card(caption('قمع التحويل'), h('div', { class: 'funnel' }, bar(caption('كل الليدز'), contacts.length, contacts.length), bar(caption('اتواصلنا معاهم'), contacted, contacts.length), bar(caption('ردوا'), replied, contacts.length), bar(caption('حققوا الهدف'), won, contacts.length))),
        card(caption('استهلاك الأرقام النهارده'), h('div', { class: 'gauges' }, numbers.map(n => h('div', {}, ring(n.sent_today, n.daily_cap), h('div', {}, n.label), tag(n.paused ? caption('واقف') : caption('شغال'), n.paused ? 'warn' : 'ok'))))),
        card(caption('مين رد وماحدش رد عليه'), conversations.filter(c => c.status === 'replied' || c.status === 'drafted').slice(0, 5).map(c => h('button', { class: 'conv', onclick: () => go('inbox', { conv: c.id }) }, h('b', {}, c.name || c.phone), h('span', {}, c.last_message || '')))),
        card(h('span', {}, h('span', { class: 'live' }), caption(' آخر النشاط')), stats.events.slice(0, 6).map(e => h('div', { class: 'list-row' }, tag(EVENT[e.type] || e.type, e.type.includes('paused') || e.type === 'send_failed' ? 'warn' : ''),
          h('span', { class: 'muted' }, new Date(e.created_at).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))))))));
};
