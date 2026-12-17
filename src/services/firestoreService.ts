import { getFirebaseAuthHeaders } from '../lib/firebase';
import { LISTING_TTL_MS } from '../modules/listings/expiry';
import type {
  AccountStatus,
  AuditLogItem,
  Category,
  ChatMessage,
  Conversation,
  FavoriteItem,
  InventoryItem,
  Listing,
  ListingStatus,
  NotificationItem,
  Part,
  PurchaseRequest,
  ReportItem,
  ReportStatus,
  ReviewItem,
  SellerOffer,
  UserPrivateInfo,
  UserProfile,
  UserRole,
  Warehouse,
} from '../types/domain';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

async function authHeaders() {
  return getFirebaseAuthHeaders();
}

async function apiError(res: Response): Promise<never> {
  const payload = await res.json().catch(() => ({}));
  throw new Error(payload.error || `خطای سرور (${res.status})`);
}

async function storeList<T>(resource: string, filters: Record<string, string | number> = {}): Promise<T[]> {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => query.set(key, String(value)));
  const res = await fetch(`/api/store/${resource}?${query.toString()}`, { headers: await authHeaders() });
  if (!res.ok) return apiError(res);
  const payload = await res.json();
  return payload.rows as T[];
}

async function storeCreate(resource: string, data: Record<string, unknown>, id?: string): Promise<string> {
  const res = await fetch(`/api/store/${resource}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ action: 'upsert', id, data }),
  });
  if (!res.ok) return apiError(res);
  return (await res.json()).id as string;
}

async function storeUpdate(resource: string, id: string, data: Record<string, unknown>): Promise<void> {
  const res = await fetch(`/api/store/${resource}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ action: 'update', id, data }),
  });
  if (!res.ok) return apiError(res);
}

async function storeDelete(resource: string, id: string): Promise<void> {
  const res = await fetch(`/api/store/${resource}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ action: 'delete', id }),
  });
  if (!res.ok) return apiError(res);
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const rows = await storeList<UserProfile>('users', { uid });
  return rows[0] || null;
}

export async function getUserPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  const profile = await getUserProfile(uid);
  return profile ? ((profile as UserProfile & { private?: UserPrivateInfo }).private ?? null) : null;
}

export async function createOrUpdateUserProfile(params: {
  uid: string;
  displayName: string;
  role: UserRole;
  city?: string;
  businessName?: string;
  businessType?: string;
  email?: string;
  phone?: string;
  address?: string;
  businessRegNumber?: string;
  isNew: boolean;
}) {
  const now = Date.now();
  const existing = await getUserProfile(params.uid);
  const profile: Partial<UserProfile> & { private: UserPrivateInfo } = {
    uid: params.uid,
    displayName: params.displayName.slice(0, 100),
    role: params.role,
    accountStatus: existing?.accountStatus || (params.role === 'CORPORATE_CUSTOMER' || params.role === 'LARGE_SELLER' ? 'PENDING_VERIFICATION' : 'ACTIVE'),
    city: (params.city || '').slice(0, 60),
    businessName: (params.businessName || '').slice(0, 120),
    businessType: (params.businessType || '').slice(0, 60),
    businessVerified: existing?.businessVerified || false,
    ratingAvg: existing?.ratingAvg || 0,
    reviewCount: existing?.reviewCount || 0,
    dealCount: existing?.dealCount || 0,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    private: {
      uid: params.uid,
      email: (params.email || '').slice(0, 160),
      phone: (params.phone || '').slice(0, 30),
      address: (params.address || '').slice(0, 300),
      businessRegNumber: (params.businessRegNumber || '').slice(0, 60),
      updatedAt: now,
    },
  };
  await storeCreate('users', profile as Record<string, unknown>, params.uid);
}

export async function requestRoleUpgrade(uid: string, requestedRole: UserRole) {
  await storeUpdate('users', uid, { requestedRole, updatedAt: Date.now() });
}

export const fetchCategories = () => storeList<Category>('categories', { limit: 50 });
export const fetchParts = () => storeList<Part>('parts', { limit: 100 });
export const fetchActiveListings = () => storeList<Listing>('listings', { status: 'ACTIVE', limit: 100 });
export const fetchSellerListings = (sellerId: string) => storeList<Listing>('listings', { sellerId, limit: 100 });
export const fetchPublicSellers = () => storeList<UserProfile>('users', { role__in: 'SMALL_SELLER,LARGE_SELLER', limit: 80 });

export async function publishListing24h(input: {
  sellerId: string; sellerName: string; sellerRole: 'SMALL_SELLER' | 'LARGE_SELLER'; sellerVerified?: boolean;
  partId?: string; title: string; description?: string; categoryId: string; brand: string; compatibleModels?: string[];
  partNumber?: string; oemCode?: string; equivalentCodes?: string[]; condition: Listing['condition']; stockQty: number;
  minOrderQty?: number; priceToman: number; negotiable: boolean; city: string; imageUrl?: string;
}): Promise<string> {
  const now = Date.now();
  const id = makeSafeId('lst');
  await storeCreate('listings', {
    ...input,
    id,
    status: 'ACTIVE',
    viewCount: 0,
    favoriteCount: 0,
    createdAt: now,
    updatedAt: now,
    expiresAt: now + LISTING_TTL_MS,
  }, id);
  return id;
}

export async function renewListing24h(listingId: string) {
  await storeUpdate('listings', listingId, { status: 'ACTIVE', expiresAt: Date.now() + LISTING_TTL_MS, updatedAt: Date.now() });
}

export async function createPurchaseRequest(input: {
  buyerId: string; buyerName: string; buyerRole: 'PRIVATE_CUSTOMER' | 'CORPORATE_CUSTOMER'; companyName?: string;
  partName: string; categoryId: string; technicalCode?: string; oemCode?: string; deviceModel?: string; quantity: number;
  desiredCondition?: string; budgetMaxToman?: number; city: string; urgency: PurchaseRequest['urgency']; description?: string;
  imageUrl?: string; isCorporateRfq: boolean;
}): Promise<string> {
  const now = Date.now();
  const id = makeSafeId('req');
  await storeCreate('purchaseRequests', { ...input, id, status: 'OPEN', offersCount: 0, createdAt: now, updatedAt: now }, id);
  return id;
}

export const fetchBuyerRequests = (buyerId: string) => storeList<PurchaseRequest>('purchaseRequests', { buyerId, limit: 100 });
export const fetchOpenRequestsForSellers = () => storeList<PurchaseRequest>('purchaseRequests', { status__in: 'OPEN,QUOTED,NEGOTIATING', limit: 80 });

export async function submitSellerOffer(input: {
  requestId: string; buyerId: string; sellerId: string; sellerName: string; unitPriceToman: number; availableQty: number;
  deliveryDays?: number; warrantyNote?: string; notes?: string;
}): Promise<string> {
  const now = Date.now();
  const id = makeSafeId('ofr');
  await storeCreate('sellerOffers', { ...input, id, status: 'PENDING', createdAt: now, updatedAt: now }, id);
  return id;
}

export const fetchOffersForUser = (uid: string, asRole: 'buyer' | 'seller') =>
  storeList<SellerOffer>('sellerOffers', { [asRole === 'buyer' ? 'buyerId' : 'sellerId']: uid, limit: 100 });

export async function updateOfferStatus(offerId: string, status: SellerOffer['status']) {
  await storeUpdate('sellerOffers', offerId, { status, updatedAt: Date.now() });
}

export async function fetchUserConversations(uid: string): Promise<Conversation[]> {
  const rows = await storeList<Conversation>('conversations', { limit: 100 });
  return rows.filter((row) => row.participantA === uid || row.participantB === uid);
}

export async function createConversation(input: {
  participantA: string; participantAName: string; participantB: string; participantBName: string; subject: string;
  requestId?: string; listingId?: string;
}): Promise<string> {
  const now = Date.now();
  const id = makeSafeId('cnv');
  await storeCreate('conversations', { ...input, id, lastMessage: 'شروع گفت‌وگو', createdAt: now, updatedAt: now }, id);
  return id;
}

export const fetchConversationMessages = (convId: string) =>
  storeList<ChatMessage>('chatMessages', { convId, limit: 100 });

export async function sendConversationMessage(convId: string, senderId: string, senderName: string, text: string) {
  const now = Date.now();
  const id = makeSafeId('msg');
  await storeCreate('chatMessages', { id, convId, senderId, senderName, text, createdAt: now }, id);
  await storeUpdate('conversations', convId, { lastMessage: text.slice(0, 300), updatedAt: now });
}

export const fetchSellerInventory = (sellerId: string) =>
  storeList<InventoryItem>('sellerInventory', { sellerId, limit: 150 });

export async function addSellerInventoryItem(input: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const now = Date.now();
  const id = makeSafeId('inv');
  await storeCreate('sellerInventory', { ...input, id, createdAt: now, updatedAt: now }, id);
  return id;
}

export const fetchWarehouses = (sellerId: string) => storeList<Warehouse>('warehouses', { sellerId, limit: 50 });

export async function createWarehouse(input: Omit<Warehouse, 'id' | 'createdAt'>): Promise<string> {
  const id = makeSafeId('wh');
  await storeCreate('warehouses', { ...input, id, isActive: true, createdAt: Date.now() }, id);
  return id;
}

export const fetchUserFavorites = (uid: string) => storeList<FavoriteItem>('favorites', { userId: uid, limit: 100 });

export async function addFavorite(input: Omit<FavoriteItem, 'id' | 'createdAt'>) {
  const id = makeSafeId('fav');
  await storeCreate('favorites', { ...input, id, createdAt: Date.now() }, id);
  return id;
}

export const removeFavorite = (favId: string) => storeDelete('favorites', favId);
export const fetchReviews = () => storeList<ReviewItem>('reviews', { limit: 100 });

export async function createReview(input: { sellerId: string; buyerId: string; buyerName: string; rating: number; comment: string }) {
  const now = Date.now();
  const id = makeSafeId('rev');
  await storeCreate('reviews', { ...input, id, createdAt: now, updatedAt: now }, id);
  return id;
}

export const fetchUserNotifications = (uid: string) =>
  storeList<NotificationItem>('notifications', { userId: uid, limit: 50 });

export const markNotificationRead = (notifId: string) => storeUpdate('notifications', notifId, { isRead: true });

export async function submitReport(input: {
  reporterId: string; targetType: ReportItem['targetType']; targetId: string; reason: string; details?: string;
}) {
  const now = Date.now();
  const id = makeSafeId('rep');
  await storeCreate('reports', { ...input, id, status: 'OPEN', createdAt: now, updatedAt: now }, id);
  return id;
}

export const adminFetchAllUsers = () => storeList<UserProfile>('users', { limit: 100 });
export const adminFetchAllListings = () => storeList<Listing>('listings', { limit: 150 });
export const adminFetchAllReports = () => storeList<ReportItem>('reports', { limit: 100 });
export const adminFetchAuditLogs = () => storeList<AuditLogItem>('auditLogs', { limit: 80 });

export async function adminWriteAuditLog(actorUid: string, actorEmail: string, action: string, summary: string, targetType?: string, targetId?: string) {
  const id = makeSafeId('aud');
  await storeCreate('auditLogs', {
    id, actorUid, actorEmail, action, summary, targetType, targetId, createdAt: Date.now(),
  }, id);
}

export async function adminUpdateUserAccount(uid: string, patch: Partial<Pick<UserProfile, 'role' | 'accountStatus' | 'businessVerified'>>, actorUid: string, actorEmail: string) {
  await storeUpdate('users', uid, { ...patch, updatedAt: Date.now() });
  await adminWriteAuditLog(actorUid, actorEmail, 'USER_UPDATED', `وضعیت/نقش کاربر ${uid} به‌روزرسانی شد`, 'USER', uid);
}

export async function adminUpdateListingStatus(listingId: string, status: ListingStatus, actorUid: string, actorEmail: string) {
  await storeUpdate('listings', listingId, { status, updatedAt: Date.now() });
  await adminWriteAuditLog(actorUid, actorEmail, 'LISTING_STATUS_CHANGED', `وضعیت آگهی ${listingId} به ${status} تغییر یافت`, 'LISTING', listingId);
}

export async function adminResolveReport(reportId: string, status: ReportStatus, adminNote: string, actorUid: string, actorEmail: string) {
  await storeUpdate('reports', reportId, { status, adminNote, updatedAt: Date.now() });
  await adminWriteAuditLog(actorUid, actorEmail, 'REPORT_UPDATED', `گزارش ${reportId} به وضعیت ${status} تغییر یافت`, 'REPORT', reportId);
}

export async function adminCreatePart(part: Omit<Part, 'id' | 'createdAt' | 'updatedAt'>, actorUid: string, actorEmail: string) {
  const now = Date.now();
  const id = makeSafeId('prt');
  await storeCreate('parts', { ...part, id, createdAt: now, updatedAt: now }, id);
  await adminWriteAuditLog(actorUid, actorEmail, 'PART_CREATED', `قطعه ${part.nameFa} (${part.oemNumber}) ثبت شد`, 'PART', id);
  return id;
}

export async function adminCreateCategory(cat: Omit<Category, 'id'>, actorUid: string, actorEmail: string) {
  const id = makeSafeId('cat');
  await storeCreate('categories', { ...cat, id }, id);
  await adminWriteAuditLog(actorUid, actorEmail, 'CATEGORY_CREATED', `دسته‌بندی ${cat.nameFa} ایجاد شد`, 'CATEGORY', id);
  return id;
}
