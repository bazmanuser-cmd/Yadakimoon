import type { InventoryItem, Listing, MatchResult, PurchaseRequest, UserProfile } from '../../types/domain';
import { isListingExpired } from '../listings/expiry';
import { normalizeCode, normalizeSearchText } from '../parts/searchEngine';

export function matchRequestToListings(
  request: PurchaseRequest,
  listings: Listing[],
  sellersById: Record<string, UserProfile> = {},
  nowMs = Date.now(),
): MatchResult[] {
  const reqOem = normalizeCode(request.oemCode ?? '');
  const reqTech = normalizeCode(request.technicalCode ?? '');
  const reqPartName = normalizeSearchText(request.partName);
  const reqModel = normalizeSearchText(request.deviceModel ?? '');
  const reqCity = normalizeSearchText(request.city);

  const results: MatchResult[] = [];

  for (const listing of listings) {
    if (listing.status !== 'ACTIVE' || isListingExpired(listing, nowMs)) continue;

    let score = 0;
    const reasons: string[] = [];

    const listingCodes = [
      listing.oemCode ?? '',
      listing.partNumber ?? '',
      ...(listing.equivalentCodes ?? []),
    ]
      .map(normalizeCode)
      .filter(Boolean);

    if (reqOem && listingCodes.includes(reqOem)) {
      score += 40;
      reasons.push('تطابق دقیق شماره OEM');
    } else if (reqTech && listingCodes.includes(reqTech)) {
      score += 35;
      reasons.push('تطابق شماره فنی');
    }

    if (listing.categoryId === request.categoryId) {
      score += 15;
      reasons.push('هم‌خوانی دسته‌بندی');
    }

    const titleNorm = normalizeSearchText(listing.title);
    if (reqPartName && (titleNorm.includes(reqPartName) || reqPartName.includes(titleNorm))) {
      score += 15;
      reasons.push('تطابق نام قطعه');
    } else if (reqPartName) {
      const tokens = reqPartName.split(' ').filter((t) => t.length >= 2);
      const matched = tokens.filter((t) => titleNorm.includes(t));
      if (matched.length > 0) {
        score += Math.min(12, matched.length * 4);
        reasons.push('تشابه عنوان قطعه');
      }
    }

    if (reqModel) {
      const models = (listing.compatibleModels ?? []).map(normalizeSearchText);
      if (models.some((m) => m.includes(reqModel) || reqModel.includes(m))) {
        score += 15;
        reasons.push('سازگاری با مدل دستگاه');
      }
    }

    if (reqCity && normalizeSearchText(listing.city) === reqCity) {
      score += 10;
      reasons.push('هم‌شهری با خریدار');
    }

    if (listing.stockQty >= request.quantity) {
      score += 5;
      reasons.push('موجودی کافی');
    }

    const seller = sellersById[listing.sellerId];
    if (listing.sellerVerified || seller?.businessVerified) {
      score += 5;
      reasons.push('فروشنده احرازشده');
    }

    if (score >= 20) {
      results.push({
        listing,
        score: Math.min(100, score),
        reasons,
      });
    }
  }

  results.sort((a, b) => b.score - a.score || a.listing.priceToman - b.listing.priceToman);
  return results;
}

export interface InventoryMatchResult {
  inventory: InventoryItem;
  score: number;
  reasons: string[];
}

export function matchRequestToInventory(
  request: PurchaseRequest,
  inventory: InventoryItem[],
): InventoryMatchResult[] {
  const reqOem = normalizeCode(request.oemCode ?? '');
  const reqTech = normalizeCode(request.technicalCode ?? '');
  const reqPartName = normalizeSearchText(request.partName);
  const results: InventoryMatchResult[] = [];
  for (const item of inventory) {
    if (item.stockQty < request.quantity) continue;
    let score = 0;
    const reasons: string[] = [];
    const itemCodes = [item.oemCode ?? '', item.sku].map(normalizeCode).filter(Boolean);
    if (reqOem && itemCodes.includes(reqOem)) {
      score += 45;
      reasons.push('تطابق دقیق کد OEM');
    } else if (reqTech && itemCodes.includes(reqTech)) {
      score += 40;
      reasons.push('تطابق کد فنی');
    }
    const itemName = normalizeSearchText(item.partName);
    if (reqPartName && (itemName.includes(reqPartName) || reqPartName.includes(itemName))) {
      score += 25;
      reasons.push('تطابق نام قطعه');
    }
    if (item.stockQty >= request.quantity) {
      score += 10;
      reasons.push('موجودی کافی');
    }
    if (score >= 20) {
      results.push({ inventory: item, score: Math.min(100, score), reasons });
    }
  }
  return results.sort((a, b) => b.score - a.score);
}
