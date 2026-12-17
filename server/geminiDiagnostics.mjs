export function normalizeGeminiModelName(name) {
  return String(name || '').trim().replace(/^models\//, '');
}

export function selectAvailableGeminiModel(availableModels, requestedModel = '') {
  const normalized = availableModels
    .map((model) => {
      if (typeof model === 'string') return { name: normalizeGeminiModelName(model), methods: null };
      return {
        name: normalizeGeminiModelName(model?.name),
        methods: Array.isArray(model?.supportedGenerationMethods)
          ? model.supportedGenerationMethods
          : null,
      };
    })
    .filter(({ name, methods }) => name && (!methods || methods.includes('generateContent')));
  const requested = normalizeGeminiModelName(requestedModel);
  if (requested && normalized.some(({ name }) => name === requested)) return requested;
  const usable = normalized.filter(({ name }) => /^gemini-[a-z0-9.-]+$/i.test(name) && !name.includes('embedding'));
  // Prefer full-capability models over lightweight "lite" variants when both are available.
  return (usable.find(({ name }) => !/-lite$/.test(name)) || usable[0])?.name || '';
}

export function classifyGeminiError(error) {
  const status = Number(error?.status || error?.response?.status || error?.code || 0);
  const message = String(error?.message || error || '');
  const cause = String(error?.cause?.message || '');
  const text = `${message} ${cause}`.toLowerCase();

  if (/timed out|timeout/i.test(text)) {
    return { code: 'TIMEOUT', message: 'درخواست Gemini بیش از زمان مجاز پاسخ داد.' };
  }
  if (status === 401 || /api key not valid|invalid api key|api_key_invalid/i.test(text)) {
    return { code: 'INVALID_API_KEY', message: 'کلید Gemini نامعتبر است.' };
  }
  if (/api (?:has not been used|is disabled|not enabled)|service_disabled|api_not_enabled/i.test(text)) {
    return { code: 'API_NOT_ENABLED', message: 'Gemini API برای پروژه فعال نیست؛ API را در Google Cloud فعال کنید.' };
  }
  if (/quota|resource exhausted|quota_exceeded/i.test(text)) {
    return { code: 'QUOTA_EXCEEDED', message: 'سهمیه Gemini پر شده است.' };
  }
  if (status === 429 || /rate limit|too many requests|resource_exhausted/i.test(text)) {
    return { code: 'RATE_LIMITED', message: 'محدودیت نرخ درخواست Gemini فعال است.' };
  }
  if (/econnrefused|enotfound|etimedout|fetch failed|network|socks|proxy|tunnel/i.test(text)) {
    return { code: 'NETWORK_ERROR', message: 'اتصال شبکه به Gemini برقرار نشد.' };
  }
  if (status === 403 || /permission denied|forbidden|api has not been used|api is disabled/i.test(text)) {
    return { code: 'API_FORBIDDEN', message: 'دسترسی Gemini مجاز نیست یا API موردنیاز غیرفعال است.' };
  }
  if (status === 404 || /model.*not found|not supported for generatecontent/i.test(text)) {
    return { code: 'MODEL_UNAVAILABLE', message: 'مدل Gemini برای کلید فعلی در دسترس نیست.' };
  }
  if (/invalid json|unexpected token|response.*invalid|<!doctype html|<html\b/i.test(text)) {
    return { code: 'INVALID_RESPONSE', message: 'پاسخ Gemini معتبر نبود.' };
  }
  return { code: 'UNKNOWN', message: 'ارتباط با Gemini با خطای نامشخص مواجه شد.' };
}
