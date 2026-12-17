import type { UserRole } from '../../types/domain';

export interface RoleMenuItem {
  id: string;
  label: string;
  iconName: string;
  mobilePrimary?: boolean;
}

export interface RoleConfig {
  role: UserRole;
  titleFa: string;
  subtitleFa: string;
  accentLabel: string;
  menus: RoleMenuItem[];
}

export const ROLE_CONFIGS: Record<UserRole, RoleConfig> = {
  PRIVATE_CUSTOMER: {
    role: 'PRIVATE_CUSTOMER',
    titleFa: 'پنل مشتری خصوصی',
    subtitleFa: 'یافتن سریع قطعه، استعلام قیمت و ارتباط مستقیم',
    accentLabel: 'خریدار شخصی',
    menus: [
      { id: 'overview', label: 'خانه', iconName: 'Home', mobilePrimary: true },
      { id: 'search', label: 'جست‌وجوی قطعات', iconName: 'Search', mobilePrimary: true },
      { id: 'new_request', label: 'ثبت درخواست قطعه', iconName: 'PlusCircle', mobilePrimary: true },
      { id: 'listings', label: 'آگهی‌ها و پیشنهادهای فروشندگان', iconName: 'Tag' },
      { id: 'sellers', label: 'فروشندگان', iconName: 'Store' },
      { id: 'chat', label: 'گفت‌وگوها', iconName: 'MessageSquare', mobilePrimary: true },
      { id: 'favorites', label: 'علاقه‌مندی‌ها', iconName: 'Heart' },
      { id: 'compare', label: 'مقایسه قطعات', iconName: 'Scale' },
      { id: 'my_requests', label: 'درخواست‌های من', iconName: 'ClipboardList' },
      { id: 'history', label: 'تاریخچه فعالیت', iconName: 'History' },
      { id: 'ai', label: 'دستیار هوشمند یدکیمون', iconName: 'Bot' },
      { id: 'notifications', label: 'اعلان‌ها', iconName: 'Bell' },
      { id: 'profile', label: 'پروفایل من', iconName: 'User' },
      { id: 'settings', label: 'تنظیمات', iconName: 'Settings' },
    ],
  },
  CORPORATE_CUSTOMER: {
    role: 'CORPORATE_CUSTOMER',
    titleFa: 'پورتال تأمین سازمانی',
    subtitleFa: 'مدیریت RFQ عمده، مقایسه پیش‌فاکتور و تیم خرید',
    accentLabel: 'مشتری شرکتی',
    menus: [
      { id: 'overview', label: 'داشبورد سازمان', iconName: 'Building2', mobilePrimary: true },
      { id: 'search', label: 'جست‌وجوی پیشرفته قطعات', iconName: 'Search' },
      { id: 'new_rfq', label: 'درخواست خرید عمده (RFQ)', iconName: 'FilePlus2', mobilePrimary: true },
      { id: 'rfqs', label: 'مدیریت درخواست‌های خرید', iconName: 'ClipboardList' },
      { id: 'offers', label: 'پیشنهادهای فروشندگان', iconName: 'FileSpreadsheet', mobilePrimary: true },
      { id: 'suppliers', label: 'مدیریت تأمین‌کنندگان', iconName: 'Truck' },
      { id: 'org_parts', label: 'فهرست قطعات سازمان', iconName: 'Layers' },
      { id: 'orders', label: 'سفارش‌ها و تأمین‌ها', iconName: 'PackageCheck' },
      { id: 'reports', label: 'گزارش‌ها و تحلیل‌ها', iconName: 'BarChart3' },
      { id: 'members', label: 'مدیریت اعضای سازمان', iconName: 'Users' },
      { id: 'approvals', label: 'سطوح دسترسی و تأییدها', iconName: 'ShieldCheck' },
      { id: 'chat', label: 'پیام‌ها و مذاکرات', iconName: 'MessageSquare', mobilePrimary: true },
      { id: 'docs', label: 'اسناد و مدارک سازمان', iconName: 'FolderOpen' },
      { id: 'ai', label: 'دستیار هوشمند تأمین', iconName: 'Bot' },
      { id: 'profile', label: 'پروفایل شرکت', iconName: 'Building' },
      { id: 'settings', label: 'تنظیمات سازمان', iconName: 'Settings' },
    ],
  },
  SMALL_SELLER: {
    role: 'SMALL_SELLER',
    titleFa: 'میز کار فروشنده و واسطه',
    subtitleFa: 'آگهی ۲۴ ساعته، شکار تقاضای مشتریان و ارسال پیشنهاد',
    accentLabel: 'فروشنده تخصصی',
    menus: [
      { id: 'overview', label: 'داشبورد فروشنده', iconName: 'LayoutDashboard', mobilePrimary: true },
      { id: 'new_listing', label: 'ثبت آگهی جدید', iconName: 'PlusCircle', mobilePrimary: true },
      { id: 'manage_listings', label: 'مدیریت آگهی‌ها', iconName: 'Tag' },
      { id: 'promotions', label: 'تبلیغات و رسانه (YadakimoonMedia)', iconName: 'Megaphone' },
      { id: 'buyer_requests', label: 'درخواست‌های خرید مشتریان', iconName: 'Radar', mobilePrimary: true },
      { id: 'find_buyers', label: 'جست‌وجوی مشتری', iconName: 'UserSearch' },
      { id: 'inventory', label: 'قطعات و موجودی من', iconName: 'Boxes' },
      { id: 'leads', label: 'سرنخ‌های فروش', iconName: 'Target' },
      { id: 'my_offers', label: 'پیشنهاد قیمت‌ها', iconName: 'Receipt' },
      { id: 'chat', label: 'گفت‌وگوها', iconName: 'MessageSquare', mobilePrimary: true },
      { id: 'customers', label: 'مشتریان من', iconName: 'Users' },
      { id: 'analytics', label: 'آمار بازدید و عملکرد', iconName: 'TrendingUp' },
      { id: 'partners', label: 'فروشندگان و تأمین‌کنندگان همکار', iconName: 'Handshake' },
      { id: 'ai', label: 'دستیار هوشمند فروش', iconName: 'Bot' },
      { id: 'profile', label: 'پروفایل فروشگاهی', iconName: 'Store' },
      { id: 'settings', label: 'تنظیمات', iconName: 'Settings' },
    ],
  },
  LARGE_SELLER: {
    role: 'LARGE_SELLER',
    titleFa: 'کنسول واردکننده و عمده‌فروش',
    subtitleFa: 'مدیریت انبارها، ورود گروهی اکسل، قیمت پلکانی و تأمین شرکتی',
    accentLabel: 'واردکننده رسمی',
    menus: [
      { id: 'overview', label: 'داشبورد مدیریتی', iconName: 'LayoutDashboard', mobilePrimary: true },
      { id: 'catalog', label: 'کاتالوگ جامع قطعات', iconName: 'Database' },
      { id: 'inventory', label: 'مدیریت انبار و موجودی', iconName: 'Warehouse', mobilePrimary: true },
      { id: 'bulk_import', label: 'ورود و ثبت گروهی قطعات', iconName: 'UploadCloud' },
      { id: 'manage_listings', label: 'مدیریت آگهی‌ها', iconName: 'Tag' },
      { id: 'promotions', label: 'تبلیغات و رسانه (YadakimoonMedia)', iconName: 'Megaphone' },
      { id: 'bulk_rfqs', label: 'درخواست‌های خرید عمده', iconName: 'Radar', mobilePrimary: true },
      { id: 'corporate_clients', label: 'مشتریان شرکتی', iconName: 'Building2' },
      { id: 'commercial_offers', label: 'پیشنهادهای تجاری', iconName: 'FileSpreadsheet' },
      { id: 'pricing', label: 'مدیریت قیمت‌گذاری', iconName: 'BadgeDollarSign' },
      { id: 'import_sources', label: 'تأمین‌کنندگان و منابع واردات', iconName: 'Globe' },
      { id: 'taxonomy', label: 'دسته‌بندی و شناسه‌های فنی', iconName: 'QrCode' },
      { id: 'sales_reports', label: 'گزارش‌های فروش و تقاضا', iconName: 'BarChart3' },
      { id: 'market_analysis', label: 'تحلیل بازار', iconName: 'TrendingUp' },
      { id: 'sales_team', label: 'مدیریت تیم فروش', iconName: 'Users' },
      { id: 'warehouses', label: 'مدیریت شعب و انبارها', iconName: 'MapPin' },
      { id: 'docs', label: 'اسناد و مدارک', iconName: 'FolderOpen' },
      { id: 'ai', label: 'دستیار هوشمند واردکننده', iconName: 'Bot', mobilePrimary: true },
      { id: 'profile', label: 'پروفایل تجاری', iconName: 'Store' },
      { id: 'settings', label: 'تنظیمات', iconName: 'Settings' },
    ],
  },
};
