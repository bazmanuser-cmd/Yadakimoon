import React, { useMemo, useState } from 'react';
import { Bookmark, CheckCircle2, Copy, ExternalLink, Filter, Globe, Search, Share2, ShieldAlert, SlidersHorizontal } from 'lucide-react';
import { PartImage } from '../../components/PartImage';
import { getAuthHeaders } from '../../lib/localAuth';
import { MobileBottomSheet } from '../../layouts/mobile/AndroidAppShell';
import { formatRemainingTimeFa } from '../../modules/listings/expiry';
import { filterAndRankListings, scorePartMatch } from '../../modules/parts/searchEngine';
import { sanitizeExternalUrl } from '../../modules/validation/payloadGuards';
import type { Category, WebSearchResult, Listing, Part, PartCondition } from '../../types/domain';

interface SearchPageProps {
  isMobile: boolean;
  initialQuery: string;
  initialMode: 'INTERNAL' | 'WEB';
  initialCategoryId?: string;
  categories: Category[];
  parts: Part[];
  listings: Listing[];
  onOpenPart: (part: Part) => void;
  onOpenListing: (listing: Listing) => void;
}

export const SearchPage: React.FC<SearchPageProps> = ({
  isMobile,
  initialQuery,
  initialMode,
  initialCategoryId = '',
  categories,
  parts,
  listings,
  onOpenPart,
  onOpenListing,
}) => {
  const [tab, setTab] = useState<'INTERNAL' | 'WEB'>(initialMode);
  const [query, setQuery] = useState(initialQuery);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [brand, setBrand] = useState('');
  const [city, setCity] = useState('');
  const [condition, setCondition] = useState<PartCondition | ''>('');
  const [sellerRole, setSellerRole] = useState<'SMALL_SELLER' | 'LARGE_SELLER' | ''>('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'RELEVANCE' | 'NEWEST' | 'PRICE_ASC' | 'PRICE_DESC' | 'MOST_VIEWED'>('RELEVANCE');
  const [mobileFilterSheet, setMobileFilterSheet] = useState(false);

  // جست‌وجوی وب state
  const [webLoading, setWebLoading] = useState(false);
  const [webResults, setWebResults] = useState<WebSearchResult[]>([]);
  const [webFallbackUrl, setWebFallbackUrl] = useState('');
  const [webDisclaimer, setWebDisclaimer] = useState('');
  const [webError, setWebError] = useState('');
  const [webKind, setWebKind] = useState<'all' | 'images' | 'videos' | 'news' | 'articles' | 'documents' | 'sites'>('all');
  const [webDate, setWebDate] = useState<'any' | 'day' | 'week' | 'month' | 'year'>('any');
  const [webSort, setWebSort] = useState<'relevance' | 'source'>('relevance');
  const [webPage, setWebPage] = useState(0);
  const [webHasMore, setWebHasMore] = useState(false);
  const [webLoadingMore, setWebLoadingMore] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState('');
  const [savedWebUrls, setSavedWebUrls] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('ydk_web_saved') || '[]'));
    } catch {
      return new Set();
    }
  });

  const availableBrands = useMemo(
    () => Array.from(new Set([...parts.map((p) => p.brand), ...listings.map((l) => l.brand)])).filter(Boolean),
    [parts, listings],
  );
  const availableCities = useMemo(
    () => Array.from(new Set(listings.map((l) => l.city))).filter(Boolean),
    [listings],
  );

  const matchedParts = useMemo(() => {
    const scored = parts
      .filter((p) => !categoryId || p.categoryId === categoryId)
      .filter((p) => !brand || p.brand === brand)
      .map((p) => scorePartMatch(p, query))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .sort((a, b) => b.score - a.score);
    return scored;
  }, [parts, query, categoryId, brand]);

  const matchedListings = useMemo(
    () =>
      filterAndRankListings(listings, {
        query,
        categoryId,
        brand,
        city,
        condition,
        sellerRole,
        inStockOnly,
        verifiedOnly,
        sortBy,
      }),
    [listings, query, categoryId, brand, city, condition, sellerRole, inStockOnly, verifiedOnly, sortBy],
  );

  const runWebSearch = async (qOverride?: string, pageOverride = 0) => {
    const targetQ = (qOverride ?? query).trim();
    if (!targetQ) return;
    const loadingMore = pageOverride > 0;
    if (loadingMore) setWebLoadingMore(true);
    else setWebLoading(true);
    setWebError('');
    try {
      const headers = await getAuthHeaders();
      const params = new URLSearchParams({
        q: targetQ,
        kind: webKind,
        date: webDate,
        page: String(pageOverride),
      });
      const res = await fetch(`/api/search/web?${params.toString()}`, { headers });
      const data = await res.json();
      if (!res.ok) {
        setWebError(data.error || 'خطا در جست‌وجوی وب.');
        if (!loadingMore) setWebResults([]);
      } else {
        setWebResults((current) => (loadingMore ? [...current, ...(data.results || [])] : data.results || []));
        setWebFallbackUrl(data.directSearchUrl || `/search?q=${encodeURIComponent(targetQ)}`);
        setWebDisclaimer(data.disclaimer || '');
        setWebHasMore(Boolean(data.hasMore));
        setWebPage(pageOverride);
      }
    } catch {
      setWebError('خطای شبکه هنگام اتصال به لایه جست‌وجوی وب.');
      setWebFallbackUrl(`/search?q=${encodeURIComponent(targetQ)}`);
    } finally {
      if (loadingMore) setWebLoadingMore(false);
      else setWebLoading(false);
    }
  };

  const sortedWebResults = useMemo(() => {
    if (webSort === 'source') {
      return [...webResults].sort((a, b) => a.sourceHost.localeCompare(b.sourceHost, 'fa'));
    }
    return webResults;
  }, [webResults, webSort]);

  const copyResultUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      window.setTimeout(() => setCopiedUrl(''), 1600);
    } catch {
      setWebError('کپی لینک در مرورگر فعلی پشتیبانی نمی‌شود.');
    }
  };

  const shareResult = async (url: string, title: string) => {
    try {
      if (navigator.share) {
        await navigator.share({ title, text: title, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopiedUrl(url);
        window.setTimeout(() => setCopiedUrl(''), 1600);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setWebError('اشتراک‌گذاری نتیجه در مرورگر فعلی پشتیبانی نمی‌شود.');
    }
  };

  const toggleSavedResult = (url: string) => {
    setSavedWebUrls((current) => {
      const next = new Set(current);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      try {
        localStorage.setItem('ydk_web_saved', JSON.stringify([...next]));
      } catch {
        setWebError('ذخیره علاقه‌مندی در مرورگر ممکن نیست.');
      }
      return next;
    });
  };

  const FilterControls = (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">دسته‌بندی</label>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="">همه دسته‌ها</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.nameFa}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">برند قطعه</label>
        <select
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="">همه برندها</option>
          {availableBrands.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">شهر عرضه</label>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="">همه شهرها</option>
          {availableCities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">مرتب‌سازی</label>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="RELEVANCE">مرتبط‌ترین</option>
          <option value="NEWEST">جدیدترین</option>
          <option value="PRICE_ASC">ارزان‌ترین</option>
          <option value="PRICE_DESC">گران‌ترین</option>
          <option value="MOST_VIEWED">بیشترین بازدید</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">وضعیت قطعه</label>
        <select
          value={condition}
          onChange={(e) => setCondition(e.target.value as PartCondition | '')}
          className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="">همه وضعیت‌ها</option>
          <option value="NEW">نو / آکبند</option>
          <option value="STOCK">استوک</option>
          <option value="USED">دست‌دوم</option>
          <option value="REFURBISHED">بازسازی‌شده</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">نوع فروشنده</label>
        <select
          value={sellerRole}
          onChange={(e) => setSellerRole(e.target.value as 'SMALL_SELLER' | 'LARGE_SELLER' | '')}
          className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="">همه فروشندگان</option>
          <option value="SMALL_SELLER">فروشنده تخصصی / مغازه‌دار</option>
          <option value="LARGE_SELLER">واردکننده / عمده‌فروش</option>
        </select>
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 pt-5 cursor-pointer">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => setInStockOnly(e.target.checked)}
          className="rounded border-slate-300 text-amber-500"
        />
        <span>فقط موجود در انبار</span>
      </label>

      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 pt-5 cursor-pointer">
        <input
          type="checkbox"
          checked={verifiedOnly}
          onChange={(e) => setVerifiedOnly(e.target.checked)}
          className="rounded border-slate-300 text-amber-500"
        />
        <span>فقط فروشندگان احرازشده</span>
      </label>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Search Header + Mode Switcher */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">موتور جست‌وجوی پیشرفته قطعات</h1>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('INTERNAL')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'INTERNAL'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              جست‌وجوی داخلی یدکیمون
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('WEB');
                if (query.trim()) void runWebSearch(query);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                tab === 'WEB'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>جست‌وجوی وب</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (tab === 'WEB') void runWebSearch(query, 0);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="نام قطعه، شماره فنی، کد OEM، SKU یا مدل دستگاه..."
              className="w-full h-11 pr-10 pl-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-amber-500"
            />
          </div>
          {tab === 'WEB' && (
            <button
              type="submit"
              className="h-11 px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm shrink-0 cursor-pointer"
            >
              جست‌وجو در وب
            </button>
          )}
          {isMobile && tab === 'INTERNAL' && (
            <button
              type="button"
              onClick={() => setMobileFilterSheet(true)}
              aria-label="فیلترهای تخصصی"
              className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 text-xs font-semibold shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>فیلتر</span>
            </button>
          )}
        </form>

        {tab === 'WEB' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <span>نوع محتوای مورد جست‌وجو</span>
              <select
                value={webKind}
                onChange={(e) => setWebKind(e.target.value as typeof webKind)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="all">همه نتایج وب</option>
                <option value="images">تصاویر و صفحات تصویری</option>
                <option value="videos">ویدئوها</option>
                <option value="news">اخبار</option>
                <option value="articles">مقالات و مطالب</option>
                <option value="documents">فایل‌ها و اسناد</option>
                <option value="sites">وب‌سایت‌ها و دامنه‌ها</option>
              </select>
            </label>
            <label className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <span>بازه انتشار</span>
              <select
                value={webDate}
                onChange={(e) => setWebDate(e.target.value as typeof webDate)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="any">هر زمان</option>
                <option value="day">۲۴ ساعت گذشته</option>
                <option value="week">۷ روز گذشته</option>
                <option value="month">۳۰ روز گذشته</option>
                <option value="year">یک سال گذشته</option>
              </select>
            </label>
            <label className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <span>مرتب‌سازی نتایج</span>
              <select
                value={webSort}
                onChange={(e) => setWebSort(e.target.value as typeof webSort)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="relevance">مرتبط‌ترین</option>
                <option value="source">نام منبع</option>
              </select>
            </label>
          </div>
        )}

        {!isMobile && tab === 'INTERNAL' && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">{FilterControls}</div>
        )}
      </div>

      {/* Results View */}
      {tab === 'INTERNAL' ? (
        <div className="space-y-8">
          {/* Master Parts Matches */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Filter className="w-4 h-4 text-amber-500" />
              <span>بانک شناسه‌های فنی قطعات ({matchedParts.length.toLocaleString('fa-IR')} نتیجه)</span>
            </h2>
            {matchedParts.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
                قطعه دقیقی با این مشخصات در بانک داخلی یافت نشد. می‌توانید از تب جست‌وجوی وب یا دستیار هوشمند کمک بگیرید.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {matchedParts.map(({ part, confidence, matchedField }) => (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => onOpenPart(part)}
                    className="text-right rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 hover:border-amber-500/60 transition-colors flex gap-3.5 items-start cursor-pointer"
                  >
                    <PartImage src={part.imageUrl} alt={part.nameFa} className="w-20 h-20 rounded-xl object-cover shrink-0" />
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        {confidence === 'EXACT_CODE' ? 'تطابق دقیق شناسه' : 'تطابق مشخصات'} · {matchedField}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">{part.nameFa}</h3>
                      <p className="text-xs font-tech text-slate-500 dark:text-slate-400 truncate">OEM: {part.oemNumber}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{part.brand}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Active 24h Listings Matches */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              آگهی‌های فعال ۲۴ ساعته فروشندگان ({matchedListings.length.toLocaleString('fa-IR')} مورد)
            </h2>
            {matchedListings.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
                آگهی فعالی با فیلترهای انتخابی شما موجود نیست.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {matchedListings.map(({ listing, matchedField }) => (
                  <button
                    key={listing.id}
                    type="button"
                    onClick={() => onOpenListing(listing)}
                    className="text-right rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden hover:border-amber-500/60 transition-colors flex flex-col cursor-pointer"
                  >
                    <PartImage src={listing.imageUrl} alt={listing.title} className="w-full h-44 object-cover" />
                    <div className="p-4 space-y-2 w-full">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {matchedField} · {listing.city} · موجودی {listing.stockQty.toLocaleString('fa-IR')}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">{listing.title}</h3>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                          {listing.priceToman.toLocaleString('fa-IR')} تومان
                        </span>
                        <span className="text-amber-600 dark:text-amber-400">
                          {formatRemainingTimeFa(listing.expiresAt)}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">نتایج جست‌وجوی عمومی وب</p>
              <p className="mt-0.5">
                {webDisclaimer ||
                  'اطلاعات این بخش از اینترنت عمومی (جست‌وجوی وب) بازیابی می‌شوند و توسط یدکیمون تأیید فنی نشده‌اند.'}
              </p>
            </div>
          </div>

          {webLoading && <p className="text-sm text-slate-500">در حال جست‌وجو در جست‌وجوی وب...</p>}
          {webError && <p className="text-sm text-rose-600 dark:text-rose-400">{webError}</p>}

          {!webLoading && sortedWebResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {sortedWebResults.map((item, idx) => {
                const safeHref = sanitizeExternalUrl(item.url);
                if (!safeHref) return null;
                return (
                  <div
                    key={`${safeHref}-${idx}`}
                    className="min-h-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/40 overflow-hidden flex flex-col"
                  >
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`باز کردن ${item.title}`}
                      className="block"
                    >
                      <PartImage
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full aspect-square object-cover"
                      />
                    </a>
                    <div className="p-4 flex flex-col flex-1 gap-3">
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-tech text-emerald-700 dark:text-emerald-400 truncate">
                          {item.sourceHost}
                        </p>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">{item.title}</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-4">
                          {item.snippet}
                        </p>
                      </div>
                      <div className="mt-auto pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center gap-2">
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 min-h-10 px-3 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>باز کردن</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => void copyResultUrl(safeHref)}
                          aria-label="کپی لینک نتیجه"
                          className="min-w-10 min-h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                        >
                          {copiedUrl === safeHref ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void shareResult(safeHref, item.title)}
                          aria-label="اشتراک‌گذاری نتیجه"
                          className="min-w-10 min-h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSavedResult(safeHref)}
                          aria-label="ذخیره نتیجه"
                          className={`min-w-10 min-h-10 px-3 rounded-xl border flex items-center justify-center ${
                            savedWebUrls.has(safeHref)
                              ? 'border-amber-500 bg-amber-500/10 text-amber-600'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 ${savedWebUrls.has(safeHref) ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!webLoading && webResults.length > 0 && webHasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => void runWebSearch(query, webPage + 1)}
                disabled={webLoadingMore}
                className="min-h-11 px-5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold disabled:opacity-50"
              >
                {webLoadingMore ? 'در حال بارگذاری...' : 'نمایش نتایج بیشتر'}
              </button>
            </div>
          )}

          {!webLoading && query.trim() && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">جست‌وجوهای مرتبط</p>
              <div className="flex flex-wrap gap-2">
                {[
                  `${query.trim()} مقاله`,
                  `${query.trim()} ویدئو`,
                  `${query.trim()} pdf`,
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setQuery(suggestion);
                      void runWebSearch(suggestion, 0);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!webLoading && webResults.length === 0 && (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {query.trim()
                  ? 'نتیجه مستقیم در محیط فعلی دریافت نشد یا عبارت جست‌وجو نتیجه عمومی نداشت.'
                  : 'عبارت قطعه یا کد OEM را وارد کرده و دکمه «جست‌وجو در وب» را بزنید.'}
              </p>
              {webFallbackUrl && (
                <a
                  href={webFallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold"
                >
                  <span>باز کردن مستقیم جست‌وجو در جست‌وجوی وب</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          )}
        </section>
      )}

      {/* Mobile Bottom Sheet for Filters */}
      <MobileBottomSheet
        open={mobileFilterSheet}
        onClose={() => setMobileFilterSheet(false)}
        title="فیلترهای تخصصی قطعات"
      >
        <div className="space-y-4">
          {FilterControls}
          <button
            type="button"
            onClick={() => setMobileFilterSheet(false)}
            className="w-full h-12 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm"
          >
            اعمال فیلترها
          </button>
        </div>
      </MobileBottomSheet>
    </div>
  );
};
