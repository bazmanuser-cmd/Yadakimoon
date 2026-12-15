import React, { useMemo, useState } from 'react';
import {
  Bell,
  Bot,
  CheckCircle2,
  ClipboardList,
  Heart,
  History,
  PlusCircle,
  Scale,
  Search,
  Sparkles,
  Store,
  Tag,
  User,
} from 'lucide-react';
import { MediaUploadField } from '../../components/MediaUploadField';
import { PartImage } from '../../components/PartImage';
import { getFirebaseAuthHeaders } from '../../lib/firebase';
import { AIAssistantPanel } from '../../modules/ai-assistant/AIAssistantPanel';
import { formatRemainingTimeFa, isListingExpired } from '../../modules/listings/expiry';
import { ChatWorkspace } from '../../modules/messaging/ChatWorkspace';
import { formatRequestStatusFa } from '../../utils/labels';
import { SearchPage } from '../public/SearchPage';
import { SellersDirectoryView } from '../public/PublicPages';
import type {
  Category,
  ChatMessage,
  Conversation,
  FavoriteItem,
  Listing,
  NotificationItem,
  Part,
  PurchaseRequest,
  ReviewItem,
  SellerOffer,
  UserProfile,
} from '../../types/domain';

interface PrivateCustomerDashboardProps {
  isMobile: boolean;
  supabaseConfigured?: boolean;
  activeTab: string;
  onChangeTab: (tab: string) => void;
  profile: UserProfile;
  categories: Category[];
  parts: Part[];
  listings: Listing[];
  sellers: UserProfile[];
  reviews: ReviewItem[];
  requests: PurchaseRequest[];
  offers: SellerOffer[];
  favorites: FavoriteItem[];
  notifications: NotificationItem[];
  conversations: Conversation[];
  messagesByConv: Record<string, ChatMessage[]>;
  onOpenPart: (part: Part) => void;
  onOpenListing: (listing: Listing) => void;
  onCreateRequest: (req: Omit<PurchaseRequest, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'offersCount'>) => Promise<string>;
  onUpdateOfferStatus: (offerId: string, status: SellerOffer['status']) => Promise<void>;
  onRemoveFavorite: (favId: string) => Promise<void>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onLoadMessages: (convId: string) => Promise<void>;
  onSendMessage: (convId: string, text: string, partRefCode?: string) => Promise<void>;
  onStartConversation: (targetUid: string, targetName: string, subject: string) => Promise<string>;
  onSubmitReview: (sellerId: string, rating: number, comment: string) => Promise<void>;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
}

export const PrivateCustomerDashboard: React.FC<PrivateCustomerDashboardProps> = ({
  isMobile,
  supabaseConfigured = true,
  activeTab,
  onChangeTab,
  profile,
  categories,
  parts,
  listings,
  sellers,
  reviews,
  requests,
  offers,
  favorites,
  notifications,
  conversations,
  messagesByConv,
  onOpenPart,
  onOpenListing,
  onCreateRequest,
  onUpdateOfferStatus,
  onRemoveFavorite,
  onMarkNotificationRead,
  onLoadMessages,
  onSendMessage,
  onStartConversation,
  onSubmitReview,
  onSaveProfile,
}) => {
  const activeListings = useMemo(() => listings.filter((l) => l.status === 'ACTIVE' && !isListingExpired(l)), [listings]);
  const myRequests = useMemo(() => requests.filter((r) => r.buyerId === profile.uid || !r.isCorporateRfq), [requests, profile.uid]);

  // New request form state
  const [freeTextHelper, setFreeTextHelper] = useState('');
  const [aiStructuring, setAiStructuring] = useState(false);
  const [partName, setPartName] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'cat_passenger');
  const [oemCode, setOemCode] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [budgetMax, setBudgetMax] = useState('');
  const [city, setCity] = useState(profile.city || 'تهران');
  const [urgency, setUrgency] = useState<PurchaseRequest['urgency']>('NORMAL');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [reqFeedback, setReqFeedback] = useState('');

  // Compare selection
  const [compareIds, setCompareIds] = useState<string[]>(() => activeListings.slice(0, 2).map((l) => l.id));
  const [selectedSeller, setSelectedSeller] = useState<UserProfile | null>(null);

  // Profile / Settings edit state
  const [editName, setEditName] = useState(profile.displayName);
  const [editCity, setEditCity] = useState(profile.city || 'تهران');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  const handleAiStructure = async () => {
    if (!freeTextHelper.trim()) return;
    setAiStructuring(true);
    setReqFeedback('');
    try {
      const authHeaders = await getFirebaseAuthHeaders();
      const res = await fetch('/api/ai/structure-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ freeText: freeTextHelper }),
      });
      const data = await res.json();
      if (res.ok && data.structured) {
        const s = data.structured;
        if (s.partName) setPartName(s.partName);
        if (s.oemCode) setOemCode(s.oemCode);
        if (s.deviceModel) setDeviceModel(s.deviceModel);
        if (s.quantity) setQuantity(Number(s.quantity) || 1);
        if (s.city) setCity(s.city);
        if (s.urgency) setUrgency(s.urgency);
        if (s.description) setDescription(s.description);
        setReqFeedback('مشخصات درخواست توسط دستیار هوشمند استخراج و در فرم قرار گرفت.');
      } else {
        setReqFeedback(data.error || 'تبدیل هوشمند انجام نشد؛ فرم را دستی تکمیل کنید.');
      }
    } catch {
      setReqFeedback('خطا در اتصال به سرویس هوش مصنوعی.');
    } finally {
      setAiStructuring(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partName.trim()) return;
    await onCreateRequest({
      buyerId: profile.uid,
      buyerName: profile.displayName,
      buyerRole: 'PRIVATE_CUSTOMER',
      partName: partName.trim(),
      categoryId,
      oemCode: oemCode.trim(),
      deviceModel: deviceModel.trim(),
      quantity: Math.max(1, quantity),
      budgetMaxToman: budgetMax ? Number(budgetMax) : undefined,
      city: city.trim() || 'تهران',
      urgency,
      description: description.trim(),
      imageUrl: imageUrl.trim() || undefined,
      isCorporateRfq: false,
    });
    setReqFeedback('درخواست قطعه شما با موفقیت ثبت و برای فروشندگان مرتبط ارسال شد.');
    setPartName('');
    setOemCode('');
    setDeviceModel('');
    setDescription('');
    setImageUrl('');
    onChangeTab('my_requests');
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : [...prev.slice(1), id],
    );
  };

  return (
    <div className="space-y-6">
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold">پنل خریدار شخصی یدکیمون</p>
              <h1 className="text-xl font-bold mt-1">سلام {profile.displayName} — جست‌وجوی سریع و خرید مطمئن قطعه</h1>
              <p className="text-xs text-slate-500 mt-1">کد OEM یا توضیح قطعه را بدهید تا پیشنهادهای واقعی فروشندگان را مقایسه کنید.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onChangeTab('new_request')}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>ثبت درخواست قطعه</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('ai')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Bot className="w-4 h-4 text-amber-500" />
                <span>تشخیص قطعه با AI</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['درخواست‌های فعال من', myRequests.length, 'my_requests'],
              ['پیشنهادهای دریافتی', offers.length, 'my_requests'],
              ['آگهی‌های فعال ۲۴ ساعته', activeListings.length, 'listings'],
              ['علاقه‌مندی‌های ذخیره‌شده', favorites.length, 'favorites'],
            ].map(([label, val, targetTab]) => (
              <button
                key={String(label)}
                type="button"
                onClick={() => onChangeTab(String(targetTab))}
                className="text-right rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 hover:border-amber-500/60 cursor-pointer"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {Number(val).toLocaleString('fa-IR')}
                </p>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">پیشنهادهای ۲۴ ساعته منتخب برای شما</h2>
                <button type="button" onClick={() => onChangeTab('listings')} className="text-xs text-amber-600 font-semibold cursor-pointer">
                  مشاهده همه
                </button>
              </div>
              <div className="space-y-2.5">
                {activeListings.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">هنوز آگهی فعالی توسط فروشندگان ثبت نشده است.</p>
                ) : (
                  activeListings.slice(0, 3).map((l) => (
                    <div key={l.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <PartImage src={l.imageUrl} alt={l.title} className="w-12 h-12 rounded-lg object-cover shrink-0" />
                        <div className="min-w-0">
                          <button type="button" onClick={() => onOpenListing(l)} className="text-xs font-bold hover:text-amber-600 text-right truncate block cursor-pointer">
                            {l.title}
                          </button>
                          <p className="text-[11px] text-slate-500">
                            {l.sellerName} · {l.priceToman.toLocaleString('fa-IR')} تومان
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCompare(l.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer ${
                          compareIds.includes(l.id) ? 'bg-amber-500 text-slate-950' : 'border border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {compareIds.includes(l.id) ? 'در مقایسه' : 'مقایسه'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">آخرین درخواست‌های خرید من</h2>
                <button type="button" onClick={() => onChangeTab('my_requests')} className="text-xs text-amber-600 font-semibold cursor-pointer">
                  مدیریت درخواست‌ها
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {myRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">هنوز درخواستی ثبت نکرده‌اید.</p>
                ) : (
                  myRequests.slice(0, 4).map((r) => (
                    <div key={r.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold truncate">{r.partName}</p>
                        <p className="text-[11px] text-slate-500">
                          کد: <span className="font-tech">{r.oemCode || 'ثبت‌نشده'}</span> · {r.city}
                        </p>
                      </div>
                      <span className="font-semibold text-amber-600 dark:text-amber-400 shrink-0 tabular-nums">
                        {(r.offersCount ?? 0).toLocaleString('fa-IR')} پیشنهاد
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {activeTab === 'search' && (
        <SearchPage
          isMobile={isMobile}
          initialQuery=""
          initialMode="INTERNAL"
          categories={categories}
          parts={parts}
          listings={listings}
          onOpenPart={onOpenPart}
          onOpenListing={onOpenListing}
        />
      )}

      {activeTab === 'new_request' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6 max-w-3xl">
          <div>
            <h1 className="text-lg font-bold flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-amber-500" />
              <span>ثبت درخواست خرید قطعه (ارسال به فروشندگان مرتبط)</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              اگر قطعه را در آگهی‌ها نیافتید، مشخصات آن را ثبت کنید تا فروشندگان دارای موجودی پیشنهاد قیمت بفرستند.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-2.5">
            <label className="text-xs font-bold flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
              <Sparkles className="w-4 h-4" />
              <span>تکمیل خودکار فرم با توضیح آزاد (هوش مصنوعی)</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={freeTextHelper}
                onChange={(e) => setFreeTextHelper(e.target.value)}
                placeholder="مثال: یک جفت لنت جلو کمری ۲۰۱۵ کد 04465-33471 در تهران فوری نیاز دارم"
                className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <button
                type="button"
                disabled={aiStructuring || !freeTextHelper.trim()}
                onClick={() => void handleAiStructure()}
                className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs shrink-0 cursor-pointer disabled:opacity-50"
              >
                {aiStructuring ? 'در حال تحلیل...' : 'استخراج مشخصات با AI'}
              </button>
            </div>
          </div>

          {reqFeedback && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-800 dark:text-emerald-200">
              {reqFeedback}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmitRequest(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">نام قطعه موردنیاز</label>
              <input
                type="text"
                required
                value={partName}
                onChange={(e) => setPartName(e.target.value)}
                placeholder="مثال: لنت ترمز جلو سرامیکی"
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
              <label className="block text-xs font-medium mb-1">شماره فنی / OEM (در صورت اطلاع)</label>
              <input
                type="text"
                value={oemCode}
                onChange={(e) => setOemCode(e.target.value)}
                placeholder="04465-33471"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">مدل خودرو یا دستگاه</label>
              <input
                type="text"
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                placeholder="Toyota Camry 2015"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">تعداد و شهر</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-24 h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                />
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="flex-1 h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">حداکثر بودجه پیشنهادی (تومان)</label>
              <input
                type="number"
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                placeholder="اختیاری"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">سطح فوریت</label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as PurchaseRequest['urgency'])}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              >
                <option value="NORMAL">عادی</option>
                <option value="URGENT">فوری</option>
                <option value="CRITICAL">بحرانی (توقف دستگاه)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">توضیحات تکمیلی</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <MediaUploadField
                scope="request"
                label="تصویر نمونه یا قطعه خراب (اختیاری)"
                valueUrl={imageUrl}
                onChangeUrl={(url) => setImageUrl(url)}
                allowVideo={false}
                supabaseConfigured={supabaseConfigured}
              />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer">
                انتشار درخواست خرید
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'listings' && (
        <div className="space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Tag className="w-5 h-5 text-amber-500" />
            <span>آگهی‌های فعال ۲۴ ساعته فروشندگان ({activeListings.length.toLocaleString('fa-IR')})</span>
          </h1>
          {activeListings.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              در حال حاضر آگهی فعالی ثبت نشده است.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeListings.map((l) => (
                <div key={l.id} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
                  <PartImage src={l.imageUrl} alt={l.title} className="w-full h-40 object-cover" />
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-slate-500">{l.brand} · {l.city}</p>
                      <h2 className="text-sm font-bold mt-1 line-clamp-2">{l.title}</h2>
                      <p className="text-xs font-tech text-slate-500 mt-1">OEM: {l.oemCode || '—'}</p>
                    </div>
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold tabular-nums">{l.priceToman.toLocaleString('fa-IR')} تومان</span>
                        <span className="text-amber-600 dark:text-amber-400">{formatRemainingTimeFa(l.expiresAt)}</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenListing(l)}
                          className="flex-1 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
                        >
                          مشاهده و پیام
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleCompare(l.id)}
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          {compareIds.includes(l.id) ? 'حذف مقایسه' : 'مقایسه'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'sellers' && (
        <SellersDirectoryView
          sellers={sellers}
          reviews={reviews}
          selectedSeller={selectedSeller}
          onSelectSeller={setSelectedSeller}
          onSubmitReview={onSubmitReview}
          canReview={true}
        />
      )}

      {activeTab === 'chat' && (
        <ChatWorkspace
          isMobile={isMobile}
          currentUid={profile.uid}
          currentName={profile.displayName}
          conversations={conversations}
          messagesByConv={messagesByConv}
          sellers={sellers}
          onLoadMessages={onLoadMessages}
          onSendMessage={onSendMessage}
          onStartConversation={onStartConversation}
        />
      )}

      {activeTab === 'favorites' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-500" />
            <span>قطعات و آگهی‌های ذخیره‌شده</span>
          </h1>
          {favorites.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">هنوز موردی به علاقه‌مندی‌ها اضافه نکرده‌اید.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {favorites.map((fav) => (
                <div key={fav.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold">{fav.title || fav.targetId}</p>
                    <p className="text-xs text-slate-500">{fav.subtitle || fav.targetType}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onRemoveFavorite(fav.id)}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'compare' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Scale className="w-5 h-5 text-amber-500" />
            <span>مقایسه فنی و قیمتی قطعات و آگهی‌ها</span>
          </h1>
          {compareIds.length === 0 ? (
            <p className="text-sm text-slate-500">از بخش آگهی‌ها حداکثر ۳ آگهی را برای مقایسه انتخاب کنید.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-3 px-2">شاخص مقایسه</th>
                    {compareIds.map((id) => {
                      const item = listings.find((l) => l.id === id);
                      return (
                        <th key={id} className="py-3 px-2 font-bold text-slate-900 dark:text-white">
                          {item?.title || id}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[
                    ['برند', (l: Listing) => l.brand],
                    ['کد OEM', (l: Listing) => l.oemCode || '—'],
                    ['قیمت (تومان)', (l: Listing) => l.priceToman.toLocaleString('fa-IR')],
                    ['موجودی', (l: Listing) => `${l.stockQty.toLocaleString('fa-IR')} عدد`],
                    ['شهر', (l: Listing) => l.city],
                    ['فروشنده', (l: Listing) => `${l.sellerName}${l.sellerVerified ? ' (احرازشده)' : ''}`],
                  ].map(([label, getter]) => (
                    <tr key={String(label)}>
                      <td className="py-2.5 px-2 font-semibold text-slate-600 dark:text-slate-300">{String(label)}</td>
                      {compareIds.map((id) => {
                        const item = listings.find((l) => l.id === id);
                        return (
                          <td key={id} className="py-2.5 px-2 tabular-nums">
                            {item ? (getter as (l: Listing) => string)(item) : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'my_requests' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-amber-500" />
              <span>درخواست‌های خرید و پیشنهادهای فروشندگان</span>
            </h1>
            <button
              type="button"
              onClick={() => onChangeTab('new_request')}
              className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
            >
              درخواست جدید
            </button>
          </div>
          <div className="space-y-3">
            {myRequests.map((req) => {
              const reqOffers = offers.filter((o) => o.requestId === req.id);
              return (
                <div key={req.id} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold">{req.partName}</h2>
                      <p className="text-xs text-slate-500">
                        کد OEM: <span className="font-tech">{req.oemCode || '—'}</span> · {req.city} · تعداد {req.quantity.toLocaleString('fa-IR')}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      وضعیت: {formatRequestStatusFa(req.status)}
                    </span>
                  </div>
                  {reqOffers.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <p className="text-xs font-bold">پیشنهادهای دریافتی ({reqOffers.length.toLocaleString('fa-IR')})</p>
                      {reqOffers.map((off) => (
                        <div key={off.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <p className="font-bold">{off.sellerName}</p>
                            <p className="text-slate-500 tabular-nums">
                              قیمت واحد: {off.unitPriceToman.toLocaleString('fa-IR')} تومان · تحویل {off.deliveryDays ?? 2} روزه
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {off.status === 'PENDING' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void onUpdateOfferStatus(off.id, 'ACCEPTED')}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                                >
                                  تایید پیشنهاد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onUpdateOfferStatus(off.id, 'REJECTED')}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                                >
                                  رد
                                </button>
                              </>
                            ) : (
                              <span className="font-bold text-emerald-600">{off.status === 'ACCEPTED' ? 'تاییدشده' : 'ردشده'}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <History className="w-5 h-5 text-amber-500" />
            <span>تاریخچه فعالیت‌ها و پیگیری‌ها</span>
          </h1>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {myRequests.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between">
                <span>ثبت درخواست برای «{r.partName}» در {r.city}</span>
                <span className="text-slate-500 tabular-nums">{new Date(r.createdAt).toLocaleDateString('fa-IR')}</span>
              </div>
            ))}
            {conversations.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between">
                <span>گفت‌وگو درباره «{c.subject}»</span>
                <span className="text-slate-500 tabular-nums">{new Date(c.updatedAt).toLocaleDateString('fa-IR')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'ai' && <AIAssistantPanel role="PRIVATE_CUSTOMER" parts={parts} listings={listings} />}

      {activeTab === 'notifications' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-500" />
            <span>اعلان‌های حساب کاربری</span>
          </h1>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">اعلان جدیدی وجود ندارد.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((n) => (
                <div key={n.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className={`text-sm font-bold ${n.isRead ? 'text-slate-500' : 'text-slate-900 dark:text-white'}`}>{n.title}</p>
                    <p className="text-xs text-slate-500">{n.body}</p>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => void onMarkNotificationRead(n.id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      خوانده شد
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(activeTab === 'profile' || activeTab === 'settings') && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-w-xl space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <User className="w-5 h-5 text-amber-500" />
            <span>{activeTab === 'profile' ? 'پروفایل مشتری خصوصی' : 'تنظیمات حساب و هشدارها'}</span>
          </h1>
          {profileSavedMsg && (
            <p className="text-xs text-emerald-600 flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              {profileSavedMsg}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onSaveProfile({ displayName: editName, city: editCity }).then(() =>
                setProfileSavedMsg('تغییرات پروفایل ذخیره شد.'),
              );
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-medium mb-1">نام نمایشی</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">شهر پیش‌فرض</label>
              <input
                type="text"
                value={editCity}
                onChange={(e) => setEditCity(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
              ذخیره تغییرات
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
