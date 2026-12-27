// Integrations (Composio catalog), and settings: model provider, WhatsApp numbers, brand and region.
const brand = (name, logo, slug) => {
  const bundled = typeof TOOL_LOGOS !== 'undefined' && TOOL_LOGOS[slug];
  const src = logo?.startsWith('/') ? logo : bundled;
  if (!src) return h('span', { class: 'brand' }, name.slice(0, 2));
  const img = h('img', { src, alt: '' });
  img.addEventListener('error', () => (bundled && img.src !== bundled ? (img.src = bundled) : img.replaceWith(name.slice(0, 2))));
  return h('span', { class: 'brand' }, img);
};
const META = ['whatsapp', 'facebook', 'instagram', 'metaads', 'facebook_ads'];

// What the connected tools actually do.
function syncCard(settings, connected) {
  const need = slug => !connected.includes(slug) && tag(caption('اربط الأداة الأول'), 'warn');
  const slack = input(settings.slack_channel, { dir: 'ltr', placeholder: '#sales' });
  const push = select([['', caption('لأ')], ['on', 'أيوه، تلقائي مع كل رد وتحقق هدف']], settings.hubspot_push);
  const row = (slug, title, what, ...controls) => h('div', { class: 'item' }, h('div', { class: 'row' }, brand(title, '', slug), h('b', {}, title), need(slug)), h('p', { class: 'muted' }, what), controls);
  const done = text => async () => { toast(text); await render(); };
  return card(caption('المزامنة والإجراءات'),
    row('hubspot', 'HubSpot', 'استيراد جهات الاتصال (من غير موافقة لحد ما توثقها)، وإرسال اللي ردوا للـ CRM.', field(caption('إرسال تلقائي للـ CRM'), push),
      h('div', { class: 'row' }, btn(caption('حفظ'), async () => { await api('settings', 'PUT', { hubspot_push: push.value }); await done(caption('اتحفظ'))(); }, 'sm'),
        btn(caption('استورد من HubSpot'), async () => { const r = await api('sync/hubspot/import', 'POST', {}); await done(`اتسجل ${r.imported} من HubSpot`)(); }, 'sm go', null, 'hubspot-import'),
        btn(caption('ابعت اللي ردوا'), async () => { const r = await api('sync/hubspot/push', 'POST', {}); toast(`اتبعت ${r.pushed}${r.failed ? '، وفشل ' + r.failed : ''}`); }, 'sm'))),
    row('googlesheets', 'Google Sheets', tr('اختار الشيت والأعمدة بنفسك. مش محتاج قالب معين.', 'Choose the sheet and match its columns. No template needed.'), btn(tr('هات ليدز من الشيت', 'Get leads from a sheet'), () => go('contacts', { leadSource: 'googlesheets' }), 'sm go')),
    h('div', { class: 'item' }, h('b', {}, tr('ليدز من CRM تاني', 'Leads from another CRM')), h('p', { class: 'muted' }, tr('Salesforce وZoho وPipedrive وOdoo وAttio وClose وAirtable: اربط الأداة من فوق، وبعدها هات الليدز.', 'Salesforce, Zoho, Pipedrive, Odoo, Attio, Close and Airtable: connect the tool above, then get the leads.')), btn(tr('هات ليدز', 'Get leads'), () => go('contacts'), 'sm go')),
    row('slack', 'Slack', 'تنبيه في القناة لما عميل يرد أو يحتاجك أو الهدف يتحقق.', field(caption('القناة'), slack), btn(caption('حفظ'), async () => { await api('settings', 'PUT', { slack_channel: slack.value }); toast(caption('اتحفظ')); }, 'sm')),
    row('googlecalendar', 'Google Calendar', 'احجز اجتماع بميعاد وMeet من جوه المحادثة، بزرار "احجز اجتماع".'),
    row('whatsapp', 'WhatsApp', 'الإرسال من رقمك المربوط في Composio: اختار "عن طريق Composio" وإنت بتربط الرقم. استقبال الردود محتاج Webhook من Meta.', btn(caption('اربط رقم'), addNumber, 'sm')));
}

// Any system at all: it can push leads in with an API key, and be called on any event.
function anyCard(data) {
  const name = input('', { placeholder: caption('اسم النظام') }), shown = h('div');
  const origin = location.protocol === 'https:' ? location.origin : 'https://your-domain';
  const rname = input('', { placeholder: caption('مثال: ابعت للـ ERP') }), event = select(Object.entries(data.events));
  const kind = select([['http', caption('أي API أو Webhook')], ['composio', caption('أي أمر من Composio')]]), target = input('', { dir: 'ltr', placeholder: 'https://...  أو  SLACK_SEND_MESSAGE' });
  const headers = area('', { dir: 'ltr', rows: 2, placeholder: '{"Authorization":"Bearer ..."}' }), body = area('{"name":"{{name}}","phone":"{{phone}}"}', { dir: 'ltr', rows: 4 });
  return card(caption('اربط أي نظام'),
    h('h2', {}, caption('نظام بيبعتلنا ليدز')), h('p', { class: 'muted', dir: 'ltr' }, `POST ${origin}${workspacePrefix()}/api/v1/leads`),
    data.keys.map(k => h('div', { class: 'list-row' }, h('b', {}, k.name), h('span', { class: 'muted' }, k.last_used ? caption('اتستخدم') : caption('لسه')), btn(caption('امسح'), async () => { await api(`connect/keys/${k.id}/delete`, 'POST', {}); await render(); }, 'sm'))),
    h('div', { class: 'row' }, h('div', { style: 'flex:1' }, name), btn(caption('اعمل API Key'), async () => {
      const { key } = await api('connect/keys', 'POST', { name: name.value });
      shown.replaceChildren(h('div', { class: 'banner' }, 'انسخه دلوقتي، مش هيظهر تاني:', h('code', { dir: 'ltr', style: 'overflow-wrap:anywhere' }, key)));
    }, 'go sm', null, 'make-key')), shown,
    h('h2', { style: 'margin-top:18px' }, caption('لما يحصل حدث، ابعت لأي مكان')),
    data.automations.map(a => h('div', { class: 'list-row' }, h('b', {}, a.name), tag(data.events[a.event]), h('span', { class: 'muted', dir: 'ltr', style: 'overflow-wrap:anywhere;min-width:0' }, a.target), a.last_status && tag(a.last_status, a.last_status === 'تم' ? 'ok' : 'warn'),
      btn(caption('امسح'), async () => { await api(`connect/automations/${a.id}/delete`, 'POST', {}); await render(); }, 'sm'))),
    h('div', { class: 'fields' }, field(caption('اسم القاعدة'), rname), field(caption('لما يحصل'), event), field(caption('النوع'), kind), field(caption('الرابط أو اسم الأمر'), target),
      h('div', { class: 'wide' }, field('Headers (للـ API بس)', headers)), h('div', { class: 'wide' }, field(`البيانات. المتغيرات: ${data.fields.map(f => `{{${f}}}`).join(' ')}`, body))),
    btn(caption('ضيف القاعدة'), async () => { await api('connect/automations', 'POST', { name: rname.value, event: event.value, kind: kind.value, target: target.value, headers: headers.value, body: body.value }); toast(caption('اتضافت')); await render(); }, 'go', 'plus', 'add-rule'));
}

pages.integrations = async () => {
  const [settings, data] = [await api('settings'), await api('integrations')];
  const key = input('', { type: 'password', placeholder: settings.composio_key_saved ? caption('محفوظ، سيبه فاضي') : 'ak_...', dir: 'ltr' });
  const user = input(settings.composio_user, { dir: 'ltr' });
  const webhook = input('', { dir:'ltr',type:'password',placeholder:settings.webhook_saved?tr('محفوظ. الحفظ فارغًا يوقف الربط','Saved. Save blank to disconnect'):'https://' });
  const search = input(state.tool || '', { placeholder: `دور في ${data.toolkits.length} أداة` });
  const categories = [...new Set(data.toolkits.flatMap(t => t.categories))].sort();
  const category = state.category || '', only = Boolean(state.onlyConnected);
  const grid = h('div', { class: 'tiles' }), more = h('div');
  const connect = async t => {
    const { url } = await api('integrations/connect', 'POST', { slug: t.slug });
    if (state.demo) return toast(`في التشغيل الحقيقي بتفتح صفحة ${t.name} وتوافق`);
    more.replaceChildren(h('div', { class: 'banner' }, `كمل ربط ${t.name}:`, h('a', { class: 'btn go', href: url, target: '_blank', rel: 'noopener' }, caption('افتح صفحة الربط'))));
    more.scrollIntoView({ block: 'center' });
  };
  const tile = t => {
    const linked = data.connected.includes(t.slug);
    return h('div', { class: 'tile' + (linked ? ' on' : '') }, h('div', { class: 'row' }, brand(t.name, state.demo ? '' : t.logo, t.slug), h('b', { dir: 'ltr' }, t.name)),
      h('span', { class: 'muted' }, t.categories[0] || ''), linked ? tag(caption('مربوط'), 'ok') : btn(caption('اربط'), () => connect(t), 'sm'));
  };
  let limit = 60;
  const fill = () => {
    state.tool = search.value;
    const q = search.value.trim().toLowerCase();
    const rows = data.toolkits.filter(t => (!category || t.categories.includes(category)) && (!only || data.connected.includes(t.slug)) && (!q || `${t.name} ${t.slug} ${t.description} ${t.categories.join(' ')}`.toLowerCase().includes(q)));
    grid.replaceChildren(...rows.slice(0, limit).map(tile), ...(rows.length > limit ? [btn(`اعرض المزيد (${rows.length - limit})`, () => { limit += 60; fill(); })] : []), ...(rows.length ? [] : [empty(caption('مفيش أداة بالاسم ده'))]));
  };
  search.addEventListener('input', () => { limit = 60; fill(); }); fill();
  const meta = data.toolkits.filter(t => META.includes(t.slug));
  return [head(caption('الربط'), 'اربط أنظمة الشركة من مكان واحد عن طريق Composio'),
    card(caption('مفتاح Composio'), h('p', { class: 'muted' }, 'خده من لوحة Composio. البيانات بتتحرك لما تضغط، أو لما تشغل المزامنة التلقائية بنفسك.'),
      h('div', { class: 'fields' }, field('API Key', key), field(caption('معرف المستخدم في Composio'), user)),
      btn(caption('حفظ'), async () => { await api('settings', 'PUT', { composio_api_key: key.value, composio_user: user.value }); toast(caption('اتحفظ')); await render(); }, 'go')),
    !data.configured ? card(null, empty('احفظ المفتاح علشان يظهر كل الأدوات المتاحة على Composio')) : [
      meta.length ? h('div', { style: 'margin-top:14px' }, card(caption('Meta وواتساب'), h('p', { class: 'muted' }, 'ربط حسابات Meta من Composio. رقم WhatsApp المربوط هنا تقدر تبعت منه من الإعدادات.'), h('div', { class: 'tiles' }, meta.map(tile)))) : null,
      h('div', { style: 'margin-top:14px', 'data-tour': 'catalog' }, card(caption('كل الأدوات'), more, h('div', { class: 'row', style: 'margin-bottom:10px' }, h('div', { style: 'flex:1;min-width:220px' }, search),
        h('button', { class: 'chip' + (only ? ' on' : ''), onclick: () => go('integrations', { onlyConnected: !only }) }, `المربوط ${data.connected.length}`)),
        h('div', { class: 'choices' }, [['', caption('كل التصنيفات')], ...categories.map(c => [c, `${c} ${data.toolkits.filter(t => t.categories.includes(c)).length}`])].map(([v, l]) => h('button', { class: 'chip' + (category === v ? ' on' : ''), onclick: () => go('integrations', { category: v }) }, l))), grid))],
    data.configured ? h('div', { style: 'margin-top:14px', 'data-tour': 'sync' }, syncCard(settings, data.connected)) : null,
    h('div', { style: 'margin-top:14px', 'data-tour': 'anything' }, anyCard(await api('connect'))),
    h('div', { style: 'margin-top:14px' }, card(caption('Webhook مباشر'), h('p', { class: 'muted' }, 'يبعت أحداث الردود وتحقق الهدف لـ n8n أو Make أو الـ CRM.'), field(caption('الرابط'), webhook), btn(caption('حفظ'), async () => { await api('settings', 'PUT', { webhook_url: webhook.value }); webhook.value=''; toast(caption('اتحفظ')); })))];
};

const REGIONS = [['all', caption('الكل')], ['west', caption('أمريكي وأوروبي')], ['cn', caption('صيني')], ['other', caption('محلي ومخصص')]];
function modelsCard(settings, providers) {
  const region = state.region || 'all';
  const of = p => p.region === 'cn' ? 'cn' : ['ollama', 'custom'].includes(p.id) ? 'other' : 'west';
  const chosen = providers.find(p => p.id === settings.provider) || providers[0];
  const model = input(settings.model, { dir: 'ltr', placeholder: caption('اسم الموديل') }), key = input('', { type: 'password', placeholder: settings.llm_key_saved ? caption('محفوظ، سيبه فاضي') : '' });
  const base = input(settings.llm_base_url || chosen.base || '', { dir: 'ltr' }), list = h('div', { class: 'choices' });
  const save = async () => { await api('settings', 'PUT', { model: model.value, llm_api_key: key.value, llm_base_url: base.value === (chosen.base || '') ? '' : base.value }); toast(caption('اتحفظ')); };
  const logo = id => id === 'custom' ? '' : asset(`/logos/${id === 'anthropic' ? 'claude' : id}.svg`);
  return card(caption('مزود الموديل'),
    h('div', { class: 'choices' }, REGIONS.map(([v, l]) => h('button', { class: 'chip' + (region === v ? ' on' : ''), onclick: () => go('settings', { region: v }) }, l))),
    h('div', { class: 'tiles', 'data-tour': 'providers' }, providers.filter(p => region === 'all' || of(p) === region).map(p => h('button', { class: 'tile' + (p.id === settings.provider ? ' on' : ''), onclick: async () => { await api('settings', 'PUT', { provider: p.id, model: '', llm_base_url: '' }); await render(); } },
      h('div', { class: 'row' }, brand(p.label, logo(p.id)), h('b', {}, p.label))))),
    h('h2', { style: 'margin-top:16px' }, `إعداد ${chosen.label}`),
    h('div', { class: 'fields' }, field(caption('مفتاح API'), key), field(caption('الموديل'), model), !['anthropic', 'gemini'].includes(chosen.id) && field(caption('رابط المزود'), base)), list,
    h('div', { class: 'row' }, btn(caption('حفظ'), async () => { await save(); await render(); }, 'go'),
      btn(caption('هات الموديلات المتاحة'), async () => { await save(); const r = await api('llm/models', 'POST', {}); list.replaceChildren(...(r.models.length ? r.models.map(m => h('button', { class: 'chip' + (model.value === m ? ' on' : ''), dir: 'ltr', onclick: e => { model.value = m; list.querySelectorAll('.on').forEach(x => x.classList.remove('on')); e.currentTarget.classList.add('on'); } }, m)) : [tag('المزود ما رجعش قايمة، اكتب الاسم')])); }, '', 'spark', 'models'),
      btn(caption('اختبر الاتصال'), async () => { await save(); toast(caption('شغال: ') + (await api('llm/test', 'POST', {})).reply.slice(0, 80)); })));
}

// Submits the ready-made reply-button templates to Meta for review.
async function starterForm(number) {
  const { company } = await api('settings');
  const fields = { prefix: input('', { dir: 'ltr', placeholder: 'company_name' }), sender: input('', { placeholder: caption('اسمك') }),
    company: input(company || '', { placeholder: caption('اسم الشركة') }), footer: input('', { maxlength: 60, placeholder: caption('اختياري: شعار قصير') }) };
  const out = h('div');
  drawer(caption('قوالب جاهزة بأزرار رد'), h('div', {},
    h('p', { class: 'muted' }, '7 قوالب للناس اللي بينكم تواصل، كلها بزرار "إيقاف الرسائل". Meta بتراجعها قبل ما تظهر في الحملات.'),
    field('اسم مختصر للقوالب (إنجليزي)', fields.prefix), field(caption('اسم المرسل'), fields.sender), field(caption('اسم الشركة'), fields.company), field(caption('سطر أسفل الرسالة'), fields.footer),
    btn(caption('قدمها لـ Meta'), async () => {
      const { results } = await api(`numbers/${number.id}/templates`, 'POST', Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.value])));
      out.replaceChildren(...results.map(r => h('p', { class: 'muted' }, `${r.name}: ${r.error || r.status}`)));
    }, 'go', 'check'), out));
}

function removeNumber(number) {
  close = drawer(caption('حذف الرقم'), h('div', {}, h('p', {}, number.label), h('p', { class: 'muted', dir: 'ltr' }, number.phone),
    h('p', {}, 'الرقم هيتشال من الأداة نهائياً، ومفيش رجوع. حساب WhatsApp نفسه مش هيتأثر.'),
    btn(caption('احذف الرقم'), async () => { await api(`numbers/${number.id}`, 'DELETE'); close(); toast(caption('الرقم اتحذف')); await render(); }, 'go', 'check', 'delete-number')));
}
function renameNumber(number) {
  const label = input(number.label, { maxlength: 60, placeholder: caption('مثال: رقم المبيعات') });
  let close;
  close = drawer(caption('اسم الرقم'), h('div', {}, h('p', { class: 'muted', dir: 'ltr' }, number.phone), field('الاسم اللي هيظهر على المحادثات', label),
    btn(caption('احفظ الاسم'), async () => { await api(`numbers/${number.id}/label`, 'POST', { label: label.value }); close(); toast(caption('الاسم اتغير')); await render(); }, 'go', 'check')));
}

function addNumber() {
  const owner = state.user?.role === 'owner';
  let mode = '';
  const box = h('div');
  const label = input('', { placeholder: caption('مثال: رقم المبيعات') }), phone = input('', { dir: 'ltr', placeholder: '01xxxxxxxxx' }), cap = input('20', { type: 'number', min: 1, max: 50 });
  const pnid = input('', { dir: 'ltr' }), waba = input('', { dir: 'ltr' }), access = input('', { type: 'password' });
  const save = close => btn(caption('اربط الرقم'), async () => {
    const saved = await api(owner ? 'numbers' : 'my-cloud', 'POST', { label: label.value, phone: phone.value, daily_cap: cap.value, provider: mode, phone_number_id: pnid.value, waba_id: waba.value, access_token: access.value });
    close(); toast(saved.warning || caption('الرقم اتربط')); await render();
  }, 'go', 'check', 'save-number');
  const options = [
    ['cloud',tr('WhatsApp Cloud API الرسمي','Official WhatsApp Cloud API'),
      tr('إرسال واستقبال رسمي من Meta. يحتاج حساب Business ومفاتيح API.','Official Meta messaging; requires a Business account and API credentials.')],
    ['linked',tr('واتساب عادي أو Business — QR غير رسمي','Personal or Business app — unofficial QR'),
      tr('ربط أجهزة WhatsApp Web. يحتاج Worker دائم على الجهاز أو VPS وقد يعرّض الرقم للتقييد.','WhatsApp Web pairing. Requires a persistent local/VPS worker; restrictions remain possible.')],
    ['qr',tr('WhatsApp Business App عبر Meta','WhatsApp Business App via Meta'),
      tr('تسجيل Meta الرسمي باستخدام Embedded Signup، للحسابات المؤهلة فقط.','Official Meta Embedded Signup for eligible accounts.')],
    ['manual',tr('تشغيل يدوي بدون API','Manual, no API'),
      tr('جهّز الرسالة وافتح واتساب لإرسالها يدويًا.','Prepare a message and open WhatsApp to send it yourself.')],
    ['composio',tr('Composio Integration','Composio Integration'),
      tr('استخدم حسابك المتصل بـ Composio.','Use your own connected Composio account.')]]
    .filter(([option]) => option==='linked' ? !state.demo : owner || option==='cloud');
  let close;
  const paint = () => {
    const common = h('div', { class: 'fields' }, field(caption('اسم الرقم'), label), field(caption('رقم الواتساب'), phone), owner ? field('محادثات جديدة في اليوم (حتى 50)',cap) : tag('حد الرقم 10 محادثات جديدة يوميًا'));
    box.replaceChildren(...[h('div', { class: 'tiles' }, options.map(([v, t, d]) => h('button', { class: 'tile' + (mode === v ? ' on' : ''), onclick: () => { mode = v; paint(); } }, h('b', {}, t), h('span', { class: 'muted' }, d)))),
      mode === 'linked' ? linkedPanel() : null,
      mode === 'manual' ? h('div', {}, common, save(close)) : null,
      mode === 'cloud' ? h('div', {}, h('ol', {}, ['افتح developers.facebook.com واعمل App من نوع Business', 'ضيف منتج WhatsApp وسجل الرقم', 'انسخ Phone Number ID و WhatsApp Business Account ID واعمل Access Token دائم'].map(x => h('li', {}, x))),
        common, h('div', { class: 'fields' }, field('Phone Number ID', pnid), field('WhatsApp Business Account ID', waba), field('Access Token', access)), save(close)) : null,
      mode === 'qr' ? qrSignup(label, cap, () => close()) : null,
      mode === 'composio' ? h('div', {}, common, h('div', { class: 'fields' }, field('Phone Number ID', pnid), field('WhatsApp Business Account ID (للقوالب)', waba)), save(close)) : null].filter(Boolean));
  };
  close = drawer(caption('ربط رقم واتساب'), box);
  paint();
}

// Meta's Embedded Signup with WhatsApp Business App onboarding. Meta shows the QR; this page never does.
function qrSignup(label, cap, close) {
  const appId = input('', { dir: 'ltr' }), configId = input('', { dir: 'ltr' }), secret = input('', { type: 'password' });
  const status = h('p', { class: 'muted' });
  const old = select([['new', caption('الجديد بس')], ['all', 'الجديد والقديم (لحد 6 شهور، من غير الجروبات)']], 'new');
  api('settings').then(s => { appId.value = s.meta_app_id || ''; configId.value = s.meta_config_id || ''; if (s.wa_secret_saved) secret.placeholder = caption('محفوظ، سيبه فاضي'); });
  const start = async () => {
    await api('settings', 'PUT', { meta_app_id: appId.value.trim(), meta_config_id: configId.value.trim(), wa_app_secret: secret.value });
    if (state.demo) {
      await api('numbers', 'POST', { label: label.value || caption('رقم مربوط بـ QR'), phone: '201000000555', daily_cap: cap.value, provider: 'cloud' });
      close(); toast('محاكاة: في التشغيل الحقيقي Meta بتعرض QR تمسحه من التطبيق'); return render();
    }
    if (location.protocol !== 'https:') throw new Error('تسجيل Meta بيشتغل على رابط HTTPS بس');
    if (!appId.value || !configId.value) throw new Error('اكتب App ID و Configuration ID');
    await loadFacebook(appId.value.trim(), (await api('settings')).graph_version);
    status.textContent = 'كمل في نافذة Meta: اختار "WhatsApp Business App" وامسح الـ QR.';
    let code = '', waba = '';
    const finish = async () => {
      if (!code || !waba) return;
      window.removeEventListener('message', listen);
      const saved = await api('signup/finish', 'POST', { code, waba_id: waba, label: label.value, daily_cap: cap.value, sync_history: old.value === 'all' });
      close(); toast(saved.warning || caption('الرقم اتربط')); await render();
    };
    const listen = event => {
      if (!/^https:\/\/([\w-]+\.)?facebook\.com$/.test(event.origin)) return;
      let data; try { data = JSON.parse(event.data); } catch { return; }
      if (data.type !== 'WA_EMBEDDED_SIGNUP') return;
      if (data.event?.startsWith('FINISH')) { waba = data.data?.waba_id || ''; finish().catch(e => (status.textContent = e.message)); }
      else if (data.event === 'CANCEL' || data.event === 'ERROR') status.textContent = caption('التسجيل ما كملش');
    };
    window.addEventListener('message', listen);
    window.FB.login(r => { code = r.authResponse?.code || ''; code ? finish().catch(e => (status.textContent = e.message)) : (status.textContent = caption('ما وافقتش على الربط')); },
      { config_id: configId.value.trim(), response_type: 'code', override_default_response_type: true, extras: { setup: {}, featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3' } });
  };
  return h('div', {}, h('ol', {}, ['في developers.facebook.com: ضيف منتج Facebook Login for Business واعمل Configuration من نوع WhatsApp Embedded Signup',
    'ضيف دومين الأداة في Allowed domains و Valid OAuth redirect URIs', 'التطبيق لازم يكون Live وحسابك Tech Provider أو Solution Partner'].map(x => h('li', {}, x))),
    h('div', { class: 'fields' }, field('App ID', appId), field('Configuration ID', configId), field('App Secret', secret), field(caption('المحادثات'), old)),
    h('p', { class: 'muted' }, 'للمزامنة والرسايل اللي بتبعتها من الموبايل: اشترك في حقول history و smb_app_state_sync و smb_message_echoes في Webhook التطبيق.'), status,
    btn(caption('افتح تسجيل Meta وامسح QR'), start, 'go', 'check', 'qr-start'));
}

function loadFacebook(appId, version) {
  if (window.FB) return Promise.resolve();
  return new Promise((resolve, reject) => {
    window.fbAsyncInit = () => { window.FB.init({ appId, autoLogAppEvents: false, xfbml: true, version }); resolve(); };
    const script = h('script', { src: 'https://connect.facebook.net/en_US/sdk.js', async: true, crossorigin: 'anonymous' });
    script.addEventListener('error', () => reject(new Error(caption('ما قدرناش نحمل Facebook SDK'))));
    document.body.append(script);
  });
}

// Logos are resized in the browser so any picture stays small. Colors and type stay the brand's.
function readLogo(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { const k = Math.min(1, 360 / img.width, 140 / img.height), c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) }); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); resolve(c.toDataURL('image/png')); };
    img.onerror = () => reject(new Error(caption('الملف مش صورة')));
    const reader = new FileReader(); reader.onload = () => (img.src = reader.result); reader.readAsDataURL(file);
  });
}

pages.settings = async () => {
  const [settings, providers, numbers] = [await api('settings'), await api('providers'), await api('numbers')];
  const owner = state.user?.role === 'owner';
  if (['viewer','custom'].includes(state.user?.role)) return [head(caption('الإعدادات'),'حساب المشاهدة ما يقدرش يربط رقم')];
  const linked = state.demo ? null : await api('linked');
  const session = !linked || linked.state==='disabled' ? null : card(caption('جلسة واتساب العادي'),
    h('div',{class:'row'},linked.state==='ready' ? tag(caption('متصل • ')+linked.phone,'ok') :
      tag(({off:caption('مش مربوط'),pending:caption('جاري الربط'),qr:caption('الكود جاهز'),closing:caption('جاري الفصل'),offline:caption('الخدمة غير متاحة')})[linked.state] || caption('مطلوب إعادة الربط'),'warn'),
      btn(caption('إدارة الجلسة'),()=>drawer(caption('واتساب عادي بـ QR'),linkedPanel()),'sm')),
    h('p',{class:'muted'},caption('5 محادثات جديدة يوميًا بحد أقصى. وثّق نص الموافقة ومصدرها وتاريخها خلال آخر 90 يوم. ممنوع المتابعة قبل الرد. الحظر يظل ممكن. أثناء الفصل راجع الأجهزة المرتبطة على تليفونك.')));
  if (!owner) return [head(caption('أرقامي'),'اربط رقم شغل خاص بحسابك. إعدادات Webhook المشتركة عند المالك.',btn(caption('ربط رقم'),addNumber,'go','plus')),
    session, ...numbers.filter(n=>n.managed_by===state.user.id).map(n=>card(n.label,tag(n.provider==='linked'?caption('واتساب عادي'):'Cloud API'),replyControls(n),
      btn(n.paused?caption('شغّل الرقم'):caption('إيقاف طوارئ'),async()=>{await api('numbers/'+n.id+'/pause','POST',{paused:!n.paused});await render();},'sm')))];
  const section = state.section || 'numbers';
  const secret = input('', { type: 'password', placeholder: settings.wa_secret_saved ? caption('محفوظ، سيبه فاضي') : '' }), verify = input('', { type:'password', dir:'ltr', placeholder:settings.wa_verify_saved?caption('محفوظ، سيبه فاضي'):'' });
  const cc = input(settings.country_code, { dir: 'ltr' }), tz = input(settings.timezone, { dir: 'ltr' }), booking = input(settings.booking_link, { dir: 'ltr' }), optout = input(settings.opt_out_line);
  const save = body => async () => { await api('settings', 'PUT', body()); toast(caption('اتحفظ')); await render(); };
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
  file.addEventListener('change', async () => { try { await save(() => ({}))(); await api('settings', 'PUT', { company_logo: await readLogo(file.files[0]) }); await render(); } catch (e) { toast(e.message); } });
  const body = {
    numbers: () => [session,card(caption('أرقام الواتساب'), numbers.map(n => h('div', { class: 'list-row' }, brand(n.label, ''), h('div', {}, h('b', {}, n.label), h('div', { class: 'muted', dir: 'ltr' }, n.phone)),
      replyControls(n),tag(n.provider === 'linked' ? caption('واتساب عادي') : n.provider === 'manual' ? caption('يدوي') : n.provider === 'composio' ? caption('عبر Composio') : caption('إرسال مباشر'), n.provider === 'manual' ? '' : 'ok'), tag(`حد ${n.daily_cap}`), n.sync_status && tag(n.sync_status === 'declined' ? caption('رفض مشاركة القديم') : n.sync_status === 'requested' ? caption('المزامنة اتطلبت') : `مزامنة القديم ${n.sync_status.split(':')[1]}%`, n.sync_status === 'declined' ? 'warn' : 'ok'), n.paused && tag(caption('واقف'), 'warn'),
      btn(caption('غير الاسم'), () => renameNumber(n), 'sm'),
      n.provider === 'cloud' && btn(caption('قوالب جاهزة'), () => starterForm(n), 'sm'),
      n.provider === 'cloud' && btn(caption('فعّل استقبال الردود'), async () => { await api(`numbers/${n.id}/subscribe`, 'POST', {}); toast(caption('استقبال الردود اتفعّل')); }, 'sm'),
      owner && n.provider!=='linked' && btn(caption('حذف'), () => removeNumber(n), 'sm'))),
      !numbers.length && empty(caption('لسه مفيش أرقام')), btn(caption('ربط رقم'), addNumber, 'go', 'plus', 'add-number')),
      card(caption('استقبال الردود (Cloud API)'), h('p', { class: 'muted' }, 'حط الرابط ده في إعدادات Webhook للتطبيق واشترك في حقل messages.'), h('p', { dir: 'ltr' }, (location.protocol === 'https:' ? location.origin : 'https://your-domain') + workspacePrefix() + '/webhook'),
        h('div', { class: 'fields' }, field('Verify Token (كلمة تختارها)', verify), field('App Secret', secret)), btn(caption('حفظ'), save(() => ({ wa_verify_token: verify.value, wa_app_secret: secret.value })), 'go'))],
    models: () => modelsCard(settings, providers),
    company: () => [card(caption('لوجو الشركة'), h('p', { class: 'muted' }, 'بيظهر جنب صورة نادر العوضي. الألوان والخط ثابتين.'), settings.company_logo ? h('img', { src: settings.company_logo, alt: '', style: 'max-height:80px;background:var(--off);padding:8px;border-radius:8px;margin-bottom:10px;display:block' }) : null, file,
      settings.company_logo ? btn(caption('شيل اللوجو'), save(() => ({ company_logo: '' })), 'sm') : null),
      card(caption('المنطقة والرسائل'), h('div', { class: 'fields' }, field(caption('كود الدولة'), cc), field(caption('المنطقة الزمنية'), tz), field(caption('رابط الحجز'), booking), field(caption('سطر الإيقاف في أول رسالة'), optout)),
        btn(caption('حفظ'), save(() => ({ country_code: cc.value, timezone: tz.value, booking_link: booking.value, opt_out_line: optout.value })), 'go'))]
  };
  return [head(caption('الإعدادات'), 'الأرقام، الموديل، وهوية شركتك'),
    h('div', { class: 'tabs' }, [['numbers', caption('أرقام الواتساب')], ['models', caption('الموديلات')], ['company', caption('الشركة والمنطقة')]].map(([v, l]) => h('button', { class: 'chip' + (section === v ? ' on' : ''), 'data-tour': 'tab-' + v, onclick: () => go('settings', { section: v }) }, l))),
    h('div', { class: 'stack' }, body[section]())];
};

// Only the current sender can fetch their short-lived QR. Stop polling when the drawer closes.
function linkedPanel() {
  const panel = h('div',{class:'stack'},h('p',{class:'muted'},tr('جاري فحص حالة الربط…','Checking QR service…')));
  const consent = input('',{type:'checkbox'});
  const choice=select([1,2,3,4].map(i=>[String(i),tr('جلسة ','Session ')+i]),'1');
  choice.onchange=()=>{clearTimeout(timer);consent.checked=false;panel.replaceChildren();refresh().catch(()=>{});};
  const box=h('div',{class:'stack'},field(tr('رقم الجلسة','Session slot'),choice),panel);
  const states = {
    disabled:tr('ربط QR غير مُعد على الاستضافة الحالية','QR is not configured on this host'),
    worker_offline:tr('خدمة WhatsApp QR غير متصلة','The WhatsApp QR worker is offline'),
    off:caption('مش مربوط'), pending:caption('جاري تجهيز الجلسة على السيرفر…'),
    qr:caption('افتح واتساب ← الأجهزة المرتبطة ← ربط جهاز. امسح الكود من موبايلك.'), ready:caption('متصل'), offline:caption('خدمة الربط غير متاحة حاليًا'),
    failed:caption('فشل الربط. تأكد إن الرقم مش مربوط بحساب تاني وراجع الأجهزة المرتبطة.'), expired:caption('انتهت مهلة الربط'), closing:caption('جاري فصل الجهاز…') };
  let timer;
  const action = async action => {
    clearTimeout(timer);
    if (action==='pair' && !consent.checked) return toast(caption('وافق على تنبيه الخصوصية الأول'));
    await api('linked/'+choice.value,'POST',{action,accept:consent.checked});
    await refresh(true);
  };
  async function refresh(waiting=false) {
    if (!panel.isConnected) return;
    const current=choice.value;
    const r = await api('linked/'+current);
    if (current!==choice.value) return;
    if (!panel.isConnected) return;
    if (waiting && ['ready','off'].includes(r.state)) { toast(states[r.state]); await render(); return; }
    const start = ['off','failed','expired'].includes(r.state);
    panel.replaceChildren(h('div',{class:'qr-state'+(['disabled','worker_offline','failed','offline'].includes(r.state)?' warn':'')},
      states[r.state] || tr('حالة غير معروفة','Unknown status'),
      r.state==='ready' && '  +'+r.phone));
    if (['disabled','worker_offline'].includes(r.state)) {
      panel.append(h('section',{class:'qr-setup-help'},
        h('h3',{},tr('إزاي تفعّل الربط على نسختك؟','How to enable QR pairing')),
        h('p',{class:'muted'},tr('لو التطبيق على Vercel، الموقع وحده مش كفاية. لازم خدمة Worker شغالة على جهاز دائم أو VPS. مفيش QR حقيقي قبل إعدادها.',
          'On Vercel, the website alone cannot pair WhatsApp. A persistent local/VPS worker must run first.')),
        h('ol',{},
          h('li',{},tr('شغّل Worker باستخدام Node.js 24 وChrome/Chromium على سيرفر دائم.','Run the worker with Node.js 24 and Chrome/Chromium on an always-on host.')),
          h('li',{},tr('استخدم نفس قاعدة PostgreSQL ونفس DATA_KEY في اللوحة والـ Worker.','Use the same PostgreSQL database and DATA_KEY for the app and worker.')),
          h('li',{},tr('عيّن LINKED_KEY عشوائي واحد في اللوحة والـ Worker ثم أعد تشغيلهما.','Set the same randomly generated LINKED_KEY on both and restart them.'))),
        h('a',{href:'https://github.com/naderalawadii/campaign-gate/blob/main/docs/WHATSAPP.md',target:'_blank',rel:'noopener noreferrer'},
          tr('دليل إعداد Worker بالتفصيل','Full QR worker setup guide'))),
        btn(tr('إعادة فحص الاتصال','Check again'),()=>refresh(),'sm'));
      return;
    }
    if (start) panel.append(h('p',{class:'muted'},caption('ربط غير رسمي ممكن يسبب تقييد الرقم أو حظره. استخدم رقم شغل مخصص. السيرفر بيحتفظ بالجلسة ويستقبل المحادثات الفردية الجديدة. بيانات العملاء بتدخل سجل الفريق، والنصوص ممكن تروح لمزوّد الذكاء الاصطناعي لتجهيز الرد.')),
      h('label',{class:'row'},consent,caption('أنا صاحب الرقم أو مفوّض بربطه وموافق على معالجة الرسائل والمخاطر.')),
      btn(caption('اعرض QR على جهاز خاص'),()=>action('pair'),'go'));
    else {
      if (r.qr) panel.append(h('img',{src:r.qr,alt:caption('كود مؤقت لربط واتساب'),style:'width:min(100%,320px);margin:auto'}));
      if (r.state!=='closing') panel.append(btn(caption('افصل الجلسة'),()=>action('disconnect'),'sm'));
      if (['pending','qr','closing'].includes(r.state)) timer=setTimeout(()=>refresh(true).catch(()=>{}),3000);
    }
  }
  setTimeout(()=>refresh().catch(()=>{}),0);
  return box;
}

function replyControls(n) {
  if (state.demo || !['linked','cloud'].includes(n.provider) || (n.managed_by ?? 0)!==state.user.id) return false;
  const change = async enabled => {
    await api('numbers/'+n.id+'/auto','POST',{enabled});
    await render();
  };
  return h('div',{class:'row'},tag(n.auto_reply?caption('الرد التلقائي شغال'):caption('مراجعة كل رسالة'),n.auto_reply?'warn':''),
    n.auto_reply ? btn(caption('أوقف الرد التلقائي'),()=>change(false),'sm') :
    !n.paused && btn(caption('تفعيل الرد التلقائي'),()=>drawer(caption('ردود تلقائية على ')+n.label,
      h('p',{},caption('الوكيل هيبعت الردود النصية على الرسائل الواردة الجديدة من غير مراجعتك. لو العميل طلب موظف أو الرد فيه رابط، هيرجعلك. كل رسالة بداية حملة محتاجة موافقتك.')),
      btn(caption('فعّل الرد التلقائي'),()=>change(true),'go')),'sm'));
}
