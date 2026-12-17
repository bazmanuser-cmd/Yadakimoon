import React, { useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Clock,
  Globe,
  Layers,
  Megaphone,
  Search,
  ShieldCheck,
  Store,
  Tag,
} from 'lucide-react';
import { PartImage } from '../../components/PartImage';
import { formatRemainingTimeFa, isListingExpired } from '../../modules/listings/expiry';
import type { Category, Listing, Part, PromotionalAd, PurchaseRequest, UserProfile } from '../../types/domain';

interface HomePageProps {
  isMobile: boolean;
  currentProfile: UserProfile;
  categories: Category[];
  parts: Part[];
  listings: Listing[];
  sellers: UserProfile[];
  requests: PurchaseRequest[];
  ads: PromotionalAd[];
  onSearchSubmit: (query: string, mode: 'INTERNAL' | 'WEB') => void;
  onSelectCategory: (catId: string) => void;
  onOpenPart: (part: Part) => void;
  onOpenListing: (listing: Listing) => void;
  onOpenSeller: (seller: UserProfile) => void;
  onNavigate: (route: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  isMobile,
  currentProfile,
  categories,
  parts,
  listings,
  sellers,
  requests,
  ads,
  onSearchSubmit,
  onSelectCategory,
  onOpenPart,
  onOpenListing,
  onOpenSeller,
  onNavigate,
}) => {
  const [heroQuery, setHeroQuery] = useState('');
  const [searchType, setSearchType] = useState<'INTERNAL' | 'WEB'>('INTERNAL');

  const activeListings = listings.filter((l) => l.status === 'ACTIVE' && !isListingExpired(l));
  const activeAds = ads.filter((a) => a.status === 'ACTIVE' && a.expiresAt > Date.now());
  const isSeller = currentProfile.role === 'SMALL_SELLER' || currentProfile.role === 'LARGE_SELLER';

  return (
    <div className="space-y-10">
      {/* Hero Section */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className={`grid ${isMobile ? 'grid-cols-1' : 'lg:grid-cols-12 items-stretch'}`}>
          <div className="lg:col-span-7 p-6 lg:p-10 flex flex-col justify-center space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                Yadakimoon · شبکه هوشمند شناسایی و تأمین قطعات یدکی
              </p>
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="text-xs font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:border-amber-500 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
              >
                <span>ورود به پنل تخصصی ({currentProfile.businessName || currentProfile.displayName})</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <h1 className="text-2xl lg:text-4xl font-extrabold text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              هوشمندانه پیدا کن، مطمئن تأمین کن
            </h1>
            <p className="text-sm lg:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              جست‌وجوی مستقیم بر اساس نام قطعه، شماره فنی، کد OEM، مدل دستگاه یا تصویر قطعه و اتصال بی‌واسطه به فروشندگان و واردکنندگان واقعی شبکه.
            </p>

            {/* Primary Search Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSearchSubmit(heroQuery, searchType);
              }}
              className="space-y-3 pt-1"
            >
              <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-full sm:w-fit">
                <button
                  type="button"
                  onClick={() => setSearchType('INTERNAL')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap text-center cursor-pointer ${
                    searchType === 'INTERNAL'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  بانک داخلی و ۲۴ ساعته
                </button>
                <button
                  type="button"
                  onClick={() => setSearchType('WEB')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                    searchType === 'WEB'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span>جست‌وجوی وب (Web)</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={heroQuery}
                    onChange={(e) => setHeroQuery(e.target.value)}
                    placeholder="نام قطعه، شماره فنی، کد OEM یا مدل دستگاه را وارد کنید..."
                    className="w-full h-12 pr-10 pl-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-amber-500 text-sm outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="h-12 px-6 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  جست‌وجوی قطعه
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-[340px] bg-slate-900">
            <img
              src="/src/assets/images/hero_spare_parts_warehouse_1797360522844.jpg"
              alt="مجموعه قطعات مهندسی و صنعتی یدکیمون"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/55 to-transparent flex items-end p-5">
              <div className="rounded-xl bg-slate-950/65 backdrop-blur-xs px-3.5 py-2.5 text-white space-y-1 border border-white/10">
                <p className="text-xs text-amber-300 font-semibold">شفافیت واقعی موجودی و تبلیغات</p>
                <p className="text-sm font-bold leading-snug">تمام آگهی‌ها و تبلیغات فقط بر اساس ثبت واقعی کاربران و فروشندگان نمایش داده می‌شوند</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* YadakimoonMedia Promotional Ads Showcase */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-amber-500" />
              <span>تبلیغات و معرفی کالاهای ویژه (YadakimoonMedia Media)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              بنرهای تبلیغاتی و رسانه‌های بارگذاری‌شده توسط فروشندگان و واردکنندگان واقعی
            </p>
          </div>
          {isSeller && (
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>مدیریت و ثبت تبلیغ در پنل فروشنده</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {activeAds.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            هنوز تبلیغ فعالی توسط فروشندگان ثبت نشده است. {isSeller ? 'می‌توانید از تب «تبلیغات و رسانه (YadakimoonMedia)» در پنل خود اولین تبلیغ را منتشر کنید.' : ''}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeAds.slice(0, 6).map((ad) => (
              <div
                key={ad.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-500/40 overflow-hidden flex flex-col"
              >
                {ad.mediaType === 'video' ? (
                  <video src={ad.mediaUrl} controls className="w-full h-48 object-cover bg-slate-900" />
                ) : (
                  <PartImage src={ad.mediaUrl} alt={ad.title} className="w-full h-48 object-cover" />
                )}
                <div className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                    <span>تبلیغ ویژه · {ad.sellerName}</span>
                    <span>{ad.city}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">{ad.title}</h3>
                  {ad.subtitle && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{ad.subtitle}</p>
                  )}
                  {ad.oemCode && (
                    <p className="text-[11px] font-tech text-slate-500">OEM: {ad.oemCode}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active 24-Hour Listings */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Tag className="w-5 h-5 text-amber-500" />
              <span>آگهی‌های فعال ۲۴ ساعته</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {activeListings.length.toLocaleString('fa-IR')} آگهی معتبر ثبت‌شده توسط فروشندگان
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('listings')}
            className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>مشاهده همه آگهی‌ها</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {activeListings.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            در حال حاضر آگهی فعال ۲۴ ساعته‌ای توسط فروشندگان ثبت نشده است.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {activeListings.slice(0, 4).map((listing) => (
              <button
                key={listing.id}
                type="button"
                onClick={() => onOpenListing(listing)}
                className="text-right rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden hover:border-amber-500/60 transition-colors flex flex-col cursor-pointer"
              >
                <PartImage src={listing.imageUrl} alt={listing.title} className="w-full h-44 object-cover" />
                <div className="p-4 flex-1 flex flex-col justify-between gap-3 w-full">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{listing.brand}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-tech">{listing.oemCode || listing.partNumber}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                      {listing.title}
                    </h3>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {listing.priceToman.toLocaleString('fa-IR')} تومان
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">{listing.city}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-amber-700 dark:text-amber-400">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {formatRemainingTimeFa(listing.expiresAt)}
                      </span>
                      {listing.sellerVerified && (
                        <span className="flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          معتبر
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Categories Strip */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-amber-500" />
            <span>دسته‌بندی‌های تخصصی قطعات</span>
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500 text-right transition-colors cursor-pointer"
            >
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 line-clamp-2">{cat.nameFa}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Master Parts Catalog + AI Callout */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">بانک شناسه‌های فنی و OEM</h2>
            <button
              type="button"
              onClick={() => onNavigate('parts')}
              className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              مشاهده کامل بانک قطعات
            </button>
          </div>
          {parts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              بانک شناسه‌های فنی هنوز توسط کاربران و مدیران تکمیل نشده است.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {parts.slice(0, 4).map((part) => (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => onOpenPart(part)}
                  className="text-right p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500/60 flex gap-3.5 items-center transition-colors cursor-pointer"
                >
                  <PartImage src={part.imageUrl} alt={part.nameFa} className="w-20 h-20 rounded-xl object-cover shrink-0" />
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-tech truncate">
                      OEM: {part.oemNumber}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">{part.nameFa}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {part.brand} · {part.originCountry || 'مرجع فنی'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-slate-900 dark:bg-slate-900 border border-slate-800 text-white p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <Bot className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold">دستیار هوشمند یدکیمون</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              توضیح متنی یا تصویر قطعه را ارسال کنید تا دستیار هوشمند با بررسی داده‌های ثبت‌شده و منابع معتبر، شماره فنی، قطعات مشابه و فروشندگان مرتبط را پیشنهاد دهد.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
          >
            گفت‌وگو با دستیار هوشمند
          </button>
        </div>
      </section>

      {/* Top Sellers & Recent Purchase Requests */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Store className="w-4 h-4 text-amber-500" />
              <span>فروشندگان و واردکنندگان شبکه</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('sellers')}
              className="text-xs text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
            >
              همه فروشندگان
            </button>
          </div>
          {sellers.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              هنوز فروشنده یا واردکننده‌ای ثبت نشده است.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sellers.slice(0, 3).map((seller) => (
                <button
                  key={seller.uid}
                  type="button"
                  onClick={() => onOpenSeller(seller)}
                  className="w-full py-3 text-right flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl px-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {seller.businessName || seller.displayName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {seller.city} {(seller.brands ?? []).length > 0 ? `· ${(seller.brands ?? []).slice(0, 3).join('، ')}` : ''}
                    </p>
                  </div>
                  <div className="text-left shrink-0">
                    <p className="text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      ★ {(seller.ratingAvg ?? 0).toLocaleString('fa-IR')}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {(seller.dealCount ?? 0).toLocaleString('fa-IR')} معامله
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">درخواست‌های خرید ثبت‌شده در شبکه</h2>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="text-xs text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
            >
              مدیریت درخواست‌ها
            </button>
          </div>
          {requests.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              هنوز درخواست خریدی در شبکه ثبت نشده است.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {requests.slice(0, 4).map((req) => (
                <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{req.partName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {req.city} · تعداد {req.quantity.toLocaleString('fa-IR')} عدد ·{' '}
                      {req.isCorporateRfq ? 'استعلام شرکتی (RFQ)' : 'درخواست شخصی'}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap">
                    {req.urgency === 'URGENT' ? 'فوری' : req.urgency === 'CRITICAL' ? 'بحرانی' : 'عادی'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <div>
          <p className="font-bold text-slate-800 dark:text-slate-200">Yadakimoon | یدکیمون</p>
          <p className="mt-1">هوشمندانه پیدا کن، مطمئن تأمین کن — سامانه جامع بازار و شناسایی قطعات یدکی</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {[
            ['about', 'معرفی سامانه'],
            ['guide', 'راهنمای استفاده'],
            ['faq', 'پرسش‌های متداول'],
            ['terms', 'قوانین و شرایط'],
            ['privacy', 'حریم خصوصی'],
            ['contact', 'تماس با ما'],
          ].map(([route, label]) => (
            <button
              key={route}
              type="button"
              onClick={() => onNavigate(route)}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {label}
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
};
