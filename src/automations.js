// Connect to anything: on an event, call any HTTPS API or any Composio tool with your own fields.
export const EVENTS = { reply: 'رد من عميل', goal_reached: 'تحقق الهدف', handoff_needed: 'عميل محتاج تدخل', new_lead: 'ليد جديد', opt_out: 'طلب إيقاف', lost: 'محادثة اتقفلت', blocked: 'بلوك أو بلاغ' };
export const FIELDS = ['name', 'phone', 'company', 'title', 'email', 'city', 'source_type', 'source_channel', 'stage', 'event'];

// Placeholders are filled after the JSON is parsed, so a customer's text can never change the request's shape.
export const fill = (value, data) => Array.isArray(value) ? value.map(v => fill(v, data))
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, data)]))
  : typeof value === 'string' ? value.replace(/\{\{(\w+)\}\}/g, (_, k) => (FIELDS.includes(k) ? String(data[k] ?? '') : '')) : value;

export function parseObject(text, label) {
  let v;
  try { v = JSON.parse(text || '{}'); } catch { throw new Error(`${label}: صيغة JSON غلط`); }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`${label}: لازم يكون { }`);
  return v;
}

export async function runAutomation(rule, data, { composioRun, fetchFn = fetch }) {
  const body = fill(JSON.parse(rule.body), data);
  if (rule.kind === 'composio') { await composioRun(rule.target, body); return 'تم'; }
  const res = await fetchFn(rule.target, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { 'content-type': 'application/json', ...JSON.parse(rule.headers) }, body: JSON.stringify(Object.keys(body).length ? body : data) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return 'تم';
}
