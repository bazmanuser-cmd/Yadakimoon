import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  MessageSquare,
  Moon,
  Search,
  Smartphone,
  Sun,
  UserCircle2,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { PWAInstallButton } from '../../components/PWAWidgets';
import type { RoleMenuItem } from '../../modules/navigation/roleMenus';
import type { UserRole } from '../../types/domain';

interface DesktopAppShellProps {
  activeRoute: string;
  onNavigate: (route: string) => void;
  activeRole: UserRole | null;
  roleTitleFa?: string;
  roleMenus: RoleMenuItem[];
  activeRoleTab: string;
  onSelectRoleTab: (tabId: string) => void;
  globalSearchQuery: string;
  onGlobalSearchChange: (val: string) => void;
  onGlobalSearchSubmit: () => void;
  unreadNotifications: number;
  darkMode: boolean;
  onToggleDark: () => void;
  isAuthenticated: boolean;
  userDisplayName?: string;
  onLogout: () => void;
  onSwitchShellMobile: () => void;
  children: React.ReactNode;
}

export const DesktopAppShell: React.FC<DesktopAppShellProps> = ({
  activeRoute,
  onNavigate,
  activeRole,
  roleTitleFa,
  roleMenus,
  activeRoleTab,
  onSelectRoleTab,
  globalSearchQuery,
  onGlobalSearchChange,
  onGlobalSearchSubmit,
  unreadNotifications,
  darkMode,
  onToggleDark,
  isAuthenticated,
  userDisplayName,
  onLogout,
  onSwitchShellMobile,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Right-hand RTL Dedicated Desktop Sidebar */}
      <aside
        aria-label="ناوبری جانبی دسکتاپ"
        className={`sticky top-0 h-screen shrink-0 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col transition-all duration-200 no-print ${
          sidebarCollapsed ? 'w-20' : 'w-68'
        }`}
      >
        <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          {!sidebarCollapsed && <BrandLogo size="sm" onClick={() => onNavigate('home')} />}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'باز کردن منوی کناری' : 'جمع کردن منوی کناری'}
            className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            {sidebarCollapsed ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          {activeRole && roleMenus.length > 0 && (
            <div>
              {!sidebarCollapsed && (
                <div className="px-2.5 pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-bold text-amber-600 dark:text-amber-400">{roleTitleFa}</p>
                </div>
              )}
              <nav className="space-y-1">
                {roleMenus.map((item) => {
                  const active = activeRoute === 'dashboard' && activeRoleTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        onNavigate('dashboard');
                        onSelectRoleTab(item.id);
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-right text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-60 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </nav>
            </div>
          )}

          <div>
            {!sidebarCollapsed && (
              <p className="px-2.5 mb-2 text-xs font-semibold text-slate-400 dark:text-slate-500">بازار و منابع</p>
            )}
            <nav className="space-y-1">
              {[
                ['home', 'صفحه اصلی'],
                ['search', 'جست‌وجوی تخصصی و وب'],
                ['parts', 'بانک شناسه‌های قطعات'],
                ['listings', 'آگهی‌های ۲۴ ساعته'],
                ['sellers', 'فروشندگان و واردکنندگان'],
                ['ai', 'دستیار هوشمند یدکیمون'],
                ['about', 'معرفی و راهنما'],
                ['contact', 'تماس و قوانین'],
              ].map(([route, label]) => (
                <button
                  key={route}
                  type="button"
                  title={label}
                  onClick={() => onNavigate(route)}
                  className={`w-full px-3 py-2 rounded-xl text-right text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                    activeRoute === route
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current opacity-50 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{label}</span>}
                </button>
              ))}
            </nav>
          </div>
        </div>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {!sidebarCollapsed && <PWAInstallButton compact={false} />}
          <button
            type="button"
            onClick={onSwitchShellMobile}
            title="پیش‌نمایش رابط موبایل اندروید"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="whitespace-nowrap">نمای موبایل اندروید</span>}
          </button>
        </div>
      </aside>

      {/* Main Left Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Independent Desktop Header */}
        <header className="sticky top-0 z-20 h-16 px-6 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-6 no-print">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onGlobalSearchSubmit();
            }}
            className="flex-1 max-w-xl relative"
          >
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={globalSearchQuery}
              onChange={(e) => onGlobalSearchChange(e.target.value)}
              placeholder="جست‌وجوی نام قطعه، شماره فنی، کد OEM یا مدل دستگاه (کلید /)"
              className="w-full h-10 pr-10 pl-4 rounded-xl bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 text-sm outline-none transition-colors"
            />
          </form>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeRole) {
                  onNavigate('dashboard');
                  onSelectRoleTab(activeRole === 'CORPORATE_CUSTOMER' || activeRole === 'LARGE_SELLER' ? 'chat' : 'chat');
                } else {
                  onNavigate('auth');
                }
              }}
              aria-label="پیام‌ها"
              className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeRole) {
                  onNavigate('dashboard');
                  onSelectRoleTab('notifications');
                } else {
                  onNavigate('auth');
                }
              }}
              aria-label="اعلان‌ها"
              className="relative w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label="تغییر تم روشن و تاریک"
              className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <UserCircle2 className="w-4 h-4 text-amber-500" />
                  <span>{userDisplayName || 'حساب کاربری'}</span>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="خروج"
                  className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                ورود / ثبت‌نام
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
