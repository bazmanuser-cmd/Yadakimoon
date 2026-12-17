import React, { useMemo, useState } from 'react';
import { ArrowRight, Clock, Flag, Heart, MessageSquare, ShieldCheck, Star, Store } from 'lucide-react';
import { PartImage } from '../../components/PartImage';
import { formatRemainingTimeFa } from '../../modules/listings/expiry';
import type { Category, Listing, Part, ReviewItem, UserProfile } from '../../types/domain';

export const PartDetailView: React.FC<{
  part: Part;
  categories: Category[];
  relatedListings: Listing[];
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onOpenListing: (l: Listing) => void;
  onBack: () => void;
}> = ({ part, categories, relatedListings, isFavorite, onToggleFavorite, onOpenListing, onBack }) => {
  const catName = categories.find((c) => c.id === part.categoryId)?.nameFa || 'دسته‌بندی عمومی';

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-amber-600 cursor-pointer"
      >
        <ArrowRight className="w-4 h-4" />
        <span>بازگشت</span>
      </button>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <PartImage src={part.imageUrl} alt={part.nameFa} className="w-full h-72 rounded-2xl object-cover" />
        </div>
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold">{catName} · {part.brand}</p>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-1">{part.nameFa}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-tech mt-0.5">{part.nameEn}</p>
            </div>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="افزودن به علاقه‌مندی‌ها"
              className={`min-w-[44px] min-h-[44px] px-3 rounded-xl border flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                isFavorite
                  ? 'border-rose-500 bg-rose-500/10 text-rose-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              <span>{isFavorite ? 'ذخیره‌شده' : 'ذخیره'}</span>
            </button>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{part.description}</p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            {[
              ['شماره OEM', part.oemNumber],
              ['شماره فنی', part.partNumber || '—'],
              ['MPN', part.mpn || '—'],
              ['SKU', part.sku || '—'],
              ['کشور سازنده', part.originCountry || '—'],
              ['اصالت', part.authenticityStatus || '—'],
            ].map(([label, val]) => (
              <div key={label} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{label}</p>
                <p className="font-tech font-semibold text-slate-900 dark:text-white mt-0.5 truncate">{val}</p>
              </div>
            ))}
          </div>

          {(part.crossReferences?.length || 0) > 0 && (
            <div className="text-xs space-y-1">
              <p className="font-semibold text-slate-700 dark:text-slate-200">کدهای معادل (Cross-Reference):</p>
              <p className="font-tech text-slate-600 dark:text-slate-300">{part.crossReferences?.join(' · ')}</p>
            </div>
          )}

          {(part.compatibleModels?.length || 0) > 0 && (
            <div className="text-xs space-y-1">
              <p className="font-semibold text-slate-700 dark:text-slate-200">دستگاه‌ها و مدل‌های سازگار:</p>
              <p className="text-slate-600 dark:text-slate-300">{part.compatibleModels?.join(' · ')}</p>
            </div>
          )}
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-bold">آگهی‌های فعال ۲۴ ساعته برای این قطعه ({relatedListings.length})</h2>
        {relatedListings.length === 0 ? (
          <p className="text-sm text-slate-500">در حال حاضر آگهی فعال ۲۴ ساعته‌ای برای این قطعه ثبت نشده است.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {relatedListings.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => onOpenListing(l)}
                className="text-right rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2 hover:border-amber-500 cursor-pointer"
              >
                <p className="text-sm font-bold line-clamp-2">{l.title}</p>
                <p className="text-xs text-slate-500">{l.sellerName} · {l.city}</p>
                <p className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {l.priceToman.toLocaleString('fa-IR')} تومان
                </p>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const ListingDetailView: React.FC<{
  listing: Listing;
  onContactSeller: (listing: Listing) => void;
  onReportListing: (listingId: string, reason: string) => Promise<void>;
  onBack: () => void;
}> = ({ listing, onContactSeller, onReportListing, onBack }) => {
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState('عدم تطابق قیمت یا موجودی');
  const [reported, setReported] = useState(false);

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-amber-600 cursor-pointer"
      >
        <ArrowRight className="w-4 h-4" />
        <span>بازگشت به فهرست آگهی‌ها</span>
      </button>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <PartImage src={listing.imageUrl} alt={listing.title} className="w-full h-72 rounded-2xl object-cover" />
        </div>
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{listing.brand} · {listing.city}</span>
            <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
              <Clock className="w-3.5 h-3.5" />
              {formatRemainingTimeFa(listing.expiresAt)}
            </span>
          </div>

          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{listing.title}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{listing.description}</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">قیمت واحد</p>
              <p className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {listing.priceToman.toLocaleString('fa-IR')} تومان
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">موجودی اعلامی</p>
              <p className="font-bold mt-0.5 tabular-nums">{listing.stockQty.toLocaleString('fa-IR')} عدد</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">کد OEM</p>
              <p className="font-tech font-bold mt-0.5 truncate">{listing.oemCode || '—'}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">وضعیت قطعه</p>
              <p className="font-bold mt-0.5">
                {listing.condition === 'NEW' ? 'نو' : listing.condition === 'STOCK' ? 'استوک' : 'کارکرده/بازسازی'}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">عرضه‌کننده</p>
              <p className="text-sm font-bold flex items-center gap-1.5 mt-0.5">
                <span>{listing.sellerName}</span>
                {listing.sellerVerified && <ShieldCheck className="w-4 h-4 text-emerald-500" />}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onContactSeller(listing)}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>ارسال پیام به فروشنده</span>
              </button>
              <button
                type="button"
                onClick={() => setReportOpen((v) => !v)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>گزارش</span>
              </button>
            </div>
          </div>

          {reportOpen && (
            <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20 space-y-3">
              {reported ? (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">گزارش شما برای بررسی مدیر ثبت شد.</p>
              ) : (
                <>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void onReportListing(listing.id, reason).then(() => setReported(true))}
                    className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                  >
                    ارسال گزارش تخلف
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const SellersDirectoryView: React.FC<{
  sellers: UserProfile[];
  reviews: ReviewItem[];
  selectedSeller: UserProfile | null;
  onSelectSeller: (s: UserProfile | null) => void;
  onSubmitReview: (sellerId: string, rating: number, comment: string) => Promise<void>;
  canReview: boolean;
}> = ({ sellers, reviews, selectedSeller, onSelectSeller, onSubmitReview, canReview }) => {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState('');

  if (selectedSeller) {
    const sellerReviews = reviews.filter((r) => r.sellerId === selectedSeller.uid);
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onSelectSeller(null)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-amber-600 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فهرست فروشندگان</span>
        </button>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold flex items-center gap-2">
                <span>{selectedSeller.businessName || selectedSeller.displayName}</span>
                {selectedSeller.businessVerified && <ShieldCheck className="w-5 h-5 text-emerald-500" />}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {selectedSeller.businessType || 'فروشنده تخصصی'} · {selectedSeller.city}
              </p>
            </div>
            <div className="text-left">
              <p className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                ★ {(selectedSeller.ratingAvg ?? 0).toLocaleString('fa-IR')}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                {(selectedSeller.dealCount ?? 0).toLocaleString('fa-IR')} معامله ثبت‌شده
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300">{selectedSeller.bio}</p>
          {selectedSeller.workingHours && (
            <p className="text-xs text-slate-500">ساعات فعالیت: {selectedSeller.workingHours}</p>
          )}
          {(selectedSeller.brands?.length || 0) > 0 && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              برندهای عرضه‌شده: <span className="font-semibold">{selectedSeller.brands?.join('، ')}</span>
            </p>
          )}
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h2 className="text-base font-bold">امتیاز و نظرات مشتریان</h2>
          {canReview && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onSubmitReview(selectedSeller.uid, rating, comment).then(() => {
                  setComment('');
                  setReviewMsg('نظر شما ثبت شد.');
                });
              }}
              className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-3"
            >
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold">امتیاز:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    className={`p-1 ${n <= rating ? 'text-amber-500' : 'text-slate-400'}`}
                  >
                    <Star className="w-4 h-4 fill-current" />
                  </button>
                ))}
              </div>
              <textarea
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="تجربه معامله و کیفیت قطعه ارسالی را بنویسید..."
                rows={2}
                className="w-full p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
              {reviewMsg && <p className="text-xs text-emerald-600">{reviewMsg}</p>}
              <button type="submit" className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs">
                ثبت بازخورد
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sellerReviews.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">هنوز نظری ثبت نشده است.</p>
            ) : (
              sellerReviews.map((rev) => (
                <div key={rev.id} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold">{rev.buyerName || 'خریدار'}</span>
                    <span className="text-amber-500 tabular-nums">★ {rev.rating.toLocaleString('fa-IR')}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{rev.comment}</p>
                  {rev.sellerReply && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg">
                      پاسخ فروشنده: {rev.sellerReply}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold flex items-center gap-2">
        <Store className="w-5 h-5 text-amber-500" />
        <span>فهرست فروشندگان و واردکنندگان یدکیمون</span>
      </h1>
      {sellers.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          هنوز فروشنده یا واردکننده‌ای در شبکه ثبت‌نام نکرده است. با ثبت‌نام در نقش فروشنده یا واردکننده، پروفایل کسب‌وکار شما در این بخش نمایش داده می‌شود.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sellers.map((s) => (
            <button
              key={s.uid}
              type="button"
              onClick={() => onSelectSeller(s)}
              className="text-right rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 hover:border-amber-500/60 space-y-3 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {s.businessName || s.displayName}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {s.role === 'LARGE_SELLER' ? 'واردکننده / عمده‌فروش' : 'فروشنده تخصصی'} · {s.city}
                  </p>
                </div>
                {s.businessVerified && <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{s.bio}</p>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  ★ {(s.ratingAvg ?? 0).toLocaleString('fa-IR')} ({(s.reviewCount ?? 0).toLocaleString('fa-IR')} نظر)
                </span>
                <span className="text-slate-500 tabular-nums">{(s.dealCount ?? 0).toLocaleString('fa-IR')} معامله</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const StaticInfoPage: React.FC<{ page: string }> = ({ page }) => {
  const copy: Record<string, { title: string; body: string[] }> = {
    about: {
      title: 'معرفی پلتفرم هوشمند Yadakimoon | یدکیمون',
      body: [
        'یدکیمون یک اکوسیستم تخصصی برای شناسایی دقیق و تأمین مطمئن قطعات و لوازم یدکی در حوزه‌های خودرویی، صنعتی، کشاورزی، ماشین‌آلات سنگین و تجهیزات تأسیساتی است.',
        'معماری یدکیمون بر پایه بانک شناسه‌های فنی چندگانه (OEM، Part Number، MPN، SKU، GTIN و Cross-Reference) ساخته شده تا خطای تطابق قطعه به حداقل برسد.',
        'کاربران می‌توانند از جست‌وجوی داخلی، جست‌وجوی عمومی وب، دستیار هوشمند، درخواست خرید، گفت‌وگوی فروشنده، موجودی، انبار و گزارش‌های مدیریتی استفاده کنند.',
        'معیارهای اعتماد شامل اعتبارسنجی حساب، وضعیت تأیید فروشنده، تاریخچه معامله، امتیاز مشتریان و ثبت ممیزی فعالیت‌هاست.',
      ],
    },
    guide: {
      title: 'راهنمای استفاده از یدکیمون',
      body: [
        '۱. ورود و نقش: با ایمیل ثبت‌نام کنید، ایمیل را تأیید کنید و نقش مشتری، سازمان، فروشنده یا واردکننده را تکمیل کنید.',
        '۲. جست‌وجوی قطعه: نام فارسی، کد فنی، شماره OEM، MPN، SKU یا مدل دستگاه را وارد کنید و فیلترهای برند، شهر، وضعیت و موجودی را اعمال کنید.',
        '۳. جست‌وجوی وب: از تب جست‌وجوی وب برای دریافت منابع تکمیلی استفاده کنید؛ کارت‌ها شامل تصویر، خلاصه، منبع، بازکردن، کپی و ذخیره هستند.',
        '۴. دستیار هوشمند: پرسش خود را با کد قطعه، مدل دستگاه و اطلاعات سازگاری بنویسید؛ دستیار پاسخ را بر اساس داده‌های زنده سامانه می‌سازد.',
        '۵. درخواست خرید: مشخصات قطعه، تعداد، شهر، فوریت و بودجه را ثبت کنید؛ فروشندگان مرتبط پیشنهاد خود را ارسال می‌کنند.',
        '۶. آگهی و موجودی: فروشنده آگهی ۲۴ ساعته منتشر می‌کند، موجودی را به‌روز نگه می‌دارد و در صورت نیاز آگهی را تمدید می‌کند.',
        '۷. گفت‌وگو و پیشنهاد: از صفحه آگهی یا درخواست، گفت‌وگو را آغاز کنید، پیشنهاد قیمت ثبت کنید و وضعیت آن را پیگیری کنید.',
        '۸. پروفایل و تنظیمات: در «پروفایل من» اطلاعات هویتی، امنیت، ایمیل و آمار را مدیریت کنید و در «تنظیمات» ظاهر، اعلان‌ها و اتصال را پیکربندی کنید.',
        '۹. عیب‌یابی: در صورت عدم نمایش نتایج، فیلترها را پاک کنید، اتصال شبکه را بررسی کنید، صفحه را رفرش کنید و از گزارش خطا در حساب استفاده کنید.',
        '۱۰. پشتیبانی: برای تأیید تجاری، گزارش تخلف، مشکل ورود یا خطای داده، از گفت‌وگوی داخلی حساب و بخش تماس و قوانین درخواست پیگیری ثبت کنید.',
      ],
    },
    faq: {
      title: 'پرسش‌های متداول',
      body: [
        'چرا آگهی‌های عادی پس از ۲۴ ساعت منقضی می‌شوند؟ برای جلوگیری از نمایش قیمت‌های قدیمی و موجودی‌های ناموجود؛ فروشنده با یک کلیک می‌تواند آگهی خود را برای ۲۴ ساعت جدید تمدید کند.',
        'آیا نتایج دستیار هوشمند و جست‌وجوی وب به معنای تأیید قطعی سازگاری است؟ خیر، نتایج اینترنتی صرفاً مرجع تکمیلی هستند و سازگاری نهایی باید بر اساس کد OEM قطعه با فروشنده بررسی شود.',
      ],
    },
    terms: {
      title: 'قوانین و شرایط استفاده',
      body: [
        'تمامی کاربران متعهد به درج اطلاعات واقعی، کدهای فنی صحیح و رعایت قوانین تجارت الکترونیک هستند.',
        'نشان فروشنده معتبر و واردکننده تأییدشده تنها پس از بررسی مدارک تجاری در پنل مدیریت صادر می‌شود.',
        'کاربر مسئول صحت قیمت، موجودی، زمان تحویل، گارانتی و شرایط قرارداد است؛ یدکیمون صرفاً زیرساخت ارتباطی و تطبیق ارائه می‌کند.',
        'استفاده برای کلاه‌برداری، جعل کد، انتشار محتوای غیرقانونی، حمله به زیرساخت، سوءاستفاده از نشست یا دسترسی غیرمجاز ممنوع است.',
        'اطلاعات حساب، داده‌های تجاری و پیام‌ها فقط برای اهداف ارائه خدمت، امنیت، ممیزی و اجرای الزامات قانونی پردازش می‌شوند.',
        'در صورت نقض قوانین، حساب ممکن است برای بررسی محدود یا مسدود شود؛ اقدامات مرتبط در ممیزی ثبت می‌گردد.',
      ],
    },
    privacy: {
      title: 'سیاست حفظ حریم خصوصی',
      body: [
        'اطلاعات هویتی و تماس خصوصی کاربران (ایمیل، شماره تلفن، نشانی و شناسه ثبتی) در مجموعه ایزوله و با کنترل دسترسی مالک و مدیر نگهداری می‌شوند.',
        'مکالمات میان خریدار و فروشنده صرفاً برای اعضای همان گفت‌وگو قابل مشاهده است.',
        'داده‌های حساب برای احراز هویت، تأیید ایمیل، ارائه نقش، آمار، اعلان‌ها و امنیت نشست پردازش می‌شوند.',
        'اطلاعات حساس رمز عبور و توکن‌ها هرگز در پاسخ‌های رابط کاربری یا گزارش‌های عمومی نمایش داده نمی‌شوند.',
        'دسترسی مدیر به داده‌ها محدود، ممیزی‌شده و برای عملیات پشتیبانی یا بررسی گزارش‌هاست.',
        'کاربر می‌تواند از بخش پروفایل، نسخه‌ای از اطلاعات حساب را دانلود کند و درخواست اصلاح یا حذف اطلاعات را از پشتیبانی پیگیری کند.',
      ],
    },
    contact: {
      title: 'تماس با پشتیبانی یدکیمون',
      body: [
        'برای پیگیری درخواست‌های تأیید تجاری، گزارش تخلف یا راهنمایی فنی می‌توانید از طریق گفت‌وگوی داخلی حساب کاربری یا ایمیل رسمی پشتیبانی پیام ارسال کنید.',
        'تأیید حساب تجاری: نام سازمان، شناسه ثبتی، نشانی، شماره تماس، مدارک مالکیت و اطلاعات نماینده را در فرم حساب تکمیل کنید.',
        'گزارش تخلف: شناسه آگهی یا حساب، نوع تخلف، شرح رخداد، زمان مشاهده و مدارک مرتبط را ارسال کنید تا پرونده در پنل مدیریت ثبت شود.',
        'پشتیبانی فنی: مدل مرورگر، نسخه اپلیکیشن، مسیر صفحه، زمان رخداد و متن خطا را ذکر کنید؛ هیچ رمز عبور یا توکن را ارسال نکنید.',
        'پاسخ‌گویی: درخواست‌ها بر اساس فوریت، امنیت، تأثیر بر حساب و نیازمند بررسی دسته‌بندی می‌شوند و وضعیت آن‌ها در اعلان‌ها قابل پیگیری است.',
        'ساعات و کانال‌ها: گفت‌وگوی داخلی برای پیگیری روزانه و ایمیل تأیید برای اطلاع‌رسانی امنیتی و حساب استفاده می‌شود.',
      ],
    },
  };

  const current = copy[page] || copy.about;
  const [query, setQuery] = useState('');
  const [openFaq, setOpenFaq] = useState(0);
  const filteredBody = useMemo(
    () => current.body.filter((item) => item.toLocaleLowerCase('fa').includes(query.trim().toLocaleLowerCase('fa'))),
    [current.body, query],
  );

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 lg:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold">مرکز اطلاعات و راهنما</p>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-1">{current.title}</h1>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            چاپ صفحه
          </button>
        </div>
        <div className="mt-5 flex flex-col sm:flex-row gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجو در این صفحه..."
            className="flex-1 h-11 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
              پاک‌سازی جست‌وجو
            </button>
          )}
        </div>
      </div>

      {page === 'faq' ? (
        <div className="space-y-3">
          {filteredBody.map((item, index) => (
            <section key={item} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === index ? -1 : index)}
                className="w-full p-5 text-right flex items-center justify-between gap-3"
              >
                <span className="text-sm font-bold">{item.split('؟')[0]}؟</span>
                <span className="text-amber-500">{openFaq === index ? '−' : '+'}</span>
              </button>
              {openFaq === index && (
                <p className="px-5 pb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{item}</p>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {filteredBody.map((p, i) => (
            <p key={i} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {p}
            </p>
          ))}
        </div>
      )}

      {filteredBody.length === 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
          موردی با این عبارت در این صفحه پیدا نشد.
        </div>
      )}
    </div>
  );
};
