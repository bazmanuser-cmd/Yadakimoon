import type { Listing } from '../../types/domain';

export const LISTING_TTL_HOURS = 24;
export const LISTING_TTL_MS = LISTING_TTL_HOURS * 60 * 60 * 1000;

export function computeListingExpiry(createdAtMs: number): number {
  return createdAtMs + LISTING_TTL_MS;
}

export function isListingExpired(listing: Pick<Listing, 'status' | 'expiresAt'>, nowMs = Date.now()): boolean {
  if (listing.status === 'EXPIRED') return true;
  return listing.expiresAt <= nowMs;
}

export function getEffectiveListingStatus(listing: Pick<Listing, 'status' | 'expiresAt'>, nowMs = Date.now()): Listing['status'] {
  if (listing.status === 'ACTIVE' && listing.expiresAt <= nowMs) {
    return 'EXPIRED';
  }
  return listing.status;
}

export function formatRemainingTimeFa(expiresAtMs: number, nowMs = Date.now()): string {
  const diff = expiresAtMs - nowMs;
  if (diff <= 0) return 'منقضی‌شده';
  const totalMinutes = Math.floor(diff / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return `${hours.toLocaleString('fa-IR')} ساعت و ${minutes.toLocaleString('fa-IR')} دقیقه باقی‌مانده`;
  }
  return `${Math.max(1, minutes).toLocaleString('fa-IR')} دقیقه باقی‌مانده`;
}
