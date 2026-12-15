import test from 'node:test';
import assert from 'node:assert/strict';
import { computeListingExpiry, formatRemainingTimeFa, isListingExpired, LISTING_TTL_MS } from './listings/expiry';
import { filterAndRankListings, normalizeCode, normalizeSearchText, scorePartMatch } from './parts/searchEngine';
import { matchRequestToListings } from './matching/matcher';
import { buildExcelCompatibleCsv, isValidEntityId, parseInventoryCsv, sanitizeExternalUrl } from './validation/payloadGuards';
import {
  formatAccountStatusFa,
  formatListingStatusFa,
  formatOfferStatusFa,
  formatRequestStatusFa,
  formatRoleFa,
  formatUrgencyFa,
} from '../utils/labels';
import type { Listing, Part, PurchaseRequest } from '../types/domain';

test('normalizeSearchText normalizes Arabic/Persian glyphs and Persian digits', () => {
  assert.equal(normalizeSearchText('فيلتر روغن ۱۲۳'), 'فیلتر روغن 123');
  assert.equal(normalizeCode('04465-33471 / A'), '0446533471a');
});

test('24-hour listing expiry enforces exact server timestamp boundaries', () => {
  const created = 1_700_000_000_000;
  const expiresAt = computeListingExpiry(created);
  assert.equal(expiresAt - created, LISTING_TTL_MS);

  assert.equal(isListingExpired({ status: 'ACTIVE', expiresAt }, created + LISTING_TTL_MS - 1000), false);
  assert.equal(isListingExpired({ status: 'ACTIVE', expiresAt }, created + LISTING_TTL_MS), true);
  assert.equal(isListingExpired({ status: 'EXPIRED', expiresAt: created + LISTING_TTL_MS + 5000 }, created), true);
  assert.equal(formatRemainingTimeFa(expiresAt, created + LISTING_TTL_MS + 1), 'منقضی‌شده');
});

test('scorePartMatch ranks exact OEM match higher than partial name match', () => {
  const part: Part = {
    id: 'part_1',
    nameFa: 'لنت ترمز جلو سرامیکی',
    nameEn: 'Front Ceramic Brake Pad',
    brand: 'Aisin',
    categoryId: 'cat_passenger',
    oemNumber: '04465-33471',
    partNumber: 'BP-791',
    crossReferences: ['D1293-8411'],
    compatibleModels: ['Toyota Camry 2018'],
    createdAt: 100,
    updatedAt: 100,
  };

  const exactOem = scorePartMatch(part, '0446533471');
  assert.ok(exactOem);
  assert.equal(exactOem.confidence, 'EXACT_CODE');
  assert.equal(exactOem.score, 100);

  const crossRef = scorePartMatch(part, 'D1293-8411');
  assert.ok(crossRef);
  assert.equal(crossRef.confidence, 'EXACT_CODE');

  const faName = scorePartMatch(part, 'لنت ترمز');
  assert.ok(faName);
  assert.equal(faName.confidence, 'NAME_OR_MODEL');
});

test('filterAndRankListings excludes expired listings and applies filters', () => {
  const now = 1_700_000_000_000;
  const listings: Listing[] = [
    {
      id: 'l_active',
      sellerId: 's1',
      sellerName: 'تهران یدک',
      sellerRole: 'SMALL_SELLER',
      sellerVerified: true,
      title: 'لنت ترمز تویوتا کمری',
      categoryId: 'cat_passenger',
      brand: 'Aisin',
      oemCode: '04465-33471',
      condition: 'NEW',
      stockQty: 12,
      priceToman: 3200000,
      city: 'تهران',
      status: 'ACTIVE',
      createdAt: now - 3600_000,
      updatedAt: now - 3600_000,
      expiresAt: now + 20 * 3600_000,
    },
    {
      id: 'l_expired',
      sellerId: 's2',
      sellerName: 'اصفهان پارت',
      sellerRole: 'LARGE_SELLER',
      title: 'لنت ترمز تویوتا کمری',
      categoryId: 'cat_passenger',
      brand: 'Aisin',
      oemCode: '04465-33471',
      condition: 'NEW',
      stockQty: 50,
      priceToman: 2900000,
      city: 'اصفهان',
      status: 'ACTIVE',
      createdAt: now - 25 * 3600_000,
      updatedAt: now - 25 * 3600_000,
      expiresAt: now - 3600_000,
    },
  ];

  const active = filterAndRankListings(listings, { query: '04465-33471', nowMs: now });
  assert.equal(active.length, 1);
  assert.equal(active[0].listing.id, 'l_active');
});

test('matchRequestToListings scores exact OEM + city + stock sufficiency accurately', () => {
  const now = 1_700_000_000_000;
  const req: PurchaseRequest = {
    id: 'req_1',
    buyerId: 'b1',
    buyerName: 'علی رضایی',
    buyerRole: 'PRIVATE_CUSTOMER',
    partName: 'بلبرینگ شیار عمیق SKF 6206',
    categoryId: 'cat_industrial',
    oemCode: 'SKF-6206-2RS',
    deviceModel: 'الکتروموتور ۱۵ کیلووات',
    quantity: 4,
    city: 'تهران',
    urgency: 'URGENT',
    isCorporateRfq: false,
    status: 'OPEN',
    createdAt: now,
    updatedAt: now,
  };

  const listings: Listing[] = [
    {
      id: 'l_best',
      sellerId: 's1',
      sellerName: 'صنعت بلبرینگ پارس',
      sellerRole: 'LARGE_SELLER',
      sellerVerified: true,
      title: 'بلبرینگ شیار عمیق SKF 6206',
      categoryId: 'cat_industrial',
      brand: 'SKF',
      oemCode: 'SKF-6206-2RS',
      compatibleModels: ['الکتروموتور ۱۵ کیلووات'],
      condition: 'NEW',
      stockQty: 25,
      priceToman: 890000,
      city: 'تهران',
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
      expiresAt: now + 100000,
    },
  ];

  const matches = matchRequestToListings(req, listings, {}, now);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].score, 100);
  assert.ok(matches[0].reasons.includes('تطابق دقیق شماره OEM'));
});

test('payloadGuards validates IDs, URLs, and CSV import rows', () => {
  assert.equal(isValidEntityId('part_123-abc'), true);
  assert.equal(isValidEntityId('bad$id!'), false);
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('https://duckduckgo.com/?q=skf'), 'https://duckduckgo.com/?q=skf');

  const parsed = parseInventoryCsv(
    'نام قطعه,برند,SKU,OEM,موجودی,قیمت خرده,قیمت عمده,کشور\nفیلتر هوا,مان,SKU-101,C27009,30,450000,380000,آلمان\nردیف ناقص,بدون کد',
  );
  assert.equal(parsed.validRows.length, 1);
  assert.equal(parsed.validRows[0].oemCode, 'C27009');
  assert.equal(parsed.errors.length, 1);

  const csvOut = buildExcelCompatibleCsv(['کد', 'نام'], [['OEM-1', 'تست']]);
  assert.ok(csvOut.startsWith('\uFEFF'));
});

test('Persian domain label formatters translate all status, urgency, and role enums', () => {
  assert.equal(formatUrgencyFa('URGENT'), 'فوری');
  assert.equal(formatUrgencyFa('CRITICAL'), 'بحرانی (توقف خط)');
  assert.equal(formatRequestStatusFa('OPEN'), 'باز (در انتظار پیشنهاد)');
  assert.equal(formatOfferStatusFa('PENDING'), 'در انتظار بررسی');
  assert.equal(formatListingStatusFa('ACTIVE'), 'فعال (۲۴ ساعته)');
  assert.equal(formatRoleFa('LARGE_SELLER'), 'واردکننده و عمده‌فروش');
  assert.equal(formatAccountStatusFa('ACTIVE'), 'فعال');
});
