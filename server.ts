import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Initialize Firebase Admin solely for stateless ID token signature verification (no IAM required)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const firebaseAdminAuth = getAuth(adminApp);

// Initialize server-side Supabase client (for direct Ads & Media Storage)
const SUPABASE_URL = process.env.SUPABASE_URL?.trim() || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
const SUPABASE_BUCKET = (process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'yadakimoon-media').replace(/[^a-zA-Z0-9._-]/g, '');

const supabaseClient: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

let supabaseBucketVerified = false;
async function ensureSupabaseBucket(): Promise<SupabaseClient> {
  if (!supabaseClient) {
    throw new Error('متغیرهای SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY در Secrets تنظیم نشده‌اند.');
  }
  if (!supabaseBucketVerified) {
    const { data: buckets, error: listErr } = await supabaseClient.storage.listBuckets();
    if (listErr) {
      throw new Error(`خطا در اتصال به Supabase Storage: ${listErr.message}`);
    }
    const exists = (buckets ?? []).some((b) => b.name === SUPABASE_BUCKET || b.id === SUPABASE_BUCKET);
    if (!exists) {
      const { error: createErr } = await supabaseClient.storage.createBucket(SUPABASE_BUCKET, {
        public: true,
        fileSizeLimit: 8 * 1024 * 1024,
      });
      if (createErr && !createErr.message.toLowerCase().includes('already')) {
        throw new Error(`خطا در ایجاد باکت Supabase: ${createErr.message}`);
      }
    }
    supabaseBucketVerified = true;
  }
  return supabaseClient;
}

interface StoredPromotionalAd {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  subtitle?: string;
  oemCode?: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  city: string;
  placement: 'HOME_BANNER' | 'SEARCH_SPONSORED';
  status: 'ACTIVE' | 'EXPIRED';
  createdAt: number;
  expiresAt: number;
}

const ADS_MANIFEST_PATH = '_system/yadakimoon_ads.json';

async function readSupabaseAds(): Promise<StoredPromotionalAd[]> {
  const sb = await ensureSupabaseBucket();
  // Try Postgres table 'yadakimoon_ads' first if present
  const tableRes = await sb.from('yadakimoon_ads').select('*').order('created_at', { ascending: false }).limit(50);
  if (!tableRes.error && Array.isArray(tableRes.data)) {
    return tableRes.data.map((row: Record<string, unknown>) => ({
      id: String(row.id),
      sellerId: String(row.seller_id ?? ''),
      sellerName: String(row.seller_name ?? ''),
      title: String(row.title ?? ''),
      subtitle: row.subtitle ? String(row.subtitle) : undefined,
      oemCode: row.oem_code ? String(row.oem_code) : undefined,
      mediaUrl: String(row.media_url ?? ''),
      mediaType: row.media_type === 'video' ? 'video' : 'image',
      city: String(row.city ?? 'تهران'),
      placement: row.placement === 'SEARCH_SPONSORED' ? 'SEARCH_SPONSORED' : 'HOME_BANNER',
      status: Number(row.expires_at ?? 0) > Date.now() ? 'ACTIVE' : 'EXPIRED',
      createdAt: Number(row.created_at ?? Date.now()),
      expiresAt: Number(row.expires_at ?? Date.now() + 86400_000),
    }));
  }

  // Automatic fallback to Supabase Storage manifest object when custom Postgres table hasn't been created
  const dl = await sb.storage.from(SUPABASE_BUCKET).download(ADS_MANIFEST_PATH);
  if (dl.error || !dl.data) return [];
  try {
    const raw = await dl.data.text();
    const parsed = JSON.parse(raw) as StoredPromotionalAd[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeSupabaseAd(ad: StoredPromotionalAd): Promise<void> {
  const sb = await ensureSupabaseBucket();
  const tableInsert = await sb.from('yadakimoon_ads').insert({
    id: ad.id,
    seller_id: ad.sellerId,
    seller_name: ad.sellerName,
    title: ad.title,
    subtitle: ad.subtitle ?? '',
    oem_code: ad.oemCode ?? '',
    media_url: ad.mediaUrl,
    media_type: ad.mediaType,
    city: ad.city,
    placement: ad.placement,
    status: ad.status,
    created_at: ad.createdAt,
    expires_at: ad.expiresAt,
  });
  if (!tableInsert.error) return;

  const current = await readSupabaseAds();
  const next = [ad, ...current.filter((item) => item.id !== ad.id)].slice(0, 100);
  const { error: upErr } = await sb.storage.from(SUPABASE_BUCKET).upload(
    ADS_MANIFEST_PATH,
    Buffer.from(JSON.stringify(next), 'utf8'),
    { contentType: 'application/json', upsert: true },
  );
  if (upErr) throw new Error(upErr.message);
}

async function deleteSupabaseAd(adId: string, requesterUid: string, isAdminEmail: boolean): Promise<boolean> {
  const sb = await ensureSupabaseBucket();
  const tableCheck = await sb.from('yadakimoon_ads').select('id, seller_id').eq('id', adId).maybeSingle();
  if (!tableCheck.error) {
    if (!tableCheck.data) return false;
    if (!isAdminEmail && tableCheck.data.seller_id !== requesterUid) {
      throw new Error('FORBIDDEN');
    }
    const delRes = await sb.from('yadakimoon_ads').delete().eq('id', adId);
    if (delRes.error) throw new Error(delRes.error.message);
    return true;
  }

  const current = await readSupabaseAds();
  const target = current.find((a) => a.id === adId);
  if (!target) return false;
  if (!isAdminEmail && target.sellerId !== requesterUid) {
    throw new Error('FORBIDDEN');
  }
  const next = current.filter((a) => a.id !== adId);
  const { error: upErr } = await sb.storage.from(SUPABASE_BUCKET).upload(
    ADS_MANIFEST_PATH,
    Buffer.from(JSON.stringify(next), 'utf8'),
    { contentType: 'application/json', upsert: true },
  );
  if (upErr) throw new Error(upErr.message);
  return true;
}

// Initialize server-side Gemini client
const geminiKey = process.env.GEMINI_API_KEY?.trim();
const aiClient =
  geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'
    ? new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      })
    : null;

// Server-side AI & Search runtime configuration (controllable from /admin)
interface PlatformRuntimeConfig {
  aiEnabled: boolean;
  visionEnabled: boolean;
  ddgEnabled: boolean;
  aiRateLimitPerMin: number;
  systemPromptOverride: string;
}

const runtimeConfig: PlatformRuntimeConfig = {
  aiEnabled: true,
  visionEnabled: true,
  ddgEnabled: true,
  aiRateLimitPerMin: 20,
  systemPromptOverride: '',
};

// Server-side admin auth state (scrypt hashed, never stored in plaintext)
const SESSION_SIGNING_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const CONFIGURED_ADMIN_USER = process.env.ADMIN_USERNAME?.trim() || 'admin';
const CONFIGURED_ADMIN_INITIAL_PASSWORD = process.env.ADMIN_INITIAL_PASSWORD?.trim() || '';

interface AdminCredentialStore {
  username: string;
  passwordHash: string;
  mustChangePassword: boolean;
  source: 'env' | 'bootstrap';
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

let adminCredentials: AdminCredentialStore | null = CONFIGURED_ADMIN_INITIAL_PASSWORD
  ? {
      username: CONFIGURED_ADMIN_USER,
      passwordHash: hashPasswordScrypt(CONFIGURED_ADMIN_INITIAL_PASSWORD),
      mustChangePassword: true,
      source: 'env',
    }
  : null;

interface ServerSecurityLog {
  id: string;
  event: string;
  detail: string;
  ip: string;
  createdAt: number;
}

const serverSecurityLogs: ServerSecurityLog[] = [];
function logSecurityEvent(event: string, detail: string, ip: string) {
  serverSecurityLogs.unshift({
    id: crypto.randomUUID(),
    event,
    detail,
    ip,
    createdAt: Date.now(),
  });
  if (serverSecurityLogs.length > 100) serverSecurityLogs.pop();
}

// Sliding-window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) return false;
  existing.count += 1;
  return true;
}

// Admin login brute-force tracker
const failedAdminAttempts = new Map<string, { count: number; lockedUntil: number }>();

function signAdminToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      role: 'ADMIN',
      iat: Date.now(),
      exp: Date.now() + 8 * 60 * 60 * 1000,
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): { sub: string; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub: string;
      role: string;
      exp: number;
    };
    if (parsed.role !== 'ADMIN' || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function requireAdminBearer(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'احراز هویت مدیر انجام نشده است.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const decoded = verifyAdminToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'نشست مدیر نامعتبر یا منقضی شده است.' });
    return;
  }
  (req as Request & { adminUser?: string }).adminUser = decoded.sub;
  next();
}

async function requireFirebaseAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'برای استفاده از این سرویس ابتدا باید وارد حساب کاربری خود شوید.' });
    return;
  }
  try {
    const decoded = await firebaseAdminAuth.verifyIdToken(authHeader.slice('Bearer '.length).trim());
    (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'توکن احراز هویت معتبر نیست یا منقضی شده است.' });
  }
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

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '12mb' }));

  // Health & service availability endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      serverTime: Date.now(),
      services: {
        geminiConfigured: Boolean(aiClient),
        supabaseConfigured: Boolean(supabaseClient),
        supabaseBucket: SUPABASE_BUCKET,
        aiEnabled: runtimeConfig.aiEnabled,
        ddgEnabled: runtimeConfig.ddgEnabled,
        firebaseProject: firebaseConfig.projectId,
      },
    });
  });

  // Optional Firebase Bearer verification check for client-server parity
  app.post('/api/auth/verify-token', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Bearer token' });
      return;
    }
    try {
      const decoded = await firebaseAdminAuth.verifyIdToken(authHeader.slice(7).trim());
      res.json({ uid: decoded.uid, email: decoded.email, emailVerified: decoded.email_verified });
    } catch {
      res.status(401).json({ error: 'Invalid Firebase token' });
    }
  });

  // --- Direct Supabase Media Upload & Promotional Ads Endpoints (Auth Required) ---
  app.get('/api/media/status', requireFirebaseAuth, (_req, res) => {
    res.json({
      configured: Boolean(supabaseClient),
      bucket: SUPABASE_BUCKET,
    });
  });

  app.post('/api/media/upload', requireFirebaseAuth, async (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser;
    if (!user) {
      res.status(401).json({ error: 'احراز هویت الزامی است.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`media:${user.uid}:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'تعداد آپلود فایل بیش از حد مجاز است. دقایقی دیگر تلاش کنید.' });
      return;
    }
    if (!supabaseClient) {
      res.status(503).json({
        error: 'سرویس Supabase هنوز در Secrets پیکربندی نشده است (SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY را تنظیم کنید).',
      });
      return;
    }

    const { scope = 'listing', mimeType = '', dataBase64 = '' } = req.body ?? {};
    const allowedScopes = new Set(['listing', 'request', 'ad', 'part']);
    const safeScope = allowedScopes.has(String(scope)) ? String(scope) : 'listing';

    const extByMime: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'video/mp4': 'mp4',
      'video/webm': 'webm',
    };
    const ext = extByMime[String(mimeType).toLowerCase()];
    if (!ext) {
      res.status(400).json({ error: 'فرمت فایل مجاز نیست. فرمت‌های مجاز: JPG, PNG, WEBP, GIF, MP4, WEBM.' });
      return;
    }
    if (typeof dataBase64 !== 'string' || dataBase64.length < 16) {
      res.status(400).json({ error: 'داده فایل معتبر نیست.' });
      return;
    }

    const fileBuffer = Buffer.from(dataBase64, 'base64');
    if (fileBuffer.length === 0 || fileBuffer.length > 8 * 1024 * 1024) {
      res.status(400).json({ error: 'حجم فایل باید بین ۱ بایت تا ۸ مگابایت باشد.' });
      return;
    }

    try {
      const sb = await ensureSupabaseBucket();
      const safeUid = user.uid.replace(/[^a-zA-Z0-9_-]/g, '');
      const objectPath = `${safeScope}/${safeUid}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
      const { error: uploadErr } = await sb.storage.from(SUPABASE_BUCKET).upload(objectPath, fileBuffer, {
        contentType: String(mimeType).toLowerCase(),
        upsert: false,
      });
      if (uploadErr) {
        res.status(502).json({ error: `خطا در آپلود به Supabase Storage: ${uploadErr.message}` });
        return;
      }
      const { data: publicData } = sb.storage.from(SUPABASE_BUCKET).getPublicUrl(objectPath);
      res.json({
        url: publicData.publicUrl,
        path: objectPath,
        bucket: SUPABASE_BUCKET,
        mimeType: String(mimeType).toLowerCase(),
        size: fileBuffer.length,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'خطای ارتباط با Supabase Storage.',
      });
    }
  });

  app.get('/api/ads', requireFirebaseAuth, async (_req, res) => {
    if (!supabaseClient) {
      res.json({ ads: [], supabaseConfigured: false });
      return;
    }
    try {
      const all = await readSupabaseAds();
      const now = Date.now();
      const active = all.filter((a) => a.expiresAt > now && a.status === 'ACTIVE');
      res.json({ ads: active, supabaseConfigured: true });
    } catch (err) {
      res.status(502).json({
        ads: [],
        supabaseConfigured: true,
        error: err instanceof Error ? err.message : 'خطا در دریافت تبلیغات از Supabase.',
      });
    }
  });

  app.post('/api/ads', requireFirebaseAuth, async (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser;
    if (!user) {
      res.status(401).json({ error: 'احراز هویت الزامی است.' });
      return;
    }
    if (!supabaseClient) {
      res.status(503).json({
        error: 'برای ثبت تبلیغ، ابتدا SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY را در Secrets تنظیم کنید.',
      });
      return;
    }

    const {
      title,
      subtitle = '',
      oemCode = '',
      mediaUrl,
      mediaType = 'image',
      city = 'تهران',
      placement = 'HOME_BANNER',
      durationHours = 72,
      sellerName = 'فروشنده تأییدشده',
    } = req.body ?? {};

    if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 140) {
      res.status(400).json({ error: 'عنوان تبلیغ باید بین ۳ تا ۱۴۰ کاراکتر باشد.' });
      return;
    }
    const safeMediaUrl = typeof mediaUrl === 'string' ? sanitizeHttpUrl(mediaUrl) : null;
    if (!safeMediaUrl) {
      res.status(400).json({ error: 'آپلود تصویر یا ویدئوی تبلیغ در Supabase الزامی است.' });
      return;
    }

    const now = Date.now();
    const hours = Math.min(720, Math.max(12, Number(durationHours) || 72));
    const ad: StoredPromotionalAd = {
      id: `ad_${now}_${crypto.randomUUID().slice(0, 6)}`,
      sellerId: user.uid,
      sellerName: String(sellerName).trim().slice(0, 120) || 'فروشنده',
      title: title.trim().slice(0, 140),
      subtitle: typeof subtitle === 'string' ? subtitle.trim().slice(0, 220) : '',
      oemCode: typeof oemCode === 'string' ? oemCode.trim().slice(0, 60) : '',
      mediaUrl: safeMediaUrl,
      mediaType: mediaType === 'video' ? 'video' : 'image',
      city: typeof city === 'string' && city.trim() ? city.trim().slice(0, 60) : 'تهران',
      placement: placement === 'SEARCH_SPONSORED' ? 'SEARCH_SPONSORED' : 'HOME_BANNER',
      status: 'ACTIVE',
      createdAt: now,
      expiresAt: now + hours * 3600_000,
    };

    try {
      await writeSupabaseAd(ad);
      res.json({ ad });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'خطا در ذخیره تبلیغ در Supabase.' });
    }
  });

  app.delete('/api/ads/:id', requireFirebaseAuth, async (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser;
    if (!user || !supabaseClient) {
      res.status(401).json({ error: 'احراز هویت یا پیکربندی Supabase الزامی است.' });
      return;
    }
    const adId = String(req.params.id || '').trim();
    if (!adId || !/^[a-zA-Z0-9_-]+$/.test(adId)) {
      res.status(400).json({ error: 'شناسه تبلیغ معتبر نیست.' });
      return;
    }
    try {
      const deleted = await deleteSupabaseAd(adId, user.uid, user.email === 'bazmanuser@gmail.com');
      if (!deleted) {
        res.status(404).json({ error: 'تبلیغ یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'شما مجاز به حذف این تبلیغ نیستید.' });
        return;
      }
      res.status(502).json({ error: err instanceof Error ? err.message : 'خطا در حذف تبلیغ.' });
    }
  });

  // --- Hidden /admin Authentication Endpoints ---
  app.get('/api/admin/status', (_req, res) => {
    res.json({
      configured: Boolean(adminCredentials),
      source: adminCredentials?.source ?? 'unclaimed',
      expectedUsername: CONFIGURED_ADMIN_USER,
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    const ip = getClientIp(req);
    if (adminCredentials) {
      res.status(409).json({ error: 'حساب مدیر قبلاً پیکربندی شده است. از فرم ورود استفاده کنید.' });
      return;
    }
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || username.trim().length < 3 || username.trim().length > 40) {
      res.status(400).json({ error: 'نام کاربری باید بین ۳ تا ۴۰ کاراکتر باشد.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'رمز عبور اولیه مدیر باید حداقل ۸ کاراکتر باشد.' });
      return;
    }
    adminCredentials = {
      username: username.trim(),
      passwordHash: hashPasswordScrypt(password),
      mustChangePassword: false,
      source: 'bootstrap',
    };
    const token = signAdminToken(adminCredentials.username);
    logSecurityEvent('ADMIN_BOOTSTRAP', `حساب مدیر اولیه (${adminCredentials.username}) راه‌اندازی شد.`, ip);
    res.json({ token, username: adminCredentials.username, mustChangePassword: false });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = getClientIp(req);
    const lock = failedAdminAttempts.get(ip);
    if (lock && lock.lockedUntil > Date.now()) {
      res.status(429).json({ error: 'تعداد تلاش‌های ناموفق بیش از حد است. ۵ دقیقه دیگر تلاش کنید.' });
      return;
    }
    if (!adminCredentials) {
      res.status(400).json({ error: 'حساب اولیه مدیر هنوز راه‌اندازی نشده است.' });
      return;
    }
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'نام کاربری و رمز عبور الزامی است.' });
      return;
    }
    const userMatch = username.trim() === adminCredentials.username;
    const passMatch = verifyPasswordScrypt(password, adminCredentials.passwordHash);
    if (!userMatch || !passMatch) {
      const nextCount = (lock?.count ?? 0) + 1;
      failedAdminAttempts.set(ip, {
        count: nextCount,
        lockedUntil: nextCount >= 6 ? Date.now() + 5 * 60 * 1000 : 0,
      });
      logSecurityEvent('ADMIN_LOGIN_FAILED', `تلاش ناموفق برای نام کاربری ${username.trim()}`, ip);
      res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
      return;
    }
    failedAdminAttempts.delete(ip);
    const token = signAdminToken(adminCredentials.username);
    logSecurityEvent('ADMIN_LOGIN_SUCCESS', `ورود موفق مدیر (${adminCredentials.username})`, ip);
    res.json({
      token,
      username: adminCredentials.username,
      mustChangePassword: adminCredentials.mustChangePassword,
    });
  });

  app.post('/api/admin/change-password', requireAdminBearer, (req, res) => {
    const ip = getClientIp(req);
    if (!adminCredentials) {
      res.status(400).json({ error: 'حساب مدیر یافت نشد.' });
      return;
    }
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'رمز فعلی و رمز جدید الزامی است.' });
      return;
    }
    if (!verifyPasswordScrypt(currentPassword, adminCredentials.passwordHash)) {
      res.status(403).json({ error: 'رمز عبور فعلی صحیح نیست.' });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'رمز عبور جدید باید بین ۸ تا ۱۲۸ کاراکتر باشد.' });
      return;
    }
    adminCredentials = {
      ...adminCredentials,
      passwordHash: hashPasswordScrypt(newPassword),
      mustChangePassword: false,
    };
    logSecurityEvent('ADMIN_PASSWORD_CHANGED', 'رمز عبور مدیر با موفقیت تغییر یافت.', ip);
    res.json({ ok: true, mustChangePassword: false });
  });

  app.get('/api/admin/ai-config', requireAdminBearer, (_req, res) => {
    res.json({
      config: runtimeConfig,
      geminiConfigured: Boolean(aiClient),
      securityLogs: serverSecurityLogs.slice(0, 30),
    });
  });

  app.post('/api/admin/ai-config', requireAdminBearer, (req, res) => {
    const ip = getClientIp(req);
    const body = req.body ?? {};
    if (typeof body.aiEnabled === 'boolean') runtimeConfig.aiEnabled = body.aiEnabled;
    if (typeof body.visionEnabled === 'boolean') runtimeConfig.visionEnabled = body.visionEnabled;
    if (typeof body.ddgEnabled === 'boolean') runtimeConfig.ddgEnabled = body.ddgEnabled;
    if (typeof body.aiRateLimitPerMin === 'number' && body.aiRateLimitPerMin >= 1 && body.aiRateLimitPerMin <= 120) {
      runtimeConfig.aiRateLimitPerMin = Math.round(body.aiRateLimitPerMin);
    }
    if (typeof body.systemPromptOverride === 'string') {
      runtimeConfig.systemPromptOverride = body.systemPromptOverride.slice(0, 1000);
    }
    logSecurityEvent('ADMIN_AI_CONFIG_UPDATED', 'تنظیمات هوش مصنوعی و جست‌وجوی وب به‌روزرسانی شد.', ip);
    res.json({ ok: true, config: runtimeConfig });
  });

  // --- Server-Side DuckDuckGo Web Search (Auth Required) ---
  app.get('/api/search/ddg', requireFirebaseAuth, async (req, res) => {
    if (!runtimeConfig.ddgEnabled) {
      res.status(503).json({ error: 'جست‌وجوی وب توسط مدیر سامانه موقتاً غیرفعال شده است.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`ddg:${ip}`, 30, 60_000)) {
      res.status(429).json({ error: 'تعداد درخواست‌های جست‌وجوی وب بیش از حد مجاز است.' });
      return;
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 160) : '';
    if (!q) {
      res.status(400).json({ error: 'عبارت جست‌وجو الزامی است.' });
      return;
    }

    const directSearchUrl = `https://duckduckgo.com/?q=${encodeURIComponent(q)}`;
    const results: Array<{ title: string; snippet: string; url: string; sourceHost: string; imageUrl?: string }> = [];

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      // 1) Try DuckDuckGo HTML Lite endpoint for real web snippets
      const htmlRes = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; YadakimoonBot/1.0)',
          Accept: 'text/html',
        },
      }).catch(() => null);

      if (htmlRes && htmlRes.ok) {
        const htmlText = await htmlRes.text();
        const linkRegex = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
        const snippetRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
        const links: Array<{ href: string; title: string }> = [];
        let m: RegExpExecArray | null;
        while ((m = linkRegex.exec(htmlText)) !== null && links.length < 10) {
          let rawHref = m[1];
          if (rawHref.startsWith('//')) rawHref = `https:${rawHref}`;
          try {
            const u = new URL(rawHref);
            const uddg = u.searchParams.get('uddg');
            if (uddg) rawHref = decodeURIComponent(uddg);
          } catch {
            // keep rawHref for sanitization below
          }
          const safeUrl = sanitizeHttpUrl(rawHref);
          const title = decodeHtmlEntities(m[2]);
          if (safeUrl && title) {
            links.push({ href: safeUrl, title });
          }
        }
        const snippets: string[] = [];
        let s: RegExpExecArray | null;
        while ((s = snippetRegex.exec(htmlText)) !== null && snippets.length < 10) {
          snippets.push(decodeHtmlEntities(s[1]));
        }
        links.forEach((item, idx) => {
          try {
            const host = new URL(item.href).hostname;
            results.push({
              title: item.title,
              snippet: snippets[idx] || 'نتیجه یافت‌شده در جست‌وجوی وب DuckDuckGo',
              url: item.href,
              sourceHost: host,
            });
          } catch {
            // ignore invalid URL
          }
        });
      }

      // 2) Supplement with DuckDuckGo Instant Answer JSON API if HTML returned fewer items
      if (results.length === 0) {
        const iaRes = await fetch(
          `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
          { signal: controller.signal },
        ).catch(() => null);

        if (iaRes && iaRes.ok) {
          const data = (await iaRes.json()) as {
            Heading?: string;
            AbstractText?: string;
            AbstractURL?: string;
            Image?: string;
            RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
          };
          if (data.AbstractURL && data.AbstractText) {
            const safeUrl = sanitizeHttpUrl(data.AbstractURL);
            if (safeUrl) {
              results.push({
                title: data.Heading || q,
                snippet: data.AbstractText,
                url: safeUrl,
                sourceHost: new URL(safeUrl).hostname,
                imageUrl: data.Image ? sanitizeHttpUrl(`https://duckduckgo.com${data.Image}`) ?? undefined : undefined,
              });
            }
          }
          for (const topic of data.RelatedTopics ?? []) {
            if (results.length >= 8) break;
            if (topic.FirstURL && topic.Text) {
              const safeUrl = sanitizeHttpUrl(topic.FirstURL);
              if (safeUrl) {
                results.push({
                  title: topic.Text.split(' - ')[0].slice(0, 100),
                  snippet: topic.Text,
                  url: safeUrl,
                  sourceHost: new URL(safeUrl).hostname,
                });
              }
            }
          }
        }
      }

      clearTimeout(timeout);

      res.json({
        query: q,
        results,
        liveResultsAvailable: results.length > 0,
        sourceType: results.length > 0 ? 'DDG_WEB' : 'DIRECT_LINK_FALLBACK',
        directSearchUrl,
        disclaimer: 'این نتایج از جست‌وجوی اینترنتی DuckDuckGo دریافت شده‌اند و لزوماً توسط یدکیمون تأیید فنی نشده‌اند.',
      });
    } catch {
      res.json({
        query: q,
        results: [],
        liveResultsAvailable: false,
        sourceType: 'DIRECT_LINK_FALLBACK',
        directSearchUrl,
        disclaimer: 'دسترسی مستقیم به نتایج وب در این محیط محدود بود؛ از لینک مستقیم DuckDuckGo استفاده کنید.',
      });
    }
  });

  // --- Server-Side Yadakimoon AI (Gemini Interactions API, Auth Required) ---
  app.post('/api/ai/assist', requireFirebaseAuth, async (req, res) => {
    if (!runtimeConfig.aiEnabled) {
      res.status(503).json({ error: 'دستیار هوشمند موقتاً توسط مدیر غیرفعال شده است.' });
      return;
    }
    if (!aiClient) {
      res.status(503).json({
        error: 'کلید API هوش مصنوعی (GEMINI_API_KEY) در تنظیمات سرور پیکربندی نشده است.',
      });
      return;
    }

    const ip = getClientIp(req);
    if (!checkRateLimit(`ai:${ip}`, runtimeConfig.aiRateLimitPerMin, 60_000)) {
      res.status(429).json({ error: 'محدودیت نرخ درخواست دستیار هوشمند. لطفاً یک دقیقه دیگر تلاش کنید.' });
      return;
    }

    const {
      message,
      role = 'PUBLIC',
      contextParts = [],
      contextListings = [],
      useWebSearch = false,
      imageBase64,
      imageMimeType,
    } = req.body ?? {};

    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'متن پیام الزامی است.' });
      return;
    }
    if (imageBase64 && !runtimeConfig.visionEnabled) {
      res.status(503).json({ error: 'تحلیل تصویر قطعه موقتاً توسط مدیر غیرفعال شده است.' });
      return;
    }

    const roleGuidanceMap: Record<string, string> = {
      PRIVATE_CUSTOMER: 'نقش کاربر: مشتری خصوصی. تمرکز: شناسایی ساده و دقیق قطعه، توضیح تفاوت قطعات اصلی و جایگزین، پیشنهاد فروشنده مناسب از داده‌های داخلی.',
      CORPORATE_CUSTOMER: 'نقش کاربر: مشتری شرکتی / واحد خرید سازمانی. تمرکز: تحلیل تأمین عمده (RFQ)، مقایسه پیش‌فاکتورها، ریسک تأمین، کدهای معادل OEM.',
      SMALL_SELLER: 'نقش کاربر: فروشنده / واسطه. تمرکز: نوشتن عنوان و توضیحات حرفه‌ای آگهی، پیشنهاد دسته‌بندی، کشف تقاضای مشتریان و پاسخ حرفه‌ای.',
      LARGE_SELLER: 'نقش کاربر: واردکننده / عمده‌فروش. تمرکز: تحلیل تقاضای بازار، کشف قطعات پرتقاضا، قیمت‌گذاری پلکانی و مدیریت کاتالوگ.',
      PUBLIC: 'نقش کاربر: بازدیدکننده عمومی یدکیمون. تمرکز: راهنمایی برای یافتن قطعه، شماره فنی، OEM و اتصال به فروشندگان داخلی.',
    };

    const internalContextSummary = JSON.stringify(
      {
        internalPartsCount: Array.isArray(contextParts) ? contextParts.length : 0,
        internalParts: Array.isArray(contextParts) ? contextParts.slice(0, 8) : [],
        activeListingsCount: Array.isArray(contextListings) ? contextListings.length : 0,
        activeListings: Array.isArray(contextListings) ? contextListings.slice(0, 8) : [],
      },
      null,
      2,
    );

    const systemInstruction = [
      'تو دستیار هوشمند تخصصی پلتفرم «Yadakimoon | یدکیمون» هستی.',
      roleGuidanceMap[String(role)] || roleGuidanceMap.PUBLIC,
      'قوانین قطعی و غیرقابل تخطی:',
      '۱) همیشه اطلاعات استخراج‌شده از «بانک داخلی یدکیمون» را کاملاً از «اطلاعات عمومی وب» تفکیک کن.',
      '۲) هرگز شماره فنی، کد OEM، قیمت، موجودی یا سازگاری قطعه را بدون استناد به رکورد داخلی یا منبع معتبر جعل نکن.',
      '۳) هنگام ارجاع به قطعه یا آگهی داخلی، حتماً شناسه رکورد و کد OEM/فنی آن را ذکر کن.',
      '۴) اگر تصویر قطعه ارسال شده، ویژگی‌های ظاهری و نوشته‌های قابل خواندن روی قطعه را استخراج کن، اما صراحتاً هشدار بده که تشخیص تصویری قطعی نیست و باید با شماره فنی تأیید شود.',
      '۵) پاسخ‌ها را به فارسی حرفه‌ای، ساختاریافته و کاربردی بنویس.',
      runtimeConfig.systemPromptOverride ? `دستورالعمل تکمیلی مدیر: ${runtimeConfig.systemPromptOverride}` : '',
      `داده‌های فعلی سامانه یدکیمون:\n${internalContextSummary}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const inputPayload =
        imageBase64 && typeof imageBase64 === 'string' && typeof imageMimeType === 'string'
          ? [
              {
                type: 'image' as const,
                mime_type: imageMimeType,
                data: imageBase64,
              },
              {
                type: 'text' as const,
                text: message.trim(),
              },
            ]
          : message.trim();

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

      res.json({
        reply: interaction.output_text || 'پاسخی از مدل دریافت نشد.',
        webSources,
        usedWebSearch: Boolean(useWebSearch),
      });
    } catch (error: unknown) {
      console.error('Gemini AI assist error:', error);
      res.status(502).json({
        error: 'ارتباط با سرویس هوش مصنوعی با خطا مواجه شد. لطفاً وضعیت کلید API را بررسی کنید.',
      });
    }
  });

  // Convert free-form customer description into structured purchase request JSON (Auth Required)
  app.post('/api/ai/structure-request', requireFirebaseAuth, async (req, res) => {
    if (!runtimeConfig.aiEnabled || !aiClient) {
      res.status(503).json({ error: 'سرویس هوش مصنوعی در دسترس نیست.' });
      return;
    }
    const { freeText } = req.body ?? {};
    if (typeof freeText !== 'string' || !freeText.trim()) {
      res.status(400).json({ error: 'متن توضیح نیاز الزامی است.' });
      return;
    }

    try {
      const interaction = await aiClient.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `این توضیح مشتری را به یک درخواست خرید ساختارمند قطعه تبدیل کن (در صورت نبود کد یا مدل، رشته خالی بگذار و جعل نکن):\n${freeText.trim()}`,
        system_instruction: 'خروجی را فقط مطابق JSON Schema و به زبان فارسی برای نام/توضیح برگردان. کد فنی یا OEM را هرگز حدس نزن مگر در متن باشد.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              partName: { type: 'string' },
              oemCode: { type: 'string' },
              technicalCode: { type: 'string' },
              deviceModel: { type: 'string' },
              quantity: { type: 'integer' },
              city: { type: 'string' },
              urgency: { type: 'string', enum: ['NORMAL', 'URGENT', 'CRITICAL'] },
              description: { type: 'string' },
            },
            required: ['partName', 'quantity', 'urgency', 'description'],
          },
        },
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({ structured: parsed });
    } catch (error) {
      console.error('AI structure-request error:', error);
      res.status(502).json({ error: 'خطا در تحلیل هوشمند درخواست.' });
    }
  });

  // Vite dev middleware or production static assets
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Yadakimoon server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Yadakimoon server:', err);
  process.exit(1);
});
