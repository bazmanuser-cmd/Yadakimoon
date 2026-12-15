import type { Listing, Part, PartCondition } from '../../types/domain';
import { isListingExpired } from '../listings/expiry';

export function normalizeSearchText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[\u200c\u200f]/g, ' ')
    .replace(/\s+/g, ' ');
}

export function normalizeCode(code: string): string {
  return normalizeSearchText(code).replace(/[^a-z0-9]/g, '');
}

export type MatchConfidence = 'EXACT_CODE' | 'NAME_OR_MODEL' | 'FUZZY_SUGGESTION';

export interface ScoredPart {
  part: Part;
  score: number;
  confidence: MatchConfidence;
  matchedField: string;
}

export interface ScoredListing {
  listing: Listing;
  score: number;
  confidence: MatchConfidence;
  matchedField: string;
}

export function scorePartMatch(part: Part, rawQuery: string): ScoredPart | null {
  const q = normalizeSearchText(rawQuery);
  if (!q) {
    return { part, score: 1, confidence: 'NAME_OR_MODEL', matchedField: 'فهرست پایه' };
  }

  const qCode = normalizeCode(rawQuery);
  const codes = [
    { label: 'شماره OEM', val: part.oemNumber },
    { label: 'شماره فنی', val: part.partNumber ?? '' },
    { label: 'کد سازنده (MPN)', val: part.mpn ?? '' },
    { label: 'SKU', val: part.sku ?? '' },
    { label: 'بارکد GTIN', val: part.gtin ?? '' },
    { label: 'کد داخلی', val: part.internalCode ?? '' },
    ...(part.crossReferences ?? []).map((c) => ({ label: 'کد معادل / Cross-Ref', val: c })),
  ];

  if (qCode.length >= 2) {
    for (const c of codes) {
      const normalized = normalizeCode(c.val);
      if (!normalized) continue;
      if (normalized === qCode) {
        return { part, score: 100, confidence: 'EXACT_CODE', matchedField: c.label };
      }
      if (normalized.includes(qCode) || qCode.includes(normalized)) {
        return { part, score: 85, confidence: 'EXACT_CODE', matchedField: `بخشی از ${c.label}` };
      }
    }
  }

  const textFields = [
    { label: 'نام فارسی', val: part.nameFa, weight: 75 },
    { label: 'نام انگلیسی', val: part.nameEn, weight: 70 },
    { label: 'برند', val: part.brand, weight: 65 },
    ...(part.synonyms ?? []).map((s) => ({ label: 'نام مستعار', val: s, weight: 62 })),
    ...(part.compatibleModels ?? []).map((m) => ({ label: 'دستگاه سازگار', val: m, weight: 60 })),
    { label: 'توضیحات فنی', val: part.description ?? '', weight: 40 },
  ];

  let bestScore = 0;
  let bestField = '';
  const tokens = q.split(' ').filter((t) => t.length >= 2);

  for (const field of textFields) {
    const norm = normalizeSearchText(field.val);
    if (!norm) continue;
    if (norm === q) {
      return { part, score: field.weight + 15, confidence: 'NAME_OR_MODEL', matchedField: field.label };
    }
    if (norm.includes(q)) {
      if (field.weight > bestScore) {
        bestScore = field.weight;
        bestField = field.label;
      }
    } else if (tokens.length > 0) {
      const matchedTokens = tokens.filter((t) => norm.includes(t));
      if (matchedTokens.length > 0) {
        const partial = Math.round((matchedTokens.length / tokens.length) * (field.weight - 15));
        if (partial > bestScore) {
          bestScore = partial;
          bestField = field.label;
        }
      }
    }
  }

  if (bestScore >= 25) {
    return {
      part,
      score: bestScore,
      confidence: bestScore >= 55 ? 'NAME_OR_MODEL' : 'FUZZY_SUGGESTION',
      matchedField: bestField,
    };
  }

  return null;
}

export interface SearchFilterOptions {
  query?: string;
  categoryId?: string;
  brand?: string;
  city?: string;
  condition?: PartCondition | '';
  sellerRole?: 'SMALL_SELLER' | 'LARGE_SELLER' | '';
  inStockOnly?: boolean;
  verifiedOnly?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: 'RELEVANCE' | 'NEWEST' | 'PRICE_ASC' | 'PRICE_DESC' | 'MOST_VIEWED';
  nowMs?: number;
}

export function filterAndRankListings(
  listings: Listing[],
  opts: SearchFilterOptions,
): ScoredListing[] {
  const nowMs = opts.nowMs ?? Date.now();
  const q = normalizeSearchText(opts.query ?? '');
  const qCode = normalizeCode(opts.query ?? '');

  const scored: ScoredListing[] = [];

  for (const listing of listings) {
    if (listing.status !== 'ACTIVE' || isListingExpired(listing, nowMs)) continue;
    if (opts.categoryId && listing.categoryId !== opts.categoryId) continue;
    if (opts.brand && normalizeSearchText(listing.brand) !== normalizeSearchText(opts.brand)) continue;
    if (opts.city && normalizeSearchText(listing.city) !== normalizeSearchText(opts.city)) continue;
    if (opts.condition && listing.condition !== opts.condition) continue;
    if (opts.sellerRole && listing.sellerRole !== opts.sellerRole) continue;
    if (opts.inStockOnly && listing.stockQty <= 0) continue;
    if (opts.verifiedOnly && !listing.sellerVerified) continue;
    if (opts.minPrice !== undefined && listing.priceToman < opts.minPrice) continue;
    if (opts.maxPrice !== undefined && listing.priceToman > opts.maxPrice) continue;

    if (!q) {
      scored.push({
        listing,
        score: listing.sellerVerified ? 20 : 10,
        confidence: 'NAME_OR_MODEL',
        matchedField: 'فهرست فعال ۲۴ ساعته',
      });
      continue;
    }

    const codePool = [
      listing.oemCode ?? '',
      listing.partNumber ?? '',
      ...(listing.equivalentCodes ?? []),
    ].map(normalizeCode);

    if (qCode.length >= 2 && codePool.some((c) => c === qCode)) {
      scored.push({ listing, score: 100, confidence: 'EXACT_CODE', matchedField: 'کد فنی / OEM' });
      continue;
    }
    if (qCode.length >= 2 && codePool.some((c) => c.includes(qCode) || qCode.includes(c))) {
      scored.push({ listing, score: 84, confidence: 'EXACT_CODE', matchedField: 'بخشی از کد فنی' });
      continue;
    }

    const haystack = normalizeSearchText(
      [
        listing.title,
        listing.brand,
        listing.description ?? '',
        ...(listing.compatibleModels ?? []),
      ].join(' '),
    );

    if (haystack.includes(q)) {
      scored.push({ listing, score: 70, confidence: 'NAME_OR_MODEL', matchedField: 'عنوان و مشخصات' });
    } else {
      const tokens = q.split(' ').filter((t) => t.length >= 2);
      const hits = tokens.filter((t) => haystack.includes(t));
      if (hits.length > 0) {
        scored.push({
          listing,
          score: Math.round((hits.length / Math.max(1, tokens.length)) * 55),
          confidence: hits.length === tokens.length ? 'NAME_OR_MODEL' : 'FUZZY_SUGGESTION',
          matchedField: 'تطابق جزئی',
        });
      }
    }
  }

  const sortBy = opts.sortBy ?? 'RELEVANCE';
  scored.sort((a, b) => {
    if (sortBy === 'NEWEST') return b.listing.createdAt - a.listing.createdAt;
    if (sortBy === 'PRICE_ASC') return a.listing.priceToman - b.listing.priceToman;
    if (sortBy === 'PRICE_DESC') return b.listing.priceToman - a.listing.priceToman;
    if (sortBy === 'MOST_VIEWED') return (b.listing.viewCount ?? 0) - (a.listing.viewCount ?? 0);
    return b.score - a.score || b.listing.createdAt - a.listing.createdAt;
  });

  return scored;
}
