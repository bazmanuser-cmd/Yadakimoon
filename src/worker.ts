import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

export interface Env {
  ASSETS: Fetcher;
  GEMINI_API_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_STORAGE_BUCKET?: string;
  ADMIN_USERNAME?: string;
  ADMIN_INITIAL_PASSWORD?: string;
  SESSION_SECRET?: string;
}

interface GoogleCertsCache {
  certs: Record<string, CryptoKey>;
  expiresAt: number;
}

let certsCache: GoogleCertsCache | null = null;

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function pemToDer(pem: string): ArrayBuffer {
  const clean = pem
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getGoogleFirebasePublicKeys(): Promise<Record<string, CryptoKey>> {
  const now = Date.now();
  if (certsCache && certsCache.expiresAt > now) {
    return certsCache.certs;
  }

  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!res.ok) {
    throw new Error('Failed to fetch Google Firebase public certificates');
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  const rawCerts = (await res.json()) as Record<string, string>;
  const keys: Record<string, CryptoKey> = {};

  for (const [kid, pem] of Object.entries(rawCerts)) {
    const der = pemToDer(pem);
    keys[kid] = await crypto.subtle.importKey(
      'spki',
      der,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
  }

  certsCache = {
    certs: keys,
    expiresAt: now + Math.max(60, maxAgeSec) * 1000,
  };
  return keys;
}

async function verifyFirebaseIdToken(token: string): Promise<Record<string, unknown> | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;

    const header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(headerB64))) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGoogleFirebasePublicKeys();
    const publicKey = certs[header.kid];
    if (!publicKey) return null;

    const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const signature = base64UrlToBytes(sigB64);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publicKey, signature, signingInput);
    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64))) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      auth_time?: number;
    };

    const projectId = firebaseConfig.projectId;
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) return null;
    if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 60) return null;

    return payload;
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

async function requireAuth(request: Request): Promise<Record<string, unknown> | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  return verifyFirebaseIdToken(token);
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
      const hasGemini = Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY');
      const hasSupabase = Boolean(env.SUPABASE_URL?.trim() && env.SUPABASE_SERVICE_ROLE_KEY?.trim());
      return jsonResponse({
        ok: true,
        runtime: 'cloudflare-worker',
        serverTime: Date.now(),
        services: {
          geminiConfigured: hasGemini,
          supabaseConfigured: hasSupabase,
          firebaseProject: firebaseConfig.projectId,
        },
      });
    }

    if (url.pathname === '/api/auth/verify-token') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method Not Allowed' }, 405);
      }
      const user = await requireAuth(request);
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

      const user = await requireAuth(request);
      if (!user) {
        return jsonResponse({ error: 'برای استفاده از دستیار هوشمند ابتدا وارد حساب کاربری شوید.' }, 401);
      }

      const geminiKey = env.GEMINI_API_KEY?.trim();
      if (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY') {
        return jsonResponse(
          { error: 'متغیر GEMINI_API_KEY در تنظیمات Cloudflare Worker تنظیم نشده است.' },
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
        const aiClient = new GoogleGenAI({ apiKey: geminiKey });
        const inputPayload =
          imageBase64 && imageMimeType
            ? [
                { type: 'image' as const, mime_type: imageMimeType, data: imageBase64 },
                { type: 'text' as const, text: message },
              ]
            : message;

        const interaction = await aiClient.interactions.create({
          model: 'gemini-4-hydrogen',
          input: inputPayload,
          system_instruction: systemInstruction,
          tools: useWebSearch ? [{ type: 'google_search' }] : undefined,
          store: false,
        });

        const webSources: Array<{ url: string; title?: string }> = [];
        for (const step of interaction.steps ?? []) {
          if (step.type === 'model_output') {
            for (const block of step.content ?? []) {
              if (block.type === 'text') {
                for (const ann of block.annotations ?? []) {
                  if (ann.type === 'url_citation' && ann.url) {
                    const safeUrl = sanitizeHttpUrl(ann.url);
                    if (safeUrl) webSources.push({ url: safeUrl, title: ann.title });
                  }
                }
              }
            }
          }
        }

        return jsonResponse({
          reply: interaction.output_text || 'پاسخی از مدل دریافت نشد.',
          webSources,
          usedWebSearch: useWebSearch,
        });
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'خطای ناشناخته در ارتباط با Gemini';
        console.error('Gemini assist error:', detail);
        return jsonResponse(
          { error: 'ارتباط با سرویس هوش مصنوعی با خطا مواجه شد.', detail },
          502,
        );
      }
    }

    if (url.pathname === '/api/media/status') {
      const user = await requireAuth(request);
      if (!user) return jsonResponse({ error: 'احراز هویت الزامی است.' }, 401);
      const bucket = (env.SUPABASE_STORAGE_BUCKET?.trim() || 'yadakimoon-media').replace(/[^a-zA-Z0-9._-]/g, '');
      const configured = Boolean(env.SUPABASE_URL?.trim() && env.SUPABASE_SERVICE_ROLE_KEY?.trim());
      return jsonResponse({ configured, bucket });
    }

    if (url.pathname === '/api/ads' && request.method === 'GET') {
      const user = await requireAuth(request);
      if (!user) return jsonResponse({ error: 'احراز هویت الزامی است.' }, 401);
      const sbUrl = env.SUPABASE_URL?.trim();
      const sbKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
      if (!sbUrl || !sbKey) {
        return jsonResponse({ ads: [], supabaseConfigured: false });
      }
      const sb = createClient(sbUrl, sbKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await sb.from('yadakimoon_ads').select('*').limit(50);
      if (error) {
        return jsonResponse({ ads: [], supabaseConfigured: true, error: error.message }, 502);
      }
      return jsonResponse({ ads: data ?? [], supabaseConfigured: true });
    }

    // Serve static assets from Vite build output (`dist`)
    return env.ASSETS.fetch(request);
  },
};
