import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Database,
  Flag,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Users,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { MediaUploadField } from '../../components/MediaUploadField';
import { type LocalUser } from '../../lib/localAuth';
import {
  adminCreateCategory,
  adminCreatePart,
  adminFetchAllListings,
  adminFetchAllReports,
  adminFetchAllUsers,
  adminFetchAuditLogs,
  adminResolveReport,
  adminUpdateListingStatus,
  adminUpdateUserAccount,
} from '../../services/dataService';
import {
  formatAccountStatusFa,
  formatListingStatusFa,
  formatReportStatusFa,
  formatReportTargetFa,
  formatRequestStatusFa,
  formatRoleFa,
} from '../../utils/labels';
import type {
  AuditLogItem,
  Category,
  Listing,
  Part,
  PromotionalAd,
  PurchaseRequest,
  ReportItem,
  UserProfile,
} from '../../types/domain';

interface AdminConsolePageProps {
  yadakimoonAuthUser: LocalUser | null;
  mediaConfigured?: boolean;
  categories: Category[];
  parts: Part[];
  listings: Listing[];
  sellers: UserProfile[];
  requests: PurchaseRequest[];
  ads?: PromotionalAd[];
  onDeleteAd?: (adId: string) => Promise<void>;
  onRefreshData: () => Promise<void>;
  onReturnPublic: () => void;
}

type AdminTab = 'kpis' | 'system' | 'users' | 'catalog' | 'listings' | 'requests' | 'reports' | 'ai_web' | 'audit';

export const AdminConsolePage: React.FC<AdminConsolePageProps> = ({
  yadakimoonAuthUser,
  mediaConfigured = false,
  categories,
  parts,
  listings,
  sellers,
  requests,
  ads = [],
  onDeleteAd,
  onRefreshData,
  onReturnPublic,
}) => {
  // Server-side admin Bearer token lives strictly in React JS memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string>('');
  const [mustChangePassword, setMustChangePassword] = useState(false);

  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState<boolean>(false);
  const [expectedUsername, setExpectedUsername] = useState('admin');

  // Login / Bootstrap form state
  const [usernameInput, setUsernameInput] = useState('admin');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Forced password change form
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  // Console active tab & LocalData admin datasets
  const [activeTab, setActiveTab] = useState<AdminTab>('kpis');
  const [allUsers, setAllUsers] = useState<UserProfile[]>(sellers);
  const [allListings, setAllListings] = useState<Listing[]>(listings);
  const [allReports, setAllReports] = useState<ReportItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [localDataNotice, setLocalDataNotice] = useState('');

  // AI & Web Server Settings
  const [aiEnabled, setAiEnabled] = useState(true);
  const [visionEnabled, setVisionEnabled] = useState(true);
  const [webEnabled, setWebEnabled] = useState(true);
  const [proxyAutoEnabled, setProxyAutoEnabled] = useState(true);
  const [proxyMode, setProxyMode] = useState<'auto' | 'direct'>('auto');
  const [aiRateLimitPerMin, setAiRateLimitPerMin] = useState(20);
  const [systemPromptOverride, setSystemPromptOverride] = useState('');
  const [geminiModel, setGeminiModel] = useState('');
  const [availableGeminiModels, setAvailableGeminiModels] = useState<string[]>([]);
  const [yadakimoonAIConfigured, setYadakimoonAIConfigured] = useState(false);
  const [serverLogs, setServerLogs] = useState<Array<{ id: string; event: string; detail: string; createdAt: number }>>([]);
  const [systemStatus, setSystemStatus] = useState<{
    database: 'ok' | 'error';
    aiConfigured: boolean;
    webEnabled: boolean;
    searchApiConfigured: boolean;
    searchProviders: Array<{ id: string; host: string; priority: number; attempts: number; successes: number; failures: number; latencyMs: number | null; lastError: string }>;
    checkedAt: number;
  } | null>(null);
  const [configSavedMsg, setConfigSavedMsg] = useState('');
  const [diagnosticsLoading, setDiagnosticsLoading] = useState(false);
  const [diagnosticsMsg, setDiagnosticsMsg] = useState('');
  const [serviceDiagnostics, setServiceDiagnostics] = useState<{
    checkedAt: number;
    backend: { ok: boolean; apiReachable: boolean };
    database: { ok: boolean; latencyMs: number | null; version?: string; error: string };
    gemini: {
      configured: boolean;
      reachable: boolean;
      activeModel: string;
      availableModels: string[];
      testSucceeded?: boolean;
      latencyMs: number | null;
      errorCode: string;
      error: string;
    };
    web: { enabled: boolean; reachable: boolean; latencyMs: number | null; errorCode: string; error: string };
    providers: Array<{ id: string; host: string; priority: number; attempts: number; successes: number; failures: number; latencyMs: number | null; lastError: string }>;
    proxy: { autoEnabled: boolean; mode: 'auto' | 'direct'; nodes: Array<{ id: string; host: string; healthy: boolean | null; latencyMs: number | null }> };
  } | null>(null);
  const [proxyTestMsg, setProxyTestMsg] = useState('');
  const [proxyTesting, setProxyTesting] = useState(false);
  const [proxyStatus, setProxyStatus] = useState<{
    autoEnabled: boolean;
    mode: 'auto' | 'direct';
    direct: {
      healthy: boolean | null;
      latencyMs: number | null;
      failures: number;
      successes: number;
      lastChecked: number | null;
      lastError: string;
    };
    nodes: Array<{
      id: string;
      host: string;
      protocol: string;
      healthy: boolean | null;
      latencyMs: number | null;
      failures: number;
      successes: number;
      lastChecked: number | null;
      lastError: string;
    }>;
  }>({
    autoEnabled: true,
    mode: 'auto',
    direct: { healthy: null, latencyMs: null, failures: 0, successes: 0, lastChecked: null, lastError: '' },
    nodes: [],
  });

  // Create Part / Category forms
  const [newPartName, setNewPartName] = useState('');
  const [newPartOem, setNewPartOem] = useState('');
  const [newPartBrand, setNewPartBrand] = useState('');
  const [newPartCat, setNewPartCat] = useState(categories[0]?.id || 'cat_passenger');
  const [newPartImageUrl, setNewPartImageUrl] = useState('');
  const [newCatFa, setNewCatFa] = useState('');
  const [newCatEn, setNewCatEn] = useState('');

  useEffect(() => {
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((data) => {
        setConfigured(Boolean(data.configured));
        if (data.expectedUsername) {
          setExpectedUsername(data.expectedUsername);
          setUsernameInput(data.expectedUsername);
        }
      })
      .catch(() => {
        setAuthError('خطا در بررسی وضعیت احراز هویت مدیر.');
      })
      .finally(() => setStatusLoading(false));
  }, []);

  const loadServerAiConfig = async (token: string) => {
    try {
      const [res, statusRes] = await Promise.all([
        fetch('/api/admin/ai-config', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/system-status', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (!res.ok) return;
      const data = await res.json();
      if (data.config) {
        setAiEnabled(Boolean(data.config.aiEnabled));
        setVisionEnabled(Boolean(data.config.visionEnabled));
        setWebEnabled(Boolean(data.config.webEnabled));
        setProxyAutoEnabled(data.config.proxyAutoEnabled !== false);
        setProxyMode(data.config.proxyMode === 'direct' ? 'direct' : 'auto');
        setAiRateLimitPerMin(Number(data.config.aiRateLimitPerMin || 20));
        setSystemPromptOverride(String(data.config.systemPromptOverride || ''));
        setGeminiModel(String(data.config.geminiModel || ''));
      }
      setYadakimoonAIConfigured(Boolean(data.yadakimoonAIConfigured));
      setProxyStatus(data.proxyStatus || {
        autoEnabled: true,
        mode: 'auto',
        direct: { healthy: null, latencyMs: null, failures: 0, successes: 0, lastChecked: null, lastError: '' },
        nodes: [],
      });
      setServerLogs(data.securityLogs || []);
      if (statusRes.ok) {
        const statusData = await statusRes.json();
        setSystemStatus({
          database: statusData.database === 'ok' ? 'ok' : 'error',
          aiConfigured: Boolean(statusData.aiConfigured),
          webEnabled: Boolean(statusData.webEnabled),
          searchApiConfigured: Boolean(statusData.searchApiConfigured),
          searchProviders: statusData.searchProviders || [],
          checkedAt: Number(statusData.checkedAt || Date.now()),
        });
        setProxyStatus(statusData.proxy || proxyStatus);
        setServerLogs(statusData.events || data.securityLogs || []);
      }
    } catch {
      // ignore transient error
    }
  };

  const loadLocalData = async () => {
    if (!yadakimoonAuthUser) {
      setLocalDataNotice('برای خواندن و ویرایش داده‌های مدیریتی، ابتدا با حساب کاربری یدکیمون وارد شوید.');
      return;
    }
    try {
      const [u, l, r, logs] = await Promise.all([
        adminFetchAllUsers(),
        adminFetchAllListings(),
        adminFetchAllReports(),
        adminFetchAuditLogs(),
      ]);
      if (u.length > 0) setAllUsers(u);
      if (l.length > 0) setAllListings(l);
      setAllReports(r);
      setAuditLogs(logs);
      setLocalDataNotice('');
    } catch {
      setLocalDataNotice(
        'حساب YadakimoonAuth فعلی دسترسی مدیر LocalData ندارد یا قوانین هنوز همگام نشده‌اند. (تنظیمات سرور همچنان در دسترس است)',
      );
    }
  };

  const handleBootstrapOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    const endpoint = configured ? '/api/admin/login' : '/api/admin/bootstrap';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput.trim(), password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'احراز هویت ناموفق بود.');
      } else {
        setAdminToken(data.token);
        setAdminUsername(data.username);
        setMustChangePassword(Boolean(data.mustChangePassword));
        setConfigured(true);
        setCurrentPw(passwordInput);
        setPasswordInput('');
        void loadServerAiConfig(data.token);
        void loadLocalData();
      }
    } catch {
      setAuthError('خطا در اتصال به سرور مدیریت.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setPwMsg('');
    const res = await fetch('/api/admin/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
    });
    const data = await res.json();
    if (!res.ok) {
      setPwMsg(data.error || 'خطا در تغییر رمز عبور');
    } else {
      setMustChangePassword(false);
      setPwMsg('رمز عبور مدیر با موفقیت تغییر یافت.');
      setNewPw('');
    }
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setConfigSavedMsg('');
    const res = await fetch('/api/admin/ai-config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        aiEnabled,
        visionEnabled,
        webEnabled,
        proxyAutoEnabled,
        proxyMode,
        aiRateLimitPerMin,
        systemPromptOverride,
        geminiModel,
      }),
    });
    if (res.ok) {
      setConfigSavedMsg('تنظیمات هوش مصنوعی و جست‌وجوی وب در سرور ذخیره شد.');
      void loadServerAiConfig(adminToken);
    }
  };

  const handleTestProxyNodes = async () => {
    if (!adminToken) return;
    setProxyTesting(true);
    setProxyTestMsg('');
    try {
      const res = await fetch('/api/admin/proxy-test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تست پروکسی ناموفق بود.');
      setProxyStatus((current) => ({ ...current, nodes: data.results || [] }));
      setProxyTestMsg('تست سلامت نودها انجام شد.');
    } catch (error) {
      setProxyTestMsg(error instanceof Error ? error.message : 'تست سلامت نودها ناموفق بود.');
    } finally {
      setProxyTesting(false);
    }
  };

  const handleRunServiceDiagnostics = async () => {
    if (!adminToken) return;
    setDiagnosticsLoading(true);
    setDiagnosticsMsg('');
    try {
      const res = await fetch('/api/admin/service-diagnostics', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'بررسی سرویس‌ها ناموفق بود.');
      setServiceDiagnostics(data);
      setAvailableGeminiModels(
        (data.gemini?.availableModels || []).map((model: string) => model.replace(/^models\//, '')),
      );
      if (data.gemini?.activeModel) setGeminiModel(data.gemini.activeModel);
      setDiagnosticsMsg('بررسی واقعی سرویس‌ها انجام شد.');
    } catch (error) {
      setDiagnosticsMsg(error instanceof Error ? error.message : 'بررسی سرویس‌ها ناموفق بود.');
    } finally {
      setDiagnosticsLoading(false);
    }
  };

  if (statusLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6 text-sm">
        در حال بررسی وضعیت امنیتی کنسول مدیریت...
      </div>
    );
  }

  if (!adminToken) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-7 space-y-6 shadow-2xl">
          <div className="flex items-center justify-between">
            <BrandLogo size="sm" />
            <span className="text-xs font-tech text-amber-400 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" />
              /admin
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-bold">
              {configured ? 'ورود امن مدیر سامانه یدکیمون' : 'راه‌اندازی اولیه حساب مدیر'}
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              {configured
                ? `برای ورود، نام کاربری (${expectedUsername}) و رمز عبور مدیر سرور را وارد کنید.`
                : 'متغیر ADMIN_INITIAL_PASSWORD در سرور تنظیم نشده است. یک‌بار رمز عبور اولیه را برای ایجاد حساب مدیر تعیین کنید.'}
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleBootstrapOrLogin(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">نام کاربری مدیر</label>
              <input
                type="text"
                required
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-800 border border-slate-700 text-sm font-tech text-white outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {configured ? 'رمز عبور مدیر' : 'تعریف رمز عبور جدید (حداقل ۸ کاراکتر)'}
              </label>
              <input
                type="password"
                required
                minLength={configured ? 1 : 8}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="submit"
              disabled={authBusy}
              className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer disabled:opacity-50"
            >
              {configured ? 'ورود به کنسول مدیریت' : 'ثبت حساب مدیر و ورود'}
            </button>
          </form>

          <button
            type="button"
            onClick={onReturnPublic}
            className="w-full text-center text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            بازگشت به صفحه عمومی یدکیمون
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Admin Sidebar */}
      <aside className="lg:w-68 bg-slate-900 border-b lg:border-b-0 lg:border-l border-slate-800 p-4 flex flex-col justify-between gap-4">
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <BrandLogo size="sm" />
            <span className="text-[11px] font-tech text-amber-400">ADMIN</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-800/70 text-xs space-y-1">
            <p className="font-bold text-white">مدیر فعال: {adminUsername}</p>
            <p className="text-slate-400 truncate">
              YadakimoonAuth: {yadakimoonAuthUser?.email || 'متصل نیست'}
            </p>
          </div>

          <nav className="grid grid-cols-2 lg:grid-cols-1 gap-1.5 text-xs">
            {(
              [
                ['kpis', 'داشبورد کلان سامانه', Activity],
                ['system', 'وضعیت سرویس‌ها و شبکه', Activity],
                ['users', 'مدیریت کاربران و تایید کسب‌وکار', Users],
                ['catalog', 'بانک قطعات و دسته‌بندی‌ها', Database],
                ['listings', 'نظارت آگهی‌های ۲۴ ساعته', Tag],
                ['requests', 'درخواست‌های خرید و RFQ', ShieldCheck],
                ['reports', 'گزارش‌های تخلف و پشتیبانی', Flag],
                ['ai_web', 'تنظیمات هوش مصنوعی و جست‌وجوی وب', Bot],
                ['audit', 'لاگ‌های ممیزی و امنیت', KeyRound],
              ] as Array<[AdminTab, string, React.ComponentType<{ className?: string }>]>
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`px-3 py-2.5 rounded-xl text-right flex items-center gap-2 transition-colors cursor-pointer ${
                  activeTab === id
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="space-y-2 border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={onReturnPublic}
            className="w-full py-2 rounded-xl border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            نمای عمومی سایت
          </button>
          <button
            type="button"
            onClick={() => setAdminToken(null)}
            className="w-full py-2 rounded-xl bg-rose-950/60 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>خروج از کنسول مدیر</span>
          </button>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <main className="flex-1 p-5 lg:p-8 space-y-6 overflow-x-hidden">
        {mustChangePassword && (
          <form onSubmit={(e) => void handleChangePassword(e)} className="rounded-2xl bg-amber-950/50 border border-amber-700 p-5 space-y-3">
            <p className="text-sm font-bold text-amber-300">
              تغییر اجباری رمز عبور اولیه: لطفاً رمز پیش‌فرض سرور را به یک رمز اختصاصی تغییر دهید.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="password"
                required
                minLength={8}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="رمز عبور جدید (حداقل ۸ کاراکتر)"
                className="flex-1 h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs"
              />
              <button type="submit" className="h-10 px-4 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
                ثبت رمز جدید
              </button>
            </div>
            {pwMsg && <p className="text-xs text-emerald-300">{pwMsg}</p>}
          </form>
        )}

        {localDataNotice && (
          <div className="rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 text-xs text-amber-300">
            {localDataNotice}
          </div>
        )}

        {activeTab === 'kpis' && (
          <div className="space-y-6">
            <h1 className="text-xl font-bold">نمای کلی سلامت و شاخص‌های پلتفرم Yadakimoon</h1>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['کاربران و فروشندگان', allUsers.length],
                ['قطعات بانک شناسه‌ها', parts.length],
                ['آگهی‌های ثبت‌شده', allListings.length],
                ['درخواست‌های خرید و RFQ', requests.length],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
                  <p className="text-xs text-slate-400">{label}</p>
                  <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{Number(val).toLocaleString('fa-IR')}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'system' && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
              <h1 className="text-lg font-bold">وضعیت سرویس‌ها و سلامت شبکه</h1>
              <p className="text-xs text-slate-400 mt-1">
                وضعیت زیر مستقیماً از MySQL، تنظیمات سرور و مسیرهای اتصال خوانده می‌شود.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {[
                ['پایگاه داده', systemStatus?.database === 'ok' ? 'متصل و پاسخگو' : 'عدم پاسخ یا خطا', systemStatus?.database === 'ok'],
                ['دستیار هوشمند', serviceDiagnostics?.gemini.configured ? (serviceDiagnostics.gemini.testSucceeded ? 'پاسخ واقعی موفق' : serviceDiagnostics.gemini.error) : 'کلید سرور تنظیم نشده', serviceDiagnostics?.gemini.testSucceeded || false],
                ['جست‌وجوی وب', serviceDiagnostics?.web.reachable ? 'DuckDuckGo پاسخگو' : serviceDiagnostics?.web.error || 'هنوز بررسی نشده', serviceDiagnostics?.web.reachable || false],
                ['ارائه‌دهنده جست‌وجوی جایگزین', systemStatus?.searchApiConfigured ? 'آدرس API پیکربندی‌شده' : 'پیکربندی نشده؛ DuckDuckGo استفاده می‌شود', systemStatus?.searchApiConfigured],
                ['مسیرهای پروکسی', proxyStatus.nodes.length > 0 ? `${proxyStatus.nodes.length} مسیر ثبت‌شده` : 'هیچ مسیر مجاز ثبت نشده', proxyStatus.nodes.length > 0],
              ].map(([label, value, healthy]) => (
                <div key={String(label)} className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                  <p className="text-xs text-slate-400">{label}</p>
                  <p className={`text-sm font-bold mt-2 ${healthy ? 'text-emerald-400' : 'text-amber-300'}`}>{value}</p>
                </div>
              ))}
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold">Service Diagnostics</h2>
                <p className="text-xs text-slate-400 mt-1">
                  بررسی واقعی Backend، MySQL، Gemini، DuckDuckGo و ارائه‌دهندگان جست‌وجو.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRunServiceDiagnostics()}
                disabled={diagnosticsLoading}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold disabled:opacity-50"
              >
                {diagnosticsLoading ? 'در حال بررسی...' : 'بررسی مجدد سرویس‌ها'}
              </button>
            </div>
            {diagnosticsMsg && <p className="text-xs text-amber-300">{diagnosticsMsg}</p>}
            {serviceDiagnostics && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 text-xs space-y-2">
                  <h3 className="text-sm font-bold">Gemini API</h3>
                  <p className={serviceDiagnostics.gemini.testSucceeded ? 'text-emerald-400' : 'text-rose-300'}>
                    {serviceDiagnostics.gemini.testSucceeded ? 'پاسخ واقعی دریافت شد' : serviceDiagnostics.gemini.error}
                  </p>
                  <p className="text-slate-400">
                    مدل فعال: <span className="font-tech">{serviceDiagnostics.gemini.activeModel || 'انتخاب نشده'}</span>
                  </p>
                  <p className="text-slate-400">
                    تأخیر: {serviceDiagnostics.gemini.latencyMs ? `${serviceDiagnostics.gemini.latencyMs} ms` : 'نامشخص'} ·
                    {' '}کد خطا: {serviceDiagnostics.gemini.errorCode || 'none'}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 text-xs space-y-2">
                  <h3 className="text-sm font-bold">Web Search / DuckDuckGo</h3>
                  <p className={serviceDiagnostics.web.reachable ? 'text-emerald-400' : 'text-rose-300'}>
                    {serviceDiagnostics.web.reachable ? 'اتصال واقعی موفق بود' : serviceDiagnostics.web.error}
                  </p>
                  <p className="text-slate-400">
                    تأخیر: {serviceDiagnostics.web.latencyMs ? `${serviceDiagnostics.web.latencyMs} ms` : 'نامشخص'} ·
                    {' '}کد خطا: {serviceDiagnostics.web.errorCode || 'none'}
                  </p>
                  <p className="text-slate-400">
                    ارائه‌دهندگان جایگزین: {serviceDiagnostics.providers.length.toLocaleString('fa-IR')}
                  </p>
                </div>
              </div>
            )}
            {systemStatus?.searchProviders && systemStatus.searchProviders.length > 0 && (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
                <h2 className="text-sm font-bold">عملکرد ارائه‌دهندگان جست‌وجو</h2>
                {systemStatus.searchProviders.map((provider) => (
                  <div key={provider.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-tech">{provider.host}</span>
                      <span className="text-slate-400">اولویت {provider.priority + 1}</span>
                    </div>
                    <p className="text-slate-400 mt-1">
                      تلاش {provider.attempts} · موفق {provider.successes} · شکست {provider.failures} ·
                      تأخیر {provider.latencyMs ? `${provider.latencyMs} ms` : 'نامشخص'}
                    </p>
                    {provider.lastError && <p className="text-rose-300 mt-1">{provider.lastError}</p>}
                  </div>
                ))}
              </div>
            )}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <h2 className="text-sm font-bold">آخرین گزارش‌های خطا و عملکرد</h2>
              {serverLogs.length === 0 ? (
                <p className="text-xs text-slate-400">گزارش خطای جدیدی ثبت نشده است.</p>
              ) : (
                serverLogs.slice(0, 12).map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-amber-300">{log.event}</span>
                      <span className="text-slate-500">{new Date(log.createdAt).toLocaleString('fa-IR')}</span>
                    </div>
                    <p className="text-slate-400 mt-1 break-words">{log.detail || 'جزئیات ثبت نشده.'}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'users' && (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h1 className="text-lg font-bold">مدیریت کاربران، نقش‌ها و تأیید اعتبار کسب‌وکارها</h1>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 px-2">نام / کسب‌وکار</th>
                    <th className="py-2.5 px-2">نقش</th>
                    <th className="py-2.5 px-2">وضعیت حساب</th>
                    <th className="py-2.5 px-2">تأیید تجاری</th>
                    <th className="py-2.5 px-2">اقدام</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {allUsers.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-3 px-2 font-bold">{u.businessName || u.displayName}</td>
                      <td className="py-3 px-2">{formatRoleFa(u.role)}</td>
                      <td className="py-3 px-2">{formatAccountStatusFa(u.accountStatus)}</td>
                      <td className="py-3 px-2">{u.businessVerified ? 'تأییدشده' : 'در انتظار'}</td>
                      <td className="py-3 px-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (!yadakimoonAuthUser) return;
                            void adminUpdateUserAccount(
                              u.uid,
                              { businessVerified: !u.businessVerified, accountStatus: 'ACTIVE' },
                              yadakimoonAuthUser.uid,
                              yadakimoonAuthUser.email || adminUsername,
                            ).then(() => loadLocalData());
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer"
                        >
                          {u.businessVerified ? 'لغو تایید' : 'تایید کسب‌وکار'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!yadakimoonAuthUser) return;
                            void adminUpdateUserAccount(
                              u.uid,
                              { accountStatus: u.accountStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED' },
                              yadakimoonAuthUser.uid,
                              yadakimoonAuthUser.email || adminUsername,
                            ).then(() => loadLocalData());
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-700 text-rose-300 cursor-pointer"
                        >
                          {u.accountStatus === 'SUSPENDED' ? 'رفع تعلیق' : 'تعلیق'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'catalog' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!yadakimoonAuthUser || !newPartName.trim() || !newPartOem.trim()) return;
                void adminCreatePart(
                  {
                    nameFa: newPartName.trim(),
                    nameEn: newPartName.trim(),
                    brand: newPartBrand.trim() || 'OEM',
                    categoryId: newPartCat,
                    oemNumber: newPartOem.trim(),
                    imageUrl: newPartImageUrl.trim() || undefined,
                  },
                  yadakimoonAuthUser.uid,
                  yadakimoonAuthUser.email || adminUsername,
                ).then(() => {
                  setNewPartName('');
                  setNewPartOem('');
                  setNewPartBrand('');
                  setNewPartImageUrl('');
                  void onRefreshData();
                });
              }}
              className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3"
            >
              <h2 className="text-base font-bold flex items-center gap-2">
                <Plus className="w-4 h-4 text-amber-400" />
                <span>افزودن قطعه به بانک شناسه‌های فنی</span>
              </h2>
              <input type="text" required placeholder="نام فارسی قطعه" value={newPartName} onChange={(e) => setNewPartName(e.target.value)} className="w-full h-10 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs" />
              <input type="text" required placeholder="شماره OEM" value={newPartOem} onChange={(e) => setNewPartOem(e.target.value)} className="w-full h-10 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs font-tech" />
              <input type="text" placeholder="برند" value={newPartBrand} onChange={(e) => setNewPartBrand(e.target.value)} className="w-full h-10 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs" />
              <select value={newPartCat} onChange={(e) => setNewPartCat(e.target.value)} className="w-full h-10 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs">
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.nameFa}</option>
                ))}
              </select>
              {yadakimoonAuthUser && (
                <MediaUploadField
                  scope="part"
                  label="تصویر مرجع قطعه (YadakimoonMedia Storage)"
                  valueUrl={newPartImageUrl}
                  onChangeUrl={(url) => setNewPartImageUrl(url)}
                  allowVideo={false}
                  mediaConfigured={mediaConfigured}
                />
              )}
              <button type="submit" disabled={!yadakimoonAuthUser} className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs disabled:opacity-40 cursor-pointer">
                ثبت قطعه در LocalData
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!yadakimoonAuthUser || !newCatFa.trim()) return;
                void adminCreateCategory(
                  {
                    nameFa: newCatFa.trim(),
                    nameEn: newCatEn.trim() || newCatFa.trim(),
                    sortOrder: categories.length + 1,
                    isActive: true,
                  },
                  yadakimoonAuthUser.uid,
                  yadakimoonAuthUser.email || adminUsername,
                ).then(() => {
                  setNewCatFa('');
                  setNewCatEn('');
                  void onRefreshData();
                });
              }}
              className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3"
            >
              <h2 className="text-base font-bold">ایجاد دسته‌بندی تخصصی جدید</h2>
              <input type="text" required placeholder="نام فارسی دسته‌بندی" value={newCatFa} onChange={(e) => setNewCatFa(e.target.value)} className="w-full h-10 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs" />
              <input type="text" placeholder="نام انگلیسی" value={newCatEn} onChange={(e) => setNewCatEn(e.target.value)} className="w-full h-10 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs font-tech" />
              <button type="submit" disabled={!yadakimoonAuthUser} className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs disabled:opacity-40 cursor-pointer">
                ثبت دسته‌بندی
              </button>
            </form>
          </div>
        )}

        {activeTab === 'listings' && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
              <h1 className="text-lg font-bold">نظارت و تعدیل آگهی‌های ۲۴ ساعته</h1>
              {allListings.length === 0 ? (
                <p className="text-xs text-slate-400">آگهی فعالی ثبت نشده است.</p>
              ) : (
                <div className="divide-y divide-slate-800 text-xs">
                  {allListings.map((l) => (
                    <div key={l.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold">{l.title}</p>
                        <p className="text-slate-400">{l.sellerName} · وضعیت: {formatListingStatusFa(l.status)}</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (!yadakimoonAuthUser) return;
                            void adminUpdateListingStatus(l.id, 'ACTIVE', yadakimoonAuthUser.uid, yadakimoonAuthUser.email || adminUsername).then(
                              () => loadLocalData(),
                            );
                          }}
                          className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          تایید / فعال
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!yadakimoonAuthUser) return;
                            void adminUpdateListingStatus(l.id, 'REJECTED', yadakimoonAuthUser.uid, yadakimoonAuthUser.email || adminUsername).then(
                              () => loadLocalData(),
                            );
                          }}
                          className="px-3 py-1 rounded-lg bg-rose-700 text-white font-semibold cursor-pointer"
                        >
                          رد آگهی
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">تبلیغات رسانه‌ای ثبت‌شده در YadakimoonMedia ({ads.length.toLocaleString('fa-IR')})</h2>
                <span className="text-[11px] font-tech text-slate-400">
                  YadakimoonMedia: {mediaConfigured ? 'Connected' : 'Secrets Pending'}
                </span>
              </div>
              {ads.length === 0 ? (
                <p className="text-xs text-slate-400">تبلیغ رسانه‌ای فعالی ثبت نشده است.</p>
              ) : (
                <div className="divide-y divide-slate-800 text-xs">
                  {ads.map((ad) => (
                    <div key={ad.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold">{ad.title}</p>
                        <p className="text-slate-400">{ad.sellerName} · {ad.city} · {ad.mediaType}</p>
                      </div>
                      {onDeleteAd && (
                        <button
                          type="button"
                          onClick={() => void onDeleteAd(ad.id)}
                          className="px-3 py-1 rounded-lg bg-rose-700 text-white font-semibold cursor-pointer"
                        >
                          حذف تبلیغ
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h1 className="text-lg font-bold">پایش درخواست‌های خرید و RFQها ({requests.length.toLocaleString('fa-IR')})</h1>
            <div className="divide-y divide-slate-800 text-xs">
              {requests.map((r) => (
                <div key={r.id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="font-bold">{r.partName}</p>
                    <p className="text-slate-400">{r.buyerName} · {r.city} · تعداد {r.quantity}</p>
                  </div>
                  <span className="text-amber-400 font-bold">{formatRequestStatusFa(r.status)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'reports' && (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h1 className="text-lg font-bold">رسیدگی به گزارش‌های تخلف ({allReports.length.toLocaleString('fa-IR')})</h1>
            {allReports.length === 0 ? (
              <p className="text-xs text-slate-400">گزارش تخلف بازی ثبت نشده است.</p>
            ) : (
              <div className="divide-y divide-slate-800 text-xs">
                {allReports.map((rep) => (
                  <div key={rep.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold">{rep.reason}</p>
                      <p className="text-slate-400">{formatReportTargetFa(rep.targetType)} · {rep.targetId} · {formatReportStatusFa(rep.status)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!yadakimoonAuthUser) return;
                        void adminResolveReport(rep.id, 'RESOLVED', 'بررسی و اقدام شد', yadakimoonAuthUser.uid, yadakimoonAuthUser.email || adminUsername).then(
                          () => loadLocalData(),
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer"
                    >
                      بستن گزارش
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'ai_web' && (
          <form onSubmit={(e) => void handleSaveAiConfig(e)} className="rounded-2xl bg-slate-900 border border-slate-800 p-6 max-w-2xl space-y-4">
            <h1 className="text-lg font-bold">تنظیمات دستیار هوشمند (YadakimoonAI) و جست‌وجوی وب (Web)</h1>
            <p className="text-xs text-slate-400">
              وضعیت کلید YADAKIMOON_AI_API_KEY در سرور: {yadakimoonAIConfigured ? 'پیکربندی‌شده و آماده' : 'در Secrets سرور تنظیم نشده است'}
            </p>
            {configSavedMsg && (
              <p className="text-xs text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                {configSavedMsg}
              </p>
            )}
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={aiEnabled} onChange={(e) => setAiEnabled(e.target.checked)} />
              <span>فعال بودن دستیار هوشمند یدکیمون</span>
            </label>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={visionEnabled} onChange={(e) => setVisionEnabled(e.target.checked)} />
              <span>فعال بودن تحلیل تصویر قطعات</span>
            </label>
            <label className="block text-xs text-slate-300 space-y-1">
              <span>مدل فعال Gemini</span>
              {availableGeminiModels.length > 0 ? (
                <select
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700"
                >
                  {availableGeminiModels.map((model) => (
                    <option key={model} value={model}>{model}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 font-tech"
                  placeholder="پس از بررسی سرویس، مدل قابل دسترس نمایش داده می‌شود"
                />
              )}
              <span className="text-[11px] text-slate-400">
                مدل فقط از لیست واقعی API کلید فعلی انتخاب می‌شود؛ نام حدسی ذخیره نمی‌شود.
              </span>
            </label>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={webEnabled} onChange={(e) => setWebEnabled(e.target.checked)} />
              <span>فعال بودن لایه جست‌وجوی وب بومی</span>
            </label>
            <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">پروکسی خودکار و چرخش هوشمند</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    نودها بدون نمایش اطلاعات حساس تست، رتبه‌بندی و در خطاهای اتصال جایگزین می‌شوند.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleTestProxyNodes()}
                  disabled={proxyTesting}
                  className="px-4 py-2 rounded-xl border border-slate-600 text-xs font-semibold disabled:opacity-50"
                >
                  {proxyTesting ? 'در حال تست...' : 'تست سریع سلامت'}
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={proxyAutoEnabled}
                  onChange={(e) => setProxyAutoEnabled(e.target.checked)}
                />
                <span>فعال بودن سوئیچ خودکار در خطا، 403، 429 و تایم‌اوت</span>
              </label>
              <label className="block text-xs text-slate-300 space-y-1">
                <span>حالت اتصال مدیریت‌شده</span>
                <select
                  value={proxyMode}
                  onChange={(e) => setProxyMode(e.target.value as 'auto' | 'direct')}
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700"
                >
                  <option value="auto">انتخاب خودکار مسیر سالم و سریع</option>
                  <option value="direct">اتصال مستقیم بدون پروکسی</option>
                </select>
              </label>
              {proxyTestMsg && <p className="text-xs text-amber-300">{proxyTestMsg}</p>}
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-700 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span>اتصال مستقیم</span>
                  <span className={proxyStatus.direct.healthy ? 'text-emerald-400' : proxyStatus.direct.healthy === false ? 'text-rose-400' : 'text-slate-400'}>
                    {proxyStatus.direct.healthy ? 'سالم' : proxyStatus.direct.healthy === false ? 'ناموفق' : 'آزمون‌نشده'}
                  </span>
                </div>
                <p className="text-slate-400 mt-1">
                  تأخیر {proxyStatus.direct.latencyMs ? `${proxyStatus.direct.latencyMs} ms` : 'نامشخص'} ·
                  {' '}موفق {proxyStatus.direct.successes} · شکست {proxyStatus.direct.failures}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {proxyStatus.nodes.length === 0 ? (
                  <p className="text-xs text-slate-400 sm:col-span-2">
                    نود پروکسی از تنظیمات سرور ثبت نشده است؛ اتصال مستقیم در اولویت باقی می‌ماند.
                  </p>
                ) : (
                  proxyStatus.nodes.map((node) => (
                    <div key={node.id} className="p-3 rounded-xl bg-slate-900 border border-slate-700 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-tech truncate">{node.host}</span>
                        <span className={node.healthy ? 'text-emerald-400' : node.healthy === false ? 'text-rose-400' : 'text-slate-400'}>
                          {node.healthy ? 'سالم' : node.healthy === false ? 'ناموفق' : 'آزمون‌نشده'}
                        </span>
                      </div>
                      <p className="text-slate-400">
                        {node.protocol} · {node.latencyMs ? `${node.latencyMs} ms` : 'بدون تأخیر'} · شکست {node.failures}
                      </p>
                      {node.lastError && <p className="text-rose-300 line-clamp-2">{node.lastError}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">سقف درخواست AI در دقیقه (Rate Limit به ازای هر IP)</label>
              <input type="number" min={1} max={120} value={aiRateLimitPerMin} onChange={(e) => setAiRateLimitPerMin(Number(e.target.value))} className="w-40 h-10 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs tabular-nums" />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">دستورالعمل تکمیلی پرامپت سیستم</label>
              <textarea rows={3} value={systemPromptOverride} onChange={(e) => setSystemPromptOverride(e.target.value)} className="w-full p-3 rounded-xl bg-slate-800 border border-slate-700 text-xs" />
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer">
              ذخیره پیکربندی سرور
            </button>
          </form>
        )}

        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <h1 className="text-lg font-bold">رویدادهای امنیتی سرور مدیریت</h1>
              <div className="divide-y divide-slate-800 text-xs">
                {serverLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-tech text-amber-400 ml-2">{log.event}</span>
                      <span>{log.detail}</span>
                    </div>
                    <span className="text-slate-400 tabular-nums">{new Date(log.createdAt).toLocaleTimeString('fa-IR')}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <h2 className="text-base font-bold">لاگ ممیزی LocalData</h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-slate-400">موردی در ممیزی LocalData یافت نشد.</p>
              ) : (
                <div className="divide-y divide-slate-800 text-xs">
                  {auditLogs.map((a) => (
                    <div key={a.id} className="py-2.5 flex items-center justify-between">
                      <span>{a.summary}</span>
                      <span className="text-slate-400 font-tech">{a.action}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
