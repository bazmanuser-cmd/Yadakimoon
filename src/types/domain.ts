export type UserRole =
  | 'PRIVATE_CUSTOMER'
  | 'CORPORATE_CUSTOMER'
  | 'SMALL_SELLER'
  | 'LARGE_SELLER';

export type AccountStatus = 'ACTIVE' | 'PENDING_VERIFICATION' | 'SUSPENDED' | 'BANNED';
export type PartCondition = 'NEW' | 'STOCK' | 'USED' | 'REFURBISHED';
export type ListingStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'ACTIVE' | 'REJECTED' | 'EXPIRED' | 'INACTIVE';
export type RequestUrgency = 'NORMAL' | 'URGENT' | 'CRITICAL';
export type RequestStatus = 'OPEN' | 'QUOTED' | 'NEGOTIATING' | 'FULFILLED' | 'CLOSED';
export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'NEGOTIATING';
export type ReportStatus = 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  requestedRole?: string;
  accountStatus: AccountStatus;
  city?: string;
  businessName?: string;
  businessType?: string;
  businessVerified: boolean;
  brands?: string[];
  categories?: string[];
  workingHours?: string;
  bio?: string;
  ratingAvg?: number;
  reviewCount?: number;
  dealCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface UserPrivateInfo {
  uid: string;
  email?: string;
  phone?: string;
  address?: string;
  businessRegNumber?: string;
  updatedAt: number;
}

export interface Category {
  id: string;
  nameFa: string;
  nameEn: string;
  parentId?: string;
  iconName?: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Part {
  id: string;
  internalCode?: string;
  nameFa: string;
  nameEn: string;
  synonyms?: string[];
  brand: string;
  categoryId: string;
  subCategoryId?: string;
  partNumber?: string;
  oemNumber: string;
  mpn?: string;
  sku?: string;
  gtin?: string;
  crossReferences?: string[];
  compatibleModels?: string[];
  material?: string;
  dimensions?: string;
  weightKg?: number;
  originCountry?: string;
  productionStatus?: string;
  authenticityStatus?: string;
  imageUrl?: string;
  description?: string;
  viewCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Listing {
  id: string;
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
  condition: PartCondition;
  stockQty: number;
  minOrderQty?: number;
  priceToman: number;
  negotiable?: boolean;
  city: string;
  deliveryMethods?: string[];
  imageUrl?: string;
  status: ListingStatus;
  viewCount?: number;
  favoriteCount?: number;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

export interface PurchaseRequest {
  id: string;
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
  urgency: RequestUrgency;
  description?: string;
  imageUrl?: string;
  isCorporateRfq: boolean;
  approvalStatus?: string;
  status: RequestStatus;
  offersCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface SellerOffer {
  id: string;
  requestId: string;
  buyerId: string;
  sellerId: string;
  sellerName: string;
  listingId?: string;
  unitPriceToman: number;
  availableQty: number;
  condition?: string;
  deliveryDays?: number;
  warrantyNote?: string;
  notes?: string;
  status: OfferStatus;
  createdAt: number;
  updatedAt: number;
}

export interface Conversation {
  id: string;
  participantA: string;
  participantB: string;
  participantAName?: string;
  participantBName?: string;
  requestId?: string;
  listingId?: string;
  subject: string;
  lastMessage?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName?: string;
  text: string;
  partRefCode?: string;
  offerPriceToman?: number;
  createdAt: number;
}

export interface InventoryItem {
  id: string;
  sellerId: string;
  warehouseId?: string;
  warehouseName?: string;
  partName: string;
  brand?: string;
  sku: string;
  oemCode?: string;
  stockQty: number;
  minOrderQty?: number;
  retailPrice: number;
  wholesalePrice?: number;
  originCountry?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Warehouse {
  id: string;
  sellerId: string;
  name: string;
  city: string;
  address?: string;
  managerName?: string;
  isActive?: boolean;
  createdAt: number;
}

export interface NotificationItem {
  id: string;
  userId: string;
  category: string;
  title: string;
  body: string;
  linkPath?: string;
  isRead: boolean;
  createdAt: number;
}

export interface ReviewItem {
  id: string;
  sellerId: string;
  buyerId: string;
  buyerName?: string;
  rating: number;
  comment: string;
  sellerReply?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  targetType: 'LISTING' | 'USER' | 'REQUEST';
  targetId: string;
  reason: string;
  details?: string;
  status: ReportStatus;
  adminNote?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FavoriteItem {
  id: string;
  userId: string;
  targetType: 'PART' | 'LISTING' | 'SELLER';
  targetId: string;
  title?: string;
  subtitle?: string;
  createdAt: number;
}

export interface AuditLogItem {
  id: string;
  actorUid: string;
  actorEmail?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  summary: string;
  createdAt: number;
}

export interface WebSearchResult {
  title: string;
  snippet: string;
  url: string;
  sourceHost: string;
  imageUrl?: string;
}

export interface MatchResult {
  listing: Listing;
  score: number;
  reasons: string[];
}

export interface PromotionalAd {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  subtitle?: string;
  oemCode?: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  city: string;
  placement: 'HOME_BANNER' | 'SEARCH_SPONSORED';
  status: 'ACTIVE' | 'EXPIRED';
  createdAt: number;
  expiresAt: number;
}

