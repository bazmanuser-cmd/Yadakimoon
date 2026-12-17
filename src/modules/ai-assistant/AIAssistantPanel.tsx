import React, { useState } from 'react';
import { Bot, ExternalLink, Globe, ImagePlus, Send, ShieldAlert, X } from 'lucide-react';
import { getFirebaseAuthHeaders } from '../../lib/firebase';
import { sanitizeExternalUrl } from '../validation/payloadGuards';
import type { Listing, Part, UserRole } from '../../types/domain';

interface AIAssistantPanelProps {
  role: UserRole | 'PUBLIC';
  parts: Part[];
  listings: Listing[];
}

interface AiChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  imagePreview?: string;
  webSources?: Array<{ url: string; title?: string }>;
  toolResults?: Array<{ tool: string; error?: string; rowCount?: number; rows?: unknown[] }>;
}

const ROLE_PROMPTS: Record<UserRole | 'PUBLIC', string[]> = {
  PUBLIC: [
    'شماره فنی و قطعات معادل لنت جلو تویوتا کمری در بانک داخلی چیست؟',
    'تفاوت بلبرینگ SKF 6206-2RS1 با نمونه‌های مشابه صنعتی چیست؟',
  ],
  PRIVATE_CUSTOMER: [
    'یک لنت سرامیکی اصلی برای کمری می‌خواهم، کدام آگهی فعال مناسب‌تر است؟',
    'توضیح این قطعه را به یک درخواست خرید ساختارمند تبدیل کن',
  ],
  CORPORATE_CUSTOMER: [
    'پیشنهاد تأمین ۴۰ عدد بلبرینگ SKF 6206 را با موجودی فروشندگان داخلی مقایسه کن',
    'کدام تأمین‌کنندگان برای قطعات هیدرولیک صنعتی تاییدشده هستند؟',
  ],
  SMALL_SELLER: [
    'یک عنوان و متن آگهی حرفه‌ای برای لنت ترمز جلو کمری بنویس',
    'کدهای معادل (Cross-Reference) قابل ثبت برای بلبرینگ 6206 چیست؟',
  ],
  LARGE_SELLER: [
    'تحلیل تقاضای فعلی بازار بر اساس آگهی‌ها و درخواست‌های موجود چیست؟',
    'استراتژی قیمت‌گذاری پلکانی برای فروش عمده بلبرینگ و قطعات دیزل پیشنهاد بده',
  ],
};

export const AIAssistantPanel: React.FC<AIAssistantPanelProps> = ({ role, parts, listings }) => {
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: 'سلام! من دستیار هوشمند تخصصی Yadakimoon | یدکیمون هستم. می‌توانم شماره فنی و OEM قطعه را بررسی کنم، تصویر قطعه را تحلیل کنم، به فروشندگان داخلی متصلتان کنم یا با جست‌وجوی وب اطلاعات فنی تکمیلی بیابم.',
    },
  ]);
  const [input, setInput] = useState('');
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setErrorMsg('حداکثر حجم تصویر برای تحلیل هوشمند ۳ مگابایت است.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      if (commaIdx > 0) {
        setImagePreview(result);
        setImageBase64(result.slice(commaIdx + 1));
        setImageMimeType(file.type || 'image/jpeg');
        setErrorMsg('');
      }
    };
    reader.readAsDataURL(file);
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text) return;
    setErrorMsg('');
    setLoading(true);

    const userMsg: AiChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text,
      imagePreview: imagePreview ?? undefined,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput('');

    const compactParts = parts.slice(0, 8).map((p) => ({
      id: p.id,
      nameFa: p.nameFa,
      brand: p.brand,
      oemNumber: p.oemNumber,
      partNumber: p.partNumber,
      crossReferences: p.crossReferences,
      compatibleModels: p.compatibleModels,
    }));

    const compactListings = listings
      .filter((l) => l.status === 'ACTIVE')
      .slice(0, 8)
      .map((l) => ({
        id: l.id,
        title: l.title,
        oemCode: l.oemCode,
        priceToman: l.priceToman,
        stockQty: l.stockQty,
        city: l.city,
        sellerName: l.sellerName,
      }));

    try {
      const authHeaders = await getFirebaseAuthHeaders();
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          message: text,
          role,
          contextParts: compactParts,
          contextListings: compactListings,
          useWebSearch,
          imageBase64,
          imageMimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'ارتباط با دستیار هوشمند ناموفق بود.');
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            sender: 'ai',
            text: data.reply,
            webSources: data.webSources || [],
            toolResults: data.toolResults || [],
          },
        ]);
        setImageBase64(null);
        setImageMimeType(null);
        setImagePreview(null);
      }
    } catch {
      setErrorMsg('خطای شبکه در ارتباط با سرویس هوش مصنوعی.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-h-[540px]">
      {/* Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Yadakimoon AI | دستیار هوشمند یدکیمون</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              متصل به بانک داخلی قطعات + تحلیل تصویر قطعه
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={useWebSearch}
            onChange={(e) => setUseWebSearch(e.target.checked)}
            className="rounded border-slate-300 text-amber-500"
          />
          <Globe className="w-3.5 h-3.5 text-amber-500" />
          <span>استعلام هم‌زمان از وب</span>
        </label>
      </div>

      {/* Quick Prompts */}
      <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
        {(ROLE_PROMPTS[role] || ROLE_PROMPTS.PUBLIC).map((promptText) => (
          <button
            key={promptText}
            type="button"
            onClick={() => void sendMessage(promptText)}
            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/15 text-xs text-slate-700 dark:text-slate-200 transition-colors text-right cursor-pointer"
          >
            {promptText}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div className="flex-1 p-4 space-y-4 overflow-y-auto max-h-[420px]">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.sender === 'user' ? 'justify-start' : 'justify-end'}`}>
            <div
              className={`max-w-[88%] rounded-2xl p-3.5 text-sm leading-relaxed space-y-2 ${
                m.sender === 'user'
                  ? 'bg-amber-500 text-slate-950 font-medium'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
              }`}
            >
              {m.imagePreview && (
                <img src={m.imagePreview} alt="تصویر قطعه ارسالی" className="w-40 h-32 object-cover rounded-xl" />
              )}
              <div className="whitespace-pre-wrap">{m.text}</div>
              {m.toolResults && m.toolResults.length > 0 && (
                <details className="pt-2 border-t border-slate-200 dark:border-slate-700">
                  <summary className="text-[11px] font-bold text-slate-500 dark:text-slate-400 cursor-pointer">
                    نتایج ابزارهای بررسی‌شده
                  </summary>
                  <div className="mt-2 space-y-2">
                    {m.toolResults.map((tool, index) => (
                      <div key={`${tool.tool}-${index}`} className="rounded-lg bg-white/70 dark:bg-slate-950/40 p-2 text-[11px]">
                        <div className="font-bold">{tool.tool}</div>
                        {tool.error ? (
                          <div className="text-rose-600 dark:text-rose-300">{tool.error}</div>
                        ) : (
                          <pre className="mt-1 whitespace-pre-wrap overflow-x-auto">
                            {JSON.stringify(tool, null, 2)}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              )}
              {m.webSources && m.webSources.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">منابع اینترنتی استفاده‌شده:</p>
                  {m.webSources.map((src, i) => {
                    const safeUrl = sanitizeExternalUrl(src.url);
                    if (!safeUrl) return null;
                    return (
                      <a
                        key={`${safeUrl}-${i}`}
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{src.title || safeUrl}</span>
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="text-xs text-slate-500 dark:text-slate-400 animate-pulse">در حال تحلیل فنی و بررسی داده‌ها...</div>
        )}
      </div>

      {errorMsg && (
        <div className="mx-4 mb-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
      >
        {imagePreview && (
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-2 rounded-xl w-fit">
            <img src={imagePreview} alt="پیش‌نمایش" className="w-12 h-12 rounded-lg object-cover" />
            <span className="text-xs text-slate-600 dark:text-slate-300">تصویر قطعه پیوست شد</span>
            <button
              type="button"
              onClick={() => {
                setImageBase64(null);
                setImageMimeType(null);
                setImagePreview(null);
              }}
              aria-label="حذف تصویر"
              className="p-1 text-slate-500 hover:text-rose-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <label
            title="بارگذاری عکس قطعه برای تشخیص"
            className="min-w-[44px] h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
          >
            <ImagePlus className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            <input type="file" accept="image/*" onChange={handleImagePick} className="sr-only" />
          </label>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="نام قطعه، شماره فنی یا سوال تخصصی خود را بنویسید..."
            className="flex-1 h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="ارسال پیام به دستیار هوشمند"
            className="min-w-[44px] h-11 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">ارسال</span>
          </button>
        </div>
      </form>
    </div>
  );
};
