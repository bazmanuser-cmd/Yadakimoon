import React, { useMemo, useState } from 'react';
import {
  Boxes,
  CheckCircle2,
  Clock,
  Handshake,
  LayoutDashboard,
  PlusCircle,
  Radar,
  Receipt,
  RefreshCw,
  Store,
  Tag,
  Target,
  TrendingUp,
  UserSearch,
  Users,
} from 'lucide-react';
import { MediaUploadField } from '../../components/MediaUploadField';
import { AccountWorkspace } from '../../components/AccountWorkspace';
import { PromotionalAdsPanel } from '../../components/PromotionalAdsPanel';
import { AIAssistantPanel } from '../../modules/ai-assistant/AIAssistantPanel';
import { formatRemainingTimeFa, getEffectiveListingStatus } from '../../modules/listings/expiry';
import { matchRequestToInventory, matchRequestToListings } from '../../modules/matching/matcher';
import { ChatWorkspace } from '../../modules/messaging/ChatWorkspace';
import { formatOfferStatusFa } from '../../utils/labels';
import type {
  Category,
  ChatMessage,
  Conversation,
  InventoryItem,
  Listing,
  Part,
  PromotionalAd,
  PurchaseRequest,
  SellerOffer,
  UserProfile,
} from '../../types/domain';

interface SmallSellerDashboardProps {
  isMobile: boolean;
  mediaConfigured?: boolean;
  authEmail?: string;
  emailVerified?: boolean;
  activeTab: string;
  onChangeTab: (tab: string) => void;
  profile: UserProfile;
  categories: Category[];
  parts: Part[];
  listings: Listing[];
  sellers: UserProfile[];
  openRequests: PurchaseRequest[];
  inventory: InventoryItem[];
  myOffers: SellerOffer[];
  ads: PromotionalAd[];
  conversations: Conversation[];
  messagesByConv: Record<string, ChatMessage[]>;
  onPublishListing: (input: Omit<Listing, 'id' | 'createdAt' | 'updatedAt' | 'expiresAt' | 'status'>) => Promise<string>;
  onRenewListing: (listingId: string) => Promise<void>;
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
  onSubmitOffer: (input: {
    requestId: string;
    buyerId: string;
    unitPriceToman: number;
    availableQty: number;
    deliveryDays: number;
    notes: string;
  }) => Promise<string>;
  onAddInventory: (item: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onLoadMessages: (convId: string) => Promise<void>;
  onSendMessage: (convId: string, text: string, partRefCode?: string) => Promise<void>;
  onStartConversation: (targetUid: string, targetName: string, subject: string) => Promise<string>;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
}

export const SmallSellerDashboard: React.FC<SmallSellerDashboardProps> = ({
  isMobile,
  mediaConfigured = true,
  authEmail,
  emailVerified,
  activeTab,
  onChangeTab,
  profile,
  categories,
  parts,
  listings,
  sellers,
  openRequests,
  inventory,
  myOffers,
  ads,
  conversations,
  messagesByConv,
  onPublishListing,
  onRenewListing,
  onCreateAd,
  onDeleteAd,
  onSubmitOffer,
  onAddInventory,
  onLoadMessages,
  onSendMessage,
  onStartConversation,
  onSaveProfile,
}) => {
  const myListings = useMemo(
    () => listings.filter((l) => l.sellerId === profile.uid),
    [listings, profile.uid],
  );
  const activeCount = myListings.filter((l) => getEffectiveListingStatus(l) === 'ACTIVE').length;
  const expiredCount = myListings.filter((l) => getEffectiveListingStatus(l) === 'EXPIRED').length;

  // New 24h listing form
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'cat_passenger');
  const [brand, setBrand] = useState('');
  const [oemCode, setOemCode] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [condition, setCondition] = useState<Listing['condition']>('NEW');
  const [stockQty, setStockQty] = useState(5);
  const [priceToman, setPriceToman] = useState('');
  const [city, setCity] = useState(profile.city || 'تهران');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [listingMsg, setListingMsg] = useState('');

  // Quick Offer Modal/Inline state
  const [offeringReq, setOfferingReq] = useState<PurchaseRequest | null>(null);
  const [offerPrice, setOfferPrice] = useState('');
  const [offerQty, setOfferQty] = useState(1);
  const [offerDays, setOfferDays] = useState(1);
  const [offerNotes, setOfferNotes] = useState('');
  const [offerFeedback, setOfferFeedback] = useState('');

  // Buyer search
  const [buyerQuery, setBuyerQuery] = useState('');

  // Inventory add
  const [invPartName, setInvPartName] = useState('');
  const [invSku, setInvSku] = useState('');
  const [invOem, setInvOem] = useState('');
  const [invQty, setInvQty] = useState(10);
  const [invPrice, setInvPrice] = useState('');

  // Profile edit
  const [shopName, setShopName] = useState(profile.businessName || profile.displayName);
  const [shopCity, setShopCity] = useState(profile.city || 'تهران');

  const requestMatches = useMemo(() => {
    const sellersMap = Object.fromEntries(sellers.map((s) => [s.uid, s]));
    return openRequests.map((req) => ({
      request: req,
      matches: matchRequestToListings(req, myListings, sellersMap),
      inventoryMatches: matchRequestToInventory(req, inventory),
    }));
  }, [openRequests, myListings, sellers, inventory]);

  const visibleRequestMatches = useMemo(() => {
    const normalizedQuery = buyerQuery.trim().toLocaleLowerCase('fa');
    if (activeTab === 'leads') {
      return requestMatches.filter(({ matches, inventoryMatches }) => matches.length > 0 || inventoryMatches.length > 0);
    }
    if (activeTab === 'find_buyers') {
      if (!normalizedQuery) return [];
      return requestMatches.filter(({ request }) =>
        [request.partName, request.oemCode || '', request.city, request.deviceModel || '']
          .join(' ')
          .toLocaleLowerCase('fa')
          .includes(normalizedQuery),
      );
    }
    return requestMatches;
  }, [activeTab, buyerQuery, requestMatches]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !priceToman) return;
    await onPublishListing({
      sellerId: profile.uid,
      sellerName: shopName,
      sellerRole: 'SMALL_SELLER',
      sellerVerified: profile.businessVerified,
      title: title.trim(),
      description: description.trim(),
      categoryId,
      brand: brand.trim() || 'عمومی',
      partNumber: partNumber.trim(),
      oemCode: oemCode.trim(),
      condition,
      stockQty: Math.max(1, stockQty),
      minOrderQty: 1,
      priceToman: Number(priceToman),
      negotiable: true,
      city: city.trim() || 'تهران',
      imageUrl: imageUrl.trim() || undefined,
    });
    setListingMsg('آگهی شما با اعتبار ۲۴ ساعته منتشر شد.');
    setTitle('');
    setOemCode('');
    setPriceToman('');
    setImageUrl('');
    onChangeTab('manage_listings');
  };

  const handleSendOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offeringReq || !offerPrice) return;
    await onSubmitOffer({
      requestId: offeringReq.id,
      buyerId: offeringReq.buyerId,
      unitPriceToman: Number(offerPrice),
      availableQty: Math.max(1, offerQty),
      deliveryDays: Math.max(0, offerDays),
      notes: offerNotes.trim(),
    });
    setOfferFeedback(`پیشنهاد قیمت برای «${offeringReq.partName}» ارسال شد.`);
    setOfferingReq(null);
    setOfferPrice('');
    setOfferNotes('');
  };

  return (
    <div className="space-y-6">
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5">
                <LayoutDashboard className="w-4 h-4" />
                <span>میز کار فروشنده تخصصی · {shopName}</span>
              </p>
              <h1 className="text-xl font-bold mt-1">انتشار سریع آگهی ۲۴ ساعته و شکار درخواست‌های واقعی</h1>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onChangeTab('new_listing')}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>ثبت آگهی ۲۴ ساعته</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('buyer_requests')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Radar className="w-4 h-4 text-amber-500" />
                <span>درخواست‌های خریداران</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['آگهی‌های فعال ۲۴ ساعته', activeCount, 'manage_listings'],
              ['آگهی‌های منقضی‌شده (آماده تمدید)', expiredCount, 'manage_listings'],
              ['تقاضاهای باز مشتریان', openRequests.length, 'buyer_requests'],
              ['پیشنهادهای ارسالی من', myOffers.length, 'my_offers'],
            ].map(([label, val, target]) => (
              <button
                key={String(label)}
                type="button"
                onClick={() => onChangeTab(String(target))}
                className="text-right rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 hover:border-amber-500 cursor-pointer"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
                <p className="text-2xl font-extrabold mt-1 tabular-nums">{Number(val).toLocaleString('fa-IR')}</p>
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h2 className="text-sm font-bold">درخواست‌های خرید هم‌تراز با موجودی شما</h2>
            <div className="space-y-2.5">
              {requestMatches.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">هنوز درخواست خریدی توسط خریداران ثبت نشده است.</p>
              ) : (
                requestMatches.slice(0, 4).map(({ request, matches }) => (
                  <div key={request.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold">{request.partName}</p>
                      <p className="text-slate-500">
                        OEM: <span className="font-tech">{request.oemCode || '—'}</span> · {request.city} · تعداد {request.quantity.toLocaleString('fa-IR')}
                        {matches[0] ? ` · امتیاز تطابق ${matches[0].score.toLocaleString('fa-IR')}٪` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOfferingReq(request);
                        onChangeTab('buyer_requests');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold cursor-pointer"
                    >
                      ارسال پیشنهاد قیمت
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'new_listing' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-bold flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-amber-500" />
              <span>ثبت آگهی ۲۴ ساعته فروش قطعه</span>
            </h1>
            <span className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              اعتبار خودکار ۲۴ ساعته از زمان انتشار
            </span>
          </div>
          {listingMsg && (
            <p className="text-xs text-emerald-600">{listingMsg}</p>
          )}
          <form onSubmit={(e) => void handlePublish(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">عنوان آگهی</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: لنت ترمز جلو سرامیکی اصلی کمری (کد 04465-33471)"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">دسته‌بندی</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.nameFa}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">برند</label>
              <input
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">کد OEM</label>
              <input
                type="text"
                value={oemCode}
                onChange={(e) => setOemCode(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">شماره فنی (Part Number)</label>
              <input
                type="text"
                value={partNumber}
                onChange={(e) => setPartNumber(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">قیمت واحد (تومان)</label>
              <input
                type="number"
                required
                min={0}
                value={priceToman}
                onChange={(e) => setPriceToman(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">موجودی و وضعیت</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={stockQty}
                  onChange={(e) => setStockQty(Number(e.target.value))}
                  className="w-24 h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                />
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as Listing['condition'])}
                  className="flex-1 h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <option value="NEW">نو / آکبند</option>
                  <option value="STOCK">استوک</option>
                  <option value="USED">دست‌دوم</option>
                  <option value="REFURBISHED">بازسازی‌شده</option>
                </select>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">شهر و توضیحات ارسال</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="توضیحات کیفیت، گارانتی و نحوه ارسال..."
                  className="sm:col-span-2 h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <MediaUploadField
                scope="listing"
                label="تصویر یا ویدئوی قطعه (ذخیره‌سازی در YadakimoonMedia)"
                valueUrl={imageUrl}
                onChangeUrl={(url) => setImageUrl(url)}
                allowVideo={true}
                mediaConfigured={mediaConfigured}
              />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer">
                انتشار آگهی (اعتبار ۲۴ ساعت)
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'manage_listings' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold flex items-center gap-2">
              <Tag className="w-5 h-5 text-amber-500" />
              <span>مدیریت آگهی‌های ۲۴ ساعته و تمدید فوری</span>
            </h1>
            <button type="button" onClick={() => onChangeTab('new_listing')} className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
              آگهی جدید
            </button>
          </div>
          {myListings.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">هنوز آگهی ۲۴ ساعته‌ای منتشر نکرده‌اید.</p>
          ) : (
            <div className="space-y-3">
              {myListings.map((l) => {
                const eff = getEffectiveListingStatus(l);
                return (
                  <div key={l.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold">{l.title}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {l.priceToman.toLocaleString('fa-IR')} تومان · موجودی {l.stockQty.toLocaleString('fa-IR')} ·{' '}
                        <span className={eff === 'EXPIRED' ? 'text-rose-600 font-semibold' : 'text-amber-600'}>
                          {formatRemainingTimeFa(l.expiresAt)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onRenewListing(l.id)}
                      className="px-3.5 py-2 rounded-xl border border-amber-500 text-amber-700 dark:text-amber-300 font-semibold text-xs flex items-center gap-1.5 hover:bg-amber-500 hover:text-slate-950 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>تمدید ۲۴ ساعته</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'promotions' && (
        <PromotionalAdsPanel
          sellerUid={profile.uid}
          sellerName={shopName}
          defaultCity={shopCity}
          ads={ads}
          mediaConfigured={mediaConfigured}
          onCreateAd={onCreateAd}
          onDeleteAd={onDeleteAd}
        />
      )}

      {(activeTab === 'buyer_requests' || activeTab === 'find_buyers' || activeTab === 'leads') && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h1 className="text-lg font-bold flex items-center gap-2">
              {activeTab === 'find_buyers' ? <UserSearch className="w-5 h-5 text-amber-500" /> : <Target className="w-5 h-5 text-amber-500" />}
              <span>
                {activeTab === 'find_buyers'
                  ? 'جست‌وجوی خریداران فعال بر اساس قطعه و شهر'
                  : activeTab === 'leads'
                    ? 'سرنخ‌های فروش تطبیق‌داده‌شده با موجودی شما'
                    : 'درخواست‌های خرید مشتریان'}
              </span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeTab === 'buyer_requests'
                ? 'تمام درخواست‌های خرید باز، بدون اعمال فیلتر جست‌وجو.'
                : activeTab === 'find_buyers'
                  ? 'جست‌وجوی مستقیم خریداران بر اساس نام قطعه، کد OEM، مدل دستگاه یا شهر.'
                  : 'فقط درخواست‌هایی که با آگهی‌های فعال یا موجودی فروشگاه شما تطبیق دارند.'}
            </p>
            {activeTab !== 'buyer_requests' && (
              <input
                type="search"
                value={buyerQuery}
                onChange={(e) => setBuyerQuery(e.target.value)}
                placeholder={activeTab === 'find_buyers' ? 'نام قطعه، کد OEM، مدل یا شهر...' : 'فیلتر در سرنخ‌های تطبیق‌یافته...'}
                className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            )}
          </div>

          {offerFeedback && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-800 dark:text-emerald-200">
              {offerFeedback}
            </div>
          )}

          {offeringReq && (
            <form onSubmit={(e) => void handleSendOffer(e)} className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-amber-500 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">ارسال پیشنهاد قیمت برای: {offeringReq.partName}</h2>
                <button type="button" onClick={() => setOfferingReq(null)} className="text-xs text-slate-500 cursor-pointer">
                  انصراف
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="number"
                  required
                  placeholder="قیمت واحد (تومان)"
                  value={offerPrice}
                  onChange={(e) => setOfferPrice(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
                />
                <input
                  type="number"
                  min={1}
                  value={offerQty}
                  onChange={(e) => setOfferQty(Number(e.target.value))}
                  placeholder="تعداد آماده"
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  value={offerDays}
                  onChange={(e) => setOfferDays(Number(e.target.value))}
                  placeholder="تحویل (روز)"
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
                />
              </div>
              <input
                type="text"
                value={offerNotes}
                onChange={(e) => setOfferNotes(e.target.value)}
                placeholder="توضیح اصالت، برند و شرایط ارسال..."
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
                ثبت پیشنهاد قیمت
              </button>
            </form>
          )}

          <div className="space-y-3">
            {visibleRequestMatches.length === 0 ? (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-6 text-center text-xs text-slate-500">
                {activeTab === 'find_buyers'
                  ? 'عبارت جست‌وجو را وارد کنید تا خریداران مرتبط نمایش داده شوند.'
                  : activeTab === 'leads'
                    ? 'در حال حاضر تقاضای فعالی با موجودی یا آگهی‌های شما تطبیق ندارد.'
                    : 'درخواست خرید باز ثبت‌شده‌ای موجود نیست.'}
              </div>
            ) : (
              visibleRequestMatches.map(({ request, matches, inventoryMatches }) => (
                <div key={request.id} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold">{request.partName}</p>
                    <p className="text-xs text-slate-500">
                      خریدار: {request.buyerName} · {request.city} · تعداد {request.quantity.toLocaleString('fa-IR')} · کد{' '}
                      <span className="font-tech">{request.oemCode || '—'}</span>
                    </p>
                    {(matches[0] || inventoryMatches[0]) && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                        تطابق {(matches[0]?.score ?? inventoryMatches[0]?.score ?? 0).toLocaleString('fa-IR')}٪ (
                        {(matches[0]?.reasons ?? inventoryMatches[0]?.reasons ?? []).join('، ')})
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setOfferingReq(request)}
                    className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    ارسال پیشنهاد
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'inventory' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Boxes className="w-5 h-5 text-amber-500" />
            <span>موجودی قطعات فروشگاه من ({inventory.length.toLocaleString('fa-IR')})</span>
          </h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!invPartName.trim() || !invSku.trim()) return;
              void onAddInventory({
                sellerId: profile.uid,
                partName: invPartName.trim(),
                sku: invSku.trim(),
                oemCode: invOem.trim(),
                stockQty: Math.max(0, invQty),
                retailPrice: Number(invPrice || 0),
              }).then(() => {
                setInvPartName('');
                setInvSku('');
                setInvOem('');
                setInvPrice('');
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60"
          >
            <input type="text" required placeholder="نام قطعه" value={invPartName} onChange={(e) => setInvPartName(e.target.value)} className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs" />
            <input type="text" required placeholder="SKU" value={invSku} onChange={(e) => setInvSku(e.target.value)} className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-tech" />
            <input type="text" placeholder="کد OEM" value={invOem} onChange={(e) => setInvOem(e.target.value)} className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-tech" />
            <input type="number" min={0} placeholder="تعداد" value={invQty} onChange={(e) => setInvQty(Number(e.target.value))} className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular-nums" />
            <button type="submit" className="h-10 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">افزودن به موجودی</button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {inventory.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold">{item.partName}</p>
                  <p className="font-tech text-slate-500">SKU: {item.sku} · OEM: {item.oemCode || '—'}</p>
                </div>
                <span className="font-bold tabular-nums">{item.stockQty.toLocaleString('fa-IR')} عدد</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'my_offers' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Receipt className="w-5 h-5 text-amber-500" />
            <span>پیشنهاد قیمت‌های ارسال‌شده ({myOffers.length.toLocaleString('fa-IR')})</span>
          </h1>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {myOffers.length === 0 ? (
              <p className="text-slate-500 py-4">هنوز پیشنهادی ثبت نکرده‌اید.</p>
            ) : (
              myOffers.map((o) => (
                <div key={o.id} className="py-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold">درخواست {o.requestId}</p>
                    <p className="text-slate-500 tabular-nums">
                      قیمت پیشنهادی: {o.unitPriceToman.toLocaleString('fa-IR')} تومان · موجودی {o.availableQty}
                    </p>
                  </div>
                  <span className="font-bold text-amber-600">{formatOfferStatusFa(o.status)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'chat' && (
        <ChatWorkspace
          isMobile={isMobile}
          currentUid={profile.uid}
          currentName={shopName}
          conversations={conversations}
          messagesByConv={messagesByConv}
          sellers={sellers}
          onLoadMessages={onLoadMessages}
          onSendMessage={onSendMessage}
          onStartConversation={onStartConversation}
        />
      )}

      {activeTab === 'customers' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-500" />
            <span>مشتریان و خریداران مرتبط</span>
          </h1>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {openRequests.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-bold">{r.buyerName}</p>
                  <p className="text-slate-500">{r.city} · نیاز به {r.partName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void onStartConversation(r.buyerId, r.buyerName, `پیگیری قطعه ${r.partName}`).then(() => onChangeTab('chat'));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold cursor-pointer"
                >
                  شروع گفت‌وگو
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'analytics' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-amber-500" />
            <span>آمار بازدید آگهی‌ها و نرخ تبدیل پیشنهادها</span>
          </h1>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">مجموع بازدید آگهی‌ها</p>
              <p className="text-xl font-extrabold mt-1 tabular-nums">
                {myListings.reduce((acc, l) => acc + (l.viewCount ?? 0), 0).toLocaleString('fa-IR')}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">میانگین امتیاز مشتریان</p>
              <p className="text-xl font-extrabold mt-1 tabular-nums">{(profile.ratingAvg ?? 0).toLocaleString('fa-IR')} / ۵</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">آگهی‌های نیازمند تمدید ۲۴ ساعته</p>
              <p className="text-xl font-extrabold mt-1 tabular-nums">{expiredCount.toLocaleString('fa-IR')}</p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'partners' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Handshake className="w-5 h-5 text-amber-500" />
            <span>فروشندگان بزرگ و واردکنندگان همکار برای تأمین واسطه‌ای</span>
          </h1>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sellers
              .filter((s) => s.role === 'LARGE_SELLER')
              .map((s) => (
                <div key={s.uid} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold">{s.businessName || s.displayName}</p>
                    <p className="text-slate-500">{s.city} · {(s.brands ?? []).join('، ')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void onStartConversation(s.uid, s.businessName || s.displayName, 'استعلام همکاری و خرید عمده').then(() =>
                        onChangeTab('chat'),
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer"
                  >
                    استعلام همکار
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {activeTab === 'ai' && <AIAssistantPanel role="SMALL_SELLER" parts={parts} listings={listings} />}

      {(activeTab === 'profile' || activeTab === 'settings') && (
        <AccountWorkspace
          mode={activeTab}
          profile={profile}
          authEmail={authEmail}
          emailVerified={emailVerified}
          stats={{
            requests: openRequests.length,
            favorites: inventory.length,
            notifications: conversations.length,
          }}
          onSaveProfile={onSaveProfile}
        />
      )}
    </div>
  );
};
