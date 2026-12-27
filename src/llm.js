// Any provider: a preset, or "custom" for any OpenAI-compatible URL.
// The key comes from the dashboard, or from the provider's environment variable.
export const PROVIDERS = {
  anthropic: { label: 'Claude (Anthropic)', env: 'ANTHROPIC_API_KEY', model: 'claude-sonnet-5-6' },
  openai: { label: 'ChatGPT (OpenAI)', env: 'OPENAI_API_KEY', base: 'https://api.openai.com/v1' },
  gemini: { label: 'Gemini (Google)', env: 'GEMINI_API_KEY' },
  openrouter: { label: 'OpenRouter', env: 'OPENROUTER_API_KEY', base: 'https://openrouter.ai/api/v1' },
  groq: { label: 'Groq', env: 'GROQ_API_KEY', base: 'https://api.groq.com/openai/v1' },
  mistral: { label: 'Mistral', env: 'MISTRAL_API_KEY', base: 'https://api.mistral.ai/v1' },
  deepseek: { label: 'DeepSeek', env: 'DEEPSEEK_API_KEY', base: 'https://api.deepseek.com/v1', region: 'cn' },
  xai: { label: 'Grok (xAI)', env: 'XAI_API_KEY', base: 'https://api.x.ai/v1' },
  cohere: { label: 'Cohere', env: 'COHERE_API_KEY', base: 'https://api.cohere.ai/compatibility/v1' },
  perplexity: { label: 'Perplexity', env: 'PERPLEXITY_API_KEY', base: 'https://api.perplexity.ai' },
  together: { label: 'Together AI', env: 'TOGETHER_API_KEY', base: 'https://api.together.xyz/v1' },
  fireworks: { label: 'Fireworks', env: 'FIREWORKS_API_KEY', base: 'https://api.fireworks.ai/inference/v1' },
  cerebras: { label: 'Cerebras', env: 'CEREBRAS_API_KEY', base: 'https://api.cerebras.ai/v1' },
  nvidia: { label: 'NVIDIA NIM', env: 'NVIDIA_API_KEY', base: 'https://integrate.api.nvidia.com/v1' },
  qwen: { label: 'Qwen (Alibaba)', env: 'DASHSCOPE_API_KEY', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', region: 'cn' },
  kimi: { label: 'Kimi (Moonshot)', env: 'MOONSHOT_API_KEY', base: 'https://api.moonshot.ai/v1', region: 'cn' },
  zhipu: { label: 'GLM (Zhipu / Z.ai)', env: 'ZAI_API_KEY', base: 'https://api.z.ai/api/paas/v4', region: 'cn' },
  minimax: { label: 'MiniMax', env: 'MINIMAX_API_KEY', base: 'https://api.minimax.io/v1', region: 'cn' },
  doubao: { label: 'Doubao (ByteDance)', env: 'ARK_API_KEY', base: 'https://ark.ap-southeast.bytepluses.com/api/v3', region: 'cn' },
  wenxin: { label: 'ERNIE (Baidu)', env: 'QIANFAN_API_KEY', base: 'https://qianfan.baidubce.com/v2', region: 'cn' },
  hunyuan: { label: 'Hunyuan (Tencent)', env: 'HUNYUAN_API_KEY', base: 'https://api.hunyuan.cloud.tencent.com/v1', region: 'cn' },
  stepfun: { label: 'StepFun', env: 'STEPFUN_API_KEY', base: 'https://api.stepfun.com/v1', region: 'cn' },
  siliconcloud: { label: 'SiliconFlow', env: 'SILICONFLOW_API_KEY', base: 'https://api.siliconflow.com/v1', region: 'cn' },
  yi: { label: 'Yi (01.AI)', env: 'YI_API_KEY', base: 'https://api.lingyiwanwu.com/v1', region: 'cn' },
  ollama: { label: 'Ollama (موديل على جهازك)', base: 'http://127.0.0.1:11434/v1', keyless: true },
  custom: { label: 'مزود تاني متوافق مع OpenAI', env: 'LLM_API_KEY', keyless: true }
};

// A provider's environment key is only ever sent to that provider's own address.
const keyFor = (p, apiKey, baseUrl, useEnv) => apiKey || (useEnv && p.env && (!baseUrl || baseUrl === p.base) ? process.env[p.env] : '') || '';

// The models the account can use right now, asked from the provider itself.
export async function listModels({ provider, apiKey, baseUrl, useEnv=true }) {
  const p = PROVIDERS[provider];
  if (!p) throw new Error('مزود غير معروف');
  const key = keyFor(p, apiKey, baseUrl, useEnv);
  if (!key && !p.keyless) throw new Error('احفظ مفتاح المزود الأول');
  const [url, headers] = provider === 'anthropic' ? ['https://api.anthropic.com/v1/models?limit=100', { 'x-api-key': key, 'anthropic-version': '2023-06-01' }]
    : provider === 'gemini' ? ['https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { 'x-goog-api-key': key }]
    : [`${(baseUrl || p.base || '').replace(/\/+$/, '')}/models`, key ? { authorization: `Bearer ${key}` } : {}];
  const res = await fetch(url, { redirect:'error', headers, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`خطأ من مزود الموديل ${res.status}`);
  const d = await res.json();
  return (d.data || d.models || []).map(m => String(m.id || m.name || '').replace(/^models\//, '')).filter(Boolean).sort();
}

export async function complete({ provider = 'anthropic', model, apiKey, baseUrl, useEnv=true, system, prompt }) {
  const p = PROVIDERS[provider];
  if (!p) throw new Error('مزود غير معروف');
  const m = model || (useEnv && process.env.LLM_MODEL) || p.model;
  if (!m) throw new Error('اكتب اسم الموديل في الإعدادات');
  const key = keyFor(p, apiKey, baseUrl, useEnv);
  if (!key && !p.keyless) throw new Error(`حط مفتاح المزود في الإعدادات أو ${p.env} في ملف .env`);
  const post = async (url, headers, body) => {
    const res = await fetch(url, { redirect:'error', method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw Object.assign(new Error(`Model provider HTTP ${res.status}`),{retryable:res.status===429 || res.status>=500});
    return res.json();
  };
  let text;
  if (provider === 'anthropic') {
    const d = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      { model: m, max_tokens: 1200, system, messages: [{ role: 'user', content: prompt }] });
    text = d.content?.filter(b => b.type === 'text').map(b => b.text).join('');
  } else if (provider === 'gemini') {
    const d = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { 'x-goog-api-key': key },
      { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }] });
    text = d.candidates?.[0]?.content?.parts?.map(x => x.text).join('');
  } else {
    // A custom URL only ever receives the key saved for it, never another provider's key.
    const base = (baseUrl || p.base)?.replace(/\/+$/, '');
    if (!base) throw new Error('اكتب رابط المزود في الإعدادات');
    const d = await post(`${base}/chat/completions`, key ? { authorization: `Bearer ${key}` } : {},
      { model: m, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] });
    text = d.choices?.[0]?.message?.content;
  }
  if (!text?.trim()) throw new Error('الموديل رجع رد فاضي');
  return text.trim();
}
