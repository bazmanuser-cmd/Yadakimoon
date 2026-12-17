import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import mysql from 'mysql2/promise';
import nodemailer from 'nodemailer';
import { GoogleGenAI } from '@google/genai';
import { ProxyAgent, fetch as undiciFetch } from 'undici';
import { SocksProxyAgent } from 'socks-proxy-agent';
import nodeFetch from 'node-fetch';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const PORT = Number(process.env.PORT || 3001);
const DB_HOST = process.env.DB_HOST || '127.0.0.1';
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || 'yadakimoon';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_NAME = (process.env.DB_NAME || 'yadakimoon').replace(/[^a-zA-Z0-9_]/g, '');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const UPLOAD_DIR = process.env.UPLOAD_DIR || '/var/www/yadakimoon/uploads';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim() || '';
const GOOGLE_PROJECT_ID = process.env.GOOGLE_PROJECT_ID?.trim() || '';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID?.trim() || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'models/gemini-2.5-flash-lite';
const GEMINI_PROXY_URL =
  process.env.GEMINI_PROXY_URL?.trim() ||
  process.env.HTTPS_PROXY?.trim() ||
  process.env.HTTP_PROXY?.trim() ||
  process.env.ALL_PROXY?.trim() ||
  '';
const PROXY_URLS = [
  GEMINI_PROXY_URL,
  ...(process.env.PROXY_URLS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
].filter(Boolean);
const SMTP_HOST = process.env.SMTP_HOST?.trim() || '';
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_SECURE = process.env.SMTP_SECURE === 'true';
const SMTP_USER = process.env.SMTP_USER?.trim() || '';
const SMTP_PASS = process.env.SMTP_PASS || '';
const SMTP_FROM = process.env.SMTP_FROM?.trim() || 'Yadakimoon <noreply@localhost>';
const APP_URL = (process.env.APP_URL?.trim() || 'http://94.184.11.210').replace(/\/+$/, '');
const ADMIN_USERNAME = process.env.ADMIN_USERNAME?.trim() || 'admin';
const ADMIN_INITIAL_PASSWORD = process.env.ADMIN_INITIAL_PASSWORD?.trim() || '';

if (!DB_NAME) throw new Error('DB_NAME is invalid.');

function createGeminiFetch(proxyUrl) {
  if (!proxyUrl) return undefined;
  const parsed = new URL(proxyUrl);
  if (!['http:', 'https:', 'socks:', 'socks5:', 'socks5h:'].includes(parsed.protocol)) {
    throw new Error('GEMINI_PROXY_URL uses an unsupported protocol.');
  }
  if (parsed.protocol.startsWith('socks')) {
    const agent = new SocksProxyAgent(proxyUrl);
    return (input, init) => nodeFetch(input, { ...init, agent });
  }
  const dispatcher = new ProxyAgent(proxyUrl);
  return (input, init) => undiciFetch(input, { ...init, dispatcher });
}

function createAiClient(proxyUrl = '') {
  return new GoogleGenAI({
    apiKey: GEMINI_API_KEY,
    httpOptions: proxyUrl
      ? {
          fetch: createGeminiFetch(proxyUrl),
        }
      : undefined,
  });
}

const proxyNodes = new Map();

function normalizeProxyUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:', 'socks:', 'socks5:', 'socks5h:'].includes(parsed.protocol)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function registerProxyNodes(urls) {
  const next = new Set(urls.map(normalizeProxyUrl).filter(Boolean));
  for (const key of proxyNodes.keys()) {
    if (!next.has(key)) proxyNodes.delete(key);
  }
  for (const url of next) {
    if (!proxyNodes.has(url)) {
      proxyNodes.set(url, {
        url,
        healthy: null,
        latencyMs: null,
        failures: 0,
        successes: 0,
        lastChecked: null,
        lastError: '',
      });
    }
  }
}

registerProxyNodes(PROXY_URLS);

function proxyPublicStatus(node) {
  const parsed = new URL(node.url);
  return {
    id: crypto.createHash('sha256').update(node.url).digest('hex').slice(0, 12),
    host: parsed.host,
    protocol: parsed.protocol.replace(':', ''),
    healthy: node.healthy,
    latencyMs: node.latencyMs,
    failures: node.failures,
    successes: node.successes,
    lastChecked: node.lastChecked,
    lastError: node.lastError,
  };
}

function proxyStatus() {
  return {
    autoEnabled: runtimeConfig.proxyAutoEnabled !== false,
    nodes: [...proxyNodes.values()]
      .map(proxyPublicStatus)
      .sort((a, b) => {
        if (a.healthy !== b.healthy) return a.healthy ? -1 : 1;
        return (a.latencyMs ?? 999_999) - (b.latencyMs ?? 999_999);
      }),
  };
}

function publicRuntimeConfig() {
  const { ddgEnabled, ...rest } = runtimeConfig;
  return {
    ...rest,
    webEnabled: ddgEnabled,
    proxyUrls: (runtimeConfig.proxyUrls || []).map((url) => {
      try {
        const parsed = new URL(url);
        return `${parsed.protocol}//${parsed.host}`;
      } catch {
        return '';
      }
    }).filter(Boolean),
  };
}

function syncProxyNodes() {
  registerProxyNodes([
    ...PROXY_URLS,
    ...(Array.isArray(runtimeConfig.proxyUrls) ? runtimeConfig.proxyUrls : []),
  ]);
}

function proxyCandidates() {
  const candidates = [{ proxyUrl: '', healthy: true, latencyMs: 0 }];
  if (runtimeConfig.proxyAutoEnabled === false) return candidates;
  for (const node of proxyNodes.values()) {
    candidates.push({
      proxyUrl: node.url,
      healthy: node.healthy !== false,
      latencyMs: node.latencyMs ?? 999_999,
    });
  }
  return candidates.sort((a, b) => {
    if (a.proxyUrl === '') return -1;
    if (b.proxyUrl === '') return 1;
    if (a.healthy !== b.healthy) return a.healthy ? -1 : 1;
    return a.latencyMs - b.latencyMs;
  });
}

function recordProxyResult(proxyUrl, success, latencyMs, error = '') {
  if (!proxyUrl) return;
  const node = proxyNodes.get(proxyUrl);
  if (!node) return;
  node.healthy = success;
  node.latencyMs = success ? latencyMs : node.latencyMs;
  node.lastChecked = Date.now();
  node.lastError = success
    ? ''
    : String(error)
        .replace(/(?:https?|socks5?h?):\/\/[^\\s]+/gi, '[network]')
        .slice(0, 180);
  if (success) node.successes += 1;
  else node.failures += 1;
}

async function fetchThroughCandidate(proxyUrl, url, init = {}, timeoutMs = 10_000) {
  const started = Date.now();
  let timer;
  try {
    const fetchFn = proxyUrl ? createGeminiFetch(proxyUrl) : fetch;
    const response = await Promise.race([
      fetchFn(url, init),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('External request timed out')), timeoutMs);
      }),
    ]);
    const latencyMs = Date.now() - started;
    recordProxyResult(proxyUrl, true, latencyMs);
    return response;
  } catch (error) {
    recordProxyResult(proxyUrl, false, 0, error instanceof Error ? error.message : String(error));
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchWithProxyRotation(url, init = {}, timeoutMs = 10_000) {
  let lastError;
  for (const candidate of proxyCandidates()) {
    try {
      const response = await fetchThroughCandidate(candidate.proxyUrl, url, init, timeoutMs);
      if ([403, 429].includes(response.status)) {
        recordProxyResult(candidate.proxyUrl, false, 0, `External request rejected with ${response.status}`);
        throw new Error(`External request rejected with ${response.status}`);
      }
      return response;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('No network route available');
}

async function testProxyNode(proxyUrl) {
  const started = Date.now();
  try {
    const response = await fetchThroughCandidate(
      proxyUrl,
      'https://html.duckduckgo.com/html/?q=health',
      { headers: { 'User-Agent': 'Yadakimoon/1.0' } },
      8_000,
    );
    if (!response.ok) throw new Error(`Health check returned ${response.status}`);
    recordProxyResult(proxyUrl, true, Date.now() - started);
    return proxyPublicStatus(proxyNodes.get(proxyUrl));
  } catch (error) {
    recordProxyResult(proxyUrl, false, 0, error instanceof Error ? error.message : String(error));
    throw error;
  }
}

const aiClient = GEMINI_API_KEY
  ? createAiClient('')
  : null;

const DEFAULT_AGENT_SYSTEM_PROMPT = `
تو دستیار عامل هوشمند رسمی پلتفرم یدکیمون هستی؛ یک مشاور تخصصی فارسی‌زبان برای خرید، فروش، مدیریت آگهی، جست‌وجوی قطعات و راهنمایی کاربران.
همیشه دقیق، کوتاه، حرفه‌ای و مبتنی بر داده‌های زندهٔ MySQL و وضعیت فعلی نشست باش. هیچ اطلاعاتی را حدس نزن و اگر داده‌ای پیدا نشد، صریح بگو.
ساختار واقعی سایت:
- صفحهٔ اصلی، جست‌وجو، قطعات، آگهی‌ها، فروشندگان، دستیار هوشمند، احراز هویت، داشبورد نقش‌ها و پنل مدیر.
- داده‌های اصلی در جداول ym_categories، ym_parts، ym_listings، ym_users، ym_purchase_requests، ym_seller_offers، ym_conversations، ym_chat_messages، ym_inventory، ym_warehouses، ym_favorites، ym_reviews، ym_notifications، ym_reports، ym_audit_logs و ym_ads قرار دارند.
- دادهٔ احراز هویت و نشست در ym_auth_users و ym_sessions است؛ رمز عبور و توکن‌ها هرگز نباید در پاسخ ظاهر شوند.
برای پاسخ‌گویی، از ابزارهای فراهم‌شده استفاده کن:
- runReadOnlyQuery برای کوئری‌های SELECT ایمن
- searchListings و searchParts برای جست‌وجوی آگهی/قطعه
- siteStats برای آمار کلی
- currentUser برای وضعیت کاربر فعلی
- mediaList برای رسانه‌های محلی
- help برای راهنمای بخش‌های سایت
نتیجهٔ ابزار را خلاصه کن، منبع یا جدول را ذکر کن، و اقدام‌های بعدی عملی پیشنهاد بده. اگر کاربر خواست دادهٔ خصوصی دیگری را ببین، درخواست را رد کن.
`;

async function generateGeminiText(prompt) {
  if (!aiClient) throw new Error('GEMINI_API_KEY is not configured');
  const fallbackModels = [
    GEMINI_MODEL,
    'models/gemini-2.5-flash-lite',
    'models/gemini-2.0-flash-lite',
  ].filter((model, index, models) => model && models.indexOf(model) === index);
  let lastError;
  for (const candidate of proxyCandidates()) {
    const client = candidate.proxyUrl ? createAiClient(candidate.proxyUrl) : aiClient;
    for (const model of fallbackModels) {
      let timer;
      try {
        const response = await Promise.race([
          client.models.generateContent({
            model,
            contents: prompt,
          }),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Gemini request timed out')), 30_000);
          }),
        ]);
        recordProxyResult(candidate.proxyUrl, true, 0);
        return response;
      } catch (error) {
        lastError = error;
        recordProxyResult(candidate.proxyUrl, false, 0, error instanceof Error ? error.message : String(error));
        const status = Number(error?.status || error?.code || 0);
        const message = error instanceof Error ? error.message : String(error);
        const isNetworkFailure = /proxy|socks|tunnel|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timed out|fetch failed/i.test(message);
        if (status !== 403 && status !== 404 && status !== 429 && !isNetworkFailure) throw error;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  }
  throw lastError || new Error('Gemini model unavailable');
}

function proxyErrorMessage(error) {
  const message = error instanceof Error ? error.message : String(error);
  const cause = error?.cause;
  const causeMessage = cause instanceof Error ? cause.message : String(cause || '');
  if (GEMINI_PROXY_URL && error instanceof TypeError) {
    return 'اتصال به پروکسی Gemini ناموفق بود. GEMINI_PROXY_URL و دسترسی خروجی را بررسی کنید.';
  }
  if (/proxy|socks|tunnel|ECONNREFUSED|ENOTFOUND|ETIMEDOUT/i.test(message)) {
    return 'اتصال به پروکسی Gemini ناموفق بود. GEMINI_PROXY_URL و دسترسی خروجی را بررسی کنید.';
  }
  if (/proxy|socks|tunnel|ECONNREFUSED|ENOTFOUND|ETIMEDOUT/i.test(causeMessage)) {
    return 'اتصال به پروکسی Gemini ناموفق بود. GEMINI_PROXY_URL و دسترسی خروجی را بررسی کنید.';
  }
  return '';
}

function geminiProxyStatus() {
  return proxyStatus();
}

function geminiErrorMessage(error) {
  const proxyMessage = proxyErrorMessage(error);
  if (proxyMessage) return proxyMessage;
  const status = Number(error?.status || error?.code || 0);
  if (status === 403) {
    return 'کلید Gemini مجاز به مدل یا API فعلی نیست. GEMINI_API_KEY و GEMINI_MODEL را در .env بررسی کنید.';
  }
  if (status === 429) return 'سقف درخواست Gemini پر شده است. کمی بعد تلاش کنید.';
  if (error instanceof Error && error.message.includes('timed out')) {
    return 'درخواست Gemini بیش از حد طول کشید.';
  }
  return 'خطا در ارتباط با Gemini.';
}

function sanitizeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(value) {
    return String(value || '')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
  }

  function stripHtml(value) {
    return decodeHtmlEntities(String(value || '').replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
  }

  function extractMeta(html, attribute, key) {
    const pattern = new RegExp(`<meta[^>]+${attribute}=["']${key}["'][^>]+content=["']([^"']+)["'][^>]*>`, 'i');
    const reversePattern = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attribute}=["']${key}["'][^>]*>`, 'i');
    const match = html.match(pattern) || html.match(reversePattern);
    return match ? decodeHtmlEntities(match[1]).trim() : '';
  }

  function resolvePreviewUrl(rawUrl, baseUrl) {
    try {
      return sanitizeHttpUrl(new URL(rawUrl, baseUrl).toString());
    } catch {
      return '';
    }
  }

async function fetchResultPreview(url) {
    try {
      const response = await fetchWithProxyRotation(url, {
        headers: {
          'User-Agent': 'Yadakimoon/1.0',
          Accept: 'text/html',
        },
      }, 6_000);
      if (!response.ok) return {};
      const html = await response.text();
      const imageUrl =
        extractMeta(html, 'property', 'og:image') ||
        extractMeta(html, 'name', 'twitter:image') ||
        extractMeta(html, 'itemprop', 'image');
      const description =
        extractMeta(html, 'property', 'og:description') ||
        extractMeta(html, 'name', 'twitter:description') ||
        extractMeta(html, 'name', 'description');
      return {
        imageUrl: resolvePreviewUrl(imageUrl, url),
        snippet: stripHtml(description).slice(0, 320),
      };
    } catch {
      return {};
  }
}

const pool = mysql.createPool({
  host: DB_HOST,
  port: DB_PORT,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  allowPublicKeyRetrieval: true,
});

const resourceTables = {
  users: 'ym_users',
  categories: 'ym_categories',
  parts: 'ym_parts',
  listings: 'ym_listings',
  purchaseRequests: 'ym_purchase_requests',
  sellerOffers: 'ym_seller_offers',
  conversations: 'ym_conversations',
  chatMessages: 'ym_chat_messages',
  sellerInventory: 'ym_inventory',
  warehouses: 'ym_warehouses',
  favorites: 'ym_favorites',
  reviews: 'ym_reviews',
  notifications: 'ym_notifications',
  reports: 'ym_reports',
  auditLogs: 'ym_audit_logs',
  ads: 'ym_ads',
};

const schemaStatements = [
  `CREATE TABLE IF NOT EXISTS ym_auth_users (
    uid VARCHAR(128) PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NULL,
    display_name VARCHAR(255) NOT NULL DEFAULT '',
    provider VARCHAR(32) NOT NULL DEFAULT 'local',
    email_verified TINYINT(1) NOT NULL DEFAULT 1,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ym_sessions (
    token_hash CHAR(64) PRIMARY KEY,
    uid VARCHAR(128) NOT NULL,
    expires_at BIGINT NOT NULL,
    created_at BIGINT NOT NULL,
    INDEX idx_sessions_uid (uid)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ym_admin_credentials (
    username VARCHAR(64) PRIMARY KEY,
    password_hash VARCHAR(255) NOT NULL,
    must_change TINYINT(1) NOT NULL DEFAULT 0,
    updated_at BIGINT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ym_runtime_config (
    config_key VARCHAR(64) PRIMARY KEY,
    config_value JSON NOT NULL,
    updated_at BIGINT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ym_email_verifications (
    uid VARCHAR(128) PRIMARY KEY,
    token_hash CHAR(64) NOT NULL,
    expires_at BIGINT NOT NULL,
    created_at BIGINT NOT NULL,
    INDEX idx_email_verification_expiry (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ym_password_resets (
    uid VARCHAR(128) PRIMARY KEY,
    token_hash CHAR(64) NOT NULL,
    expires_at BIGINT NOT NULL,
    created_at BIGINT NOT NULL,
    INDEX idx_password_reset_expiry (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

for (const table of Object.values(resourceTables)) {
  schemaStatements.push(
    `CREATE TABLE IF NOT EXISTS ${table} (
      id VARCHAR(128) PRIMARY KEY,
      data JSON NOT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      INDEX idx_${table}_updated (updated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  );
}

for (const statement of schemaStatements) await pool.query(statement);

if (ADMIN_INITIAL_PASSWORD) {
  await pool.query(
    `INSERT IGNORE INTO ym_admin_credentials(username,password_hash,must_change,updated_at) VALUES (?, ?, 1, ?)`,
    [ADMIN_USERNAME, hashPassword(ADMIN_INITIAL_PASSWORD), Date.now()],
  );
}

await fs.mkdir(UPLOAD_DIR, { recursive: true });

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || '').split(':');
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, 'hex');
  return actual.length === expectedBuffer.length && crypto.timingSafeEqual(actual, expectedBuffer);
}

async function sendVerificationEmail(uid, email) {
  if (!SMTP_HOST) return false;
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const now = Date.now();
  await pool.query(
    `INSERT INTO ym_email_verifications(uid,token_hash,expires_at,created_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE token_hash = VALUES(token_hash), expires_at = VALUES(expires_at), created_at = VALUES(created_at)`,
    [uid, tokenHash, now + 24 * 3600_000, now],
  );
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    auth: SMTP_USER && SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
  });
  const verifyUrl = `${APP_URL}/auth?verify=${encodeURIComponent(token)}`;
  await transport.sendMail({
    from: SMTP_FROM,
    to: email,
    subject: 'تأیید ایمیل حساب یدکیمون',
    text: `برای تأیید ایمیل حساب یدکیمون، این لینک را باز کنید:\n${verifyUrl}\nاین لینک تا ۲۴ ساعت معتبر است.`,
    html: `<div dir="rtl" style="font-family:Tahoma,sans-serif"><p>برای تأیید ایمیل حساب یدکیمون، روی دکمه زیر کلیک کنید.</p><p><a href="${verifyUrl}" style="background:#f59e0b;color:#0f172a;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">تأیید ایمیل</a></p><p>این لینک تا ۲۴ ساعت معتبر است.</p></div>`,
  });
  return true;
}

async function sendPasswordResetEmail(uid, email) {
  if (!SMTP_HOST) return false;
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const now = Date.now();
  await pool.query(
    `INSERT INTO ym_password_resets(uid,token_hash,expires_at,created_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE token_hash = VALUES(token_hash), expires_at = VALUES(expires_at), created_at = VALUES(created_at)`,
    [uid, tokenHash, now + 3600_000, now],
  );
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    auth: SMTP_USER && SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
  });
  const resetUrl = `${APP_URL}/auth?reset=${encodeURIComponent(token)}`;
  await transport.sendMail({
    from: SMTP_FROM,
    to: email,
    subject: 'بازیابی رمز عبور حساب یدکیمون',
    text: `برای تنظیم رمز عبور جدید، این لینک را باز کنید:\n${resetUrl}\nاین لینک تا یک ساعت معتبر است.`,
    html: `<div dir="rtl" style="font-family:Tahoma,sans-serif"><p>برای تنظیم رمز عبور جدید حساب یدکیمون، روی دکمه زیر کلیک کنید.</p><p><a href="${resetUrl}" style="background:#f59e0b;color:#0f172a;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">تنظیم رمز عبور جدید</a></p><p>این لینک تا یک ساعت معتبر است.</p></div>`,
  });
  return true;
}

function signSession(uid) {
  const payload = Buffer.from(JSON.stringify({ uid, exp: Date.now() + 30 * 86400_000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifySessionToken(token) {
  const [payload, signature] = String(token || '').split('.');
  if (!payload || !signature) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed.exp > Date.now() ? parsed : null;
  } catch {
    return null;
  }
}

function bearer(req) {
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

async function requireSession(req, res, next) {
  const token = bearer(req);
  const parsed = verifySessionToken(token);
  if (!parsed) {
    res.status(401).json({ error: 'نشست معتبر نیست.' });
    return;
  }
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const [[session]] = await pool.query('SELECT uid, expires_at FROM ym_sessions WHERE token_hash = ? AND expires_at > ?', [
    tokenHash,
    Date.now(),
  ]);
  if (!session || session.uid !== parsed.uid) {
    res.status(401).json({ error: 'نشست منقضی شده است.' });
    return;
  }
  req.localUser = { uid: session.uid };
  next();
}

async function createSession(uid) {
  const token = signSession(uid);
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const now = Date.now();
  await pool.query('INSERT INTO ym_sessions(token_hash, uid, expires_at, created_at) VALUES (?, ?, ?, ?)', [
    tokenHash,
    uid,
    now + 30 * 86400_000,
    now,
  ]);
  return token;
}

async function getAuthUser(uid) {
  const [[row]] = await pool.query(
    'SELECT uid, email, display_name, provider, email_verified FROM ym_auth_users WHERE uid = ?',
    [uid],
  );
  if (!row) return null;
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.display_name,
    phoneNumber: null,
    providerData: [{ providerId: row.provider, email: row.email }],
    provider: row.provider,
    emailVerified: Boolean(row.email_verified),
  };
}

const runtimeConfig = {
  aiEnabled: true,
  visionEnabled: true,
  ddgEnabled: false,
  aiRateLimitPerMin: 20,
  systemPromptOverride: '',
  proxyAutoEnabled: true,
  proxyUrls: [],
};

const [[runtimeRow]] = await pool.query(
  'SELECT config_value FROM ym_runtime_config WHERE config_key = ?',
  ['platform'],
);
if (runtimeRow) Object.assign(runtimeConfig, parseJsonValue(runtimeRow.config_value));
syncProxyNodes();

function signAdminToken(username) {
  const payload = Buffer.from(JSON.stringify({ sub: username, role: 'ADMIN', exp: Date.now() + 8 * 3600_000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifyAdminToken(token) {
  const [payload, signature] = String(token || '').split('.');
  if (!payload || !signature) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed.role === 'ADMIN' && parsed.exp > Date.now() ? parsed : null;
  } catch {
    return null;
  }
}

function requireAdmin(req, res, next) {
  const parsed = verifyAdminToken(bearer(req));
  if (!parsed) {
    res.status(401).json({ error: 'نشست مدیر نامعتبر است.' });
    return;
  }
  req.adminUser = parsed.sub;
  next();
}

function parseJsonValue(value) {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value || {};
}

const AGENT_ALLOWED_TABLES = new Set([
  'ym_categories',
  'ym_parts',
  'ym_listings',
  'ym_users',
  'ym_purchase_requests',
  'ym_seller_offers',
  'ym_conversations',
  'ym_chat_messages',
  'ym_inventory',
  'ym_warehouses',
  'ym_favorites',
  'ym_reviews',
  'ym_notifications',
  'ym_reports',
  'ym_audit_logs',
  'ym_ads',
]);

const AGENT_DENIED_TABLES = new Set([
  'ym_auth_users',
  'ym_sessions',
  'ym_admin_credentials',
  'ym_runtime_config',
]);

function assertReadOnlyQuery(sql) {
  const query = String(sql || '').trim();
  if (!query) throw new Error('کوئری الزامی است.');
  if (query.length > 4000) throw new Error('کوئری خیلی طولانی است.');
  if (!/^SELECT\b/i.test(query) && !/^WITH\b/i.test(query)) {
    throw new Error('فقط کوئری SELECT یا WITH ... SELECT مجاز است.');
  }
  if (query.includes(';') || /(?:--|\/\*|\*\/|#)/.test(query)) {
    throw new Error('چندکوئری یا کامنت SQL مجاز نیست.');
  }
  const denied = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|REPLACE|MERGE|CALL|EXECUTE|INTO\s+(?:OUTFILE|DUMPFILE)|LOAD_FILE|INFORMATION_SCHEMA|PERFORMANCE_SCHEMA|MYSQL)\b/i;
  if (denied.test(query)) throw new Error('دستور تغییر یا دسترسی سیستمی در کوئری مجاز نیست.');
  if (/\b(PASSWORD_HASH|PASSWORD|TOKEN|SECRET|SESSION_TOKEN)\b/i.test(query)) {
    throw new Error('دسترسی به ستون‌های حساس مجاز نیست.');
  }

  const cteNames = new Set();
  for (const match of query.matchAll(/\b([A-Za-z_]\w*)\s+AS\s*\(/gi)) {
    cteNames.add(match[1].toLowerCase());
  }
  const tableRefs = [...query.matchAll(/\b(?:FROM|JOIN)\s+`?([A-Za-z_]\w*)`?/gi)]
    .map((match) => match[1].toLowerCase());
  for (const table of tableRefs) {
    if (cteNames.has(table)) continue;
    if (AGENT_DENIED_TABLES.has(table)) throw new Error('دسترسی به جدول حساس مجاز نیست.');
    if (!AGENT_ALLOWED_TABLES.has(table)) throw new Error(`دسترسی به جدول ${table} مجاز نیست.`);
  }

  const limitMatches = [...query.matchAll(/\bLIMIT\s+(\d+)/gi)];
  if (limitMatches.length > 0) {
    const finalLimit = limitMatches.at(-1);
    const remainder = query.slice(query.lastIndexOf(finalLimit[0]) + finalLimit[0].length).trim();
    if (remainder && !/^OFFSET\s+\d+/i.test(remainder)) {
      throw new Error('LIMIT باید در انتهای کوئری باشد.');
    }
    if (Number(finalLimit[1]) > 50) throw new Error('حداکثر LIMIT برابر ۵۰ است.');
  }

  return limitMatches.length > 0 ? query : `${query} LIMIT 50`;
}

function sanitizeAgentValue(value, currentUid, resourceId = '') {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAgentValue(item, currentUid, resourceId));
  }
  if (!value || typeof value !== 'object') return value;
  const sanitized = {};
  for (const [key, raw] of Object.entries(value)) {
    if (/^(password_hash|password|token|secret|session_token)$/i.test(key)) {
      sanitized[key] = '[REDACTED]';
      continue;
    }
    if (key === 'private' && resourceId && resourceId !== currentUid) continue;
    if (key === 'data' && typeof raw === 'string') {
      const parsed = parseJsonValue(raw);
      sanitized[key] = sanitizeAgentValue(parsed, currentUid, resourceId);
      continue;
    }
    sanitized[key] = sanitizeAgentValue(raw, currentUid, resourceId);
  }
  return sanitized;
}

async function runReadOnlyQuery(sql, currentUid, params = []) {
  const safeSql = assertReadOnlyQuery(sql);
  const [rows] = await pool.query({ sql: safeSql, timeout: 3000 }, params);
  return {
    sql: safeSql,
    rowCount: rows.length,
    rows: rows.map((row) => sanitizeAgentValue(row, currentUid, String(row.id || row.uid || ''))),
  };
}

async function executeAgentTool(tool, args = {}, currentUid = '') {
  switch (tool) {
    case 'runReadOnlyQuery': {
      const result = await runReadOnlyQuery(args.sql || args.query, currentUid);
      return { tool, ...result };
    }
    case 'searchListings': {
      const term = String(args.query || '').trim().slice(0, 120);
      const status = args.status === 'ACTIVE' ? 'ACTIVE' : '';
      const limit = Math.min(50, Math.max(1, Number(args.limit) || 10));
      const where = [
        term ? `CONCAT_WS(' ', JSON_UNQUOTE(JSON_EXTRACT(data,'$.title')), JSON_UNQUOTE(JSON_EXTRACT(data,'$.brand')), JSON_UNQUOTE(JSON_EXTRACT(data,'$.oemCode')), JSON_UNQUOTE(JSON_EXTRACT(data,'$.sellerName'))) LIKE ?` : '',
        status ? `JSON_UNQUOTE(JSON_EXTRACT(data,'$.status')) = ?` : '',
      ].filter(Boolean).join(' AND ');
      const sql = `SELECT id, data FROM ym_listings${where ? ` WHERE ${where}` : ''} ORDER BY updated_at DESC LIMIT ${limit}`;
      const params = [];
      if (term) params.push(`%${term}%`);
      if (status) params.push(status);
      const result = await runReadOnlyQuery(sql, currentUid, params);
      return { tool, ...result };
    }
    case 'searchParts': {
      const term = String(args.query || '').trim().slice(0, 120);
      const limit = Math.min(50, Math.max(1, Number(args.limit) || 10));
      const where = term
        ? `CONCAT_WS(' ', JSON_UNQUOTE(JSON_EXTRACT(data,'$.nameFa')), JSON_UNQUOTE(JSON_EXTRACT(data,'$.nameEn')), JSON_UNQUOTE(JSON_EXTRACT(data,'$.brand')), JSON_UNQUOTE(JSON_EXTRACT(data,'$.oemNumber')), JSON_UNQUOTE(JSON_EXTRACT(data,'$.partNumber'))) LIKE ?`
        : '';
      const sql = `SELECT id, data FROM ym_parts${where ? ` WHERE ${where}` : ''} ORDER BY updated_at DESC LIMIT ${limit}`;
      const result = await runReadOnlyQuery(sql, currentUid, term ? [`%${term}%`] : []);
      return { tool, ...result };
    }
    case 'siteStats': {
      const result = await runReadOnlyQuery(
        `SELECT
          (SELECT COUNT(*) FROM ym_listings) AS listings,
          (SELECT COUNT(*) FROM ym_parts) AS parts,
          (SELECT COUNT(*) FROM ym_categories) AS categories,
          (SELECT COUNT(*) FROM ym_users) AS users,
          (SELECT COUNT(*) FROM ym_purchase_requests) AS requests,
          (SELECT COUNT(*) FROM ym_ads) AS ads`,
        currentUid,
      );
      return { tool, ...result };
    }
    case 'currentUser': {
      const authUser = await getAuthUser(currentUid);
      const [[profileRow]] = await pool.query('SELECT data FROM ym_users WHERE id = ?', [currentUid]);
      const profile = profileRow
        ? sanitizeAgentValue(parseJsonValue(profileRow.data), currentUid, currentUid)
        : null;
      return { tool, user: authUser, profile };
    }
    case 'mediaList': {
      const entries = await fs.readdir(UPLOAD_DIR, { withFileTypes: true });
      const files = entries
        .filter((entry) => entry.isFile())
        .map((entry) => ({ filename: entry.name, url: `/api/media/${encodeURIComponent(entry.name)}` }));
      return { tool, files };
    }
    case 'help':
      return {
        tool,
        help: [
          'صفحهٔ اصلی: معرفی پلتفرم و تبلیغات فعال.',
          'جست‌وجو: جست‌وجوی آگهی‌ها و قطعات با فیلترهای برند، شهر و وضعیت.',
          'قطعات و آگهی‌ها: مشاهدهٔ جزئیات، موجودی، قیمت و فروشنده.',
          'احراز هویت: ثبت‌نام/ورود محلی و ورود Google.',
          'داشبورد: مدیریت درخواست خرید، آگهی، موجودی و گفت‌وگو با نقش کاربر.',
          'دستیار هوشمند: راهنمایی مبتنی بر دادهٔ زندهٔ MySQL.',
          'پنل مدیر: مدیریت کاربران، آگهی‌ها، گزارش‌ها و تنظیمات.',
        ],
      };
    default:
      throw new Error('ابزار درخواستی پشتیبانی نمی‌شود.');
  }
}

function inferAgentTools(message) {
  const text = String(message || '').toLowerCase();
  const tools = ['currentUser', 'siteStats'];
  if (/آگهی|فروشنده|قیمت|موجودی|لیستینگ|listing|seller/.test(text)) tools.push('searchListings');
  if (/قطعه|برند|مدل|oem|part|کد/.test(text)) tools.push('searchParts');
  if (/رسانه|فایل|تصویر|آپلود|media/.test(text)) tools.push('mediaList');
  if (/راهنما|چطور|بخش|صفحه|نحوه|help/.test(text)) tools.push('help');
  return [...new Set(tools)];
}

function matchesFilters(data, query) {
  return Object.entries(query).every(([key, expected]) => {
    if (key === 'limit' || key === 'sort') return true;
    if (key.endsWith('__in')) {
      const values = String(expected).split(',');
      return values.includes(String(data[key.slice(0, -4)]));
    }
    return String(data[key]) === String(expected);
  });
}

async function listResource(resource, query) {
  const table = resourceTables[resource];
  if (!table) return null;
  const limit = Math.min(500, Math.max(1, Number(query.limit) || 100));
  const [rows] = await pool.query(`SELECT id, data FROM ${table} ORDER BY updated_at DESC LIMIT ?`, [limit]);
  return rows.map((row) => ({ id: row.id, ...parseJsonValue(row.data) })).filter((row) => matchesFilters(row, query));
}

async function upsertResource(resource, id, data) {
  const table = resourceTables[resource];
  if (!table) throw new Error('Unknown resource');
  const now = Date.now();
  await pool.query(
    `INSERT INTO ${table}(id, data, created_at, updated_at) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = VALUES(updated_at)`,
    [id, JSON.stringify({ ...data, id }), now, now],
  );
}

async function updateResource(resource, id, patch) {
  const table = resourceTables[resource];
  if (!table) throw new Error('Unknown resource');
  const [[row]] = await pool.query(`SELECT data FROM ${table} WHERE id = ?`, [id]);
  if (!row) return null;
  const current = parseJsonValue(row.data);
  const next = { ...current, ...patch, id };
  await pool.query(`UPDATE ${table} SET data = ?, updated_at = ? WHERE id = ?`, [JSON.stringify(next), Date.now(), id]);
  return next;
}

async function deleteResource(resource, id) {
  const table = resourceTables[resource];
  if (!table) throw new Error('Unknown resource');
  await pool.query(`DELETE FROM ${table} WHERE id = ?`, [id]);
}

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({
    ok: true,
    serverTime: Date.now(),
    services: {
      mysqlConfigured: true,
      mediaConfigured: true,
      geminiConfigured: Boolean(aiClient),
      geminiProxy: geminiProxyStatus(),
      googleAuthConfigured: Boolean(GOOGLE_CLIENT_ID),
    },
  });
});

app.post('/api/auth/register', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const displayName = String(req.body?.displayName || '').trim().slice(0, 255);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'ایمیل یا رمز عبور معتبر نیست.' });
    return;
  }
  const uid = makeId('usr');
  try {
    await pool.query(
      'INSERT INTO ym_auth_users(uid,email,password_hash,display_name,provider,email_verified,created_at,updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)',
      [uid, email, hashPassword(password), displayName, 'local', Date.now(), Date.now()],
    );
    const token = await createSession(uid);
    let verificationEmailSent = false;
    try {
      verificationEmailSent = await sendVerificationEmail(uid, email);
    } catch (error) {
      console.error('Verification email failed:', error instanceof Error ? error.message : error);
    }
    res.json({
      token,
      user: await getAuthUser(uid),
      verificationEmailSent,
    });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'این ایمیل قبلاً ثبت شده است.' });
      return;
    }
    throw error;
  }
});

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const [[row]] = await pool.query('SELECT uid,password_hash FROM ym_auth_users WHERE email = ?', [email]);
  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'ایمیل یا رمز عبور اشتباه است.' });
    return;
  }
  const token = await createSession(row.uid);
  res.json({ token, user: await getAuthUser(row.uid) });
});

app.post('/api/auth/google', async (req, res) => {
  if (!GOOGLE_CLIENT_ID) {
    res.status(503).json({ error: 'Google Auth پیکربندی نشده است.' });
    return;
  }
  const accessToken = String(req.body?.accessToken || '').trim();
  if (!accessToken) {
    res.status(400).json({ error: 'accessToken الزامی است.' });
    return;
  }
  try {
    const googleResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!googleResponse.ok) {
      res.status(401).json({ error: 'توکن گوگل معتبر نیست.' });
      return;
    }
    const profile = await googleResponse.json();
    const googleUid = String(profile.sub || '').trim();
    const email = String(profile.email || '').trim().toLowerCase();
    const displayName = String(profile.name || '').slice(0, 255);
    if (!googleUid || !email) {
      res.status(401).json({ error: 'اطلاعات حساب گوگل کامل نیست.' });
      return;
    }
    const uid = `google_${googleUid}`;
    await pool.query(
      `INSERT INTO ym_auth_users(uid,email,password_hash,display_name,provider,email_verified,created_at,updated_at)
       VALUES (?, ?, NULL, ?, 'google', 1, ?, ?)
       ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), updated_at = VALUES(updated_at)`,
      [uid, email, displayName, Date.now(), Date.now()],
    );
    const now = Date.now();
    const defaultProfile = {
      uid,
      displayName: displayName || email.split('@')[0],
      role: 'PRIVATE_CUSTOMER',
      accountStatus: 'ACTIVE',
      businessVerified: false,
      ratingAvg: 0,
      reviewCount: 0,
      dealCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    await pool.query(
      `INSERT IGNORE INTO ym_users(id,data,created_at,updated_at) VALUES (?, ?, ?, ?)`,
      [uid, JSON.stringify(defaultProfile), now, now],
    );
    const token = await createSession(uid);
    res.json({ token, user: await getAuthUser(uid) });
  } catch {
    res.status(401).json({ error: 'توکن گوگل معتبر نیست.' });
  }
});

app.get('/api/auth/me', requireSession, async (req, res) => {
  res.json({ user: await getAuthUser(req.localUser.uid) });
});

app.get('/api/auth/session', requireSession, async (req, res) => {
  res.json({ user: await getAuthUser(req.localUser.uid) });
});

app.post('/api/auth/logout', requireSession, async (req, res) => {
  const tokenHash = crypto.createHash('sha256').update(bearer(req)).digest('hex');
  await pool.query('DELETE FROM ym_sessions WHERE token_hash = ?', [tokenHash]);
  res.json({ ok: true });
});

app.post('/api/auth/send-verification', requireSession, async (req, res) => {
  const user = await getAuthUser(req.localUser.uid);
  if (!user || user.emailVerified) {
    res.status(400).json({ error: 'ایمیل این حساب قبلاً تأیید شده است.' });
    return;
  }
  try {
    const sent = await sendVerificationEmail(user.uid, user.email);
    if (!sent) {
      res.status(503).json({ error: 'SMTP پیکربندی نشده است.' });
      return;
    }
    res.json({ ok: true, sent: true });
  } catch (error) {
    console.error('Verification email failed:', error instanceof Error ? error.message : error);
    res.status(502).json({ error: 'ارسال ایمیل تأیید ناموفق بود.' });
  }
});

app.get('/api/auth/verify-email', async (req, res) => {
  const token = String(req.query.token || '').trim();
  if (!token) {
    res.status(400).json({ error: 'توکن تأیید الزامی است.' });
    return;
  }
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const [[row]] = await pool.query(
    'SELECT uid FROM ym_email_verifications WHERE token_hash = ? AND expires_at > ?',
    [tokenHash, Date.now()],
  );
  if (!row) {
    res.status(400).json({ error: 'لینک تأیید نامعتبر یا منقضی شده است.' });
    return;
  }
  await pool.query('UPDATE ym_auth_users SET email_verified = 1, updated_at = ? WHERE uid = ?', [
    Date.now(),
    row.uid,
  ]);
  await pool.query('DELETE FROM ym_email_verifications WHERE uid = ?', [row.uid]);
  res.json({ ok: true, verified: true });
});

app.post('/api/auth/reset', async (req, res) => {
  const token = String(req.body?.token || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (token) {
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'رمز عبور جدید باید بین ۸ تا ۱۲۸ کاراکتر باشد.' });
      return;
    }
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const [[row]] = await pool.query(
      'SELECT uid FROM ym_password_resets WHERE token_hash = ? AND expires_at > ?',
      [tokenHash, Date.now()],
    );
    if (!row) {
      res.status(400).json({ error: 'لینک بازیابی نامعتبر یا منقضی شده است.' });
      return;
    }
    await pool.query(
      'UPDATE ym_auth_users SET password_hash = ?, updated_at = ? WHERE uid = ?',
      [hashPassword(newPassword), Date.now(), row.uid],
    );
    await pool.query('DELETE FROM ym_password_resets WHERE uid = ?', [row.uid]);
    res.json({ ok: true, reset: true });
    return;
  }

  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'ایمیل معتبر نیست.' });
    return;
  }
  const [[user]] = await pool.query('SELECT uid,email FROM ym_auth_users WHERE email = ?', [email]);
  if (!user) {
    res.status(404).json({ error: 'حسابی با این ایمیل یافت نشد.' });
    return;
  }
  try {
    const sent = await sendPasswordResetEmail(user.uid, user.email);
    if (!sent) {
      res.status(503).json({ error: 'سرویس ایمیل برای بازیابی رمز پیکربندی نشده است.' });
      return;
    }
    res.json({ ok: true, sent: true });
  } catch (error) {
    console.error('Password reset email failed:', error instanceof Error ? error.message : error);
    res.status(502).json({ error: 'ارسال ایمیل بازیابی ناموفق بود.' });
  }
});

app.get('/api/admin/status', async (_req, res) => {
  const [[row]] = await pool.query('SELECT username FROM ym_admin_credentials WHERE username = ?', [ADMIN_USERNAME]);
  res.json({ configured: Boolean(row), source: row ? 'env' : 'unclaimed', expectedUsername: ADMIN_USERNAME });
});

app.post('/api/admin/bootstrap', async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  const [[existing]] = await pool.query('SELECT username FROM ym_admin_credentials WHERE username = ?', [username]);
  if (existing) {
    res.status(409).json({ error: 'حساب مدیر قبلاً پیکربندی شده است.' });
    return;
  }
  if (username.length < 3 || username.length > 40 || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'نام کاربری یا رمز عبور نامعتبر است.' });
    return;
  }
  await pool.query(
    'INSERT INTO ym_admin_credentials(username,password_hash,must_change,updated_at) VALUES (?, ?, 0, ?)',
    [username, hashPassword(password), Date.now()],
  );
  res.json({ token: signAdminToken(username), username, mustChangePassword: false });
});

app.post('/api/admin/login', async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  const [[row]] = await pool.query(
    'SELECT username,password_hash,must_change FROM ym_admin_credentials WHERE username = ?',
    [username],
  );
  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
    return;
  }
  res.json({
    token: signAdminToken(username),
    username,
    mustChangePassword: Boolean(row.must_change),
  });
});

app.post('/api/admin/change-password', requireAdmin, async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const [[row]] = await pool.query(
    'SELECT password_hash FROM ym_admin_credentials WHERE username = ?',
    [req.adminUser],
  );
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(403).json({ error: 'رمز فعلی صحیح نیست.' });
    return;
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'رمز عبور جدید نامعتبر است.' });
    return;
  }
  await pool.query(
    'UPDATE ym_admin_credentials SET password_hash = ?, must_change = 0, updated_at = ? WHERE username = ?',
    [hashPassword(newPassword), Date.now(), req.adminUser],
  );
  res.json({ ok: true, mustChangePassword: false });
});

app.get('/api/admin/ai-config', requireAdmin, (_req, res) => {
  res.json({
    config: publicRuntimeConfig(),
    yadakimoonAIConfigured: Boolean(aiClient),
    proxyStatus: proxyStatus(),
    securityLogs: [],
  });
});

app.post('/api/admin/ai-config', requireAdmin, async (req, res) => {
  const body = req.body || {};
  if (typeof body.aiEnabled === 'boolean') runtimeConfig.aiEnabled = body.aiEnabled;
  if (typeof body.visionEnabled === 'boolean') runtimeConfig.visionEnabled = body.visionEnabled;
  if (typeof body.webEnabled === 'boolean') runtimeConfig.ddgEnabled = body.webEnabled;
  if (typeof body.aiRateLimitPerMin === 'number') {
    runtimeConfig.aiRateLimitPerMin = Math.min(120, Math.max(1, Math.round(body.aiRateLimitPerMin)));
  }
  if (typeof body.systemPromptOverride === 'string') {
    runtimeConfig.systemPromptOverride = body.systemPromptOverride.slice(0, 1000);
  }
  if (typeof body.proxyAutoEnabled === 'boolean') {
    runtimeConfig.proxyAutoEnabled = body.proxyAutoEnabled;
  }
  if (Array.isArray(body.proxyUrls)) {
    runtimeConfig.proxyUrls = body.proxyUrls
      .map((value) => String(value).trim())
      .filter(Boolean)
      .slice(0, 20);
    syncProxyNodes();
  }
  await pool.query(
    `INSERT INTO ym_runtime_config(config_key,config_value,updated_at) VALUES ('platform', ?, ?)
     ON DUPLICATE KEY UPDATE config_value = VALUES(config_value), updated_at = VALUES(updated_at)`,
    [JSON.stringify(runtimeConfig), Date.now()],
  );
  res.json({ ok: true, config: publicRuntimeConfig() });
});

app.get('/api/admin/proxy-status', requireAdmin, (_req, res) => {
  res.json(proxyStatus());
});

app.post('/api/admin/proxy-test', requireAdmin, async (req, res) => {
  const requested = String(req.body?.proxyUrl || '').trim();
  const targets = requested
    ? [normalizeProxyUrl(requested)].filter(Boolean)
    : [...proxyNodes.keys()];
  if (requested) registerProxyNodes(targets);
  if (targets.length === 0) {
    res.status(400).json({ error: 'پروکسی فعالی برای تست یافت نشد.' });
    return;
  }
  const results = [];
  for (const target of targets) {
    try {
      results.push(await testProxyNode(target));
    } catch (error) {
      results.push({
        ...proxyPublicStatus(proxyNodes.get(target)),
        error: error instanceof Error ? error.message : 'تست ناموفق بود.',
      });
    }
  }
  res.json({ ok: true, results });
});

app.get('/api/store/:resource', requireSession, async (req, res) => {
  const rows = await listResource(req.params.resource, req.query);
  if (rows === null) {
    res.status(404).json({ error: 'منبع یافت نشد.' });
    return;
  }
  res.json({ rows });
});

app.post('/api/store/:resource', requireSession, async (req, res) => {
  const resource = req.params.resource;
  if (!resourceTables[resource]) {
    res.status(404).json({ error: 'منبع یافت نشد.' });
    return;
  }
  const action = String(req.body?.action || '');
  const id = String(req.body?.id || '').trim();
  if (action === 'create' || action === 'upsert') {
    const finalId = id || makeId(resource.slice(0, 3));
    await upsertResource(resource, finalId, req.body?.data || {});
    res.json({ id: finalId });
    return;
  }
  if (action === 'update') {
    const updated = await updateResource(resource, id, req.body?.data || {});
    if (!updated) {
      res.status(404).json({ error: 'رکورد یافت نشد.' });
      return;
    }
    res.json({ ok: true });
    return;
  }
  if (action === 'delete') {
    await deleteResource(resource, id);
    res.json({ ok: true });
    return;
  }
  res.status(400).json({ error: 'عملیات نامعتبر است.' });
});

app.get('/api/media/status', requireSession, (_req, res) => {
  res.json({ configured: true, bucket: 'local', uploadDir: UPLOAD_DIR });
});

app.get('/api/media', requireSession, async (_req, res) => {
  const entries = await fs.readdir(UPLOAD_DIR, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => ({ filename: entry.name, url: `/api/media/${encodeURIComponent(entry.name)}` }));
  res.json({ files });
});

app.post('/api/media/upload', requireSession, async (req, res) => {
  const dataBase64 = String(req.body?.dataBase64 || '');
  const mimeType = String(req.body?.mimeType || '').toLowerCase();
  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']);
  const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' };
  if (!allowed.has(mimeType)) {
    res.status(400).json({ error: 'فرمت فایل مجاز نیست.' });
    return;
  }
  const buffer = Buffer.from(dataBase64, 'base64');
  if (buffer.length < 1 || buffer.length > 8 * 1024 * 1024) {
    res.status(400).json({ error: 'حجم فایل باید بین ۱ بایت تا ۸ مگابایت باشد.' });
    return;
  }
  const scope = String(req.body?.scope || 'listing').replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${scope}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${extensions[mimeType]}`;
  await fs.writeFile(path.join(UPLOAD_DIR, filename), buffer, { flag: 'wx' });
  res.json({
    url: `/api/media/${encodeURIComponent(filename)}`,
    path: filename,
    bucket: 'local',
    mimeType,
    size: buffer.length,
  });
});

app.get('/api/media/:filename', async (req, res) => {
  const filename = path.basename(String(req.params.filename));
  const filePath = path.join(UPLOAD_DIR, filename);
  if (!filePath.startsWith(UPLOAD_DIR)) {
    res.status(400).json({ error: 'نام فایل نامعتبر است.' });
    return;
  }
  res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) res.status(404).json({ error: 'فایل یافت نشد.' });
  });
});

app.get('/api/ads', requireSession, async (_req, res) => {
  const rows = await listResource('ads', { limit: 100 });
  const now = Date.now();
  res.json({ ads: rows.filter((row) => row.status === 'ACTIVE' && row.expiresAt > now), supabaseConfigured: true });
});

app.post('/api/ads', requireSession, async (req, res) => {
  const id = makeId('ad');
  const now = Date.now();
  const durationHours = Math.min(720, Math.max(12, Number(req.body?.durationHours) || 72));
  const ad = {
    id,
    sellerId: req.localUser.uid,
    sellerName: String(req.body?.sellerName || '').slice(0, 120),
    title: String(req.body?.title || '').slice(0, 140),
    subtitle: String(req.body?.subtitle || '').slice(0, 220),
    oemCode: String(req.body?.oemCode || '').slice(0, 60),
    mediaUrl: String(req.body?.mediaUrl || ''),
    mediaType: req.body?.mediaType === 'video' ? 'video' : 'image',
    city: String(req.body?.city || 'تهران').slice(0, 60),
    placement: req.body?.placement === 'SEARCH_SPONSORED' ? 'SEARCH_SPONSORED' : 'HOME_BANNER',
    status: 'ACTIVE',
    createdAt: now,
    expiresAt: now + durationHours * 3600_000,
  };
  await upsertResource('ads', id, ad);
  res.json({ ad });
});

app.delete('/api/ads/:id', requireSession, async (req, res) => {
  await deleteResource('ads', req.params.id);
  res.json({ ok: true });
});

async function handleAgentChat(req, res) {
  const message = String(req.body?.message || req.body?.prompt || '').trim();
  if (!message) {
    res.status(400).json({ error: 'پیام الزامی است.' });
    return;
  }
  if (!aiClient) {
    res.status(503).json({ error: 'GEMINI_API_KEY تنظیم نشده است.' });
    return;
  }

  const requestedTools = Array.isArray(req.body?.tools)
    ? req.body.tools.map((tool) => String(tool))
    : inferAgentTools(message);
  const toolNames = [...new Set(['currentUser', ...requestedTools])];
  const toolArgs = req.body?.toolArgs && typeof req.body.toolArgs === 'object'
    ? req.body.toolArgs
    : {};
  const toolResults = [];
  for (const tool of toolNames) {
    try {
      toolResults.push(await executeAgentTool(tool, toolArgs[tool] || {}, req.localUser.uid));
    } catch (error) {
      toolResults.push({
        tool,
        error: error instanceof Error ? error.message : 'خطا در اجرای ابزار.',
      });
    }
  }

  const agentSystemPrompt = runtimeConfig.systemPromptOverride?.trim() || DEFAULT_AGENT_SYSTEM_PROMPT;
  const prompt = `${agentSystemPrompt}

پیام کاربر:
${message}

نتیجهٔ ابزارهای امن سایت (JSON):
${JSON.stringify(toolResults)}

پاسخ فارسی، دقیق و عملی بده؛ فقط از داده‌های بالا استفاده کن و اگر ابزار خطا داشت آن را شفاف بیان کن.`;

  try {
    const response = await generateGeminiText(prompt);
    const reply = response.text || '';
    res.json({
      reply,
      text: reply,
      toolResults,
      toolsUsed: toolNames,
    });
  } catch (error) {
    console.error('Gemini assist failed:', error instanceof Error ? error.message : error);
    res.status(502).json({ error: geminiErrorMessage(error) });
  }
}

app.post('/api/chat', requireSession, handleAgentChat);
app.post('/api/ai/assist', requireSession, handleAgentChat);

app.post('/api/agent/query', requireSession, async (req, res) => {
  try {
    const result = await runReadOnlyQuery(req.body?.sql || req.body?.query, req.localUser.uid);
    res.json(result);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'کوئری مجاز نیست.',
    });
  }
});

app.post('/api/agent/tools', requireSession, async (req, res) => {
  const tool = String(req.body?.tool || '');
  try {
    const result = await executeAgentTool(tool, req.body?.args || {}, req.localUser.uid);
    res.json(result);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'خطا در اجرای ابزار.',
    });
  }
});

app.post('/api/ai/structure-request', requireSession, async (req, res) => {
  if (!aiClient) {
    res.status(503).json({ error: 'GEMINI_API_KEY تنظیم نشده است.' });
    return;
  }
  const freeText = String(req.body?.freeText || '').trim();
  try {
    const response = await generateGeminiText(`Extract JSON fields from this request: ${freeText}`);
    res.json({ structured: JSON.parse(response.text || '{}') });
  } catch (error) {
    console.error('Gemini structure failed:', error instanceof Error ? error.message : error);
    res.status(502).json({ error: geminiErrorMessage(error) });
  }
});

app.get('/api/search/web', requireSession, async (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 180);
  if (!query) {
    res.status(400).json({ error: 'عبارت جست‌وجو الزامی است.' });
    return;
  }
  const directSearchUrl = `/search?q=${encodeURIComponent(query)}`;
  if (!runtimeConfig.ddgEnabled) {
    res.status(503).json({ error: 'جست‌وجوی وب در تنظیمات سرور غیرفعال است.', directSearchUrl });
    return;
  }
  try {
    const response = await fetchWithProxyRotation(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Yadakimoon/1.0)',
          Accept: 'text/html',
        },
      },
      10_000,
    );
    if (!response.ok || response.status === 202) {
      const fallbackMessage =
        response.status === 202
          ? 'جست‌وجوی DuckDuckGo در حال پردازش است؛ از لینک مستقیم استفاده کنید.'
          : 'جست‌وجوی وب در حال حاضر محدود شده است؛ از لینک مستقیم استفاده کنید.';
      res.status(200).json({
        results: [],
        directSearchUrl,
        disclaimer: fallbackMessage,
      });
      return;
    }
    const html = await response.text();
    if (!html || html.length < 300) {
      res.status(200).json({
        results: [],
        directSearchUrl,
        disclaimer: 'پاسخ DuckDuckGo قابل پردازش نبود؛ از لینک مستقیم استفاده کنید.',
      });
      return;
    }
    if (!response.ok) {
      res.status(502).json({
        error: 'جست‌وجوی وب در حال حاضر در دسترس نیست.',
        directSearchUrl,
      });
      return;
    }
    const results = [];
    const linkPattern = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    for (const match of html.matchAll(linkPattern)) {
      let rawUrl = match[1].replaceAll('&amp;', '&');
      try {
        const parsed = new URL(rawUrl, 'https://duckduckgo.com');
        const uddg = parsed.searchParams.get('uddg');
        rawUrl = uddg || parsed.toString();
      } catch {
        continue;
      }
      const safeUrl = sanitizeHttpUrl(rawUrl);
      if (!safeUrl) continue;
      const title = stripHtml(match[2]);
      const resultEnd = html.indexOf('<a', match.index + match[0].length);
      const block = html.slice(match.index, resultEnd > -1 ? resultEnd : html.length);
      const snippetMatch = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|td|div)>/i);
      const snippet = snippetMatch ? stripHtml(snippetMatch[1]).slice(0, 320) : '';
      if (title) {
        results.push({
          title,
          url: safeUrl,
          sourceHost: new URL(safeUrl).host,
          snippet,
        });
      }
      if (results.length >= 8) break;
    }
    const previewResults = await Promise.all(
      results.map(async (result) => {
        const preview = await fetchResultPreview(result.url);
        return {
          ...result,
          snippet: result.snippet || preview.snippet || 'خلاصه‌ای برای این نتیجه در دسترس نیست.',
          imageUrl: preview.imageUrl || '',
        };
      }),
    );
    res.json({
      results: previewResults,
      directSearchUrl,
      disclaimer: 'نتایج جست‌وجوی عمومی دریافت شده‌اند و برای تصمیم فنی باید با منابع رسمی تطبیق داده شوند.',
    });
  } catch (error) {
    console.error('DuckDuckGo search failed:', error instanceof Error ? error.message : error);
    res.status(502).json({
      error: 'جست‌وجوی وب در حال حاضر در دسترس نیست.',
      directSearchUrl,
    });
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'خطای داخلی سرور.' });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Yadakimoon API listening on 127.0.0.1:${PORT}`);
});
