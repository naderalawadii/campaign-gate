// WhatsApp Cloud API, Meta's official sending route. No QR linking and no unofficial libraries.
import { createHmac, timingSafeEqual } from 'node:crypto';

const BASE = 'https://graph.facebook.com';

// definite=true: Meta refused, so nothing was sent. definite=false: the outcome is unknown, so never retry blindly.
export class SendError extends Error {
  constructor(message, { code, definite }) { super(message); this.code = code; this.definite = definite; }
}

export function createWhatsApp(fetchFn = fetch) {
  async function call(url, number, body) {
    let res;
    try {
      res = await fetchFn(url, { redirect:'error', method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000),
        headers: { authorization: `Bearer ${number.access_token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    } catch (e) { throw new SendError(`مفيش رد من Meta: ${e.message}`, { definite: false }); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new SendError(`Meta HTTP ${res.status} (${Number(data.error?.code)||0})`, { code: data.error?.code, definite: res.status < 500 });
    return data;
  }
  return {
    async verify(number, version) {
      const result = await call(`${BASE}/${version}/${number.waba_id}/phone_numbers?fields=id,display_phone_number&limit=100`, number);
      return result.data?.some(n => n.id === number.phone_number_id && String(n.display_phone_number).replace(/\D/g, '') === number.phone);
    },
    async send(number, version, to, message) {
      const data = await call(`${BASE}/${version}/${number.phone_number_id}/messages`, number, { messaging_product: 'whatsapp', recipient_type: 'individual', to, ...message });
      return data.messages?.[0]?.id || '';
    },
    // Approved templates with a text body, as they are stored at Meta.
    async templates(number, version) {
      const data = await call(`${BASE}/${version}/${number.waba_id}/message_templates?fields=name,language,status,category,components&limit=100`, number);
      return (data.data || []).filter(t => t.status === 'APPROVED').map(t => ({ name: t.name, lang: t.language, category: t.category,
        body: t.components?.find(c => c.type === 'BODY')?.text || '',
        buttons: t.components?.find(c => c.type === 'BUTTONS')?.buttons?.map(b => b.text) || [] })).filter(t => t.body);
    },
    // Sends one template to Meta for review.
    async createTemplate(number, version, template) {
      return (await call(`${BASE}/${version}/${number.waba_id}/message_templates`, number, template)).status || 'PENDING';
    },
    // Finishes Meta's Embedded Signup: the short-lived code becomes a business token, and the app subscribes to the account.
    async signup({ version, appId, appSecret, code, wabaId }) {
      const get = async (url, init) => {
        const res = await fetchFn(url, { redirect:'error', signal: AbortSignal.timeout(20000), ...init });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`Meta HTTP ${res.status} (${Number(data.error?.code)||0})`);
        return data;
      };
      const { access_token } = await get(`${BASE}/${version}/oauth/access_token?${new URLSearchParams({ client_id: appId, client_secret: appSecret, code })}`);
      const auth = { authorization: `Bearer ${access_token}` };
      await get(`${BASE}/${version}/${wabaId}/subscribed_apps`, { method: 'POST', headers: auth });
      const list = await get(`${BASE}/${version}/${wabaId}/phone_numbers?fields=id,display_phone_number,verified_name,is_on_biz_app`, { headers: auth });
      const phone = list.data?.find(n => n.is_on_biz_app) || list.data?.[0];
      if (!phone) throw new Error('مفيش رقم على الحساب ده');
      return { access_token, phone_number_id: phone.id, phone: String(phone.display_phone_number || '').replace(/\D/g, ''), name: phone.verified_name || '', on_biz_app: Boolean(phone.is_on_biz_app) };
    },
    // A WhatsApp Business app number: asks Meta to send its contacts or past chats to our webhook. Once each, within 24 hours of signup.
    async syncApp(number, version, type) {
      await call(`${BASE}/${version}/${number.phone_number_id}/smb_app_data`, number, { messaging_product: 'whatsapp', sync_type: type });
    },
    // Without this Meta keeps the account's incoming messages from reaching the app's webhook.
    async subscribe(number, version) {
      await call(`${BASE}/${version}/${number.waba_id}/subscribed_apps`, number, {});
    },
    async quality(number, version) {
      return (await call(`${BASE}/${version}/${number.phone_number_id}?fields=quality_rating`, number)).quality_rating || '';
    }
  };
}

// Meta signs each webhook with the app secret. An unsigned or wrongly signed call is ignored.
export function validSignature(secret, raw, header) {
  if (!secret || !header) return false;
  const expected = Buffer.from('sha256=' + createHmac('sha256', secret).update(raw).digest('hex'));
  const given = Buffer.from(String(header));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// {{1}}, {{2}}… are filled from contact fields in the order given. Returns null if a value is missing.
export function renderTemplate(template, contact) {
  const values = (template.params || []).map(p => String(p === 'first_name' ? String(contact.name || '').split(' ')[0] : contact[p] || '').trim());
  let missing = false;
  const body = template.body.replace(/\{\{(\d+)\}\}/g, (_, n) => values[n - 1] || (missing = true, ''));
  return missing ? null : { body, values };
}
