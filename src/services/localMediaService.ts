import { getAuthHeaders } from '../lib/localAuth';
import type { PromotionalAd } from '../types/domain';

export type MediaUploadScope = 'listing' | 'request' | 'ad' | 'part';

export interface MediaStatus {
  configured: boolean;
  bucket: string;
}

export interface UploadedMediaResult {
  url: string;
  path: string;
  bucket: string;
  mimeType: string;
  size: number;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const comma = raw.indexOf(',');
      if (comma < 0) {
        reject(new Error('فرمت فایل قابل خواندن نیست.'));
        return;
      }
      resolve(raw.slice(comma + 1));
    };
    reader.onerror = () => reject(new Error('خطا در خواندن فایل انتخاب‌شده.'));
    reader.readAsDataURL(file);
  });
}

export async function fetchMediaStatus(): Promise<MediaStatus> {
  const headers = await getAuthHeaders();
  if (!headers.Authorization) {
    return { configured: false, bucket: 'yadakimoon-media' };
  }
  const res = await fetch('/api/media/status', { headers });
  if (!res.ok) {
    return { configured: false, bucket: 'yadakimoon-media' };
  }
  return (await res.json()) as MediaStatus;
}

export async function uploadMediaToStorage(
  file: File,
  scope: MediaUploadScope,
): Promise<UploadedMediaResult> {
  const maxBytes = 8 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('حداکثر حجم مجاز فایل رسانه ۸ مگابایت است.');
  }
  const headers = await getAuthHeaders();
  if (!headers.Authorization) {
    throw new Error('برای بارگذاری رسانه باید وارد حساب کاربری خود شوید.');
  }
  const dataBase64 = await fileToBase64(file);
  const res = await fetch('/api/media/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({
      scope,
      fileName: file.name,
      mimeType: file.type || 'image/jpeg',
      dataBase64,
    }),
  });
  const payload = await res.json();
  if (!res.ok) {
    throw new Error(payload.error || 'خطا در آپلود رسانه به YadakimoonMedia.');
  }
  return payload as UploadedMediaResult;
}

export async function fetchPromotionalAds(): Promise<{ ads: PromotionalAd[]; mediaConfigured: boolean }> {
  const headers = await getAuthHeaders();
  if (!headers.Authorization) return { ads: [], mediaConfigured: false };
  const res = await fetch('/api/ads', { headers });
  if (!res.ok) return { ads: [], mediaConfigured: false };
  return (await res.json()) as { ads: PromotionalAd[]; mediaConfigured: boolean };
}

export async function createPromotionalAd(input: {
  title: string;
  subtitle?: string;
  oemCode?: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  city: string;
  placement: PromotionalAd['placement'];
  durationHours?: number;
  sellerName: string;
}): Promise<PromotionalAd> {
  const headers = await getAuthHeaders();
  if (!headers.Authorization) {
    throw new Error('برای ثبت تبلیغ باید وارد حساب کاربری شوید.');
  }
  const res = await fetch('/api/ads', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(input),
  });
  const payload = await res.json();
  if (!res.ok) {
    throw new Error(payload.error || 'خطا در ثبت تبلیغ در YadakimoonMedia.');
  }
  return payload.ad as PromotionalAd;
}

export async function deletePromotionalAd(adId: string): Promise<void> {
  const headers = await getAuthHeaders();
  if (!headers.Authorization) {
    throw new Error('احراز هویت الزامی است.');
  }
  const res = await fetch(`/api/ads/${encodeURIComponent(adId)}`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    throw new Error(payload.error || 'خطا در حذف تبلیغ.');
  }
}
