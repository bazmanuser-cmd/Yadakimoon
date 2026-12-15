import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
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

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

// --- User Profile & Isolated PII ---
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ...(d as Omit<UserProfile, 'createdAt' | 'updatedAt'>),
      createdAt: tsToMs(d.createdAt),
      updatedAt: tsToMs(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function getUserPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  const path = `users/${uid}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ...(d as Omit<UserPrivateInfo, 'updatedAt'>),
      updatedAt: tsToMs(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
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
  const { uid } = params;
  try {
    if (params.isNew) {
      await setDoc(doc(db, 'users', uid), {
        uid,
        displayName: params.displayName.slice(0, 100),
        role: params.role,
        accountStatus: params.role === 'CORPORATE_CUSTOMER' || params.role === 'LARGE_SELLER' ? 'PENDING_VERIFICATION' : 'ACTIVE',
        city: (params.city || '').slice(0, 60),
        businessName: (params.businessName || '').slice(0, 120),
        businessType: (params.businessType || '').slice(0, 60),
        businessVerified: false,
        ratingAvg: 0,
        reviewCount: 0,
        dealCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid), {
        displayName: params.displayName.slice(0, 100),
        city: (params.city || '').slice(0, 60),
        businessName: (params.businessName || '').slice(0, 120),
        businessType: (params.businessType || '').slice(0, 60),
        updatedAt: serverTimestamp(),
      });
    }

    await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
      uid,
      email: (params.email || '').slice(0, 160),
      phone: (params.phone || '').slice(0, 30),
      address: (params.address || '').slice(0, 300),
      businessRegNumber: (params.businessRegNumber || '').slice(0, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function requestRoleUpgrade(uid: string, requestedRole: UserRole) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      requestedRole,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// --- Public Reads ---
export async function fetchCategories(): Promise<Category[]> {
  try {
    const snap = await getDocs(query(collection(db, 'categories'), orderBy('sortOrder'), limit(50)));
    return snap.docs.map((d) => d.data() as Category);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }
}

export async function fetchParts(): Promise<Part[]> {
  try {
    const snap = await getDocs(query(collection(db, 'parts'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<Part, 'createdAt' | 'updatedAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'parts');
  }
}

export async function fetchActiveListings(): Promise<Listing[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'listings'), where('status', '==', 'ACTIVE'), limit(100)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<Listing, 'createdAt' | 'updatedAt' | 'expiresAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
        expiresAt: tsToMs(data.expiresAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'listings');
  }
}

export async function fetchSellerListings(sellerId: string): Promise<Listing[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'listings'), where('sellerId', '==', sellerId), limit(100)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<Listing, 'createdAt' | 'updatedAt' | 'expiresAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
        expiresAt: tsToMs(data.expiresAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'listings');
  }
}

export async function fetchPublicSellers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users'), where('role', 'in', ['SMALL_SELLER', 'LARGE_SELLER']), limit(80)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<UserProfile, 'createdAt' | 'updatedAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

// --- Seller 24h Listings ---
export async function publishListing24h(input: {
  sellerId: string;
  sellerName: string;
  sellerRole: 'SMALL_SELLER' | 'LARGE_SELLER';
  sellerVerified?: boolean;
  partId?: string;
  title: string;
  description?: string;
  categoryId: string;
  brand: string;
  compatibleModels?: string[];
  partNumber?: string;
  oemCode?: string;
  equivalentCodes?: string[];
  condition: Listing['condition'];
  stockQty: number;
  minOrderQty?: number;
  priceToman: number;
  negotiable: boolean;
  city: string;
  imageUrl?: string;
}): Promise<string> {
  const id = makeSafeId('lst');
  const expiresAt = Timestamp.fromMillis(Date.now() + LISTING_TTL_MS);
  try {
    await setDoc(doc(db, 'listings', id), {
      id,
      sellerId: input.sellerId,
      sellerName: input.sellerName.slice(0, 120),
      sellerRole: input.sellerRole,
      sellerVerified: Boolean(input.sellerVerified),
      ...(input.partId ? { partId: input.partId } : {}),
      title: input.title.slice(0, 180),
      description: (input.description || '').slice(0, 2000),
      categoryId: input.categoryId,
      brand: input.brand.slice(0, 80),
      compatibleModels: (input.compatibleModels || []).slice(0, 20),
      partNumber: (input.partNumber || '').slice(0, 80),
      oemCode: (input.oemCode || '').slice(0, 80),
      equivalentCodes: (input.equivalentCodes || []).slice(0, 20),
      condition: input.condition,
      stockQty: Math.max(0, Math.floor(input.stockQty)),
      minOrderQty: Math.max(1, Math.floor(input.minOrderQty || 1)),
      priceToman: Math.max(0, Number(input.priceToman)),
      negotiable: input.negotiable,
      city: input.city.slice(0, 60),
      imageUrl: (input.imageUrl || '').slice(0, 400),
      status: 'ACTIVE',
      viewCount: 0,
      favoriteCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      expiresAt,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `listings/${id}`);
  }
}

export async function renewListing24h(listingId: string) {
  const expiresAt = Timestamp.fromMillis(Date.now() + LISTING_TTL_MS);
  try {
    await updateDoc(doc(db, 'listings', listingId), {
      status: 'ACTIVE',
      expiresAt,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `listings/${listingId}`);
  }
}

// --- Purchase Requests & Offers ---
export async function createPurchaseRequest(input: {
  buyerId: string;
  buyerName: string;
  buyerRole: 'PRIVATE_CUSTOMER' | 'CORPORATE_CUSTOMER';
  companyName?: string;
  partName: string;
  categoryId: string;
  technicalCode?: string;
  oemCode?: string;
  deviceModel?: string;
  quantity: number;
  desiredCondition?: string;
  budgetMaxToman?: number;
  city: string;
  urgency: PurchaseRequest['urgency'];
  description?: string;
  imageUrl?: string;
  isCorporateRfq: boolean;
}): Promise<string> {
  const id = makeSafeId('req');
  try {
    await setDoc(doc(db, 'purchaseRequests', id), {
      id,
      buyerId: input.buyerId,
      buyerName: input.buyerName.slice(0, 120),
      buyerRole: input.buyerRole,
      ...(input.companyName ? { companyName: input.companyName.slice(0, 120) } : {}),
      partName: input.partName.slice(0, 160),
      categoryId: input.categoryId,
      technicalCode: (input.technicalCode || '').slice(0, 80),
      oemCode: (input.oemCode || '').slice(0, 80),
      deviceModel: (input.deviceModel || '').slice(0, 120),
      quantity: Math.max(1, Math.floor(input.quantity)),
      desiredCondition: (input.desiredCondition || 'NEW').slice(0, 40),
      ...(input.budgetMaxToman !== undefined ? { budgetMaxToman: Math.max(0, input.budgetMaxToman) } : {}),
      city: input.city.slice(0, 60),
      urgency: input.urgency,
      description: (input.description || '').slice(0, 2000),
      ...(input.imageUrl ? { imageUrl: input.imageUrl.slice(0, 400) } : {}),
      isCorporateRfq: input.isCorporateRfq,
      approvalStatus: input.isCorporateRfq ? 'APPROVED' : 'STANDARD',
      status: 'OPEN',
      offersCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `purchaseRequests/${id}`);
  }
}

export async function fetchBuyerRequests(buyerId: string): Promise<PurchaseRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'purchaseRequests'), where('buyerId', '==', buyerId), limit(100)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<PurchaseRequest, 'createdAt' | 'updatedAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'purchaseRequests');
  }
}

export async function fetchOpenRequestsForSellers(): Promise<PurchaseRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'purchaseRequests'), where('status', 'in', ['OPEN', 'QUOTED', 'NEGOTIATING']), limit(80)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<PurchaseRequest, 'createdAt' | 'updatedAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'purchaseRequests');
  }
}

export async function submitSellerOffer(input: {
  requestId: string;
  buyerId: string;
  sellerId: string;
  sellerName: string;
  unitPriceToman: number;
  availableQty: number;
  deliveryDays?: number;
  warrantyNote?: string;
  notes?: string;
}): Promise<string> {
  const id = makeSafeId('ofr');
  try {
    await setDoc(doc(db, 'sellerOffers', id), {
      id,
      requestId: input.requestId,
      buyerId: input.buyerId,
      sellerId: input.sellerId,
      sellerName: input.sellerName.slice(0, 120),
      unitPriceToman: Math.max(0, Number(input.unitPriceToman)),
      availableQty: Math.max(1, Math.floor(input.availableQty)),
      deliveryDays: Math.max(0, Math.floor(input.deliveryDays ?? 2)),
      warrantyNote: (input.warrantyNote || '').slice(0, 240),
      notes: (input.notes || '').slice(0, 1000),
      status: 'PENDING',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `sellerOffers/${id}`);
  }
}

export async function fetchOffersForUser(uid: string, asRole: 'buyer' | 'seller'): Promise<SellerOffer[]> {
  const field = asRole === 'buyer' ? 'buyerId' : 'sellerId';
  try {
    const snap = await getDocs(query(collection(db, 'sellerOffers'), where(field, '==', uid), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<SellerOffer, 'createdAt' | 'updatedAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'sellerOffers');
  }
}

export async function updateOfferStatus(offerId: string, status: SellerOffer['status']) {
  try {
    await updateDoc(doc(db, 'sellerOffers', offerId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sellerOffers/${offerId}`);
  }
}

// --- Messaging ---
export async function fetchUserConversations(uid: string): Promise<Conversation[]> {
  try {
    const [snapA, snapB] = await Promise.all([
      getDocs(query(collection(db, 'conversations'), where('participantA', '==', uid), limit(50))),
      getDocs(query(collection(db, 'conversations'), where('participantB', '==', uid), limit(50))),
    ]);
    const map = new Map<string, Conversation>();
    for (const d of [...snapA.docs, ...snapB.docs]) {
      const data = d.data();
      map.set(d.id, {
        ...(data as Omit<Conversation, 'createdAt' | 'updatedAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
      });
    }
    return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'conversations');
  }
}

export async function createConversation(input: {
  participantA: string;
  participantAName: string;
  participantB: string;
  participantBName: string;
  subject: string;
  requestId?: string;
  listingId?: string;
}): Promise<string> {
  const id = makeSafeId('cnv');
  try {
    await setDoc(doc(db, 'conversations', id), {
      id,
      participantA: input.participantA,
      participantB: input.participantB,
      participantAName: input.participantAName.slice(0, 120),
      participantBName: input.participantBName.slice(0, 120),
      ...(input.requestId ? { requestId: input.requestId } : {}),
      ...(input.listingId ? { listingId: input.listingId } : {}),
      subject: input.subject.slice(0, 160),
      lastMessage: 'شروع گفت‌وگو',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${id}`);
  }
}

export async function fetchConversationMessages(convId: string): Promise<ChatMessage[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'conversations', convId, 'messages'), orderBy('createdAt', 'asc'), limit(100)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<ChatMessage, 'createdAt'>),
        createdAt: tsToMs(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/messages`);
  }
}

export async function sendConversationMessage(convId: string, senderId: string, senderName: string, text: string) {
  const msgId = makeSafeId('msg');
  try {
    await setDoc(doc(db, 'conversations', convId, 'messages', msgId), {
      id: msgId,
      senderId,
      senderName: senderName.slice(0, 120),
      text: text.slice(0, 2000),
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'conversations', convId), {
      lastMessage: text.slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}/messages/${msgId}`);
  }
}

// --- Inventory & Warehouses ---
export async function fetchSellerInventory(sellerId: string): Promise<InventoryItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'sellerInventory'), where('sellerId', '==', sellerId), limit(150)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<InventoryItem, 'createdAt' | 'updatedAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'sellerInventory');
  }
}

export async function addSellerInventoryItem(input: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = makeSafeId('inv');
  try {
    await setDoc(doc(db, 'sellerInventory', id), {
      ...input,
      id,
      partName: input.partName.slice(0, 160),
      sku: input.sku.slice(0, 80),
      oemCode: (input.oemCode || '').slice(0, 80),
      stockQty: Math.max(0, Math.floor(input.stockQty)),
      retailPrice: Math.max(0, Number(input.retailPrice)),
      wholesalePrice: Math.max(0, Number(input.wholesalePrice ?? input.retailPrice)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `sellerInventory/${id}`);
  }
}

export async function fetchWarehouses(sellerId: string): Promise<Warehouse[]> {
  try {
    const snap = await getDocs(query(collection(db, 'warehouses'), where('sellerId', '==', sellerId), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<Warehouse, 'createdAt'>),
        createdAt: tsToMs(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'warehouses');
  }
}

export async function createWarehouse(input: Omit<Warehouse, 'id' | 'createdAt'>): Promise<string> {
  const id = makeSafeId('wh');
  try {
    await setDoc(doc(db, 'warehouses', id), {
      ...input,
      id,
      name: input.name.slice(0, 120),
      city: input.city.slice(0, 60),
      isActive: true,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `warehouses/${id}`);
  }
}

// --- Favorites, Reviews, Notifications, Reports ---
export async function fetchUserFavorites(uid: string): Promise<FavoriteItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'favorites'), where('userId', '==', uid), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<FavoriteItem, 'createdAt'>),
        createdAt: tsToMs(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'favorites');
  }
}

export async function addFavorite(input: Omit<FavoriteItem, 'id' | 'createdAt'>) {
  const id = makeSafeId('fav');
  try {
    await setDoc(doc(db, 'favorites', id), {
      ...input,
      id,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `favorites/${id}`);
  }
}

export async function removeFavorite(favId: string) {
  try {
    await deleteDoc(doc(db, 'favorites', favId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `favorites/${favId}`);
  }
}

export async function fetchReviews(): Promise<ReviewItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reviews'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<ReviewItem, 'createdAt' | 'updatedAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reviews');
  }
}

export async function createReview(input: {
  sellerId: string;
  buyerId: string;
  buyerName: string;
  rating: number;
  comment: string;
}) {
  const id = makeSafeId('rev');
  try {
    await setDoc(doc(db, 'reviews', id), {
      id,
      sellerId: input.sellerId,
      buyerId: input.buyerId,
      buyerName: input.buyerName.slice(0, 100),
      rating: Math.min(5, Math.max(1, Math.round(input.rating))),
      comment: input.comment.slice(0, 600),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${id}`);
  }
}

export async function fetchUserNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'notifications'), where('userId', '==', uid), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<NotificationItem, 'createdAt'>),
        createdAt: tsToMs(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notifId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function submitReport(input: {
  reporterId: string;
  targetType: ReportItem['targetType'];
  targetId: string;
  reason: string;
  details?: string;
}) {
  const id = makeSafeId('rep');
  try {
    await setDoc(doc(db, 'reports', id), {
      id,
      reporterId: input.reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason.slice(0, 160),
      details: (input.details || '').slice(0, 800),
      status: 'OPEN',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

// --- Admin Firestore Operations ---
export async function adminFetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<UserProfile, 'createdAt' | 'updatedAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function adminFetchAllListings(): Promise<Listing[]> {
  try {
    const snap = await getDocs(query(collection(db, 'listings'), limit(150)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<Listing, 'createdAt' | 'updatedAt' | 'expiresAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
        expiresAt: tsToMs(data.expiresAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'listings');
  }
}

export async function adminFetchAllReports(): Promise<ReportItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reports'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<ReportItem, 'createdAt' | 'updatedAt'>),
        createdAt: tsToMs(data.createdAt),
        updatedAt: tsToMs(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function adminFetchAuditLogs(): Promise<AuditLogItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(80)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<AuditLogItem, 'createdAt'>),
        createdAt: tsToMs(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
  }
}

export async function adminWriteAuditLog(actorUid: string, actorEmail: string, action: string, summary: string, targetType?: string, targetId?: string) {
  const id = makeSafeId('aud');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid,
      actorEmail: actorEmail.slice(0, 160),
      action: action.slice(0, 80),
      ...(targetType ? { targetType } : {}),
      ...(targetId ? { targetId } : {}),
      summary: summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function adminUpdateUserAccount(
  uid: string,
  patch: Partial<Pick<UserProfile, 'role' | 'accountStatus' | 'businessVerified'>>,
  actorUid: string,
  actorEmail: string,
) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    await adminWriteAuditLog(actorUid, actorEmail, 'USER_UPDATED', `وضعیت/نقش کاربر ${uid} به‌روزرسانی شد`, 'USER', uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminUpdateListingStatus(
  listingId: string,
  status: ListingStatus,
  actorUid: string,
  actorEmail: string,
) {
  try {
    await updateDoc(doc(db, 'listings', listingId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await adminWriteAuditLog(actorUid, actorEmail, 'LISTING_STATUS_CHANGED', `وضعیت آگهی ${listingId} به ${status} تغییر یافت`, 'LISTING', listingId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `listings/${listingId}`);
  }
}

export async function adminResolveReport(
  reportId: string,
  status: ReportStatus,
  adminNote: string,
  actorUid: string,
  actorEmail: string,
) {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      adminNote: adminNote.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    await adminWriteAuditLog(actorUid, actorEmail, 'REPORT_UPDATED', `گزارش ${reportId} به وضعیت ${status} تغییر یافت`, 'REPORT', reportId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminCreatePart(part: Omit<Part, 'id' | 'createdAt' | 'updatedAt'>, actorUid: string, actorEmail: string) {
  const id = makeSafeId('prt');
  try {
    await setDoc(doc(db, 'parts', id), {
      ...part,
      id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await adminWriteAuditLog(actorUid, actorEmail, 'PART_CREATED', `قطعه ${part.nameFa} (${part.oemNumber}) ثبت شد`, 'PART', id);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `parts/${id}`);
  }
}

export async function adminCreateCategory(cat: Omit<Category, 'id'>, actorUid: string, actorEmail: string) {
  const id = makeSafeId('cat');
  try {
    await setDoc(doc(db, 'categories', id), { ...cat, id });
    await adminWriteAuditLog(actorUid, actorEmail, 'CATEGORY_CREATED', `دسته‌بندی ${cat.nameFa} ایجاد شد`, 'CATEGORY', id);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `categories/${id}`);
  }
}
