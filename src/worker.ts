interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface Env {
  ASSETS: Fetcher;
  YADAKIMOON_AI_API_KEY?: string;
  YADAKIMOON_AI_ENDPOINT?: string;
  YADAKIMOON_MEDIA_URL?: string;
  YADAKIMOON_MEDIA_SERVICE_KEY?: string;
  YADAKIMOON_MEDIA_BUCKET?: string;
  ADMIN_USERNAME?: string;
  ADMIN_INITIAL_PASSWORD?: string;
  SESSION_SECRET?: string;
  YADAKIMOON_AUTH_VERIFY_URL?: string;
}

function sanitizeHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }

    return null;
  } catch {
    return null;
  }

}

function jsonResponse(data: unknown, status = 200, extraHeaders: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      ...extraHeaders,
    },
  });
}

async function requireAuth(request: Request, env: Env): Promise<Record<string, unknown> | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  const verifyUrl = env.YADAKIMOON_AUTH_VERIFY_URL?.trim();
  if (!verifyUrl) return null;
  try {
    const response = await fetch(verifyUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { user?: Record<string, unknown> };
    return payload.user || null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Max-Age': '86400',
        },
      });
    }

    if (url.pathname === '/api/health') {
      const hasYadakimoonAI = Boolean(env.YADAKIMOON_AI_API_KEY && env.YADAKIMOON_AI_API_KEY.trim() !== 'MY_YADAKIMOON_AI_API_KEY');
      const hasYadakimoonMedia = Boolean(env.YADAKIMOON_MEDIA_URL?.trim() && env.YADAKIMOON_MEDIA_SERVICE_KEY?.trim());
      return jsonResponse({
        ok: true,
        runtime: 'cloudflare-worker',
        serverTime: Date.now(),
        services: {
          yadakimoonAIConfigured: hasYadakimoonAI,
          mediaConfigured: hasYadakimoonMedia,
          yadakimoonAuthProject: env.YADAKIMOON_AUTH_VERIFY_URL?.trim() || '',
        },
      });
    }

    if (url.pathname === '/api/auth/verify-token') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method Not Allowed' }, 405);
      }
      const user = await requireAuth(request, env);
      if (!user) {
        return jsonResponse({ error: 'توکن احراز هویت معتبر نیست یا منقضی شده است.' }, 401);
      }
      return jsonResponse({
        ok: true,
        uid: user.sub,
        email: user.email ?? null,
        emailVerified: Boolean(user.email_verified),
      });
    }

    if (url.pathname === '/api/ai/assist') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'فقط درخواست POST برای این مسیر مجاز است.' }, 405);
      }

      const user = await requireAuth(request, env);
      if (!user) {
        return jsonResponse({ error: 'برای استفاده از دستیار هوشمند ابتدا وارد حساب کاربری شوید.' }, 401);
      }

      const yadakimoonAIKey = env.YADAKIMOON_AI_API_KEY?.trim();
      if (!yadakimoonAIKey || yadakimoonAIKey === 'MY_YADAKIMOON_AI_API_KEY') {
        return jsonResponse(
          { error: 'متغیر YADAKIMOON_AI_API_KEY در تنظیمات Cloudflare Worker تنظیم نشده است.' },
          503,
        );
      }

      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return jsonResponse({ error: 'بدنه درخواست JSON معتبر نیست.' }, 400);
      }

      const message = typeof body.message === 'string' ? body.message.trim() : '';
      const role = typeof body.role === 'string' ? body.role : 'PUBLIC';
      const contextParts = Array.isArray(body.contextParts) ? body.contextParts : [];
      const contextListings = Array.isArray(body.contextListings) ? body.contextListings : [];
      const useWebSearch = Boolean(body.useWebSearch);
      const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
      const imageMimeType = typeof body.imageMimeType === 'string' ? body.imageMimeType : '';

      if (!message) {
        return jsonResponse({ error: 'متن پیام الزامی است.' }, 400);
      }

      const roleGuidanceMap: Record<string, string> = {
        PRIVATE_CUSTOMER:
          'نقش کاربر: مشتری خصوصی. تمرکز: شناسایی ساده و دقیق قطعه، توضیح تفاوت قطعات اصلی و جایگزین، پیشنهاد فروشنده مناسب از داده‌های داخلی.',
        CORPORATE_CUSTOMER:
          'نقش کاربر: مشتری شرکتی / واحد خرید سازمانی. تمرکز: تحلیل تأمین عمده (RFQ)، مقایسه پیش‌فاکتورها، ریسک تأمین، کدهای معادل OEM.',
        SMALL_SELLER:
          'نقش کاربر: فروشنده / واسطه. تمرکز: نوشتن عنوان و توضیحات حرفه‌ای آگهی، پیشنهاد دسته‌بندی، کشف تقاضای مشتریان و پاسخ حرفه‌ای.',
        LARGE_SELLER:
          'نقش کاربر: واردکننده / عمده‌فروش. تمرکز: تحلیل تقاضای بازار، کشف قطعات پرتقاضا، قیمت‌گذاری پلکانی و مدیریت کاتالوگ.',
        PUBLIC:
          'نقش کاربر: بازدیدکننده عمومی یدکیمون. تمرکز: راهنمایی برای یافتن قطعه، شماره فنی، OEM و اتصال به فروشندگان داخلی.',
      };

      const internalContextSummary = JSON.stringify(
        {
          internalPartsCount: contextParts.length,
          internalParts: contextParts.slice(0, 8),
          activeListingsCount: contextListings.length,
          activeListings: contextListings.slice(0, 8),
        },
        null,
        2,
      );

      const systemInstruction = [
        'تو دستیار هوشمند تخصصی پلتفرم «Yadakimoon | یدکیمون» هستی.',
        roleGuidanceMap[role] || roleGuidanceMap.PUBLIC,
        'قوانین قطعی و غیرقابل تخطی:',
        '۱) همیشه اطلاعات استخراج‌شده از «بانک داخلی یدکیمون» را کاملاً از «اطلاعات عمومی وب» تفکیک کن.',
        '۲) هرگز شماره فنی، کد OEM، قیمت، موجودی یا سازگاری قطعه را بدون استناد به رکورد داخلی یا منبع معتبر جعل نکن.',
        '۳) هنگام ارجاع به قطعه یا آگهی داخلی، حتماً شناسه رکورد و کد OEM/فنی آن را ذکر کن.',
        '۴) اگر تصویر قطعه ارسال شده، ویژگی‌های ظاهری و نوشته‌های قابل خواندن روی قطعه را استخراج کن، اما صراحتاً هشدار بده که تشخیص تصویری قطعی نیست و باید با شماره فنی تأیید شود.',
        '۵) پاسخ‌ها را به فارسی حرفه‌ای، ساختاریافته و کاربردی بنویس.',
        `داده‌های فعلی سامانه یدکیمون:\n${internalContextSummary}`,
      ].join('\n');

      try {
        const aiEndpoint = env.YADAKIMOON_AI_ENDPOINT?.trim();
        if (!aiEndpoint) {
          return jsonResponse({ error: 'نشانی سرویس هوش مصنوعی در تنظیمات Worker پیکربندی نشده است.' }, 503);
        }
        const aiResponse = await fetch(`${aiEndpoint.replace(/\/+$/, '')}/v1beta/models/yadakimoon-ai:generateContent`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${yadakimoonAIKey}`,
          },
          body: JSON.stringify({
            systemInstruction,
            message,
            image: imageBase64 && imageMimeType ? { mimeType: imageMimeType, data: imageBase64 } : null,
          }),
        });
        if (!aiResponse.ok) {
          throw new Error(`AI endpoint returned ${aiResponse.status}`);
        }
        const aiPayload = (await aiResponse.json()) as {
          reply?: string;
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const reply =
          aiPayload.reply ||
          aiPayload.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('\n').trim() ||
          'پاسخی از مدل دریافت نشد.';

        return jsonResponse({
          reply,
          webSources: [],
          usedWebSearch: useWebSearch,
        });
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'خطای ناشناخته در ارتباط با YadakimoonAI';
        console.error('YadakimoonAI assist error:', detail);
        return jsonResponse(
          { error: 'ارتباط با سرویس هوش مصنوعی با خطا مواجه شد.', detail },
          502,
        );
      }
    }

    if (url.pathname === '/api/media/status') {
      const user = await requireAuth(request, env);
      if (!user) return jsonResponse({ error: 'احراز هویت الزامی است.' }, 401);
      const bucket = (env.YADAKIMOON_MEDIA_BUCKET?.trim() || 'yadakimoon-media').replace(/[^a-zA-Z0-9._-]/g, '');
      const configured = Boolean(env.YADAKIMOON_MEDIA_URL?.trim() && env.YADAKIMOON_MEDIA_SERVICE_KEY?.trim());
      return jsonResponse({ configured, bucket });
    }

    if (url.pathname === '/api/ads' && request.method === 'GET') {
      const user = await requireAuth(request, env);
      if (!user) return jsonResponse({ error: 'احراز هویت الزامی است.' }, 401);
      const sbUrl = env.YADAKIMOON_MEDIA_URL?.trim();
      const sbKey = env.YADAKIMOON_MEDIA_SERVICE_KEY?.trim();
      if (!sbUrl || !sbKey) {
        return jsonResponse({ ads: [], mediaConfigured: false });
      }
      const mediaResponse = await fetch(`${sbUrl.replace(/\/+$/, '')}/rest/v1/yadakimoon_ads?select=*`, {
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
        },
      });
      if (!mediaResponse.ok) {
        return jsonResponse({ ads: [], mediaConfigured: true, error: 'دریافت تبلیغات ناموفق بود.' }, 502);
      }
      const data = (await mediaResponse.json()) as unknown[];
      return jsonResponse({ ads: data ?? [], mediaConfigured: true });
    }

    // Serve static assets from Vite build output (`dist`)
    return env.ASSETS.fetch(request);
  },
};
