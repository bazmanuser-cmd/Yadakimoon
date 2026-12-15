import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FolderOpen,
  Layers,
  PackageCheck,
  Printer,
  ShieldCheck,
  Truck,
  Users,
} from 'lucide-react';
import { MediaUploadField } from '../../components/MediaUploadField';
import { AIAssistantPanel } from '../../modules/ai-assistant/AIAssistantPanel';
import { ChatWorkspace } from '../../modules/messaging/ChatWorkspace';
import { buildExcelCompatibleCsv } from '../../modules/validation/payloadGuards';
import { formatOfferStatusFa, formatRequestStatusFa, formatUrgencyFa } from '../../utils/labels';
import { SearchPage } from '../public/SearchPage';
import { SellersDirectoryView } from '../public/PublicPages';
import type {
  Category,
  ChatMessage,
  Conversation,
  Listing,
  Part,
  PurchaseRequest,
  ReviewItem,
  SellerOffer,
  UserProfile,
} from '../../types/domain';

interface CorporateCustomerDashboardProps {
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
  conversations: Conversation[];
  messagesByConv: Record<string, ChatMessage[]>;
  onOpenPart: (part: Part) => void;
  onOpenListing: (listing: Listing) => void;
  onCreateRequest: (req: Omit<PurchaseRequest, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'offersCount'>) => Promise<string>;
  onUpdateOfferStatus: (offerId: string, status: SellerOffer['status']) => Promise<void>;
  onLoadMessages: (convId: string) => Promise<void>;
  onSendMessage: (convId: string, text: string, partRefCode?: string) => Promise<void>;
  onStartConversation: (targetUid: string, targetName: string, subject: string) => Promise<string>;
  onSubmitReview: (sellerId: string, rating: number, comment: string) => Promise<void>;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
}

interface OrgMember {
  id: string;
  name: string;
  title: string;
  accessLevel: 'MANAGER' | 'BUYER' | 'APPROVER';
  status: 'ACTIVE' | 'PENDING';
}

export const CorporateCustomerDashboard: React.FC<CorporateCustomerDashboardProps> = ({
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
  conversations,
  messagesByConv,
  onOpenPart,
  onOpenListing,
  onCreateRequest,
  onUpdateOfferStatus,
  onLoadMessages,
  onSendMessage,
  onStartConversation,
  onSubmitReview,
  onSaveProfile,
}) => {
  const corporateRfqs = useMemo(() => requests.filter((r) => r.isCorporateRfq || r.buyerId === profile.uid), [requests, profile.uid]);
  const [selectedSeller, setSelectedSeller] = useState<UserProfile | null>(null);

  // RFQ Creation Form
  const [partName, setPartName] = useState('');
  const [categoryId, setCategoryId] = useState(categories[3]?.id || categories[0]?.id || 'cat_industrial');
  const [oemCode, setOemCode] = useState('');
  const [technicalCode, setTechnicalCode] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [quantity, setQuantity] = useState(25);
  const [budgetMax, setBudgetMax] = useState('');
  const [city, setCity] = useState(profile.city || 'اصفهان');
  const [urgency, setUrgency] = useState<PurchaseRequest['urgency']>('URGENT');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [rfqSavedMsg, setRfqSavedMsg] = useState('');

  // Team members RBAC state (starts only with the signed-in account owner)
  const [members, setMembers] = useState<OrgMember[]>([
    { id: 'm1', name: profile.displayName, title: 'مدیر تدارکات و حساب اصلی', accessLevel: 'MANAGER', status: 'ACTIVE' },
  ]);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberTitle, setNewMemberTitle] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<OrgMember['accessLevel']>('BUYER');

  // Approvals & Org parts watchlist
  const [approvalRules, setApprovalRules] = useState({
    requireDualApprovalAbove50M: true,
    allowSmallSellers: true,
    requireOfficialInvoice: true,
  });

  // Org Company Profile
  const [companyName, setCompanyName] = useState(profile.businessName || profile.displayName);
  const [companyCity, setCompanyCity] = useState(profile.city || 'تهران');
  const [savedNotice, setSavedNotice] = useState('');

  const handleSubmitRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partName.trim()) return;
    await onCreateRequest({
      buyerId: profile.uid,
      buyerName: profile.displayName,
      buyerRole: 'CORPORATE_CUSTOMER',
      companyName,
      partName: partName.trim(),
      categoryId,
      technicalCode: technicalCode.trim(),
      oemCode: oemCode.trim(),
      deviceModel: deviceModel.trim(),
      quantity: Math.max(1, quantity),
      budgetMaxToman: budgetMax ? Number(budgetMax) : undefined,
      city: city.trim() || 'تهران',
      urgency,
      description: description.trim(),
      imageUrl: imageUrl.trim() || undefined,
      isCorporateRfq: true,
      approvalStatus: 'APPROVED',
    });
    setRfqSavedMsg('درخواست خرید عمده (RFQ) ثبت و به تأمین‌کنندگان و واردکنندگان ابلاغ شد.');
    setPartName('');
    setOemCode('');
    setTechnicalCode('');
    setDescription('');
    setImageUrl('');
    onChangeTab('rfqs');
  };

  const handleExportRfqCsv = () => {
    const csv = buildExcelCompatibleCsv(
      ['شناسه RFQ', 'نام قطعه', 'کد OEM', 'تعداد', 'شهر', 'فوریت', 'وضعیت'],
      corporateRfqs.map((r) => [
        r.id,
        r.partName,
        r.oemCode || '-',
        r.quantity,
        r.city,
        formatUrgencyFa(r.urgency),
        formatRequestStatusFa(r.status),
      ]),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yadakimoon-corporate-rfqs-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-slate-900 text-white p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-amber-400 font-semibold flex items-center gap-1.5">
                <Building2 className="w-4 h-4" />
                <span>پورتال تأمین سازمانی · {companyName}</span>
              </p>
              <h1 className="text-xl font-extrabold mt-1">مدیریت یکپارچه استعلام‌های عمده (RFQ) و زنجیره تأمین</h1>
              <p className="text-xs text-slate-300 mt-1">
                کاهش زمان توقف خطوط تولید از طریق اتصال مستقیم به واردکنندگان رسمی و مقایسه چندجانبه پیش‌فاکتورها.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onChangeTab('new_rfq')}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>ثبت RFQ عمده جدید</span>
              </button>
              <button
                type="button"
                onClick={handleExportRfqCsv}
                className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>خروجی اکسل RFQها</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['درخواست‌های عمده (RFQ)', corporateRfqs.length, 'rfqs'],
              ['پیشنهادهای فروشندگان', offers.length, 'offers'],
              ['تأمین‌کنندگان احرازشده', sellers.filter((s) => s.businessVerified).length, 'suppliers'],
              ['اعضای تیم خرید', members.length, 'members'],
            ].map(([label, val, targetTab]) => (
              <button
                key={String(label)}
                type="button"
                onClick={() => onChangeTab(String(targetTab))}
                className="text-right rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 hover:border-amber-500 cursor-pointer"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
                <p className="text-2xl font-extrabold mt-1 tabular-nums">{Number(val).toLocaleString('fa-IR')}</p>
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">آخرین درخواست‌های خرید عمده سازمان</h2>
              <button type="button" onClick={() => onChangeTab('rfqs')} className="text-xs text-amber-600 font-semibold cursor-pointer">
                مشاهده جدول کامل
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 px-2">نام قطعه</th>
                    <th className="py-2.5 px-2">کد OEM</th>
                    <th className="py-2.5 px-2">تعداد</th>
                    <th className="py-2.5 px-2">فوریت</th>
                    <th className="py-2.5 px-2">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {corporateRfqs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        هنوز درخواست RFQ عمده‌ای ثبت نشده است.
                      </td>
                    </tr>
                  ) : (
                    corporateRfqs.slice(0, 5).map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 px-2 font-bold">{r.partName}</td>
                        <td className="py-2.5 px-2 font-tech">{r.oemCode || '—'}</td>
                        <td className="py-2.5 px-2 tabular-nums">{r.quantity.toLocaleString('fa-IR')}</td>
                        <td className="py-2.5 px-2">{formatUrgencyFa(r.urgency)}</td>
                        <td className="py-2.5 px-2 text-amber-600 dark:text-amber-400 font-semibold">{formatRequestStatusFa(r.status)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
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

      {activeTab === 'new_rfq' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-w-3xl space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <FilePlus2 className="w-5 h-5 text-amber-500" />
            <span>ثبت درخواست خرید عمده سازمانی (RFQ)</span>
          </h1>
          {rfqSavedMsg && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-800 dark:text-emerald-200">
              {rfqSavedMsg}
            </div>
          )}
          <form onSubmit={(e) => void handleSubmitRfq(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">شرح کامل قطعه / تجهیز صنعتی</label>
              <input
                type="text"
                required
                value={partName}
                onChange={(e) => setPartName(e.target.value)}
                placeholder="مثال: پمپ دنده‌ای هیدرولیک ۲۵۰ بار و بلبرینگ SKF 6206"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">دسته‌بندی صنعتی/خودرویی</label>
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
              <label className="block text-xs font-medium mb-1">شماره OEM</label>
              <input
                type="text"
                value={oemCode}
                onChange={(e) => setOemCode(e.target.value)}
                placeholder="SKF-6206-2RS1"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">شماره فنی / Part Number</label>
              <input
                type="text"
                value={technicalCode}
                onChange={(e) => setTechnicalCode(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">خط تولید / دستگاه مقصد</label>
              <input
                type="text"
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">تعداد موردنیاز</label>
              <input
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">سقف بودجه واحد (تومان)</label>
              <input
                type="number"
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">شهر تحویل</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">اولویت تدارکات</label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as PurchaseRequest['urgency'])}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              >
                <option value="NORMAL">عادی (ذخیره انبار)</option>
                <option value="URGENT">فوری</option>
                <option value="CRITICAL">بحرانی (توقف خط تولید)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">الزامات قراردادی، فاکتور رسمی و گواهی اصالت</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="مثال: ارائه فاکتور رسمی ارزش افزوده، گواهی مبدأ و مهلت تسویه..."
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <MediaUploadField
                scope="request"
                label="تصویر یا نقشه فنی قطعه (اختیاری)"
                valueUrl={imageUrl}
                onChangeUrl={(url) => setImageUrl(url)}
                allowVideo={false}
                supabaseConfigured={supabaseConfigured}
              />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer">
                ثبت و ارسال RFQ به واردکنندگان
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'rfqs' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-bold flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-amber-500" />
              <span>مدیریت درخواست‌های خرید سازمانی ({corporateRfqs.length.toLocaleString('fa-IR')})</span>
            </h1>
            <button type="button" onClick={() => onChangeTab('new_rfq')} className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
              ایجاد RFQ جدید
            </button>
          </div>
          <div className="space-y-3">
            {corporateRfqs.map((r) => (
              <div key={r.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">{r.partName}</p>
                  <p className="text-xs text-slate-500">
                    OEM: <span className="font-tech">{r.oemCode || '—'}</span> · تعداد {r.quantity.toLocaleString('fa-IR')} · {r.city}
                  </p>
                  {r.description && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{r.description}</p>}
                </div>
                <div className="text-left text-xs">
                  <p className="font-bold text-amber-600 dark:text-amber-400">{formatRequestStatusFa(r.status)}</p>
                  <p className="text-slate-500 tabular-nums">{(r.offersCount ?? 0).toLocaleString('fa-IR')} پیش‌فاکتور</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'offers' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-amber-500" />
            <span>ماتریس مقایسه پیشنهادها و پیش‌فاکتورهای فروشندگان</span>
          </h1>
          {offers.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">هنوز پیشنهاد قیمتی برای RFQهای شرکت ثبت نشده است.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 px-2">تأمین‌کننده</th>
                    <th className="py-2.5 px-2">قیمت واحد (تومان)</th>
                    <th className="py-2.5 px-2">تعداد قابل تحویل</th>
                    <th className="py-2.5 px-2">زمان تحویل</th>
                    <th className="py-2.5 px-2">وضعیت</th>
                    <th className="py-2.5 px-2">اقدام</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {offers.map((o) => (
                    <tr key={o.id}>
                      <td className="py-3 px-2 font-bold">{o.sellerName}</td>
                      <td className="py-3 px-2 tabular-nums font-bold">{o.unitPriceToman.toLocaleString('fa-IR')}</td>
                      <td className="py-3 px-2 tabular-nums">{o.availableQty.toLocaleString('fa-IR')}</td>
                      <td className="py-3 px-2 tabular-nums">{o.deliveryDays ?? 2} روز</td>
                      <td className="py-3 px-2 font-semibold">{formatOfferStatusFa(o.status)}</td>
                      <td className="py-3 px-2 flex gap-1.5">
                        {o.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void onUpdateOfferStatus(o.id, 'ACCEPTED')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                            >
                              تایید
                            </button>
                            <button
                              type="button"
                              onClick={() => void onUpdateOfferStatus(o.id, 'REJECTED')}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                            >
                              رد
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'suppliers' && (
        <SellersDirectoryView
          sellers={sellers}
          reviews={reviews}
          selectedSeller={selectedSeller}
          onSelectSeller={setSelectedSeller}
          onSubmitReview={onSubmitReview}
          canReview={true}
        />
      )}

      {activeTab === 'org_parts' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Layers className="w-5 h-5 text-amber-500" />
            <span>فهرست استاندارد قطعات مصرفی سازمان (BOM)</span>
          </h1>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {parts.map((p) => (
              <div key={p.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{p.nameFa}</p>
                  <p className="text-xs font-tech text-slate-500">OEM: {p.oemNumber} · {p.brand}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPartName(p.nameFa);
                    setOemCode(p.oemNumber);
                    setTechnicalCode(p.partNumber || '');
                    onChangeTab('new_rfq');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
                >
                  درخواست خرید
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-amber-500" />
            <span>سفارش‌های تاییدشده و در حال تأمین</span>
          </h1>
          {offers.filter((o) => o.status === 'ACCEPTED').length === 0 ? (
            <p className="text-sm text-slate-500">سفارش تاییدشده‌ای وجود ندارد. از بخش «پیشنهادهای فروشندگان» پیش‌فاکتور مناسب را تایید کنید.</p>
          ) : (
            <div className="space-y-2.5">
              {offers
                .filter((o) => o.status === 'ACCEPTED')
                .map((o) => (
                  <div key={o.id} className="p-4 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold">{o.sellerName}</p>
                      <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                        مبلغ کل: {(o.unitPriceToman * o.availableQty).toLocaleString('fa-IR')} تومان
                      </p>
                    </div>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">در حال ارسال</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-lg font-bold flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-amber-500" />
              <span>گزارش‌های تدارکات، هزینه‌ها و خروجی اکسل/PDF</span>
            </h1>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportRfqCsv}
                className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>خروجی Excel (CSV)</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>چاپ / PDF گزارش</span>
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">میانگین تعداد پیشنهاد به‌ازای RFQ</p>
              <p className="text-xl font-extrabold mt-1 tabular-nums">
                {(corporateRfqs.length > 0 ? offers.length / corporateRfqs.length : 0).toFixed(1)} پیش‌فاکتور
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">پیش‌فاکتورهای تاییدشده</p>
              <p className="text-xl font-extrabold mt-1 tabular-nums">
                {offers.filter((o) => o.status === 'ACCEPTED').length.toLocaleString('fa-IR')} مورد
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">تأمین‌کنندگان احرازشده در شبکه</p>
              <p className="text-xl font-extrabold mt-1 tabular-nums">
                {sellers.filter((s) => s.businessVerified).length.toLocaleString('fa-IR')} تأمین‌کننده
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'members' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-500" />
            <span>مدیریت اعضای واحد خرید و تدارکات</span>
          </h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newMemberName.trim()) return;
              setMembers((prev) => [
                ...prev,
                {
                  id: `m_${Date.now()}`,
                  name: newMemberName.trim(),
                  title: newMemberTitle.trim() || 'کارشناس تدارکات',
                  accessLevel: newMemberRole,
                  status: 'ACTIVE',
                },
              ]);
              setNewMemberName('');
              setNewMemberTitle('');
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60"
          >
            <input
              type="text"
              required
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              placeholder="نام و نام خانوادگی عضو"
              className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              type="text"
              value={newMemberTitle}
              onChange={(e) => setNewMemberTitle(e.target.value)}
              placeholder="سمت سازمانی"
              className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <select
              value={newMemberRole}
              onChange={(e) => setNewMemberRole(e.target.value as OrgMember['accessLevel'])}
              className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            >
              <option value="BUYER">کارشناس خرید (ثبت RFQ)</option>
              <option value="APPROVER">تاییدکننده مالی</option>
              <option value="MANAGER">مدیر کل تدارکات</option>
            </select>
            <button type="submit" className="h-10 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
              افزودن عضو
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {members.map((m) => (
              <div key={m.id} className="py-3 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold">{m.name}</p>
                  <p className="text-slate-500">{m.title}</p>
                </div>
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  {m.accessLevel === 'MANAGER' ? 'مدیر تدارکات' : m.accessLevel === 'APPROVER' ? 'تاییدکننده' : 'کارشناس خرید'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'approvals' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-w-2xl">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-500" />
            <span>سیاست‌های تایید و سطوح دسترسی خرید سازمانی</span>
          </h1>
          {[
            ['requireDualApprovalAbove50M', 'الزام تایید دو مرحله‌ای (فنی + مالی) برای سفارش‌های بالای ۵۰ میلیون تومان'],
            ['requireOfficialInvoice', 'محدودسازی پیشنهادها به فروشندگان ارائه‌دهنده فاکتور رسمی'],
            ['allowSmallSellers', 'اجازه مشارکت فروشندگان تخصصی احرازشده در کنار واردکنندگان'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={approvalRules[key as keyof typeof approvalRules]}
                onChange={(e) =>
                  setApprovalRules((prev) => ({ ...prev, [key]: e.target.checked }))
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      )}

      {activeTab === 'chat' && (
        <ChatWorkspace
          isMobile={isMobile}
          currentUid={profile.uid}
          currentName={companyName}
          conversations={conversations}
          messagesByConv={messagesByConv}
          sellers={sellers}
          onLoadMessages={onLoadMessages}
          onSendMessage={onSendMessage}
          onStartConversation={onStartConversation}
        />
      )}

      {activeTab === 'docs' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-amber-500" />
            <span>اسناد، پیش‌فاکتورها و مدارک شرکتی</span>
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            وضعیت احراز هویت حقوقی شرکت: {profile.businessVerified ? 'تأییدشده توسط مدیر سامانه' : 'در انتظار بررسی مدارک ثبتی'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {corporateRfqs.map((r) => (
              <div key={r.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <span>پرونده تدارکات {r.partName}</span>
                <button type="button" onClick={() => window.print()} className="text-amber-600 font-semibold cursor-pointer">
                  چاپ برگه RFQ
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'ai' && <AIAssistantPanel role="CORPORATE_CUSTOMER" parts={parts} listings={listings} />}

      {(activeTab === 'profile' || activeTab === 'settings') && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-w-xl space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Truck className="w-5 h-5 text-amber-500" />
            <span>{activeTab === 'profile' ? 'پروفایل حقوقی شرکت' : 'تنظیمات پورتال سازمانی'}</span>
          </h1>
          {savedNotice && (
            <p className="text-xs text-emerald-600 flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              {savedNotice}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onSaveProfile({ businessName: companyName, city: companyCity }).then(() =>
                setSavedNotice('اطلاعات سازمان ذخیره شد.'),
              );
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-medium mb-1">نام رسمی شرکت / سازمان</label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">شهر محل استقرار</label>
              <input
                type="text"
                value={companyCity}
                onChange={(e) => setCompanyCity(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
              ذخیره اطلاعات سازمان
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
