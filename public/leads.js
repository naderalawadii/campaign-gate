// Lead import used by the Leads page and the campaign wizard: pick a source, match columns, record consent, import.
const LEAD_FIELDS = [['phone', tr('رقم الموبايل', 'Phone')], ['name', tr('الاسم', 'Name')], ['company', tr('الشركة', 'Company')], ['title', tr('المسمى الوظيفي', 'Job title')], ['email', tr('الإيميل', 'Email')], ['city', tr('المدينة', 'City')]];
const MORE_FIELDS = [['country', tr('الدولة', 'Country')], ['industry', tr('المجال', 'Industry')], ['company_size', tr('حجم الشركة', 'Company size')], ['source_channel', tr('قناة المصدر', 'Source channel')], ['interest', tr('مهتم بإيه', 'Interested in')], ['deal_value', tr('قيمة الفرصة', 'Deal value')],
  ['website', tr('الموقع', 'Website')], ['linkedin', tr('لينكدإن', 'LinkedIn')], ['notes', tr('ملاحظات', 'Notes')], ['consent_source', tr('وافق منين', 'Consent source')], ['consent_date', tr('تاريخ الموافقة', 'Consent date')], ['consent_text', tr('نص الموافقة', 'Consent text')]];

function leadReport(r) {
  return tr(`اتسجل ${r.imported}: جاهز للتواصل ${r.eligible}، من غير موافقة ${r.noConsent}`, `${r.imported} saved: ${r.eligible} ready, ${r.noConsent} without consent`)
    + (r.optedOut ? tr(`، طلبوا الإيقاف ${r.optedOut}`, `, ${r.optedOut} opted out`) : '') + (r.invalid.length ? tr(`، أرقام غلط ${r.invalid.length}`, `, ${r.invalid.length} invalid numbers`) : '');
}

// done(report, segment) runs after an import. segment is the suggested group name, start opens one source at once.
function leadImport({ done, segment = '', start = '' }) {
  const box = h('div', { class: 'item' }), title = tr('هات ليدز', 'Get leads');
  const show = (...kids) => box.replaceChildren(...kids.flat().filter(Boolean));
  const busy = text => show(h('p', { class: 'muted', role: 'status' }, text));
  const back = () => btn(tr('مصدر تاني', 'Another source'), sources, 'sm');

  async function sources() {
    busy(tr('بنشوف المصادر المربوطة...', 'Checking connected sources...'));
    let data;
    try { data = await api('sync/leads/sources', 'POST', {}); } catch { data = { configured: false, saved: [], sources: [] }; }
    const owner = state.user?.role === 'owner', on = data.sources.filter(s => s.connected), off = data.sources.filter(s => !s.connected);
    const tile = s => h('button', { type: 'button', class: 'tile' + (s.connected ? ' on' : ''), onclick: () => s.connected ? options(s) : connect(s) },
      h('div', { class: 'row' }, brand(s.label, '', s.id), h('b', { dir: 'ltr' }, s.label)), s.connected ? tag(tr('هات منه', 'Use'), 'ok') : h('span', { class: 'muted' }, tr('اربطه', 'Connect')));
    async function connect(s) {
      if (!owner) return toast(tr('اطلب من مالك النسخة يربط الأداة دي', 'Ask the installation owner to connect this tool'));
      if (!data.configured) { toast(tr('احفظ مفتاح Composio الأول', 'Save the Composio key first')); return go('integrations'); }
      busy(tr('بنجهز صفحة الربط...', 'Preparing the connection page...'));
      try {
        const { url } = await api('integrations/connect', 'POST', { slug: s.id });
        show(h('b', {}, tr(`اربط ${s.label}`, `Connect ${s.label}`)), h('p', { class: 'muted' }, tr('سجل دخولك ووافق في الصفحة اللي هتفتح، وارجع هنا.', 'Sign in and approve on the page that opens, then come back here.')),
          h('div', { class: 'row' }, url && h('a', { class: 'btn go', href: url, target: '_blank', rel: 'noopener' }, caption('افتح صفحة الربط')), btn(tr('خلصت الربط', 'I have connected it'), sources), back()));
      } catch { await sources(); }
    }
    const file = h('input', { type: 'file', accept: '.csv,text/csv' });
    const load = async f => { if (f) await preview({ source: 'csv', csv: await f.text(), title: f.name }).catch(() => sources()); };
    file.addEventListener('change', () => load(file.files[0]));
    const drop = h('label', { class: 'drop' }, icon('upload'), h('div', {}, tr('ارفع ملف CSV بأي أسماء أعمدة. من Excel اختار Save As ثم CSV UTF-8.', 'Upload a CSV with any column names. In Excel choose Save As, then CSV UTF-8.')), file);
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); load(e.dataTransfer.files[0]); });
    show(h('h2', {}, title),
      data.saved.length > 0 && h('div', {}, h('b', {}, tr('مصادرك المحفوظة', 'Your saved sources')), data.saved.map(s => h('div', { class: 'list-row' },
        h('b', {}, data.sources.find(x => x.id === s.source)?.label || s.source), h('span', { class: 'muted' }, [s.title || s.object, s.filter?.value, s.segment].filter(Boolean).join(' | ')),
        btn(tr('حدّث دلوقتي', 'Sync now'), async () => { const r = await api('sync/leads/refresh', 'POST', { id: s.id }); toast(leadReport(r)); await done(r, s.segment); }, 'sm go', null, 'lead-sync'),
        btn(caption('امسح'), async () => { await api('sync/leads/forget', 'POST', { id: s.id }); await sources(); }, 'sm')))),
      data.error && h('p', { class: 'muted' }, tag(tr('تعذر الوصول لـ Composio', 'Could not reach Composio'), 'warn')),
      on.length > 0 && [h('p', { class: 'muted' }, tr('من أداة مربوطة', 'From a connected tool')), h('div', { class: 'lead-sources' }, on.map(tile))],
      h('p', { class: 'muted' }, tr('من ملف', 'From a file')), drop,
      off.length > 0 && h('details', { open: !on.length }, h('summary', {}, tr('اربط CRM أو Google Sheets', 'Connect a CRM or Google Sheets')), h('div', { class: 'lead-sources', style: 'margin-top:10px' }, off.map(tile)),
        h('p', { class: 'muted' }, tr('الـ CRM بتاعك مش هنا؟ نزّل منه ملف CSV وارفعه، أو خليه يبعت الليدز بـ API Key من صفحة الربط.', 'CRM not listed? Export a CSV and upload it, or let it send leads with an API key from Integrations.'))));
  }

  async function options(s) {
    if (s.id === 'googlesheets') return sheets(s);
    const what = s.objects.length ? select(s.objects) : null, url = s.link ? input('', { dir: 'ltr', placeholder: s.link }) : null;
    if (!what && !url) return preview({ source: s.id, title: s.label }).catch(() => sources());
    show(h('h2', {}, s.label), what && field(tr('هات إيه؟', 'What to read'), what), url && field(tr('رابط الجدول', 'Table link'), url),
      h('div', { class: 'row' }, btn(tr('اعرض البيانات', 'Show data'), () => preview({ source: s.id, object: what?.value, link: url?.value, title: what?.value || s.label }).catch(() => options(s)), 'go', null, 'lead-preview'), back()));
  }

  async function sheets(s) {
    busy(tr('بنجيب الشيتات بتاعتك...', 'Loading your spreadsheets...'));
    let files = [];
    try { files = (await api('sync/leads/sheets', 'POST', {})).files; } catch {}
    const file = select([['', tr('اختار الشيت', 'Choose a spreadsheet')], ...files.map(f => [f.id, f.name])]), url = input('', { dir: 'ltr', placeholder: s.link }), tab = select([['', tr('أول ورقة', 'First tab')]]);
    const chosen = () => url.value.trim() || file.value;
    const tabs = async () => {
      if (!chosen()) return;
      try { tab.replaceChildren(...(await api('sync/leads/sheets', 'POST', { link: chosen() })).tabs.map(t => h('option', { value: t }, t))); } catch {}
    };
    file.addEventListener('change', () => { url.value = ''; tabs(); }); url.addEventListener('change', tabs);
    show(h('h2', {}, 'Google Sheets'), files.length > 0 && field(tr('الشيت', 'Spreadsheet'), file), field(files.length ? tr('أو الصق رابط الشيت', 'Or paste its link') : tr('رابط الشيت', 'Spreadsheet link'), url), field(tr('الورقة', 'Tab'), tab),
      h('p', { class: 'muted' }, tr('أول صف لازم يكون أسماء الأعمدة، بأي أسماء.', 'The first row must hold column names. Any names work.')),
      h('div', { class: 'row' }, btn(tr('اعرض البيانات', 'Show data'), async () => { const link = chosen(); if (!link) return toast(tr('اختار شيت أو الصق رابطه', 'Choose a spreadsheet or paste its link'));
        await preview({ source: 'googlesheets', link, tab: tab.value, title: files.find(f => f.id === link)?.name || tab.value || 'Google Sheets' }).catch(() => sheets(s)); }, 'go', null, 'lead-preview'), back()));
  }

  async function preview(from) {
    busy(tr('بنقرا البيانات...', 'Reading the data...'));
    const p = await api('sync/leads/preview', 'POST', from), map = { ...p.mapping };
    const pick = ([key, label]) => { const el = select([['', tr('مش موجود', 'Not available')], ...p.columns.map(c => [c, c])], map[key] || ''); el.addEventListener('change', () => { map[key] = el.value; }); return h('label', { class: 'map-row' }, h('span', {}, label, key === 'phone' && ' *'), el); };
    const group = input(segment || from.title.replace(/\.csv$/i, ''), { maxlength: 80 });
    const column = select([['', tr('كل الصفوف', 'All rows')], ...Object.keys(p.values).map(c => [c, c])]), value = select([]);
    const paint = () => { value.hidden = !column.value; value.replaceChildren(...(p.values[column.value] || []).map(v => h('option', { value: v }, v))); };
    column.addEventListener('change', paint); paint();
    const today = new Date().toISOString().slice(0, 10), where = input('', { placeholder: tr('مثال: فورم الموقع', 'Example: website form') }), when = input('', { type: 'date', max: today }), words = area('', { rows: 2, placeholder: tr('مثال: موافق أستقبل رسائل واتساب من الشركة عن خدماتها', 'Example: I agree to receive WhatsApp messages from the company about its services') }), sure = h('input', { type: 'checkbox' });
    const consent = h('div', { class: 'fields' }, field(tr('وافقوا منين', 'Where they agreed'), where), field(tr('أقدم تاريخ موافقة في القايمة', 'Oldest consent date in this list'), when), h('div', { class: 'wide' }, field(tr('النص اللي وافقوا عليه', 'The words they agreed to'), words)),
      h('label', { class: 'check wide' }, sure, h('span', {}, tr('أؤكد إن كل اللي في القايمة دي وافقوا فعلًا يستقبلوا رسائل واتساب مننا، ومعايا دليل.', 'I confirm everyone in this list agreed to receive WhatsApp messages from us, and I hold the evidence.'))));
    const mode = select([['', tr('مش متأكد، أو الموافقة في عمود عندي', 'Not sure, or consent is in a column')], ['all', tr('كلهم وافقوا، وهسجل الدليل', 'Everyone agreed, and I will record the evidence')]]);
    consent.hidden = true; mode.addEventListener('change', () => { consent.hidden = !mode.value; });
    show(h('h2', {}, from.title), h('p', {}, tr(`${p.total} صف، منهم ${p.phones} برقم صحيح.`, `${p.total} rows, ${p.phones} with a valid number.`), p.more && tr(' ده أول جزء بس، فضيّق الاختيار من المصدر لو محتاج الباقي.', ' This is the first part only. Narrow the source if you need the rest.')),
      h('div', { class: 'wrap' }, h('table', {}, h('thead', {}, h('tr', {}, p.columns.slice(0, 8).map(c => h('th', {}, c)))), h('tbody', {}, p.sample.map(r => h('tr', {}, p.columns.slice(0, 8).map(c => h('td', {}, h('span', { dir: 'auto' }, r[c])))))))),
      h('h2', {}, tr('طابق الأعمدة', 'Match the columns')), h('p', { class: 'muted' }, tr('طابقنا اللي عرفناه. راجعه وعدله.', 'We matched what we recognised. Review and change it.')),
      LEAD_FIELDS.map(pick), h('details', {}, h('summary', {}, tr('أعمدة تانية', 'More columns')), h('div', { style: 'margin-top:10px' }, MORE_FIELDS.map(pick))),
      h('div', { class: 'fields', style: 'margin-top:14px' }, field(tr('خد مين؟', 'Which rows'), h('div', { class: 'stack' }, column, value)), field(tr('اسم المجموعة (بتختارها في الحملة)', 'Group name (you pick it in a campaign)'), group)),
      h('h2', {}, tr('الموافقة', 'Consent')), h('p', { class: 'muted' }, tr('وجود العميل في الـ CRM مش معناه إنه وافق. من غير موافقة بيتسجل، بس مش بيتبعتله.', 'Being in your CRM is not consent. Leads without consent are saved but cannot be messaged.')), field(tr('العملاء دول وافقوا يستقبلوا رسائلك؟', 'Did these leads agree to hear from you?'), mode), consent,
      h('div', { class: 'row' }, btn(tr('استورد الليدز', 'Import leads'), async () => {
        const r = await api('sync/leads/import', 'POST', { ...from, mapping: map, segment: group.value.trim(), filter: column.value ? { column: column.value, value: value.value } : {},
          ...(mode.value && { consent: { source: where.value, date: when.value, text: words.value, confirmed: sure.checked } }) });
        toast(leadReport(r)); await done(r, group.value.trim());
      }, 'go', 'check', 'lead-import'), back()));
  }

  (async () => {
    if (!start) return sources();
    const data = await api('sync/leads/sources', 'POST', {}), s = data.sources.find(x => x.id === start);
    s?.connected ? await options(s) : await sources();
  })().catch(() => sources());
  return box;
}
