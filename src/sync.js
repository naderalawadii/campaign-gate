// Actions on the tools connected through Composio. Each runs on a click or a switch the owner turned on.
// Composio wraps some results in response_data or data; a list under `data` is the result itself.
const pick = d => d?.response_data || (d?.data && !Array.isArray(d.data) ? d.data : d) || {};

export function createSync({ composio, db, settings }) {
  const run = async (tool, args) => {
    const s = await settings();
    if (!s.composio_api_key) throw new Error('احفظ مفتاح Composio واربط الأداة الأول');
    return pick(await composio.execute(s.composio_api_key, s.composio_user, tool, args));
  };

  return {
    run,
    async hubspotContacts() {
      const out = [];
      let after;
      for (let page = 0; page < 10; page++) {
        const d = await run('HUBSPOT_LIST_CONTACTS', { limit: 100, ...(after && { after }), properties: ['firstname', 'lastname', 'phone', 'mobilephone', 'email', 'company', 'jobtitle', 'city', 'country'] });
        for (const r of d.results || []) {
          const p = r.properties || {};
          out.push({ hubspot_id: String(r.id || ''), phone: p.mobilephone || p.phone || '', name: [p.firstname, p.lastname].filter(Boolean).join(' '), email: p.email || '', company: p.company || '', title: p.jobtitle || '', city: p.city || '', country: p.country || '' });
        }
        after = d.paging?.next?.after;
        if (!after) break;
      }
      return out;
    },
    // Creates the contact once, then keeps updating the same record.
    async pushHubspot(contactId) {
      const c = await db.one('select * from contacts where id=$1', [contactId]);
      const [firstname, ...rest] = String(c.name || c.phone).split(' ');
      const properties = Object.fromEntries(Object.entries({ firstname, lastname: rest.join(' '), phone: '+' + c.phone, email: c.email, company: c.company, jobtitle: c.title, city: c.city }).filter(([, v]) => v));
      if (c.hubspot_id) return run('HUBSPOT_UPDATE_CONTACT', { contactId: c.hubspot_id, properties });
      const found = await run('HUBSPOT_SEARCH_CONTACTS_BY_CRITERIA', { limit: 1, filterGroups: [{ filters: [{ propertyName: c.email ? 'email' : 'phone', operator: 'EQ', value: c.email || '+' + c.phone }] }] });
      let id = found.results?.[0]?.id;
      if (id) await run('HUBSPOT_UPDATE_CONTACT', { contactId: String(id), properties });
      else id = (await run('HUBSPOT_CREATE_CONTACT', properties)).id;
      if (id) await db.query('update contacts set hubspot_id=$2 where id=$1', [contactId, String(id)]);
      return { id };
    },
    async sheetRows(spreadsheet, range) {
      const id = String(spreadsheet).match(/\/d\/([\w-]+)/)?.[1] || String(spreadsheet).trim();
      if (!/^[\w-]{20,}$/.test(id)) throw new Error('الصق رابط الشيت');
      const d = await run('GOOGLESHEETS_VALUES_GET', { spreadsheet_id: id, range: range || 'A1:U5001' });
      return d.values || d.valueRanges?.[0]?.values || [];
    },
    async meeting({ title, start, minutes, timezone, email, description }) {
      return run('GOOGLECALENDAR_CREATE_EVENT', { summary: title, start_datetime: start, timezone, event_duration_hour: Math.floor(minutes / 60), event_duration_minutes: minutes % 60,
        description, create_meeting_room: true, ...(email && { attendees: [email], send_updates: 'all' }) });
    },
    async gmailTexts() {
      const d = await run('GMAIL_FETCH_EMAILS', { max_results: 40, query: 'in:sent', verbose: false, include_payload: false });
      return (d.messages || []).map(m => m.messageText || m.preview?.body || m.snippet || '').filter(Boolean);
    },
    slack: (channel, text) => run('SLACK_SEND_MESSAGE', { channel, markdown_text: text })
  };
}

// Sends through the WhatsApp account connected in Composio, with the same interface as the direct Cloud API.
export function composioSender(sync) {
  return {
    async send(number, _version, to, message) {
      const base = { phone_number_id: number.phone_number_id, to_number: to };
      const d = message.type === 'template'
        ? await sync.run('WHATSAPP_SEND_TEMPLATE_MESSAGE', { ...base, template_name: message.template.name, language_code: message.template.language.code, ...(message.template.components && { components: message.template.components }) })
        : await sync.run('WHATSAPP_SEND_MESSAGE', { ...base, text: message.text.body, preview_url: false });
      return d.messages?.[0]?.id || '';
    },
    async templates(number) {
      const d = await sync.run('WHATSAPP_GET_MESSAGE_TEMPLATES', { status: 'APPROVED', limit: 100, fields: 'name,status,category,language,components', ...(number.waba_id && { waba_id: number.waba_id }) });
      return (d.data || []).filter(t => t.status === 'APPROVED').map(t => ({ name: t.name, lang: t.language, category: t.category, body: t.components?.find(c => c.type === 'BODY')?.text || '' })).filter(t => t.body);
    },
    async quality() { return ''; }
  };
}
