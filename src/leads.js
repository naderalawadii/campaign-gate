// Leads from a connected CRM, Google Sheets, Airtable or any CSV: read, preview, match columns, then import.
// Reading never sends anything. Leads without recorded consent are stored but cannot be messaged.
import { normalizePhone, parseCsv } from './csv.js';

const MAX = 2000;
const text = v => {
  if (v === null || v === undefined || v === false) return '';
  if (Array.isArray(v)) {
    if (v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'string') return v[1]; // Odoo relation: [id, name]
    if (v.some(x => x && typeof x === 'object')) return text(v.find(x => x?.primary) || v[0]);
    return v.map(text).filter(Boolean).join('، ');
  }
  if (typeof v === 'object') return text(v.value ?? v.name ?? v.display_name ?? '');
  return String(v).trim();
};
const flat = r => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'attributes').map(([k, v]) => [k, text(v)]));

// Tools wrap their lists differently, so take the list itself rather than trusting one key.
const listIn = (d, depth = 0) => {
  if (Array.isArray(d)) return d;
  if (!d || typeof d !== 'object' || depth > 3) return null;
  const lists = Object.values(d).filter(Array.isArray);
  if (lists.length) return lists.find(v => v.length) || lists[0];
  for (const v of Object.values(d)) { const found = listIn(v, depth + 1); if (found) return found; }
  return null;
};
const link = (value, re, message) => String(value || '').match(re) || (() => { throw new Error(message); })();

const PERSON = [['leads', 'Leads'], ['contacts', 'Contacts']];
// page(run, options, state) returns { rows, next }. next is falsy on the last page.
export const SOURCES = {
  hubspot: { label: 'HubSpot', page: async (run, o, after) => {
    const d = await run('HUBSPOT_LIST_CONTACTS', { limit: 100, ...(after && { after }), properties: ['firstname', 'lastname', 'phone', 'mobilephone', 'email', 'company', 'jobtitle', 'industry', 'city', 'country', 'website', 'lifecyclestage', 'hs_lead_status'] });
    return { rows: (d.results || []).map(r => ({ id: String(r.id || ''), ...flat(r.properties || {}) })), next: d.paging?.next?.after };
  } },
  salesforce: { label: 'Salesforce', objects: PERSON, page: async (run, o) => {
    const query = o.object === 'contacts'
      ? 'SELECT Id, Name, Title, Phone, MobilePhone, Email, Account.Name, MailingCity, MailingCountry, LeadSource FROM Contact WHERE Phone != null OR MobilePhone != null'
      : 'SELECT Id, Name, Title, Company, Phone, MobilePhone, Email, Industry, City, Country, LeadSource, Status FROM Lead WHERE IsConverted = false AND (Phone != null OR MobilePhone != null)';
    return { rows: (listIn(await run('SALESFORCE_RUN_SOQL_QUERY', { query: `${query} ORDER BY LastModifiedDate DESC LIMIT ${MAX}` })) || []).map(flat) };
  } },
  zoho: { label: 'Zoho CRM', objects: PERSON, page: async (run, o, page = 1) => {
    const contacts = o.object === 'contacts';
    const rows = listIn(await run('ZOHO_GET_ZOHO_RECORDS', { module_api_name: contacts ? 'Contacts' : 'Leads', page, per_page: 200,
      fields: contacts ? 'First_Name,Last_Name,Account_Name,Title,Phone,Mobile,Email,Mailing_City,Mailing_Country,Lead_Source' : 'First_Name,Last_Name,Company,Designation,Phone,Mobile,Email,Industry,City,Country,Website,Lead_Source,Lead_Status' })) || [];
    return { rows: rows.map(flat), next: rows.length === 200 && page < 10 && page + 1 };
  } },
  pipedrive: { label: 'Pipedrive', page: async (run, o, start = 0) => {
    const rows = listIn(await run('PIPEDRIVE_GET_ALL_PERSONS', { start, limit: 100 })) || [];
    return { rows: rows.map(r => flat({ id: r.id, name: r.name, phone: r.phone, email: r.email, company: r.org_name || r.org_id, job_title: r.job_title, owner: r.owner_name, label: r.label })), next: rows.length === 100 && start + 100 };
  } },
  odoo: { label: 'Odoo', objects: PERSON, page: async (run, o, offset = 0) => {
    const contacts = o.object === 'contacts';
    const rows = listIn(await run('ODOO_SEARCH_RECORDS', { model: contacts ? 'res.partner' : 'crm.lead', domain: [['phone', '!=', false]], limit: 200, offset, order: 'id desc', load: '_classic_read',
      fields: contacts ? ['name', 'phone', 'email', 'function', 'commercial_company_name', 'city', 'country_id'] : ['contact_name', 'name', 'partner_name', 'phone', 'email_from', 'function', 'city', 'country_id', 'stage_id', 'source_id'] })) || [];
    // On an Odoo lead, "name" is the opportunity title and not the person.
    return { rows: rows.map(r => { const { name, ...rest } = r; return flat(contacts ? r : { ...rest, opportunity: name }); }), next: rows.length === 200 && offset + 200 };
  } },
  attio: { label: 'Attio', page: async (run, o, offset = 0) => {
    const rows = listIn(await run('ATTIO_PEOPLE_LIST_PERSONS', { limit: 200, offset })) || [];
    return { rows: rows.map(({ values: v = {} }) => ({ name: text(v.name?.[0]?.full_name), phone: text(v.phone_numbers?.[0]?.normalized_phone_number || v.phone_numbers?.[0]?.original_phone_number),
      email: text(v.email_addresses?.[0]?.email_address), job_title: text(v.job_title?.[0]?.value), city: text(v.primary_location?.[0]?.locality), country: text(v.primary_location?.[0]?.country_code) })), next: rows.length === 200 && offset + 200 };
  } },
  close: { label: 'Close', page: async (run, o, skip = 0) => {
    const rows = listIn(await run('CLOSE_LIST_LEADS', { limit: 100, skip, fields: ['id', 'display_name', 'contacts', 'addresses', 'status_label'] })) || [];
    return { rows: rows.flatMap(l => (l.contacts || []).map(c => ({ name: text(c.name), company: text(l.display_name), title: text(c.title), phone: text(c.phones?.[0]?.phone), email: text(c.emails?.[0]?.email),
      city: text(l.addresses?.[0]?.city), country: text(l.addresses?.[0]?.country), status: text(l.status_label) }))), next: rows.length === 100 && skip + 100 };
  } },
  airtable: { label: 'Airtable', link: 'https://airtable.com/app.../tbl...', page: async (run, o, offset) => {
    const [, baseId, tableIdOrName] = link(o.link, /(app[A-Za-z0-9]{14})\/(tbl[A-Za-z0-9]{14})/, 'افتح الجدول في Airtable والصق الرابط من المتصفح');
    const d = await run('AIRTABLE_LIST_RECORDS', { baseId, tableIdOrName, pageSize: 100, ...(offset && { offset }) });
    return { rows: (d.records || listIn(d) || []).map(r => flat(r.fields || {})), next: d.offset };
  } },
  googlesheets: { label: 'Google Sheets', link: 'https://docs.google.com/spreadsheets/d/...', page: async (run, o) => {
    const id = sheetId(o.link), tab = o.tab ? `'${String(o.tab).replace(/'/g, "''")}'!` : '';
    const d = await run('GOOGLESHEETS_VALUES_GET', { spreadsheet_id: id, range: `${tab}A1:AZ${MAX + 2}` });
    const [head = [], ...body] = d.values || d.valueRanges?.[0]?.values || [];
    const names = [];
    for (let i = 0; i < Math.max(head.length, ...body.slice(0, 50).map(r => r.length)); i++) {
      const name = String(head[i] ?? '').trim() || `عمود ${i + 1}`;
      names.push(names.includes(name) ? `${name} (${i + 1})` : name);
    }
    return { rows: body.map(r => Object.fromEntries(names.map((n, i) => [n, text(r[i])]))) };
  } }
};
const sheetId = value => {
  const id = String(value || '').match(/\/d\/([\w-]+)/)?.[1] || String(value || '').trim();
  if (!/^[\w-]{20,}$/.test(id)) throw new Error('اختار شيت أو الصق رابطه');
  return id;
};

// The names people really give their columns, in English and Arabic.
const ALIASES = {
  phone: ['phone', 'mobile', 'mobilephone', 'whatsapp', 'whatsappnumber', 'phonenumber', 'mobilenumber', 'tel', 'telephone', 'الموبايل', 'موبايل', 'رقم الموبايل', 'رقم الواتساب', 'واتساب', 'رقم التليفون', 'التليفون', 'تليفون', 'رقم الهاتف', 'الهاتف', 'الجوال', 'رقم الجوال', 'الرقم'],
  name: ['name', 'fullname', 'contactname', 'leadname', 'customername', 'clientname', 'الاسم', 'الاسم الكامل', 'اسم العميل', 'العميل', 'الاسم بالكامل'],
  company: ['company', 'companyname', 'organization', 'account', 'accountname', 'partnername', 'commercialcompanyname', 'الشركة', 'اسم الشركة', 'شركة'],
  title: ['title', 'jobtitle', 'position', 'role', 'designation', 'function', 'المسمى الوظيفي', 'الوظيفة', 'المنصب'],
  email: ['email', 'emailaddress', 'emailfrom', 'mail', 'الايميل', 'البريد', 'البريد الالكتروني'],
  city: ['city', 'mailingcity', 'المدينة', 'المحافظة'], country: ['country', 'mailingcountry', 'countryid', 'الدولة', 'البلد'],
  industry: ['industry', 'sector', 'الصناعة', 'المجال', 'النشاط'], company_size: ['companysize', 'employees', 'حجم الشركة', 'عدد الموظفين'],
  website: ['website', 'site', 'الموقع'], linkedin: ['linkedin', 'linkedinurl', 'لينكدان'], segment: ['segment', 'group', 'الشريحة', 'المجموعة'],
  source_type: ['sourcetype', 'نوع المصدر'], source_channel: ['sourcechannel', 'source', 'leadsource', 'sourceid', 'المصدر', 'القناة'],
  interest: ['interest', 'interestedin', 'product', 'مهتم بايه', 'الاهتمام', 'المنتج', 'الخدمة'], deal_value: ['dealvalue', 'amount', 'budget', 'قيمة الصفقة', 'الميزانية'],
  stage: ['stage', 'المرحلة'], notes: ['notes', 'note', 'comments', 'ملاحظات'],
  consent_source: ['consentsource', 'مصدر الموافقة', 'وافق منين'], consent_date: ['consentdate', 'optindate', 'تاريخ الموافقة'], consent_text: ['consenttext', 'نص الموافقة']
};
export const FIELDS = Object.keys(ALIASES);
const plain = s => String(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]/gu, '');
const KNOWN = Object.fromEntries(FIELDS.map(f => [f, ALIASES[f].map(plain)]));
const phoneLike = c => KNOWN.phone.includes(plain(c)) || /phone|mobile|whatsapp|موبايل|واتساب|تليفون|هاتف|جوال/.test(plain(c));

export function tidy(rows) {
  if (!rows.length) return { rows, columns: [] };
  let columns = [...new Set(rows.slice(0, 200).flatMap(r => Object.keys(r)))];
  const find = names => columns.find(c => names.includes(plain(c)));
  const first = find(['firstname', 'first', 'الاسمالاول']), last = find(['lastname', 'surname', 'الاسمالاخير', 'اسمالعايله']);
  if (first && last && !find(KNOWN.name)) {
    rows = rows.map(r => ({ 'Full name': [r[first], r[last]].filter(Boolean).join(' '), ...r }));
    columns = ['Full name', ...columns];
  }
  return { rows, columns: columns.filter(c => rows.some(r => r[c])).slice(0, 60) };
}

export function guess(columns, rows, cc) {
  const map = {}, used = new Set();
  // Several phone columns are common, so take the one with the most usable numbers.
  const valid = c => rows.slice(0, 300).filter(r => normalizePhone(r[c], cc)).length;
  const phone = columns.filter(phoneLike).map(c => [c, valid(c)]).sort((a, b) => b[1] - a[1])[0];
  if (phone) { map.phone = phone[0]; used.add(phone[0]); }
  for (const f of FIELDS.slice(1)) {
    const c = columns.find(c => !used.has(c) && KNOWN[f].includes(plain(c)));
    if (c) { map[f] = c; used.add(c); }
  }
  return map;
}

const real = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : ''; };
// A consent date is evidence: 05/06/2026 can mean two days, so it is left out rather than guessed.
export function cleanDate(value) {
  const s = String(value || '').trim().replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632);
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?!\d)/);
  if (m) return real(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/);
  if (!m) return '';
  const [a, b, y] = [+m[1], +m[2], +m[3]];
  return a > 12 || a === b ? real(y, b, a) : b > 12 ? real(y, a, b) : '';
}

export function shape(rows, { mapping = {}, columns = [], filter = {}, segment = '' }, cc) {
  const spare = columns.filter(c => c !== mapping.phone && phoneLike(c));
  return rows.filter(r => !filter.column || r[filter.column] === filter.value).map(r => {
    const out = Object.fromEntries(FIELDS.map(f => [f, mapping[f] ? r[mapping[f]] || '' : '']));
    if (!normalizePhone(out.phone, cc)) out.phone = spare.map(c => r[c]).find(v => normalizePhone(v, cc)) || out.phone;
    out.consent_date = cleanDate(out.consent_date);
    if (segment) out.segment = segment;
    if (r.id) out.external_id = r.id;
    return out;
  });
}

export function leadRoutes({ db, sync, composio, settings, importRows, fail, now }) {
  const guarded = async fn => { try { return await fn(); } catch (e) { return fail(e.message, 502); } };
  async function read(o) {
    if (o.source === 'csv') {
      const rows = parseCsv(o.csv || '');
      if (!rows.length) fail('الملف فاضي أو مش CSV');
      if (rows.length > 5000) fail('الحد 5000 صف في المرة');
      return { ...tidy(rows), more: false };
    }
    if (!Object.hasOwn(SOURCES, String(o.source))) fail('مصدر غير معروف');
    return guarded(async () => {
      const rows = [], until = Date.now() + 25000; // the hosted request limit is 60 seconds
      let next;
      do {
        const page = await SOURCES[o.source].page(sync.run, o, next || undefined);
        rows.push(...page.rows); next = page.next;
      } while (next && rows.length < MAX && Date.now() < until);
      return { ...tidy(rows.slice(0, MAX)), more: Boolean(next) || rows.length >= MAX };
    });
  }
  const saved = async () => { try { return JSON.parse((await settings()).lead_sources || '[]'); } catch { return []; } };
  const store = list => db.query(`insert into settings(key,value) values('lead_sources',$1) on conflict(key) do update set value=$1`, [JSON.stringify(list.slice(0, 12))]);
  const idOf = o => [o.source, o.object, o.link, o.tab, o.filter?.column, o.filter?.value].map(x => x || '').join('|');
  const clip = (v, n = 300) => String(v ?? '').slice(0, n);

  async function bring(o, consent) {
    const { rows, columns, more } = await read(o);
    const mapping = Object.fromEntries(Object.entries(o.mapping || {}).filter(([f, c]) => FIELDS.includes(f) && columns.includes(c)));
    if (!mapping.phone) fail('حدد عمود رقم الموبايل');
    const people = shape(rows, { mapping, columns, filter: o.filter, segment: clip(o.segment, 80).trim() }, (await settings()).country_code);
    if (!people.length) fail('مفيش صفوف مطابقة للاختيار ده');
    const report = await importRows(people, o.source === 'csv' ? '' : SOURCES[o.source].label, { consent, externalIds: o.source === 'hubspot' });
    return { ...report, more };
  }

  return [
    ['POST', /^\/api\/sync\/leads\/sources$/, async () => {
      const s = await settings();
      let connected = [], error = '';
      if (s.composio_api_key) try { connected = await composio.connected(s.composio_api_key, s.composio_user); } catch (e) { error = e.message; }
      return { configured: Boolean(s.composio_api_key), error, saved: (await saved()).map(({ mapping, ...x }) => x),
        sources: Object.entries(SOURCES).map(([id, x]) => ({ id, label: x.label, objects: x.objects || [], link: x.link || '', connected: connected.includes(id) })) };
    }],
    ['POST', /^\/api\/sync\/leads\/sheets$/, async (_, b) => guarded(async () => {
      if (b.link) return { tabs: (listIn(await sync.run('GOOGLESHEETS_GET_SHEET_NAMES', { spreadsheet_id: sheetId(b.link), exclude_hidden: true })) || []).map(t => typeof t === 'string' ? t : text(t.title || t.name)).filter(Boolean) };
      const files = listIn(await sync.run('GOOGLESHEETS_SEARCH_SPREADSHEETS', { max_results: 50, order_by: 'modifiedTime desc' })) || [];
      return { files: files.filter(f => f?.id && f?.name).map(f => ({ id: f.id, name: f.name })) };
    })],
    ['POST', /^\/api\/sync\/leads\/preview$/, async (_, b) => {
      const { rows, columns, more } = await read(b), cc = (await settings()).country_code;
      if (!rows.length) fail('مفيش بيانات في المصدر ده');
      const mapping = guess(columns, rows, cc);
      const values = Object.fromEntries(columns.map(c => [c, [...new Set(rows.map(r => r[c]).filter(Boolean))]]).filter(([, v]) => v.length > 1 && v.length <= 25 && v.every(x => x.length <= 60)));
      return { total: rows.length, more, columns, mapping, values, sample: rows.slice(0, 5).map(r => Object.fromEntries(columns.map(c => [c, clip(r[c], 120)]))),
        phones: shape(rows, { mapping, columns }, cc).filter(r => normalizePhone(r.phone, cc)).length };
    }],
    ['POST', /^\/api\/sync\/leads\/import$/, async (_, b, user) => {
      let consent = null;
      if (b.consent) {
        // One declaration for a whole list. It is stored on each lead as its evidence.
        const c = { source: clip(b.consent.source).trim(), date: cleanDate(b.consent.date), text: clip(b.consent.text, 1000).trim() };
        if (b.consent.confirmed !== true) fail('أكد إن العملاء دول وافقوا فعلًا');
        if (!c.source || !c.date || !c.text) fail('اكتب وافقوا منين وإمتى ونص الموافقة');
        if (Date.parse(c.date) > +now()) fail('تاريخ الموافقة لسه ماجاش');
        consent = c;
      }
      const report = await bring(b, consent);
      if (consent) await db.log('bulk_consent', { uid: user.id || 0, source: b.source, count: report.declared, date: consent.date });
      if (b.source !== 'csv') {
        const entry = { source: b.source, object: clip(b.object), link: clip(b.link), tab: clip(b.tab), title: clip(b.title, 120), segment: clip(b.segment, 80).trim(), mapping: b.mapping,
          filter: b.filter?.column ? { column: clip(b.filter.column), value: clip(b.filter.value) } : {}, at: now().toISOString() };
        entry.id = idOf(entry);
        await store([entry, ...(await saved()).filter(x => x.id !== entry.id)]);
      }
      return report;
    }],
    // Brings what is new or changed from a saved source. Consent is never assumed for the new people.
    ['POST', /^\/api\/sync\/leads\/refresh$/, async (_, b) => {
      const list = await saved(), entry = list.find(x => x.id === b.id) || fail('المصدر مش محفوظ', 404);
      const report = await bring(entry, null);
      entry.at = now().toISOString(); await store(list);
      return report;
    }],
    ['POST', /^\/api\/sync\/leads\/forget$/, async (_, b) => { await store((await saved()).filter(x => x.id !== b.id)); return { ok: true }; }]
  ];
}
