import { PROVIDERS } from './llm.js';

export function primary(s) {
  if (s.local_only==='yes') {
    if (s.provider!=='ollama' || (s.llm_base_url && s.llm_base_url!==PROVIDERS.ollama.base))
      throw Error('Local AI requires Ollama on 127.0.0.1:11434');
    return {provider:'ollama',model:s.model,apiKey:'',baseUrl:'',useEnv:false};
  }
  return {provider:s.provider,model:s.model,apiKey:s.llm_api_key,baseUrl:s.llm_base_url,useEnv:false};
}
export async function generate(llm,s,input) {
  const config=primary(s);
  try { return await llm({...config,...input}); }
  catch (error) {
    if (s.local_only==='yes' || s.fallback_enabled!=='yes' ||
        (!error.retryable && error.name!=='TimeoutError')) throw error;
    if (!Object.hasOwn(PROVIDERS,s.fallback_provider) || s.fallback_provider==='custom' ||
        s.fallback_provider===s.provider || !s.fallback_model) throw error;
    return llm({provider:s.fallback_provider,model:s.fallback_model,apiKey:s.fallback_key,baseUrl:'',useEnv:false,...input});
  }
}
