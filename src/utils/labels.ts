import type {
  AccountStatus,
  ListingStatus,
  OfferStatus,
  PartCondition,
  ReportStatus,
  RequestStatus,
  RequestUrgency,
  UserRole,
} from '../types/domain';

export function formatUrgencyFa(urgency: RequestUrgency | string): string {
  switch (urgency) {
    case 'URGENT':
      return 'فوری';
    case 'CRITICAL':
      return 'بحرانی (توقف خط)';
    case 'NORMAL':
    default:
      return 'عادی';
  }
}

export function formatRequestStatusFa(status: RequestStatus | string): string {
  switch (status) {
    case 'OPEN':
      return 'باز (در انتظار پیشنهاد)';
    case 'QUOTED':
      return 'پیشنهاد دریافت‌شده';
    case 'NEGOTIATING':
      return 'در حال مذاکره';
    case 'FULFILLED':
      return 'تأمین‌شده';
    case 'CLOSED':
      return 'بسته‌شده';
    default:
      return status;
  }
}

export function formatOfferStatusFa(status: OfferStatus | string): string {
  switch (status) {
    case 'PENDING':
      return 'در انتظار بررسی';
    case 'ACCEPTED':
      return 'تأییدشده';
    case 'REJECTED':
      return 'ردشده';
    case 'NEGOTIATING':
      return 'در حال مذاکره';
    default:
      return status;
  }
}

export function formatListingStatusFa(status: ListingStatus | string): string {
  switch (status) {
    case 'DRAFT':
      return 'پیش‌نویس';
    case 'PENDING_APPROVAL':
      return 'در انتظار تأیید';
    case 'ACTIVE':
      return 'فعال (۲۴ ساعته)';
    case 'REJECTED':
      return 'ردشده';
    case 'EXPIRED':
      return 'منقضی‌شده';
    case 'INACTIVE':
      return 'غیرفعال';
    default:
      return status;
  }
}

export function formatConditionFa(condition: PartCondition | string): string {
  switch (condition) {
    case 'NEW':
      return 'نو و آکبند';
    case 'STOCK':
      return 'استوک اصلی';
    case 'USED':
      return 'کارکرده سالم';
    case 'REFURBISHED':
      return 'بازسازی‌شده استاندارد';
    default:
      return condition;
  }
}

export function formatRoleFa(role: UserRole | string): string {
  switch (role) {
    case 'PRIVATE_CUSTOMER':
      return 'مشتری خصوصی';
    case 'CORPORATE_CUSTOMER':
      return 'مشتری شرکتی';
    case 'SMALL_SELLER':
      return 'فروشنده و واسطه';
    case 'LARGE_SELLER':
      return 'واردکننده و عمده‌فروش';
    default:
      return role;
  }
}

export function formatAccountStatusFa(status: AccountStatus | string): string {
  switch (status) {
    case 'ACTIVE':
      return 'فعال';
    case 'PENDING_VERIFICATION':
      return 'در انتظار احراز';
    case 'SUSPENDED':
      return 'معلق';
    case 'BANNED':
      return 'مسدود';
    default:
      return status;
  }
}

export function formatReportStatusFa(status: ReportStatus | string): string {
  switch (status) {
    case 'OPEN':
      return 'باز';
    case 'REVIEWING':
      return 'در حال بررسی';
    case 'RESOLVED':
      return 'رسیدگی‌شده';
    case 'DISMISSED':
      return 'ردشده';
    default:
      return status;
  }
}

export function formatReportTargetFa(targetType: string): string {
  switch (targetType) {
    case 'LISTING':
      return 'آگهی';
    case 'USER':
      return 'کاربر';
    case 'REQUEST':
      return 'درخواست خرید';
    default:
      return targetType;
  }
}
