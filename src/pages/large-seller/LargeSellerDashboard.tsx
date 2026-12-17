import React, { useMemo, useState } from 'react';
import {
  BadgeDollarSign,
  BarChart3,
  Building2,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Globe,
  LayoutDashboard,
  MapPin,
  QrCode,
  Radar,
  RefreshCw,
  Store,
  Tag,
  TrendingUp,
  UploadCloud,
  Users,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { MediaUploadField } from '../../components/MediaUploadField';
import { AccountWorkspace } from '../../components/AccountWorkspace';
import { PromotionalAdsPanel } from '../../components/PromotionalAdsPanel';
import { AIAssistantPanel } from '../../modules/ai-assistant/AIAssistantPanel';
import { formatRemainingTimeFa, getEffectiveListingStatus } from '../../modules/listings/expiry';
import { matchRequestToListings } from '../../modules/matching/matcher';
import { buildExcelCompatibleCsv, parseInventoryCsv } from '../../modules/validation/payloadGuards';
import { formatOfferStatusFa } from '../../utils/labels';
import type {
  Category,
  InventoryItem,
  Listing,
  Part,
  PromotionalAd,
  PurchaseRequest,
  SellerOffer,
  UserProfile,
  Warehouse,
} from '../../types/domain';

interface LargeSellerDashboardProps {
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
  warehouses: Warehouse[];
  myOffers: SellerOffer[];
  ads: PromotionalAd[];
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
  onAddInventory: (item: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onCreateWarehouse: (w: Omit<Warehouse, 'id' | 'createdAt'>) => Promise<string>;
  onSubmitOffer: (input: {
    requestId: string;
    buyerId: string;
    unitPriceToman: number;
    availableQty: number;
    deliveryDays: number;
    notes: string;
  }) => Promise<string>;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
}

const CSV_HEADER_TEMPLATE = 'نام قطعه,برند,SKU,کد OEM,موجودی,قیمت خرده,قیمت عمده,کشور سازنده\n';

export const LargeSellerDashboard: React.FC<LargeSellerDashboardProps> = ({
  mediaConfigured = true,
  authEmail,
  emailVerified,
  activeTab,
  onChangeTab,
  profile,
  categories,
  parts,
  listings,
  openRequests,
  inventory,
  warehouses,
  myOffers,
  ads,
  onPublishListing,
  onRenewListing,
  onCreateAd,
  onDeleteAd,
  onAddInventory,
  onCreateWarehouse,
  onSubmitOffer,
  onSaveProfile,
}) => {
  const myListings = useMemo(
    () => listings.filter((l) => l.sellerId === profile.uid),
    [listings, profile.uid],
  );
  const corporateRfqs = useMemo(() => openRequests.filter((r) => r.isCorporateRfq), [openRequests]);

  // Inventory filter & warehouse selection
  const [whFilter, setWhFilter] = useState('');
  const [invSearch, setInvSearch] = useState('');

  // Custom 24h listing form (with YadakimoonMedia media upload)
  const [lstTitle, setLstTitle] = useState('');
  const [lstCatId, setLstCatId] = useState(categories[0]?.id || 'cat_industrial');
  const [lstBrand, setLstBrand] = useState('');
  const [lstOem, setLstOem] = useState('');
  const [lstPrice, setLstPrice] = useState('');
  const [lstQty, setLstQty] = useState(20);
  const [lstMinQty, setLstMinQty] = useState(5);
  const [lstImageUrl, setLstImageUrl] = useState('');

  // Bulk CSV Import
  const [csvText, setCsvText] = useState(CSV_HEADER_TEMPLATE);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [csvSuccessMsg, setCsvSuccessMsg] = useState('');

  // New warehouse
  const [whName, setWhName] = useState('');
  const [whCity, setWhCity] = useState('تهران');
  const [whAddress, setWhAddress] = useState('');
  const [whManager, setWhManager] = useState('');

  // Sales team (real user-managed list)
  const [salesTeam, setSalesTeam] = useState<Array<{ id: string; name: string; unit: string; quota: string }>>([]);
  const [newRepName, setNewRepName] = useState('');
  const [newRepUnit, setNewRepUnit] = useState('');

  // Import sources (real user-managed list)
  const [importSources, setImportSources] = useState<Array<{ id: string; name: string; category: string; cadence: string }>>([]);
  const [srcName, setSrcName] = useState('');
  const [srcCat, setSrcCat] = useState('');
  const [srcCadence, setSrcCadence] = useState('');

  // Quick commercial offer state
  const [selectedRfq, setSelectedRfq] = useState<PurchaseRequest | null>(null);
  const [offerPrice, setOfferPrice] = useState('');
  const [offerQty, setOfferQty] = useState(20);
  const [offerNotice, setOfferNotice] = useState('');

  // Tiered pricing discount rules
  const [tiers, setTiers] = useState({ min10Discount: 5, min50Discount: 11, min100Discount: 16 });

  // Company profile
  const [corpName, setCorpName] = useState(profile.businessName || profile.displayName);
  const [corpCity, setCorpCity] = useState(profile.city || 'تهران');

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleBulkImport = async () => {
    const parsed = parseInventoryCsv(csvText);
    setCsvErrors(parsed.errors);
    setCsvSuccessMsg('');
    if (parsed.validRows.length === 0) return;

    const targetWh = warehouses[0];
    for (const row of parsed.validRows) {
      await onAddInventory({
        sellerId: profile.uid,
        warehouseId: targetWh?.id,
        warehouseName: targetWh?.name || 'انبار مرکزی',
        partName: row.partName,
        brand: row.brand,
        sku: row.sku,
        oemCode: row.oemCode,
        stockQty: row.stockQty,
        retailPrice: row.retailPrice,
        wholesalePrice: row.wholesalePrice,
        originCountry: row.originCountry,
      });
    }
    setCsvSuccessMsg(`${parsed.validRows.length.toLocaleString('fa-IR')} ردیف قطعه با موفقیت به انبار و موجودی کل وارد شد.`);
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob(['\uFEFF' + CSV_HEADER_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yadakimoon-bulk-inventory-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSalesReport = () => {
    const csv = buildExcelCompatibleCsv(
      ['نام قطعه', 'SKU', 'کد OEM', 'موجودی انبار', 'قیمت خرده', 'قیمت عمده'],
      inventory.map((i) => [i.partName, i.sku, i.oemCode || '-', i.stockQty, i.retailPrice, i.wholesalePrice ?? i.retailPrice]),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yadakimoon-importer-inventory-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const topDemandedParts = useMemo(() => {
    const names = Array.from(new Set(openRequests.map((r) => r.partName))).slice(0, 3);
    return names.length > 0 ? names.join(' · ') : 'هنوز درخواستی ثبت نشده';
  }, [openRequests]);

  const topRequestCities = useMemo(() => {
    const cities = Array.from(new Set(openRequests.map((r) => r.city))).slice(0, 4);
    return cities.length > 0 ? cities.join('، ') : '—';
  }, [openRequests]);

  const marketMetrics = useMemo(() => {
    const cityCounts = new Map<string, number>();
    const oemCounts = new Map<string, number>();
    const now = Date.now();
    const currentWeek = openRequests.filter((r) => r.createdAt >= now - 7 * 86400_000).length;
    const previousWeek = openRequests.filter(
      (r) => r.createdAt >= now - 14 * 86400_000 && r.createdAt < now - 7 * 86400_000,
    ).length;
    for (const request of openRequests) {
      cityCounts.set(request.city, (cityCounts.get(request.city) || 0) + 1);
      if (request.oemCode) {
        oemCounts.set(request.oemCode, (oemCounts.get(request.oemCode) || 0) + 1);
      }
    }
    const topCities = [...cityCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topOems = [...oemCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const responseRate = openRequests.length > 0 ? (myOffers.length / openRequests.length) * 100 : 0;
    const trend = previousWeek > 0 ? ((currentWeek - previousWeek) / previousWeek) * 100 : currentWeek > 0 ? 100 : 0;
    return { topCities, topOems, responseRate, currentWeek, previousWeek, trend };
  }, [openRequests, myOffers]);

  return (
    <div className="space-y-6">
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-slate-900 text-white p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-amber-400 font-semibold flex items-center gap-1.5">
                <LayoutDashboard className="w-4 h-4" />
                <span>کنسول تجاری واردکننده و عمده‌فروش · {corpName}</span>
              </p>
              <h1 className="text-xl font-extrabold mt-1">مدیریت کاتالوگ جامع، انبارهای توزیع و تأمین پروژه‌های شرکتی</h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onChangeTab('bulk_import')}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>ورود گروهی اکسل/CSV</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('bulk_rfqs')}
                className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Radar className="w-4 h-4 text-amber-400" />
                <span>استعلام‌های خرید عمده</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['اقلام موجود در انبارها', inventory.length, 'inventory'],
              ['انبارها و شعب فعال', warehouses.length, 'warehouses'],
              ['آگهی‌های ۲۴ ساعته شرکت', myListings.length, 'manage_listings'],
              ['درخواست‌های خرید عمده باز', corporateRfqs.length, 'bulk_rfqs'],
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">پیشنهادهای خرید عمده آماده پاسخ‌دهی</h2>
                <button type="button" onClick={() => onChangeTab('bulk_rfqs')} className="text-xs text-amber-600 font-semibold cursor-pointer">
                  همه RFQها
                </button>
              </div>
              <div className="space-y-2.5">
                {openRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">هنوز درخواست خریدی در شبکه ثبت نشده است.</p>
                ) : (
                  openRequests.slice(0, 4).map((r) => (
                    <div key={r.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold">{r.partName}</p>
                        <p className="text-slate-500">
                          {r.companyName || r.buyerName} · {r.quantity.toLocaleString('fa-IR')} عدد · {r.city}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRfq(r);
                          onChangeTab('bulk_rfqs');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer"
                      >
                        صدور پیشنهاد
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="text-sm font-bold">پراکندگی موجودی در انبارها و شعب</h2>
              <div className="space-y-2.5">
                {warehouses.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">هنوز انبار یا شعبه‌ای ثبت نکرده‌اید.</p>
                ) : (
                  warehouses.map((w) => (
                    <div key={w.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold">{w.name}</p>
                        <p className="text-slate-500">{w.city} · مسئول: {w.managerName || '—'}</p>
                      </div>
                      <span className="text-emerald-600 font-semibold">فعال</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'catalog' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Database className="w-5 h-5 text-amber-500" />
            <span>کاتالوگ جامع قطعات و کدهای هم‌ارز (Master Catalog)</span>
          </h1>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 px-2">نام قطعه</th>
                  <th className="py-2.5 px-2">برند</th>
                  <th className="py-2.5 px-2">کد OEM</th>
                  <th className="py-2.5 px-2">کشور سازنده</th>
                  <th className="py-2.5 px-2">عملیات سریع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {parts.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-2 font-bold">{p.nameFa}</td>
                    <td className="py-3 px-2">{p.brand}</td>
                    <td className="py-3 px-2 font-tech">{p.oemNumber}</td>
                    <td className="py-3 px-2">{p.originCountry || '—'}</td>
                    <td className="py-3 px-2">
                      <button
                        type="button"
                        onClick={() => {
                          void onPublishListing({
                            sellerId: profile.uid,
                            sellerName: corpName,
                            sellerRole: 'LARGE_SELLER',
                            sellerVerified: profile.businessVerified,
                            partId: p.id,
                            title: `${p.nameFa} (${p.oemNumber}) — عرضه عمده انبار مرکزی`,
                            categoryId: p.categoryId,
                            brand: p.brand,
                            partNumber: p.partNumber,
                            oemCode: p.oemNumber,
                            condition: 'NEW',
                            stockQty: 50,
                            minOrderQty: 5,
                            priceToman: 2500000,
                            negotiable: true,
                            city: corpCity,
                            imageUrl: p.imageUrl,
                          }).then(() => onChangeTab('manage_listings'));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
                      >
                        انتشار آگهی ۲۴ ساعته
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'inventory' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-lg font-bold flex items-center gap-2">
              <WarehouseIcon className="w-5 h-5 text-amber-500" />
              <span>مدیریت انبار و موجودی لحظه‌ای ({inventory.length.toLocaleString('fa-IR')})</span>
            </h1>
            <button type="button" onClick={() => onChangeTab('bulk_import')} className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
              افزودن گروهی CSV
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={invSearch}
              onChange={(e) => setInvSearch(e.target.value)}
              placeholder="جست‌وجوی SKU، OEM یا نام قطعه..."
              className="flex-1 min-w-[200px] h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <select
              value={whFilter}
              onChange={(e) => setWhFilter(e.target.value)}
              className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            >
              <option value="">همه انبارها</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.name}>{w.name}</option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 px-2">نام قطعه</th>
                  <th className="py-2.5 px-2">SKU / OEM</th>
                  <th className="py-2.5 px-2">انبار</th>
                  <th className="py-2.5 px-2">موجودی</th>
                  <th className="py-2.5 px-2">قیمت عمده (تومان)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inventory
                  .filter((i) => !whFilter || i.warehouseName === whFilter)
                  .filter(
                    (i) =>
                      !invSearch.trim() ||
                      i.partName.includes(invSearch) ||
                      i.sku.toLowerCase().includes(invSearch.toLowerCase()) ||
                      (i.oemCode || '').toLowerCase().includes(invSearch.toLowerCase()),
                  )
                  .map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 px-2 font-bold">{item.partName}</td>
                      <td className="py-3 px-2 font-tech">{item.sku} · {item.oemCode || '—'}</td>
                      <td className="py-3 px-2">{item.warehouseName || 'انبار مرکزی'}</td>
                      <td className="py-3 px-2 tabular-nums font-bold">{item.stockQty.toLocaleString('fa-IR')}</td>
                      <td className="py-3 px-2 tabular-nums">{(item.wholesalePrice ?? item.retailPrice).toLocaleString('fa-IR')}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'bulk_import' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold flex items-center gap-2">
                <UploadCloud className="w-5 h-5 text-amber-500" />
                <span>ورود و ثبت گروهی قطعات با فایل اکسل / CSV</span>
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                ردیف‌های موجودی را با فرمت CSV بارگذاری یا ویرایش کرده و یک‌جا در سامانه ثبت کنید.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>دانلود فایل نمونه</span>
              </button>
              <label className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer">
                <span>بارگذاری فایل CSV</span>
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} className="sr-only" />
              </label>
            </div>
          </div>

          <textarea
            rows={7}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-tech"
          />

          {csvErrors.length > 0 && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 space-y-1">
              {csvErrors.map((err, idx) => (
                <p key={idx}>{err}</p>
              ))}
            </div>
          )}

          {csvSuccessMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300">
              {csvSuccessMsg}
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleBulkImport()}
            className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer"
          >
            اعتبارسنجی و ثبت گروهی در انبار
          </button>
        </div>
      )}

      {activeTab === 'manage_listings' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!lstTitle.trim() || !lstPrice) return;
              void onPublishListing({
                sellerId: profile.uid,
                sellerName: corpName,
                sellerRole: 'LARGE_SELLER',
                sellerVerified: profile.businessVerified,
                title: lstTitle.trim(),
                categoryId: lstCatId,
                brand: lstBrand.trim() || 'OEM',
                oemCode: lstOem.trim(),
                condition: 'NEW',
                stockQty: Math.max(1, lstQty),
                minOrderQty: Math.max(1, lstMinQty),
                priceToman: Number(lstPrice),
                negotiable: true,
                city: corpCity,
                imageUrl: lstImageUrl.trim() || undefined,
              }).then(() => {
                setLstTitle('');
                setLstOem('');
                setLstPrice('');
                setLstImageUrl('');
              });
            }}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <h2 className="text-base font-bold">ثبت آگهی ۲۴ ساعته عمده با رسانه (YadakimoonMedia)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input type="text" required placeholder="عنوان آگهی عمده" value={lstTitle} onChange={(e) => setLstTitle(e.target.value)} className="sm:col-span-2 h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              <select value={lstCatId} onChange={(e) => setLstCatId(e.target.value)} className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {categories.map((c) => <option key={c.id} value={c.id}>{c.nameFa}</option>)}
              </select>
              <input type="text" placeholder="برند" value={lstBrand} onChange={(e) => setLstBrand(e.target.value)} className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              <input type="text" placeholder="کد OEM" value={lstOem} onChange={(e) => setLstOem(e.target.value)} className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-tech" />
              <input type="number" required min={0} placeholder="قیمت عمده (تومان)" value={lstPrice} onChange={(e) => setLstPrice(e.target.value)} className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 tabular-nums" />
              <input type="number" min={1} placeholder="موجودی کل" value={lstQty} onChange={(e) => setLstQty(Number(e.target.value))} className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 tabular-nums" />
              <input type="number" min={1} placeholder="حداقل سفارش" value={lstMinQty} onChange={(e) => setLstMinQty(Number(e.target.value))} className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 tabular-nums" />
            </div>
            <MediaUploadField
              scope="listing"
              label="تصویر یا ویدئوی کالا (YadakimoonMedia Storage)"
              valueUrl={lstImageUrl}
              onChangeUrl={(url) => setLstImageUrl(url)}
              allowVideo={true}
              mediaConfigured={mediaConfigured}
            />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
              انتشار آگهی ۲۴ ساعته عمده
            </button>
          </form>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h1 className="text-lg font-bold flex items-center gap-2">
              <Tag className="w-5 h-5 text-amber-500" />
              <span>مدیریت آگهی‌های ۲۴ ساعته واردکننده ({myListings.length.toLocaleString('fa-IR')})</span>
            </h1>
            {myListings.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">هنوز آگهی ۲۴ ساعته‌ای منتشر نکرده‌اید.</p>
            ) : (
              <div className="space-y-3">
                {myListings.map((l) => {
                  const eff = getEffectiveListingStatus(l);
                  return (
                    <div key={l.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="text-sm font-bold">{l.title}</p>
                        <p className="text-slate-500 tabular-nums">
                          {l.priceToman.toLocaleString('fa-IR')} تومان · موجودی {l.stockQty.toLocaleString('fa-IR')} · حداقل سفارش {l.minOrderQty ?? 1} ·{' '}
                          <span className={eff === 'EXPIRED' ? 'text-rose-600 font-bold' : 'text-amber-600'}>
                            {formatRemainingTimeFa(l.expiresAt)}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onRenewListing(l.id)}
                        className="px-3.5 py-2 rounded-xl border border-amber-500 text-amber-700 dark:text-amber-300 font-semibold flex items-center gap-1.5 cursor-pointer"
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
        </div>
      )}

      {activeTab === 'promotions' && (
        <PromotionalAdsPanel
          sellerUid={profile.uid}
          sellerName={corpName}
          defaultCity={corpCity}
          ads={ads}
          mediaConfigured={mediaConfigured}
          onCreateAd={onCreateAd}
          onDeleteAd={onDeleteAd}
        />
      )}

      {activeTab === 'bulk_rfqs' && (
        <div className="space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Radar className="w-5 h-5 text-amber-500" />
            <span>درخواست‌های خرید عمده و RFQهای سازمانی</span>
          </h1>
          {offerNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300">
              {offerNotice}
            </div>
          )}
          {selectedRfq && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!offerPrice) return;
                void onSubmitOffer({
                  requestId: selectedRfq.id,
                  buyerId: selectedRfq.buyerId,
                  unitPriceToman: Number(offerPrice),
                  availableQty: offerQty,
                  deliveryDays: 2,
                  notes: 'ارسال همراه با فاکتور رسمی و گواهی اصالت واردکننده',
                }).then(() => {
                  setOfferNotice(`پیشنهاد تجاری عمده برای «${selectedRfq.partName}» ارسال شد.`);
                  setSelectedRfq(null);
                  setOfferPrice('');
                });
              }}
              className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-amber-500 p-5 space-y-3"
            >
              <p className="text-sm font-bold">پیشنهاد تجاری برای: {selectedRfq.partName}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="number"
                  required
                  placeholder="قیمت عمده هر واحد (تومان)"
                  value={offerPrice}
                  onChange={(e) => setOfferPrice(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
                />
                <input
                  type="number"
                  min={1}
                  value={offerQty}
                  onChange={(e) => setOfferQty(Number(e.target.value))}
                  placeholder="تعداد قابل تأمین"
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
                />
              </div>
              <button type="submit" className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
                ارسال پیش‌فاکتور رسمی
              </button>
            </form>
          )}
          <div className="space-y-3">
            {openRequests.map((r) => {
              const matches = matchRequestToListings(r, myListings, {});
              return (
                <div key={r.id} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="text-sm font-bold">{r.partName}</p>
                    <p className="text-slate-500">
                      {r.companyName || r.buyerName} · {r.city} · تعداد {r.quantity.toLocaleString('fa-IR')} · OEM:{' '}
                      <span className="font-tech">{r.oemCode || '—'}</span>
                    </p>
                    {matches[0] && (
                      <p className="text-emerald-600 dark:text-emerald-400 mt-1">
                        تطابق {matches[0].score.toLocaleString('fa-IR')}٪ با موجودی شما
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRfq(r)}
                    className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold cursor-pointer"
                  >
                    ثبت پیشنهاد تجاری
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'corporate_clients' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Building2 className="w-5 h-5 text-amber-500" />
            <span>مشتریان شرکتی و صنعتی شبکه</span>
          </h1>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {corporateRfqs.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-bold">{r.companyName || r.buyerName}</p>
                  <p className="text-slate-500">{r.city} · نیازمندی فعال: {r.partName}</p>
                </div>
                <span className="font-bold text-amber-600 tabular-nums">{r.quantity.toLocaleString('fa-IR')} عدد</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'commercial_offers' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-amber-500" />
            <span>پیشنهادهای تجاری صادرشده ({myOffers.length.toLocaleString('fa-IR')})</span>
          </h1>
          {myOffers.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">هنوز پیش‌فاکتوری صادر نکرده‌اید.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {myOffers.map((o) => (
                <div key={o.id} className="py-3 flex items-center justify-between">
                  <span>درخواست {o.requestId} · {o.unitPriceToman.toLocaleString('fa-IR')} تومان</span>
                  <span className="font-bold">{formatOfferStatusFa(o.status)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'pricing' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-w-2xl space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <BadgeDollarSign className="w-5 h-5 text-amber-500" />
            <span>مدیریت قیمت‌گذاری پلکانی و تخفیف عمده</span>
          </h1>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {[
              ['سفارش بالای ۱۰ عدد (٪ تخفیف)', 'min10Discount'],
              ['سفارش بالای ۵۰ عدد (٪ تخفیف)', 'min50Discount'],
              ['سفارش بالای ۱۰۰ عدد (٪ تخفیف)', 'min100Discount'],
            ].map(([label, key]) => (
              <div key={key} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5">
                <label className="block font-semibold">{label}</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={tiers[key as keyof typeof tiers]}
                  onChange={(e) => setTiers((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'import_sources' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Globe className="w-5 h-5 text-amber-500" />
            <span>تأمین‌کنندگان و منابع وارداتی شرکت</span>
          </h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!srcName.trim()) return;
              setImportSources((prev) => [
                ...prev,
                {
                  id: `src_${Date.now()}`,
                  name: srcName.trim(),
                  category: srcCat.trim() || 'تأمین قطعات تخصصی',
                  cadence: srcCadence.trim() || 'سفارش‌گذاری جاری',
                },
              ]);
              setSrcName('');
              setSrcCat('');
              setSrcCadence('');
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60"
          >
            <input type="text" required value={srcName} onChange={(e) => setSrcName(e.target.value)} placeholder="نام تأمین‌کننده یا کارخانه مبدأ" className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs" />
            <input type="text" value={srcCat} onChange={(e) => setSrcCat(e.target.value)} placeholder="حوزه قطعات" className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs" />
            <input type="text" value={srcCadence} onChange={(e) => setSrcCadence(e.target.value)} placeholder="برنامه تأمین (مثلاً ماهانه)" className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs" />
            <button type="submit" className="h-10 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">افزودن منبع واردات</button>
          </form>
          {importSources.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">هنوز منبع یا کارخانه وارداتی ثبت نکرده‌اید.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {importSources.map((src) => (
                <div key={src.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                  <p className="font-bold">{src.name}</p>
                  <p className="text-slate-500">{src.category}</p>
                  <p className="text-emerald-600 font-semibold">{src.cadence}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'taxonomy' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <QrCode className="w-5 h-5 text-amber-500" />
            <span>دسته‌بندی و نگاشت شناسه‌های فنی (OEM / Cross-Reference)</span>
          </h1>
          {parts.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">هنوز قطعه‌ای در بانک شناسه‌های فنی ثبت نشده است.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {parts.map((p) => (
                <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">{p.nameFa}</span>
                  <span className="font-tech text-slate-500">
                    OEM: {p.oemNumber} | معادل‌ها: {(p.crossReferences || []).join(' · ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'sales_reports' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-bold flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-amber-500" />
              <span>گزارش‌های فروش و موجودی</span>
            </h1>
            <button type="button" onClick={handleExportSalesReport} className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer">
              <Download className="w-4 h-4" />
              <span>خروجی اکسل موجودی</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">قطعات پرتقاضای ثبت‌شده</p>
              <p className="text-base font-bold mt-1">{topDemandedParts}</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">شهرهای دارای استعلام فعال</p>
              <p className="text-base font-bold mt-1">{topRequestCities}</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">ارزش کل موجودی ثبت‌شده</p>
              <p className="text-base font-bold mt-1 tabular-nums">
                {inventory.reduce((sum, i) => sum + i.stockQty * (i.wholesalePrice ?? i.retailPrice), 0).toLocaleString('fa-IR')} تومان
              </p>
            </div>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70">
                <tr>
                  <th className="p-3 text-right">قطعه</th>
                  <th className="p-3 text-right">SKU</th>
                  <th className="p-3 text-right">موجودی</th>
                  <th className="p-3 text-right">ارزش موجودی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inventory.map((item) => (
                  <tr key={item.id}>
                    <td className="p-3 font-semibold">{item.partName}</td>
                    <td className="p-3 font-tech text-slate-500">{item.sku}</td>
                    <td className="p-3 tabular-nums">{item.stockQty.toLocaleString('fa-IR')}</td>
                    <td className="p-3 tabular-nums">
                      {(item.stockQty * (item.wholesalePrice ?? item.retailPrice)).toLocaleString('fa-IR')} تومان
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'market_analysis' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
          <div>
            <h1 className="text-lg font-bold flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-amber-500" />
              <span>تحلیل تقاضای بازار قطعات</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              تحلیل این صفحه صرفاً از درخواست‌های خرید باز و داده‌های موجودی واقعی ساخته می‌شود.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">درخواست‌های باز بررسی‌شده</p>
              <p className="text-xl font-extrabold mt-1 tabular-nums">{openRequests.length.toLocaleString('fa-IR')}</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">قطعات پرتلاش</p>
              <p className="text-sm font-bold mt-2">{topDemandedParts}</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">شهرهای فعال تقاضا</p>
              <p className="text-sm font-bold mt-2">{topRequestCities}</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">نرخ پاسخ‌گویی پیشنهادها</p>
              <p className="text-xl font-extrabold mt-1 tabular-nums">{marketMetrics.responseRate.toFixed(1)}٪</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500">روند تقاضای ۷ روزه</p>
              <p className={`text-xl font-extrabold mt-1 tabular-nums ${marketMetrics.trend >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {marketMetrics.trend >= 0 ? '+' : ''}{marketMetrics.trend.toFixed(1)}٪
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                این هفته {marketMetrics.currentWeek} · هفته قبل {marketMetrics.previousWeek}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
              <h2 className="text-sm font-bold">تقاضاهای اخیر با کد فنی</h2>
              {openRequests.filter((r) => r.oemCode).slice(0, 8).map((request) => (
                <div key={request.id} className="flex items-center justify-between gap-3 text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
                  <div>
                    <p className="font-semibold">{request.partName}</p>
                    <p className="font-tech text-slate-500">{request.oemCode}</p>
                  </div>
                  <span className="text-slate-500">{request.city}</span>
                </div>
              ))}
            </section>
            <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
              <h2 className="text-sm font-bold">تقاضای تجمعی بر اساس شهر و OEM</h2>
              {marketMetrics.topCities.map(([city, count]) => (
                <div key={city} className="flex items-center justify-between gap-3 text-xs">
                  <span>{city}</span>
                  <span className="font-bold tabular-nums">{count.toLocaleString('fa-IR')} درخواست</span>
                </div>
              ))}
              {marketMetrics.topOems.map(([oem, count]) => (
                <div key={oem} className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-tech">{oem}</span>
                  <span className="font-bold tabular-nums">{count.toLocaleString('fa-IR')} بار</span>
                </div>
              ))}
            </section>
            <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
              <h2 className="text-sm font-bold">موجودی قابل پاسخ به تقاضا</h2>
              {inventory.filter((item) => item.stockQty > 0).slice(0, 8).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
                  <div>
                    <p className="font-semibold">{item.partName}</p>
                    <p className="font-tech text-slate-500">{item.oemCode || item.sku}</p>
                  </div>
                  <span className="font-bold tabular-nums">{item.stockQty.toLocaleString('fa-IR')} عدد</span>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}

      {activeTab === 'sales_team' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-500" />
            <span>مدیریت تیم فروش سازمانی</span>
          </h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newRepName.trim()) return;
              setSalesTeam((prev) => [...prev, { id: `st_${Date.now()}`, name: newRepName.trim(), unit: newRepUnit.trim() || 'فروش B2B', quota: 'ثبت‌شده' }]);
              setNewRepName('');
              setNewRepUnit('');
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input type="text" required value={newRepName} onChange={(e) => setNewRepName(e.target.value)} placeholder="نام کارشناس فروش" className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs flex-1" />
            <input type="text" value={newRepUnit} onChange={(e) => setNewRepUnit(e.target.value)} placeholder="واحد مسئولیت" className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs flex-1" />
            <button type="submit" className="h-10 px-4 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">افزودن کارشناس</button>
          </form>
          {salesTeam.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">هنوز کارشناسی در تیم فروش ثبت نشده است.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {salesTeam.map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="font-bold">{s.name}</p>
                    <p className="text-slate-500">{s.unit}</p>
                  </div>
                  <span className="font-semibold text-amber-600">{s.quota}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'warehouses' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <MapPin className="w-5 h-5 text-amber-500" />
            <span>مدیریت شعب و انبارهای توزیع ({warehouses.length.toLocaleString('fa-IR')})</span>
          </h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!whName.trim()) return;
              void onCreateWarehouse({
                sellerId: profile.uid,
                name: whName.trim(),
                city: whCity.trim() || 'تهران',
                address: whAddress.trim(),
                managerName: whManager.trim(),
                isActive: true,
              }).then(() => {
                setWhName('');
                setWhAddress('');
                setWhManager('');
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60"
          >
            <input type="text" required placeholder="نام انبار / شعبه" value={whName} onChange={(e) => setWhName(e.target.value)} className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs" />
            <input type="text" required placeholder="شهر" value={whCity} onChange={(e) => setWhCity(e.target.value)} className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs" />
            <input type="text" placeholder="نام مسئول انبار" value={whManager} onChange={(e) => setWhManager(e.target.value)} className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs" />
            <button type="submit" className="h-10 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">ثبت انبار جدید</button>
          </form>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {warehouses.map((w) => (
              <div key={w.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <p className="text-sm font-bold">{w.name}</p>
                <p className="text-slate-500">{w.city} · {w.address || 'نشانی ثبت‌شده'}</p>
                <p className="text-slate-600 dark:text-slate-300">مسئول: {w.managerName || '—'}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'docs' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-amber-500" />
            <span>اسناد واردات، گواهی اصالت و مدارک رسمی</span>
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            وضعیت اعتبارسنجی واردکننده: {profile.businessVerified ? 'واردکننده رسمی تأییدشده' : 'در حال بررسی توسط مدیر سامانه'}
          </p>
        </div>
      )}

      {activeTab === 'ai' && <AIAssistantPanel role="LARGE_SELLER" parts={parts} listings={listings} />}

      {(activeTab === 'profile' || activeTab === 'settings') && (
        <AccountWorkspace
          mode={activeTab}
          profile={profile}
          authEmail={authEmail}
          emailVerified={emailVerified}
          stats={{
            requests: openRequests.length,
            favorites: inventory.length,
            notifications: warehouses.length,
          }}
          onSaveProfile={onSaveProfile}
        />
      )}
    </div>
  );
};
