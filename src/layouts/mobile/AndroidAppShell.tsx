import React, { useState } from 'react';
import {
  Bell,
  Menu,
  Moon,
  Search,
  Sun,
  X,
  Home,
  PlusCircle,
  MessageSquare,
  LayoutDashboard,
  Building2,
  Radar,
  Warehouse,
  Bot,
  FilePlus2,
  FileSpreadsheet,
  User,
  LogOut,
  Monitor,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { PWAInstallButton } from '../../components/PWAWidgets';
import type { RoleMenuItem } from '../../modules/navigation/roleMenus';
import type { UserRole } from '../../types/domain';

interface AndroidAppShellProps {
  title: string;
  activeRoute: string;
  onNavigate: (route: string) => void;
  activeRole: UserRole | null;
  roleMenus: RoleMenuItem[];
  activeRoleTab: string;
  onSelectRoleTab: (tabId: string) => void;
  unreadNotifications: number;
  darkMode: boolean;
  onToggleDark: () => void;
  isAuthenticated: boolean;
  userDisplayName?: string;
  onLogout: () => void;
  onSwitchShellDesktop: () => void;
  children: React.ReactNode;
}

function getMobileIcon(iconName: string) {
  switch (iconName) {
    case 'Home':
      return <Home className="w-5 h-5" />;
    case 'Search':
      return <Search className="w-5 h-5" />;
    case 'PlusCircle':
      return <PlusCircle className="w-5 h-5" />;
    case 'FilePlus2':
      return <FilePlus2 className="w-5 h-5" />;
    case 'MessageSquare':
      return <MessageSquare className="w-5 h-5" />;
    case 'LayoutDashboard':
      return <LayoutDashboard className="w-5 h-5" />;
    case 'Building2':
      return <Building2 className="w-5 h-5" />;
    case 'Radar':
      return <Radar className="w-5 h-5" />;
    case 'Warehouse':
      return <Warehouse className="w-5 h-5" />;
    case 'FileSpreadsheet':
      return <FileSpreadsheet className="w-5 h-5" />;
    case 'Bot':
      return <Bot className="w-5 h-5" />;
    default:
      return <LayoutDashboard className="w-5 h-5" />;
  }
}

export const AndroidAppShell: React.FC<AndroidAppShellProps> = ({
  title,
  activeRoute,
  onNavigate,
  activeRole,
  roleMenus,
  activeRoleTab,
  onSelectRoleTab,
  unreadNotifications,
  darkMode,
  onToggleDark,
  isAuthenticated,
  userDisplayName,
  onLogout,
  onSwitchShellDesktop,
  children,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const primaryTabs = activeRole
    ? roleMenus.filter((m) => m.mobilePrimary).slice(0, 4)
    : [
        { id: 'public:home', label: 'خانه', iconName: 'Home' },
        { id: 'public:search', label: 'جست‌وجو', iconName: 'Search' },
        { id: 'public:listings', label: 'آگهی‌ها', iconName: 'Radar' },
        { id: 'public:ai', label: 'دستیار', iconName: 'Bot' },
      ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20">
      {/* Compact Android Mobile Top Bar (<= 56px, respects 15% sticky cap) */}
      <header className="sticky top-0 z-30 h-14 px-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="باز کردن منوی موبایل"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <BrandLogo size="sm" onClick={() => onNavigate('home')} />
        </div>

        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate max-w-[110px]">
          {title}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('search')}
            aria-label="جست‌وجوی سریع"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onToggleDark}
            aria-label="تغییر تم روشن و تاریک"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Main Touch-First Scrollable Content */}
      <main className="flex-1 w-full px-3.5 py-4 overflow-x-hidden">{children}</main>

      {/* Fixed Role-Aware Android Bottom Navigation Bar */}
      <nav
        aria-label="نوار ناوبری پایین موبایل"
        className="fixed bottom-0 inset-x-0 z-40 h-16 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
      >
        {primaryTabs.map((tab) => {
          const isActive = activeRole
            ? activeRoute === 'dashboard' && activeRoleTab === tab.id
            : activeRoute === tab.id.replace('public:', '');
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (activeRole) {
                  onNavigate('dashboard');
                  onSelectRoleTab(tab.id);
                } else {
                  onNavigate(tab.id.replace('public:', ''));
                }
              }}
              className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                isActive
                  ? 'text-amber-600 dark:text-amber-400 font-bold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {getMobileIcon(tab.iconName)}
              <span className="text-[10px] leading-tight truncate max-w-[68px]">{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 px-1 text-slate-600 dark:text-slate-300"
        >
          <User className="w-5 h-5" />
          <span className="text-[10px] leading-tight">منوی کامل</span>
        </button>
      </nav>

      {/* Mobile Drawer (Role Menus + Public Routes + Install PWA) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="w-[84%] max-w-xs h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-y-auto shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <BrandLogo size="sm" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="بستن منو"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4 flex-1">
              {userDisplayName && (
                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{userDisplayName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isAuthenticated ? 'حساب متصل' : 'حالت پیش‌نمایش نقش'}
                    </p>
                  </div>
                  {unreadNotifications > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                      <Bell className="w-4 h-4" />
                      {unreadNotifications}
                    </span>
                  )}
                </div>
              )}

              {activeRole && roleMenus.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">منوی تخصصی نقش</p>
                  <div className="space-y-1">
                    {roleMenus.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onNavigate('dashboard');
                          onSelectRoleTab(item.id);
                          setDrawerOpen(false);
                        }}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-right text-sm flex items-center justify-between transition-colors ${
                          activeRoute === 'dashboard' && activeRoleTab === item.id
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">بخش‌های عمومی یدکیمون</p>
                <div className="space-y-1">
                  {[
                    ['home', 'صفحه اصلی'],
                    ['search', 'جست‌وجوی قطعات و وب (DDG)'],
                    ['listings', 'آگهی‌های ۲۴ ساعته'],
                    ['parts', 'بانک شناسه‌های فنی قطعات'],
                    ['sellers', 'فهرست فروشندگان'],
                    ['ai', 'دستیار هوشمند یدکیمون'],
                    ['about', 'معرفی سامانه و راهنما'],
                    ['contact', 'تماس با ما و قوانین'],
                  ].map(([route, label]) => (
                    <button
                      key={route}
                      type="button"
                      onClick={() => {
                        onNavigate(route);
                        setDrawerOpen(false);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-right text-sm ${
                        activeRoute === route
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => {
                  onSwitchShellDesktop();
                  setDrawerOpen(false);
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center justify-center gap-2"
              >
                <Monitor className="w-4 h-4" />
                <span>نمایش نسخه دسکتاپ</span>
              </button>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    setDrawerOpen(false);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>خروج از حساب</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('auth');
                    setDrawerOpen(false);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold"
                >
                  ورود / ثبت‌نام
                </button>
              )}
            </div>
          </div>
          <div className="flex-1 bg-black/50 backdrop-blur-xs" onClick={() => setDrawerOpen(false)} />
        </div>
      )}
    </div>
  );
};

export const MobileBottomSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, children }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex-1" onClick={onClose} />
      <div className="bg-white dark:bg-slate-900 rounded-t-3xl border-t border-slate-200 dark:border-slate-800 max-h-[85vh] flex flex-col">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto my-3" />
        <div className="px-4 pb-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};
