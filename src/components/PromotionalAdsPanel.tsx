import React, { useState } from 'react';
import { Megaphone, Trash2 } from 'lucide-react';
import { MediaUploadField } from './MediaUploadField';
import { PartImage } from './PartImage';
import type { PromotionalAd } from '../types/domain';

interface PromotionalAdsPanelProps {
  sellerUid: string;
  sellerName: string;
  defaultCity: string;
  ads: PromotionalAd[];
  mediaConfigured: boolean;
  onCreateAd: (input: {
    title: string;
    subtitle?: string;
    oemCode?: string;
    mediaUrl: string;
    mediaType: 'image' | 'video';
    city: string;
    placement: PromotionalAd['placement'];
    durationHours?: number;
    sellerName: string;
  }) => Promise<void>;
  onDeleteAd: (adId: string) => Promise<void>;
}

export const PromotionalAdsPanel: React.FC<PromotionalAdsPanelProps> = ({
  sellerUid,
  sellerName,
  defaultCity,
  ads,
  mediaConfigured,
  onCreateAd,
  onDeleteAd,
}) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [oemCode, setOemCode] = useState('');
  const [city, setCity] = useState(defaultCity || 'تهران');
  const [placement, setPlacement] = useState<PromotionalAd['placement']>('HOME_BANNER');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const myAds = ads.filter((a) => a.sellerId === sellerUid);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (!title.trim() || !mediaUrl.trim()) {
      setErrorMsg('عنوان تبلیغ و آپلود تصویر یا ویدئوی رسانه در YadakimoonMedia الزامی است.');
      return;
    }
    setBusy(true);
    try {
      await onCreateAd({
        title: title.trim(),
        subtitle: subtitle.trim() || undefined,
        oemCode: oemCode.trim() || undefined,
        mediaUrl: mediaUrl.trim(),
        mediaType,
        city: city.trim() || 'تهران',
        placement,
        durationHours: 72,
        sellerName,
      });
      setTitle('');
      setSubtitle('');
      setOemCode('');
      setMediaUrl('');
      setStatusMsg('تبلیغ ویژه شما با موفقیت در YadakimoonMedia ثبت و منتشر شد.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ثبت تبلیغ در YadakimoonMedia');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-amber-500" />
            <span>ثبت و مدیریت تبلیغات ویژه و رسانه (YadakimoonMedia)</span>
          </h1>
          <span className="text-xs text-slate-500">اتصال مستقیم به YadakimoonMedia Storage</span>
        </div>

        {statusMsg && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">عنوان بنر یا تبلیغ ویژه</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: واردات مستقیم پکیج کامل قطعات جلوبندی و بلبرینگ صنعتی"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">توضیح کوتاه تبلیغاتی</label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="مثال: ارسال فوری به سراسر کشور + ضمانت اصالت کالا"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">کد OEM مرتبط (اختیاری)</label>
            <input
              type="text"
              value={oemCode}
              onChange={(e) => setOemCode(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">شهر و جایگاه نمایش</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-28 h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <select
                value={placement}
                onChange={(e) => setPlacement(e.target.value as PromotionalAd['placement'])}
                className="flex-1 h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              >
                <option value="HOME_BANNER">صفحه اصلی (بنر ویژه)</option>
                <option value="SEARCH_SPONSORED">نتایج جست‌وجو (حمایت‌شده)</option>
              </select>
            </div>
          </div>
          <div className="sm:col-span-2">
            <MediaUploadField
              scope="ad"
              label="آپلود تصویر یا ویدئوی تبلیغ در YadakimoonMedia"
              valueUrl={mediaUrl}
              onChangeUrl={(url, kind) => {
                setMediaUrl(url);
                setMediaType(kind);
              }}
              allowVideo={true}
              mediaConfigured={mediaConfigured}
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy || !mediaUrl}
              className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer disabled:opacity-50"
            >
              {busy ? 'در حال ثبت...' : 'انتشار تبلیغ در YadakimoonMedia'}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-base font-bold">تبلیغات ثبت‌شده من ({myAds.length.toLocaleString('fa-IR')})</h2>
        {myAds.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">هنوز تبلیغی ثبت نکرده‌اید.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myAds.map((ad) => (
              <div key={ad.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-800/40">
                {ad.mediaType === 'video' ? (
                  <video src={ad.mediaUrl} controls className="w-full h-40 object-cover bg-slate-900" />
                ) : (
                  <PartImage src={ad.mediaUrl} alt={ad.title} className="w-full h-40 object-cover" />
                )}
                <div className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{ad.title}</p>
                    <p className="text-[11px] text-slate-500">{ad.city} · {ad.placement === 'HOME_BANNER' ? 'صفحه اصلی' : 'جست‌وجو'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteAd(ad.id)}
                    aria-label={`حذف تبلیغ ${ad.title}`}
                    className="p-2 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
