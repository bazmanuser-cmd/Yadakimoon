import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  Download,
  KeyRound,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import type { UserProfile } from '../types/domain';
import { getAuthHeaders } from '../lib/localAuth';

interface AccountWorkspaceProps {
  mode: 'profile' | 'settings';
  profile: UserProfile;
  authEmail?: string;
  emailVerified?: boolean;
  stats?: {
    requests?: number;
    favorites?: number;
    notifications?: number;
  };
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
}

interface AccountSettings {
  darkMode: boolean;
  notifications: boolean;
  weeklyDigest: boolean;
  aiSuggestions: boolean;
  model: 'fast' | 'balanced' | 'deep';
}

const DEFAULT_SETTINGS: AccountSettings = {
  darkMode: false,
  notifications: true,
  weeklyDigest: false,
  aiSuggestions: true,
  model: 'balanced',
};

export const AccountWorkspace: React.FC<AccountWorkspaceProps> = ({
  mode,
  profile,
  authEmail,
  emailVerified,
  stats,
  onSaveProfile,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [city, setCity] = useState(profile.city || '');
  const [message, setMessage] = useState('');
  const [proxyStatus, setProxyStatus] = useState<{
    autoEnabled: boolean;
    mode: 'auto' | 'direct';
    direct: { healthy: boolean | null; latencyMs: number | null };
    nodes: Array<{ id: string; healthy: boolean | null; latencyMs: number | null }>;
  } | null>(null);
  const [settings, setSettings] = useState<AccountSettings>(() => {
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('ydk_account_settings') || '{}') };
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  useEffect(() => {
    let active = true;
    const loadProxyStatus = async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/proxy/status', { headers });
        if (!res.ok) return;
        const data = await res.json();
        if (active) setProxyStatus(data);
      } catch {
        if (active) setProxyStatus(null);
      }
    };
    void loadProxyStatus();
    return () => {
      active = false;
    };
  }, []);

  const activityStats = useMemo(
    () => [
      ['درخواست‌های ثبت‌شده', stats?.requests ?? 0],
      ['علاقه‌مندی‌ها', stats?.favorites ?? 0],
      ['اعلان‌های حساب', stats?.notifications ?? 0],
      ['معاملات ثبت‌شده', profile.dealCount ?? 0],
    ],
    [profile.dealCount, stats],
  );

  const saveSettings = (patch: Partial<AccountSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    try {
      localStorage.setItem('ydk_account_settings', JSON.stringify(next));
      if (patch.darkMode !== undefined) {
        document.documentElement.classList.toggle('dark', patch.darkMode);
        localStorage.setItem('ydk_theme', patch.darkMode ? 'dark' : 'light');
      }
      setMessage('تنظیمات حساب ذخیره شد.');
    } catch {
      setMessage('ذخیره تنظیمات در مرورگر ممکن نیست.');
    }
  };

  const exportProfile = () => {
    const blob = new Blob([JSON.stringify({ profile, authEmail, exportedAt: new Date().toISOString() }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `yadakimoon-profile-${profile.uid}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (mode === 'profile') {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-gradient-to-l from-amber-500/15 via-white to-white dark:from-amber-500/10 dark:via-slate-900 dark:to-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center">
                <User className="w-7 h-7" />
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">پروفایل من</p>
                <h1 className="text-xl font-bold">{profile.displayName}</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{profile.city || 'شهر ثبت نشده'}</p>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              حساب فعال
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onSaveProfile({ displayName: displayName.trim(), city: city.trim() }).then(() =>
                  setMessage('اطلاعات هویتی ذخیره شد.'),
                );
              }}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              <h2 className="text-base font-bold flex items-center gap-2">
                <User className="w-4 h-4 text-amber-500" />
                مشخصات هویتی و رزومه حساب
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs space-y-1">
                  <span className="font-semibold">نام نمایشی</span>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="font-semibold">شهر فعالیت</span>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </label>
              </div>
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs">
                ذخیره مشخصات
              </button>
            </form>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Activity className="w-4 h-4 text-amber-500" />
                فعالیت‌ها و آمار شخصی
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {activityStats.map(([label, value]) => (
                  <div key={String(label)} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                    <p className="text-lg font-bold tabular-nums">{Number(value).toLocaleString('fa-IR')}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <aside className="lg:col-span-4 space-y-5">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="text-base font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                امنیت نشست و ایمیل
              </h2>
              <div className="text-xs space-y-2">
                <p className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">ایمیل حساب</span>
                  <span className="font-tech truncate">{authEmail || 'ثبت نشده'}</span>
                </p>
                <p className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">وضعیت تأیید</span>
                  <span className={emailVerified ? 'text-emerald-600' : 'text-amber-600'}>
                    {emailVerified ? 'تأیید شده' : 'در انتظار تأیید'}
                  </span>
                </p>
                <p className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">نشست فعلی</span>
                  <span className="text-emerald-600">فعال و محافظت‌شده</span>
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Download className="w-4 h-4 text-amber-500" />
                خروجی و مدیریت اطلاعات
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                نسخه‌ای از مشخصات حساب و داده‌های هویتی قابل‌دانلود را دریافت کنید.
              </p>
              <button
                type="button"
                onClick={exportProfile}
                className="w-full min-h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                دانلود اطلاعات حساب
              </button>
            </div>
          </aside>
        </div>
        {message && <p className="text-xs text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" />{message}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <SlidersHorizontal className="w-5 h-5 text-amber-500" />
          تنظیمات سامانه و حساب
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
          ظاهر، اعلان‌ها، مدل هوش مصنوعی، پروکسی خودکار و تنظیمات پیشرفته را در یک محل مدیریت کنید.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2"><Palette className="w-4 h-4 text-amber-500" />ظاهر و تجربه</h2>
          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs">
            <span>حالت تاریک برنامه</span>
            <input type="checkbox" checked={settings.darkMode} onChange={(e) => saveSettings({ darkMode: e.target.checked })} />
          </label>
          <label className="block text-xs space-y-1">
            <span className="font-semibold">سطح تحلیل دستیار</span>
            <select
              value={settings.model}
              onChange={(e) => saveSettings({ model: e.target.value as AccountSettings['model'] })}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="fast">سریع و کوتاه</option>
              <option value="balanced">متعادل و حرفه‌ای</option>
              <option value="deep">تحلیل عمیق‌تر</option>
            </select>
          </label>
        </section>

        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2"><Bell className="w-4 h-4 text-amber-500" />اعلان‌ها و ایمیل</h2>
          {([
            ['notifications', 'اعلان‌های لحظه‌ای'],
            ['weeklyDigest', 'خلاصه هفتگی ایمیل'],
            ['aiSuggestions', 'پیشنهادهای هوشمند'],
          ] as Array<[keyof AccountSettings, string]>).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={Boolean(settings[key])}
                onChange={(e) => saveSettings({ [key]: e.target.checked })}
              />
            </label>
          ))}
        </section>

        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2"><KeyRound className="w-4 h-4 text-amber-500" />پروکسی و اتصال خودکار</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              <p className="font-bold">
                {proxyStatus
                  ? proxyStatus.mode === 'direct'
                    ? 'حالت اتصال مستقیم'
                    : 'انتخاب خودکار مسیر سالم'
                  : 'در حال بررسی اتصال'}
              </p>
              <p className="mt-1">
                {proxyStatus
                  ? proxyStatus.direct.latencyMs
                    ? `تأخیر اتصال مستقیم ${proxyStatus.direct.latencyMs} ms`
                    : 'وضعیت تأخیر هنوز آزمون نشده است.'
                  : 'وضعیت سرور دریافت می‌شود.'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <p className="font-bold">مسیرهای مجاز</p>
              <p className="mt-1">
                {proxyStatus ? `${proxyStatus.nodes.length.toLocaleString('fa-IR')} مسیر مدیریت‌شده ثبت شده` : 'در انتظار وضعیت سرور'}
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-amber-500" />تنظیمات پیشرفته</h2>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem('ydk_web_saved');
              setMessage('کش جست‌وجو پاک شد.');
            }}
            className="w-full min-h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            پاک‌سازی کش جست‌وجو
          </button>
          <button
            type="button"
            onClick={exportProfile}
            className="w-full min-h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            دانلود نسخه پشتیبان اطلاعات حساب
          </button>
        </section>
      </div>
      {message && <p className="text-xs text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" />{message}</p>}
    </div>
  );
};
