import type {
  Category,
  Listing,
  Part,
  PurchaseRequest,
  ReviewItem,
  UserProfile,
} from '../types/domain';

// Structural taxonomy categories required so authenticated users can categorize real listings & requests.
export const SEED_CATEGORIES: Category[] = [
  { id: 'cat_passenger', nameFa: 'قطعات خودروهای سواری', nameEn: 'Passenger Vehicles', iconName: 'Car', sortOrder: 1, isActive: true },
  { id: 'cat_heavy', nameFa: 'قطعات خودروهای سنگین', nameEn: 'Heavy Commercial Vehicles', iconName: 'Truck', sortOrder: 2, isActive: true },
  { id: 'cat_motorcycle', nameFa: 'قطعات موتورسیکلت', nameEn: 'Motorcycles', iconName: 'Bike', sortOrder: 3, isActive: true },
  { id: 'cat_industrial', nameFa: 'قطعات ماشین‌آلات صنعتی', nameEn: 'Industrial Machinery', iconName: 'Cog', sortOrder: 4, isActive: true },
  { id: 'cat_agriculture', nameFa: 'قطعات ماشین‌آلات کشاورزی', nameEn: 'Agricultural Machinery', iconName: 'Tractor', sortOrder: 5, isActive: true },
  { id: 'cat_home', nameFa: 'قطعات لوازم خانگی', nameEn: 'Home Appliances', iconName: 'Home', sortOrder: 6, isActive: true },
  { id: 'cat_electronics', nameFa: 'قطعات تجهیزات الکترونیکی', nameEn: 'Electronics & Control', iconName: 'Cpu', sortOrder: 7, isActive: true },
  { id: 'cat_hvac', nameFa: 'قطعات تجهیزات سرمایشی و گرمایشی', nameEn: 'HVAC Systems', iconName: 'Wind', sortOrder: 8, isActive: true },
  { id: 'cat_generator', nameFa: 'قطعات ژنراتور و موتورهای صنعتی', nameEn: 'Generators & Engines', iconName: 'Zap', sortOrder: 9, isActive: true },
  { id: 'cat_pump', nameFa: 'قطعات پمپ و تجهیزات انتقال سیالات', nameEn: 'Pumps & Fluid Transfer', iconName: 'Droplets', sortOrder: 10, isActive: true },
  { id: 'cat_construction', nameFa: 'قطعات تجهیزات ساختمانی', nameEn: 'Construction Equipment', iconName: 'Hammer', sortOrder: 11, isActive: true },
  { id: 'cat_road', nameFa: 'قطعات تجهیزات راه‌سازی', nameEn: 'Road & Earthmoving', iconName: 'Construction', sortOrder: 12, isActive: true },
  { id: 'cat_tools', nameFa: 'قطعات ابزارآلات', nameEn: 'Power & Hand Tools', iconName: 'Wrench', sortOrder: 13, isActive: true },
  { id: 'cat_other', nameFa: 'سایر تجهیزات و دستگاه‌ها', nameEn: 'Other Equipment', iconName: 'Layers', sortOrder: 14, isActive: true },
];

// No fake/demo marketplace entities: all parts, sellers, listings, requests, and reviews come from real authenticated users.
export const SEED_PARTS: Part[] = [];
export const SEED_SELLERS: UserProfile[] = [];
export const SEED_LISTINGS: Listing[] = [];
export const SEED_REQUESTS: PurchaseRequest[] = [];
export const SEED_REVIEWS: ReviewItem[] = [];
