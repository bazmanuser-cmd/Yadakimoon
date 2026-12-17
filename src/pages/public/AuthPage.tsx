import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, LogOut, Mail, Moon, Phone, ShieldCheck, Sun, UserCheck } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import {
  loginWithEmail,
  registerWithEmail,
  requestPhoneOtp,
  resendVerificationEmail,
  resetPasswordByEmail,
  signInWithGoogle,
  type ConfirmationResult,
  type LocalUser,
} from '../../lib/firebase';
import { createOrUpdateUserProfile } from '../../services/firestoreService';
import type { UserProfile, UserRole } from '../../types/domain';

interface AuthPageProps {
  firebaseUser: LocalUser | null;
  existingProfile: UserProfile | null;
  onAuthenticated?: (user: LocalUser) => void;
  onProfileSaved: () => Promise<void>;
  onLogout?: () => void;
  darkMode?: boolean;
  onToggleDark?: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  firebaseUser,
  existingProfile,
  onAuthenticated,
  onProfileSaved,
  onLogout,
  darkMode,
  onToggleDark,
}) => {
  const [authTab, setAuthTab] = useState<'GOOGLE' | 'EMAIL' | 'PHONE' | 'RESET'>('GOOGLE');
  const [emailMode, setEmailMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpConfirm, setOtpConfirm] = useState<ConfirmationResult | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('verify');
    if (!token) return;
    void fetch(`/api/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payload.error || 'تأیید ایمیل ناموفق بود.');
        setStatusMsg('ایمیل شما با موفقیت تأیید شد.');
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'تأیید ایمیل ناموفق بود.'));
  }, []);

  // Role onboarding fields once signed in
  const [role, setRole] = useState<UserRole>(existingProfile?.role ?? 'PRIVATE_CUSTOMER');
  const [displayName, setDisplayName] = useState(existingProfile?.displayName || firebaseUser?.displayName || '');
  const [city, setCity] = useState(existingProfile?.city || 'تهران');
  const [businessName, setBusinessName] = useState(existingProfile?.businessName || '');
  const [businessType, setBusinessType] = useState(existingProfile?.businessType || '');
  const [businessRegNumber, setBusinessRegNumber] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const mapAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return 'این روش ورود در تنظیمات Firebase Console پروژه فعال نشده است. مدیر پروژه می‌تواند از بخش Authentication -> Sign-in method آن را فعال کند.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'پنجره ورود گوگل بسته شد.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'ایمیل یا رمز عبور صحیح نیست.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'این ایمیل قبلاً ثبت شده است. از تب ورود استفاده کنید.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'رمز عبور باید حداقل ۶ کاراکتر باشد.';
    }
    return `خطا در احراز هویت: ${msg}`;
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const user = await signInWithGoogle();
      onAuthenticated?.(user);
      setStatusMsg('ورود با حساب گوگل با موفقیت انجام شد.');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      if (emailMode === 'REGISTER') {
        const user = await registerWithEmail(email.trim(), password);
        onAuthenticated?.(user);
        setStatusMsg(
          user.verificationEmailSent
            ? 'ثبت‌نام انجام شد و ایمیل تأیید برای شما ارسال گردید.'
            : 'ثبت‌نام انجام شد. ارسال ایمیل تأیید نیازمند تنظیم SMTP در سرور است.',
        );
      } else {
        const user = await loginWithEmail(email.trim(), password);
        onAuthenticated?.(user);
        setStatusMsg('ورود با ایمیل انجام شد.');
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await resetPasswordByEmail(email.trim());
      setStatusMsg('لینک بازیابی رمز عبور به ایمیل شما ارسال شد.');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const confirmation = await requestPhoneOtp(phone.trim(), 'recaptcha-container');
      setOtpConfirm(confirmation);
      setStatusMsg('کد یک‌بارمصرف پیامکی ارسال شد.');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpConfirm) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await otpConfirm.confirm(otpCode.trim());
      setStatusMsg('ورود با شماره تلفن تأیید شد.');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!acceptedTerms) {
      setErrorMsg('تأیید قوانین و مقررات یدکیمون الزامی است.');
      return;
    }
    if (!displayName.trim()) {
      setErrorMsg('نام و نام خانوادگی الزامی است.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      await createOrUpdateUserProfile({
        uid: firebaseUser.uid,
        displayName: displayName.trim(),
        role,
        city: city.trim(),
        businessName: businessName.trim(),
        businessType: businessType.trim(),
        email: firebaseUser.email || email,
        phone: contactPhone.trim() || firebaseUser.phoneNumber || '',
        businessRegNumber: businessRegNumber.trim(),
        isNew: !existingProfile,
      });
      await onProfileSaved();
      setStatusMsg('حساب کاربری و نقش تخصصی شما در پایگاه داده ثبت شد.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ذخیره پروفایل');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 lg:p-8 space-y-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <BrandLogo size="md" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white pt-2">
              ورود و احراز هویت در پلتفرم هوشمند یدکیمون
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              دسترسی به جست‌وجو، آگهی‌ها، دستیار هوشمند و پنل‌های تخصصی تنها برای اعضای احرازشده امکان‌پذیر است
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onToggleDark && (
              <button
                type="button"
                onClick={onToggleDark}
                aria-label={darkMode ? 'حالت روشن' : 'حالت تیره'}
                className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
            {firebaseUser && onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج از حساب</span>
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3.5 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3.5 flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{statusMsg}</span>
          </div>
        )}

        {!firebaseUser ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              {[
                ['GOOGLE', 'حساب Google'],
                ['EMAIL', 'ایمیل و رمز'],
                ['PHONE', 'شماره و OTP'],
                ['RESET', 'بازیابی رمز'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setAuthTab(id as typeof authTab);
                    setErrorMsg('');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    authTab === id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {authTab === 'GOOGLE' && (
              <div className="py-4 text-center space-y-4">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  سریع‌ترین و مطمئن‌ترین روش ورود و ثبت‌نام با تأیید آنی هویت از طریق Google OAuth:
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleSignIn()}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span>ادامه با حساب Google</span>
                </button>
              </div>
            )}

            {authTab === 'EMAIL' && (
              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEmailMode('LOGIN')}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                      emailMode === 'LOGIN'
                        ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    ورود به حساب
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmailMode('REGISTER')}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                      emailMode === 'REGISTER'
                        ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    ثبت‌نام جدید + ایمیل تأیید
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">ایمیل</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">رمز عبور</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                  <span>{emailMode === 'REGISTER' ? 'ثبت‌نام و ارسال لینک تأیید' : 'ورود با ایمیل'}</span>
                </button>
              </form>
            )}

            {authTab === 'PHONE' && (
              <div className="space-y-4">
                <div id="recaptcha-container" />
                {!otpConfirm ? (
                  <form onSubmit={(e) => void handleSendOtp(e)} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">شماره موبایل (با کد کشور، مثال: +98912...)</label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+989120000000"
                        className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full h-11 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-sm flex items-center justify-center gap-2"
                    >
                      <Phone className="w-4 h-4" />
                      <span>ارسال کد تایید OTP</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">کد ۶ رقمی پیامک‌شده</label>
                      <input
                        type="text"
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full h-11 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm"
                    >
                      تایید کد و ورود
                    </button>
                  </form>
                )}
              </div>
            )}

            {authTab === 'RESET' && (
              <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">ایمیل حساب کاربری</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-sm flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>ارسال لینک بازیابی رمز عبور</span>
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {!firebaseUser.emailVerified && firebaseUser.email && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3.5 flex items-center justify-between gap-3 text-xs">
                <span>برای فعال‌سازی کامل ثبت آگهی و درخواست خرید، ایمیل خود را تأیید کنید.</span>
                <button
                  type="button"
                  onClick={() =>
                    void resendVerificationEmail()
                      .then(() => setStatusMsg('ایمیل تأیید مجدداً ارسال شد.'))
                      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'ارسال ایمیل ناموفق بود.'))
                  }
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold shrink-0"
                >
                  ارسال مجدد تأیید
                </button>
              </div>
            )}

            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <UserCheck className="w-4 h-4 text-amber-500" />
                <span>{existingProfile ? 'تکمیل / ویرایش اطلاعات حساب کاربری' : 'انتخاب نقش تخصصی و تکمیل ثبت‌نام'}</span>
              </div>

              {!existingProfile && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      ['PRIVATE_CUSTOMER', 'مشتری کوچک (خصوصی)'],
                      ['CORPORATE_CUSTOMER', 'مشتری بزرگ (شرکتی)'],
                      ['SMALL_SELLER', 'فروشنده کوچک (واسطه)'],
                      ['LARGE_SELLER', 'فروشنده بزرگ (واردکننده)'],
                    ] as Array<[UserRole, string]>
                  ).map(([r, label]) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={`p-3 rounded-xl border text-right text-xs font-semibold transition-colors cursor-pointer ${
                        role === r
                          ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">نام و نام خانوادگی</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">شهر</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">شماره تماس (محرمانه در PII)</label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="0912..."
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
                  />
                </div>

                {role !== 'PRIVATE_CUSTOMER' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium mb-1">نام فروشگاه / شرکت</label>
                      <input
                        type="text"
                        required
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">نوع فعالیت تجاری</label>
                      <input
                        type="text"
                        value={businessType}
                        onChange={(e) => setBusinessType(e.target.value)}
                        placeholder="واردکننده / تعمیرگاه مجاز / فروشگاه قطعه"
                        className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">شناسه ملی / ثبت تجاری (برای تأیید مدیر)</label>
                      <input
                        type="text"
                        value={businessRegNumber}
                        onChange={(e) => setBusinessRegNumber(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-tech"
                      />
                    </div>
                  </>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                />
                <span>قوانین، مقررات و سیاست حفظ حریم خصوصی یدکیمون را می‌پذیرم.</span>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer"
              >
                {existingProfile ? 'به‌روزرسانی پروفایل' : 'تکمیل ثبت‌نام و ورود به پنل اختصاصی'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
